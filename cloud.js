// Camada de nuvem do Welldone OS: login (Firebase Auth) + estado salvo no Firestore.
// Sem apiKey em firebase-config.js, o app roda em modo local (localStorage), como o protótipo.
//
// Login por NOME DE USUÁRIO, na própria tela de entrada do app. Ninguém precisa de e-mail de verdade:
// o usuário "mateus" entra na conta mateus@<authDomain> do Firebase.
//
// Quem pode entrar é decidido pelo GESTOR, dentro do app (tela Acesso):
//   /acessos/{uid}     uma conta liberada (login, perfil). Só gestor cria, muda e apaga.
//   /logins/{usuario}  qual conta vale para aquele usuário (muda quando o gestor redefine a senha).
// Criar conta no Firebase é aberto, mas uma conta sem documento em /acessos não lê nada (ver firestore.rules).
//
// Os dados ficam em três documentos, e cada conta só recebe os que o perfil dela pode ler:
//   /welldone/base   todos os perfis: agenda, demandas, equipe (sem Pix nem valores), clientes (nome e marcas)
//   /welldone/oper   gestor e assistente: pagamentos, orçamentos, contatos, Pix e documento da equipe, atividade
//   /welldone/fin    só gestor: fluxo de caixa, custos fixos, impostos, valor por diária, custos
//   /welldone/estado formato antigo (tudo junto). Fica só como cópia, legível pelo gestor.
// Quem divide e junta os dados é o app (WDapp.separar / WDapp.juntar em index.html).
import { firebaseConfig } from './firebase-config.js';

const V = '10.14.1';
const configurado = firebaseConfig && firebaseConfig.apiKey && !/^COLE/.test(firebaseConfig.apiKey);
const DOM = (firebaseConfig && firebaseConfig.authDomain) || 'welldone-os.firebaseapp.com';

// aviso de problema com a nuvem (canto inferior esquerdo)
const pill = document.createElement('div');
pill.setAttribute('role', 'status');
pill.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:9999;font:600 12px/1 system-ui,sans-serif;padding:8px 12px;border-radius:999px;border:1px solid rgba(128,128,128,.35);background:rgba(20,24,34,.88);color:#fff;pointer-events:none;backdrop-filter:blur(6px)';
pill.style.display = 'none';
document.body.appendChild(pill);
// só aparece quando há problema (erro ao salvar, sem conexão); no dia a dia fica escondido
function status(t, cor) {
  const erro = cor === '#DC2626';
  pill.textContent = t;
  pill.style.display = erro ? '' : 'none';
  pill.style.borderColor = erro ? cor : 'rgba(128,128,128,.35)';
}

// "Léo Souza" -> "leo.souza"; mantém ponto, hífen e sublinhado
function slug(t) {
  return String(t || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '.').replace(/[^a-z0-9._-]/g, '');
}
function emailPadrao(s) { return s + '@' + DOM; }
function cod(e) { return (e && e.code) || ''; }
function erroEntrar(e) {
  const c = cod(e);
  if (/invalid-credential|wrong-password|user-not-found|invalid-email|missing-password/.test(c)) return 'Usuário ou senha incorretos.';
  if (/user-disabled/.test(c)) return 'Esse acesso foi desativado. Fale com o gestor.';
  if (/too-many-requests/.test(c)) return 'Muitas tentativas. Aguarde alguns minutos e tente de novo.';
  if (/network-request-failed|unavailable/.test(c)) return 'Sem conexão com a nuvem. Verifique a internet e tente de novo.';
  if (/permission-denied/.test(c)) return 'Esse acesso não está liberado. Fale com o gestor.';
  return 'Não consegui entrar agora. Tente de novo em instantes.';
}
function erroConta(e) {
  const c = cod(e);
  if (/weak-password/.test(c)) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (/operation-not-allowed|admin-restricted-operation/.test(c)) return 'A criação de contas está desligada no Firebase (Authentication > Configurações > Ações do usuário).';
  if (/permission-denied/.test(c)) return 'Só um gestor pode criar, mudar ou tirar acessos.';
  if (/too-many-requests/.test(c)) return 'Muitas contas criadas em pouco tempo. Aguarde alguns minutos.';
  if (/network-request-failed|unavailable/.test(c)) return 'Sem conexão com a nuvem. Verifique a internet e tente de novo.';
  return 'Não consegui concluir agora. Tente de novo em instantes.';
}

if (!configurado) {
  status('Modo local (nuvem não configurada)');
} else {
  document.body.classList.add('nuvem');
  status('Conectando à nuvem…');

  let api = null;
  const pronto = iniciar().then(a => { api = a; return a; });
  pronto.catch(e => { console.error(e); status('Erro ao iniciar a nuvem', '#DC2626'); });
  const falhou = { ok: false, msg: 'Não consegui conectar à nuvem. Verifique a internet e recarregue a página.' };
  const chama = (nome, ...args) => pronto.then(a => a[nome](...args)).catch(e => { console.error(e); return falhou; });

  // o app (index.html) chama estes ganchos
  window.WDcloud = {
    nuvem: true,
    push() { if (api) api.push(); },
    login: (usuario, senha) => chama('login', usuario, senha),
    trocarSenha: (atual, nova) => chama('trocarSenha', atual, nova),
    definirSenha: nova => chama('definirSenha', nova),
    sair: () => chama('sair'),
    // só gestor (as regras do Firestore conferem)
    criarAcesso: (u, senha) => chama('criarAcesso', u, senha),
    redefinirSenha: (u, senha) => chama('redefinirSenha', u, senha),
    atualizarAcesso: (u, loginAntigo) => chama('atualizarAcesso', u, loginAntigo),
    removerAcesso: u => chama('removerAcesso', u)
  };
}

async function iniciar() {
  const [P, A, F] = await Promise.all([
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`)
  ]);
  const app = P.initializeApp(firebaseConfig);
  const auth = A.getAuth(app);
  const db = F.getFirestore(app);
  const refBase = F.doc(db, 'welldone', 'base');
  const refOper = F.doc(db, 'welldone', 'oper');
  const refFin = F.doc(db, 'welldone', 'fin');
  const refAntigo = F.doc(db, 'welldone', 'estado');
  const refAcesso = uid => F.doc(db, 'acessos', uid);
  const refLogin = s => F.doc(db, 'logins', s);

  let ultimaRev = 0, timer = null, pendente = false, ativo = false, emLogin = false, carregadoPara = '';
  let nivel = 'base'; // o que esta conta pode ler: 'fin' (gestor), 'oper' (assistente) ou 'base'
  const nivelDe = perfil => perfil === 'gestor' ? 'fin' : perfil === 'assistente' ? 'oper' : 'base';

  // ---- sincronização dos dados ----
  async function enviar() {
    timer = null;
    if (!ativo) return;
    try {
      status('Salvando…');
      const p = window.WDapp.separar(); // só traz as partes que esta conta pode gravar
      const rev = Date.now(), por = (auth.currentUser && auth.currentUser.email) || '';
      const b = F.writeBatch(db);
      b.set(refBase, { rev, por, json: JSON.stringify(p.base) });
      if (p.oper) b.set(refOper, { rev, por, json: JSON.stringify(p.oper) });
      if (p.fin) b.set(refFin, { rev, por, json: JSON.stringify(p.fin) });
      await b.commit();
      ultimaRev = rev; pendente = false;
      status('Salvo na nuvem ✓', '#16A06A');
    } catch (e) {
      console.error(e);
      status(cod(e) === 'invalid-argument' ? 'Dados grandes demais para a nuvem (limite de 1 MB)' : 'Erro ao salvar na nuvem', '#DC2626');
    }
  }
  const parte = async r => { const d = await F.getDoc(r); return d.exists() ? JSON.parse(d.data().json) : null; };
  async function puxar(forcar) {
    const snap = await F.getDoc(refBase);
    if (!snap.exists()) {
      // banco ainda no formato antigo, ou vazio: só o gestor inicia
      if (nivel !== 'fin') { const e = new Error('sem-base'); e.code = 'sem-base'; throw e; }
      const ant = await F.getDoc(refAntigo);
      if (ant.exists()) window.WDapp.aplicar(JSON.parse(ant.data().json), 'fin'); // converte o formato antigo
      else window.WDapp.nivel('fin');                                              // primeira vez: sobe o estado deste aparelho
      ativo = true; await enviar();
      return;
    }
    const d = snap.data();
    if (!forcar && (d.rev <= ultimaRev || pendente || window.WDapp.ocupado())) return;
    const [oper, fin] = await Promise.all([nivel !== 'base' ? parte(refOper) : null, nivel === 'fin' ? parte(refFin) : null]);
    const p = { base: JSON.parse(d.json) };
    if (oper) p.oper = oper;
    if (fin) p.fin = fin;
    const mudou = window.WDapp.aplicar(window.WDapp.juntar(p), nivel);
    ultimaRev = d.rev;
    status('Sincronizado ✓', '#16A06A');
    if (mudou) { ativo = true; pendente = true; clearTimeout(timer); timer = setTimeout(enviar, 300); } // incorporou filas de outros perfis
  }
  async function carregar() {
    status('Carregando da nuvem…');
    await puxar(true);
    ativo = true;
    carregadoPara = (auth.currentUser && auth.currentUser.email) || '';
    escutar();
  }
  // alguém salvou em outro aparelho: busca na hora (com janela aberta ou mudança local pendente, fica para depois)
  let parar = null, reTentar = null;
  function pararEscuta() { clearTimeout(reTentar); if (parar) { try { parar(); } catch (e) {} parar = null; } }
  function escutar() {
    pararEscuta();
    parar = F.onSnapshot(refBase, snap => {
      if (!ativo || !snap.exists()) return;
      const d = snap.data();
      if (!d || d.rev <= ultimaRev) return;
      const tenta = () => {
        clearTimeout(reTentar);
        if (!ativo) return;
        if (pendente || window.WDapp.ocupado()) { reTentar = setTimeout(tenta, 4000); return; }
        puxar(false).catch(console.error);
      };
      tenta();
    }, e => console.error(e));
  }

  // ---- contas ----
  // conta que vale para um usuário; sem registro em /logins vale usuario@dominio
  async function emailDoUsuario(s) {
    try { const d = await F.getDoc(refLogin(s)); if (d.exists() && d.data().email) return d.data().email; } catch (e) {}
    return emailPadrao(s);
  }
  // o documento em /acessos da conta logada (null = conta não liberada)
  async function acessoAtual() {
    const u = auth.currentUser; if (!u) return null;
    try { const d = await F.getDoc(refAcesso(u.uid)); return d.exists() ? d.data() : null; }
    catch (e) { if (cod(e) === 'permission-denied') return null; throw e; }
  }
  async function sairSilencioso() { ativo = false; carregadoPara = ''; pararEscuta(); try { await A.signOut(auth); } catch (e) {} }
  // cria uma conta nova sem derrubar a sessão do gestor (usa um app secundário, só na memória)
  async function criarConta(s, senha) {
    const sec = P.initializeApp(firebaseConfig, 'criador-' + Date.now());
    try {
      const a2 = A.initializeAuth(sec, { persistence: A.inMemoryPersistence });
      let email = emailPadrao(s), cred = null;
      for (let i = 0; i < 4 && !cred; i++) {
        try { cred = await A.createUserWithEmailAndPassword(a2, email, senha); }
        catch (e) {
          if (cod(e) !== 'auth/email-already-in-use') throw e;
          email = s + '.' + Math.random().toString(36).slice(2, 6) + '@' + DOM; // conta antiga com esse nome: usa outra por baixo
        }
      }
      if (!cred) throw new Error('Não consegui um endereço livre para a conta.');
      const uid = cred.user.uid;
      try { await A.signOut(a2); } catch (e) {}
      return { uid, email };
    } finally {
      try { await P.deleteApp(sec); } catch (e) {}
    }
  }
  // contas liberadas de um usuário do app
  async function uidsDe(u, s) {
    const ids = new Set();
    if (u && u.nuvem && u.nuvem.uid) ids.add(u.nuvem.uid);
    const q = await F.getDocs(F.query(F.collection(db, 'acessos'), F.where('login', '==', s)));
    q.forEach(d => ids.add(d.id));
    return [...ids];
  }
  function dadosAcesso(u, s) {
    return { login: s, usuarioId: u.id || '', nome: u.nome || '', perfil: u.perfil || '' };
  }

  const api = {
    push() { if (!ativo) return; pendente = true; clearTimeout(timer); timer = setTimeout(enviar, 1200); },

    // entra com usuário e senha; devolve o id do usuário do app (tela Acesso) dono daquela conta
    async login(usuario, senha) {
      emLogin = true;
      try {
        const txt = String(usuario || '').trim(), s = slug(txt);
        const email = txt.indexOf('@') > 0 ? txt.toLowerCase() : await emailDoUsuario(s);
        const cred = await A.signInWithEmailAndPassword(auth, email, senha);
        const ac = await acessoAtual();
        if (!ac) { await sairSilencioso(); return { ok: false, msg: 'Esse acesso não está liberado. Fale com o gestor.' }; }
        nivel = nivelDe(ac.perfil);
        try { await carregar(); }
        catch (e) {
          if (cod(e) !== 'sem-base') throw e;
          await sairSilencioso();
          return { ok: false, msg: 'O sistema ainda não foi iniciado na nuvem. O gestor precisa entrar primeiro.' };
        }
        const id = window.WDapp.achar(ac.login || s);
        if (!id) { await sairSilencioso(); return { ok: false, msg: 'A senha está certa, mas o usuário "' + (ac.login || s) + '" não existe mais no app. Fale com o gestor.' }; }
        return { ok: true, id, uid: cred.user.uid, email };
      } catch (e) {
        console.error(e);
        return { ok: false, msg: erroEntrar(e) };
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
        if (/wrong-password|invalid-credential/.test(cod(e))) return { ok: false, msg: 'A senha atual está incorreta.' };
        if (/weak-password/.test(cod(e))) return { ok: false, msg: 'A nova senha é fraca demais. Use pelo menos 6 caracteres.' };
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
        if (/requires-recent-login/.test(cod(e))) return { ok: false, msg: 'Por segurança, saia e entre de novo antes de definir a senha.' };
        if (/weak-password/.test(cod(e))) return { ok: false, msg: 'A senha é fraca demais. Use pelo menos 6 caracteres.' };
        return { ok: false, msg: 'Não consegui salvar a senha agora. Tente de novo.' };
      }
    },

    async sair() {
      clearTimeout(timer);
      try { if (pendente && ativo) await enviar(); } catch (e) {}
      await sairSilencioso();
      return { ok: true };
    },

    // GESTOR: cria a conta de um usuário novo
    async criarAcesso(u, senha) {
      try {
        const s = slug(u.login);
        const c = await criarConta(s, senha);
        const b = F.writeBatch(db);
        b.set(refAcesso(c.uid), dadosAcesso(u, s));
        b.set(refLogin(s), { email: c.email });
        await b.commit();
        return { ok: true, uid: c.uid, email: c.email };
      } catch (e) { console.error(e); return { ok: false, msg: erroConta(e) }; }
    },

    // GESTOR: senha nova para alguém (ou primeiro acesso de quem já está na lista).
    // Sem servidor não dá para mudar a senha de outra pessoa, então nasce uma conta nova e a antiga perde o acesso.
    async redefinirSenha(u, senha) {
      try {
        const s = slug(u.login);
        const antigos = await uidsDe(u, s);
        const c = await criarConta(s, senha);
        const eu = auth.currentUser.uid;
        const b = F.writeBatch(db);
        antigos.forEach(x => { if (x !== c.uid && x !== eu) b.delete(refAcesso(x)); });
        b.set(refAcesso(c.uid), dadosAcesso(u, s));
        b.set(refLogin(s), { email: c.email });
        await b.commit();
        return { ok: true, uid: c.uid, email: c.email };
      } catch (e) { console.error(e); return { ok: false, msg: erroConta(e) }; }
    },

    // GESTOR: nome, perfil ou usuário mudou na tela Acesso
    async atualizarAcesso(u, loginAntigo) {
      try {
        const sNovo = slug(u.login), sAnt = slug(loginAntigo || u.login);
        const ids = await uidsDe(u, sAnt);
        if (!ids.length) return { ok: true };
        const b = F.writeBatch(db);
        ids.forEach(x => b.set(refAcesso(x), dadosAcesso(u, sNovo), { merge: true }));
        if (sNovo !== sAnt) {
          const email = (u.nuvem && u.nuvem.email) || await emailDoUsuario(sAnt);
          b.set(refLogin(sNovo), { email });
          b.delete(refLogin(sAnt));
        }
        await b.commit();
        return { ok: true };
      } catch (e) { console.error(e); return { ok: false, msg: erroConta(e) }; }
    },

    // GESTOR: tira o acesso de alguém
    async removerAcesso(u) {
      try {
        const s = slug(u.login);
        const ids = await uidsDe(u, s);
        const eu = auth.currentUser.uid;
        const b = F.writeBatch(db);
        ids.forEach(x => { if (x !== eu) b.delete(refAcesso(x)); });
        b.delete(refLogin(s));
        await b.commit();
        return { ok: true };
      } catch (e) { console.error(e); return { ok: false, msg: erroConta(e) }; }
    }
  };

  document.addEventListener('visibilitychange', () => { if (ativo && document.visibilityState === 'visible') puxar(false).catch(console.error); });
  window.addEventListener('beforeunload', () => { if (pendente && ativo) { try { enviar(); } catch (e) {} } });

  A.onAuthStateChanged(auth, async u => {
    if (!u) {
      ativo = false; carregadoPara = ''; pararEscuta();
      status('Entre para sincronizar');
      if (!emLogin) window.WDapp.sairLocal(); // sem sessão na nuvem, o app volta para a tela de entrada
      return;
    }
    if (emLogin || carregadoPara === u.email) return; // o login() já carregou os dados desta conta
    try {
      const ac = await acessoAtual();
      if (!ac) { await sairSilencioso(); return; } // conta que perdeu o acesso
      nivel = nivelDe(ac.perfil);
      await carregar();
      // aba nova ou página recarregada com a sessão ainda válida: entra direto
      if (!window.WDapp.logado()) {
        const id = window.WDapp.achar(ac.login || '');
        if (id) window.WDapp.entrar(id);
      }
    } catch (e) {
      console.error(e);
      if (cod(e) === 'sem-base') { await sairSilencioso(); return; }
      status('Sem conexão com a nuvem', '#DC2626');
    }
  });

  return api;
}
