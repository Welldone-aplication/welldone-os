// Camada de nuvem do Welldone OS: login (Firebase Auth) + estado salvo no Firestore.
// Sem configuração em firebase-config.js, o app roda em modo local (localStorage), como antes.
import { firebaseConfig } from './firebase-config.js';

const V = '10.14.1';
const configurado = firebaseConfig && firebaseConfig.apiKey && !/^COLE/.test(firebaseConfig.apiKey);
const DOC = ['welldone', 'estado'];

const pill = document.createElement('button');
pill.type = 'button';
pill.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:9999;font:600 12px/1 system-ui,sans-serif;padding:8px 12px;border-radius:999px;border:1px solid rgba(128,128,128,.35);background:rgba(20,24,34,.88);color:#fff;cursor:default;backdrop-filter:blur(6px)';
document.body.appendChild(pill);
function status(t, cor) { pill.textContent = t; pill.style.borderColor = cor || 'rgba(128,128,128,.35)'; }

if (!configurado) {
  status('Modo local (nuvem não configurada)');
} else {
  iniciar().catch(e => { console.error(e); status('Erro ao iniciar a nuvem', '#DC2626'); });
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

  let ultimaRev = 0, timer = null, pendente = false, ativo = false;

  // ---- tela de login da nuvem ----
  const ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;background:#0A1120;font-family:system-ui,sans-serif';
  ov.innerHTML = '<form style="width:min(360px,90vw);display:grid;gap:12px;background:#111B2D;color:#E8EEF7;padding:28px;border-radius:18px;border:1px solid #212F47"><h1 style="margin:0;font-size:22px">Welldone OS</h1><p style="margin:0;color:#97A5BA;font-size:14px">Entre com o e-mail da conta da empresa.</p><input name="e" type="email" placeholder="E-mail" autocomplete="username" required style="padding:12px;border-radius:10px;border:1px solid #2b3b58;background:#0A1120;color:#fff;font-size:16px"><input name="s" type="password" placeholder="Senha" autocomplete="current-password" required style="padding:12px;border-radius:10px;border:1px solid #2b3b58;background:#0A1120;color:#fff;font-size:16px"><button style="padding:12px;border-radius:10px;border:0;background:linear-gradient(90deg,#3558F0,#B026D3);color:#fff;font-weight:700;font-size:16px;cursor:pointer">Entrar</button><p class="er" style="margin:0;color:#F87171;font-size:14px;min-height:18px"></p></form>';
  document.body.appendChild(ov);
  ov.querySelector('form').addEventListener('submit', async ev => {
    ev.preventDefault();
    const f = ev.target, er = ov.querySelector('.er');
    er.textContent = '';
    try { await A.signInWithEmailAndPassword(auth, f.e.value.trim(), f.s.value); }
    catch (e) { er.textContent = 'E-mail ou senha incorretos.'; }
  });
  status('Entre para sincronizar');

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
      status(e && e.code === 'invalid-argument' ? 'Estado grande demais para o Firestore (1 MB)' : 'Erro ao salvar na nuvem', '#DC2626');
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

  window.WDcloud = {
    push() { if (!ativo) return; pendente = true; clearTimeout(timer); timer = setTimeout(enviar, 1200); }
  };

  document.addEventListener('visibilitychange', () => { if (ativo && document.visibilityState === 'visible') puxar(false).catch(console.error); });
  window.addEventListener('beforeunload', () => { if (pendente && ativo) { try { enviar(); } catch (e) {} } });
  pill.title = 'Clique para sair da conta da nuvem';
  pill.style.cursor = 'pointer';
  pill.addEventListener('click', () => { if (ativo && confirm('Sair da conta da nuvem neste aparelho?')) A.signOut(auth); });

  A.onAuthStateChanged(auth, async u => {
    if (!u) { ativo = false; ov.style.display = 'flex'; status('Entre para sincronizar'); return; }
    ov.style.display = 'none';
    status('Carregando da nuvem…');
    try { await puxar(true); ativo = true; }
    catch (e) { console.error(e); status('Sem permissão ou sem conexão com a nuvem', '#DC2626'); ov.style.display = 'none'; }
  });
}
