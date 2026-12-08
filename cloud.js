// Camada de nuvem do Welldone OS: login (Firebase Auth) + estado salvo no Firestore.
// Sem apiKey em firebase-config.js, o app roda em modo local (localStorage), como o protótipo.
//
// Login por NOME DE USUÁRIO, na própria tela de entrada do app:
// o usuário "mateus" entra na conta mateus@<authDomain> do Firebase. Ninguém precisa de e-mail de verdade.
// As contas são criadas pelo administrador no console (Authentication > Usuários); o cadastro pelo site fica desligado.
import { firebaseConfig } from './firebase-config.js';

const V = '10.14.1';
const configurado = firebaseConfig && firebaseConfig.apiKey && !/^COLE/.test(firebaseConfig.apiKey);
const DOC = ['welldone', 'estado'];
const DOM = (firebaseConfig && firebaseConfig.authDomain) || 'welldone-os.firebaseapp.com';

// indicador de estado da nuvem (canto inferior esquerdo)
const pill = document.createElement('div');
pill.setAttribute('role', 'status');
pill.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:9999;font:600 12px/1 system-ui,sans-serif;padding:8px 12px;border-radius:999px;border:1px solid rgba(128,128,128,.35);background:rgba(20,24,34,.88);color:#fff;pointer-events:none;backdrop-filter:blur(6px)';
document.body.appendChild(pill);
function status(t, cor) { pill.textContent = t; pill.style.borderColor = cor || 'rgba(128,128,128,.35)'; }

// "Léo Souza" -> "leo.souza"; mantém ponto, hífen e sublinhado
function slug(t) {
  return String(t || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '.').replace(/[^a-z0-9._-]/g, '');
}
function emailDe(t) {
  t = String(t || '').trim();
  return t.indexOf('@') > 0 ? t.toLowerCase() : slug(t) + '@' + DOM;
}
function erroMsg(e) {
  const c = (e && e.code) || '';
  if (/invalid-credential|wrong-password|user-not-found|invalid-email|missing-password/.test(c)) return 'Usuário ou senha incorretos.';
  if (/user-disabled/.test(c)) return 'Esse acesso foi desativado. Fale com o administrador.';
  if (/too-many-requests/.test(c)) return 'Muitas tentativas. Aguarde alguns minutos e tente de novo.';
  if (/network-request-failed|unavailable/.test(c)) return 'Sem conexão com a nuvem. Verifique a internet e tente de novo.';
  if (/permission-denied/.test(c)) return 'Esse acesso não tem permissão para ler os dados.';
  return 'Não consegui entrar agora. Tente de novo em instantes.';
}

if (!configurado) {
  status('Modo local (nuvem não configurada)');
} else {
  document.body.classList.add('nuvem');
  const ajuda = document.querySelector('#lg-form .help');
  if (ajuda) ajuda.textContent = 'Esqueceu a senha? Peça ao administrador para recriar o seu acesso.';
  status('Conectando à nuvem…');

  let api = null;
  const pronto = iniciar().then(a => { api = a; return a; });
  pronto.catch(e => { console.error(e); status('Erro ao iniciar a nuvem', '#DC2626'); });
  const falhou = { ok: false, msg: 'Não consegui conectar à nuvem. Verifique a internet e recarregue a página.' };

  // o app (index.html) chama estes ganchos
  window.WDcloud = {
    nuvem: true,
    emailDe,
    push() { if (api) api.push(); },
    login: (usuario, senha) => pronto.then(a => a.login(usuario, senha)).catch(() => falhou),
    trocarSenha: (atual, nova) => pronto.then(a => a.trocarSenha(atual, nova)).catch(() => falhou),
    definirSenha: nova => pronto.then(a => a.definirSenha(nova)).catch(() => falhou),
    sair: () => pronto.then(a => a.sair()).catch(() => {})
  };
}

async function iniciar() {
  const [{ initializeApp }, A, F] = await Promise.all([
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`)
  ]);
  const app = initializeApp(firebaseConfig);
  const auth = A.getAuth(app);
  const db = F.getFirestore(app);
  const ref = F.doc(db, DOC[0], DOC[1]);

  let ultimaRev = 0, timer = null, pendente = false, ativo = false, emLogin = false, carregadoPara = '';

  // ---- sincronização ----
  function empacotar() {
    return { rev: Date.now(), por: (auth.currentUser && auth.currentUser.email) || '', json: JSON.stringify(window.WDapp.estado()) };
  }
  async function enviar() {
    timer = null;
    if (!ativo) return;
    try {
      status('Salvando…');
      const d = empacotar();
      await F.setDoc(ref, d);
      ultimaRev = d.rev; pendente = false;
      status('Salvo na nuvem ✓', '#16A06A');
    } catch (e) {
      console.error(e);
      status(e && e.code === 'invalid-argument' ? 'Dados grandes demais para a nuvem (limite de 1 MB)' : 'Erro ao salvar na nuvem', '#DC2626');
    }
  }
  async function puxar(forcar) {
    const snap = await F.getDoc(ref);
    if (!snap.exists()) { ativo = true; await enviar(); return; } // primeira vez: sobe o estado deste aparelho
    const d = snap.data();
    if (!forcar && (d.rev <= ultimaRev || pendente || window.WDapp.ocupado())) return;
    window.WDapp.aplicar(JSON.parse(d.json));
    ultimaRev = d.rev;
    status('Sincronizado ✓', '#16A06A');
  }
  async function carregar() {
    status('Carregando da nuvem…');
    await puxar(true);
    ativo = true;
    carregadoPara = (auth.currentUser && auth.currentUser.email) || '';
  }

  const api = {
    push() { if (!ativo) return; pendente = true; clearTimeout(timer); timer = setTimeout(enviar, 1200); },

    // entra com usuário e senha; devolve o id do usuário do app (Time) com esse nome
    async login(usuario, senha) {
      emLogin = true;
      try {
        await A.signInWithEmailAndPassword(auth, emailDe(usuario), senha);
        await carregar();
        const id = window.WDapp.achar(usuario) || window.WDapp.achar(slug(usuario));
        if (!id) {
          ativo = false; carregadoPara = '';
          await A.signOut(auth);
          return { ok: false, msg: 'A senha está certa, mas não existe o usuário "' + slug(usuario) + '" no Time do app. Peça ao gestor para criar.' };
        }
        return { ok: true, id };
      } catch (e) {
        console.error(e);
        return { ok: false, msg: erroMsg(e) };
      } finally {
        emLogin = false;
      }
    },

    // troca a própria senha (confere a atual antes)
    async trocarSenha(atual, nova) {
      const u = auth.currentUser;
      if (!u) return { ok: false, msg: 'Saia e entre de novo para trocar a senha.' };
      try {
        await A.reauthenticateWithCredential(u, A.EmailAuthProvider.credential(u.email, atual));
        await A.updatePassword(u, nova);
        return { ok: true };
      } catch (e) {
        console.error(e);
        const c = (e && e.code) || '';
        if (/wrong-password|invalid-credential/.test(c)) return { ok: false, msg: 'A senha atual está incorreta.' };
        if (/weak-password/.test(c)) return { ok: false, msg: 'A nova senha é fraca demais. Use pelo menos 6 caracteres.' };
        return { ok: false, msg: 'Não consegui trocar a senha agora. Tente de novo em instantes.' };
      }
    },

    // define a senha logo após o primeiro acesso (sem pedir a atual)
    async definirSenha(nova) {
      const u = auth.currentUser;
      if (!u) return { ok: false, msg: 'Saia e entre de novo para definir a senha.' };
      try { await A.updatePassword(u, nova); return { ok: true }; }
      catch (e) {
        console.error(e);
        const c = (e && e.code) || '';
        if (/requires-recent-login/.test(c)) return { ok: false, msg: 'Por segurança, saia e entre de novo antes de definir a senha.' };
        if (/weak-password/.test(c)) return { ok: false, msg: 'A senha é fraca demais. Use pelo menos 6 caracteres.' };
        return { ok: false, msg: 'Não consegui salvar a senha agora. Tente de novo.' };
      }
    },

    async sair() {
      clearTimeout(timer);
      try { if (pendente && ativo) await enviar(); } catch (e) {}
      ativo = false; carregadoPara = '';
      await A.signOut(auth);
    }
  };

  document.addEventListener('visibilitychange', () => { if (ativo && document.visibilityState === 'visible') puxar(false).catch(console.error); });
  window.addEventListener('beforeunload', () => { if (pendente && ativo) { try { enviar(); } catch (e) {} } });

  A.onAuthStateChanged(auth, async u => {
    if (!u) {
      ativo = false; carregadoPara = '';
      status('Entre para sincronizar');
      if (!emLogin) window.WDapp.sairLocal(); // sem sessão na nuvem, o app volta para a tela de entrada
      return;
    }
    if (emLogin || carregadoPara === u.email) return; // o login() já carregou os dados desta conta
    try {
      await carregar();
      // aba nova ou página recarregada com a sessão da nuvem ainda válida: entra direto
      if (!window.WDapp.logado()) {
        const id = window.WDapp.achar(String(u.email || '').split('@')[0]);
        if (id) window.WDapp.entrar(id);
      }
    } catch (e) {
      console.error(e);
      status('Sem permissão ou sem conexão com a nuvem', '#DC2626');
    }
  });

  return api;
}
