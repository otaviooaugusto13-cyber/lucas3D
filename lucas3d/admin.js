// Studio 3D — Painel ADM
// Login: acesso provisório de instalação (veja README) ou e-mail/senha do Firebase Auth. Acesso real é decidido pelas REGRAS (coleção admins).
import {
  db, storage, auth, firebaseConfig, configurado, BOOT_EMAIL, BOOT_PASS, WHATSAPP,
  brl, esc, ytId, ATIVOS, PROD, PAG, TIPOS, CATS, TABELA_BASE, dataBR, dataHoraBR, horaBR, safeName, foneWa,
  alturaCm, diasExtrasDe, cupomKey, rotuloCupom
} from "./firebase.js";
import { initializeApp, deleteApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged, sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection, doc, getDoc, getDocs, addDoc, setDoc, updateDoc, deleteDoc, writeBatch, runTransaction, onSnapshot, query, orderBy,
  serverTimestamp, increment, deleteField, Timestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { ref, getDownloadURL, deleteObject } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";
import { fotoParaDataUrl, subirFotoPublica, msgFoto, ehErroDeFoto, ACCEPT_FOTO } from "./upload.js";

window.l3dOk = true; // avisa o admin.html que o código carregou

const $ = id => document.getElementById(id);
const TOAST = $("toast");
const ETAPAS_FOTO = ["Na Fila", "Imprimindo", "Lixando", "Pintando", "Pronto"];
const S = {
  me: null, pedidos: [], chats: [], opcoes: [], opcoesOk: false, estoque: {}, comps: [], catalogo: [], port: [], cupons: [], avals: [], admins: [], cfg: {},
  view: "lista", tab: "fila", chatSel: null, detId: null, busca: ""
};
let unsubs = [], unsubMsgs = null, unsubProg = null;
const isMaster = () => S.me?.nivel === "master";

function toast(m) {
  TOAST.textContent = m; TOAST.classList.add("on");
  // dialogs modais ficam acima de tudo: o aviso vai para dentro do que estiver aberto
  ([...document.querySelectorAll("dialog[open]")].pop() || document.body).appendChild(TOAST);
  clearTimeout(toast.t); toast.t = setTimeout(() => TOAST.classList.remove("on"), 3800);
}
document.querySelectorAll("dialog").forEach(d => d.addEventListener("close", () => document.body.appendChild(TOAST)));

function msgErro(e) {
  const c = e?.code || "";
  if (ehErroDeFoto(e)) return msgFoto(e);
  if (/invalid-credential|wrong-password|user-not-found|invalid-login/.test(c)) return "Usuário ou senha inválidos.";
  if (c === "auth/email-already-in-use") return "Este e-mail já tem cadastro no Firebase Authentication.";
  if (c === "auth/weak-password") return "Senha fraca: use ao menos 6 caracteres.";
  if (c === "auth/operation-not-allowed") return "Ative o provedor E-mail/Senha no Firebase Authentication.";
  if (c === "auth/too-many-requests") return "Muitas tentativas. Aguarde um instante.";
  if (c === "permission-denied") return "Sem permissão (publique o firestore.rules novo e confira seu nível de acesso).";
  if (c === "storage/unauthorized") return "Envio bloqueado: publique o storage.rules novo (e confira o formato/tamanho do arquivo).";
  return e?.message || "Erro inesperado.";
}

/* ================================================================== LOGIN */
const consoleURL = caminho => `https://console.firebase.google.com/project/${encodeURIComponent(firebaseConfig.projectId || "_")}/${caminho}`;
const AJUDA_REGRAS = () => ({
  titulo: "O banco recusou o acesso (regras do Firestore)",
  passos: ["Abra Firestore Database → aba Regras.", "Apague tudo, cole o conteúdo do arquivo firestore.rules deste projeto e clique em Publicar.", "Faça o mesmo em Storage → Regras com o storage.rules.", "Aguarde cerca de 1 minuto e tente entrar de novo."],
  link: ["Abrir as regras do Firestore", consoleURL("firestore/rules")]
});
function explicarErro(e) {
  const c = e?.code || "";
  const prov = ["Abrir métodos de login", consoleURL("authentication/providers")];
  if (c === "sem-config") return { titulo: "Firebase não configurado", passos: ["O firebaseConfig em firebase.js está vazio ou incompleto (faltam apiKey / projectId).", "No console do Firebase: Configurações do projeto → Seus apps → App Web → copie o firebaseConfig.", "Cole em firebase.js, salve e recarregue esta página."], link: ["Abrir o console do Firebase", "https://console.firebase.google.com/"] };
  if (c === "auth/operation-not-allowed") return { titulo: "O login por E-mail/Senha está desativado", passos: ["Abra Authentication → Método de login (Sign-in method).", "Clique em E-mail/senha, ative a primeira chave e salve.", "Volte aqui e entre com admin / admin."], link: prov };
  if (c === "auth/configuration-not-found") return { titulo: "O Firebase Authentication ainda não foi iniciado", passos: ["Abra Authentication no console e clique em Vamos começar.", "Em Método de login, ative E-mail/senha."], link: prov };
  if (c === "auth/admin-restricted-operation") return { titulo: "A criação de contas está bloqueada", passos: ["Authentication → Configurações → Ações do usuário.", "Marque Permitir criação (inscrição) e salve. O acesso continua protegido pelas regras."], link: ["Abrir configurações", consoleURL("authentication/settings")] };
  if (c === "auth/unauthorized-domain") return { titulo: "Este domínio não está autorizado", passos: [`Authentication → Configurações → Domínios autorizados → adicione ${location.hostname}.`], link: ["Abrir configurações", consoleURL("authentication/settings")] };
  if (/api-key|invalid-api-key/.test(c)) return { titulo: "A chave do firebaseConfig é inválida", passos: ["Copie novamente o firebaseConfig no console (Configurações do projeto) e cole em firebase.js.", "Se a chave tiver restrição de site no Google Cloud, libere este domínio."] };
  if (c === "auth/network-request-failed") return { titulo: "Sem conexão com o Firebase", passos: ["Verifique a internet, VPN ou bloqueador de anúncios e tente de novo."] };
  if (c === "permission-denied") return AJUDA_REGRAS();
  if (c === "timeout" || c === "unavailable" || c === "not-found" || c === "failed-precondition") return { titulo: "O Firestore não respondeu", passos: ["Confira se o banco foi criado: Firestore Database → Criar banco de dados (modo produção).", "Publique o firestore.rules.", "Verifique a internet e tente de novo."], link: ["Abrir o Firestore", consoleURL("firestore")] };
  if (c === "boot-desativado") return { titulo: "O acesso provisório já foi desativado", passos: ["Entre com o e-mail e a senha do Admin Master cadastrado."] };
  if (c === "boot-ocupado") return { titulo: "A conta provisória existe com outra senha", passos: [`Em Authentication → Users, exclua ${BOOT_EMAIL} e tente o acesso provisório de novo, ou entre com o seu e-mail.`], link: ["Abrir usuários", consoleURL("authentication/users")] };
  if (c === "sem-acesso") return { titulo: "Este usuário não tem acesso ao painel", passos: ["O cadastro não está na equipe ou foi desativado. Peça a um Admin Master para liberar na aba Equipe."] };
  return { titulo: msgErro(e), passos: [] };
}
function mostrarErro(e) {
  const x = explicarErro(e), box = $("loginErr");
  box.className = "err caixa";
  box.innerHTML = `<b>⚠️ ${esc(x.titulo)}</b>${x.passos.length ? `<ol>${x.passos.map(p => `<li>${esc(p)}</li>`).join("")}</ol>` : ""}
    ${x.link ? `<a href="${esc(x.link[1])}" target="_blank" rel="noopener">${esc(x.link[0])} ↗</a>` : ""}
    ${e?.code && e.code !== "x" ? `<small>Código: ${esc(e.code)}</small>` : ""}`;
  box.scrollIntoView({ block: "nearest" });
}
const limpaErro = () => { $("loginErr").className = "err"; $("loginErr").textContent = ""; };
const falha = (code, message = code) => Object.assign(new Error(message), { code });
const comPrazo = (promessa, ms = 15000) => {
  let t;
  return Promise.race([promessa, new Promise((_, r) => t = setTimeout(() => r(falha("timeout")), ms))]).finally(() => clearTimeout(t));
};
const ocupado = v => { $("lbtn").disabled = v; $("lbtn").textContent = v ? "Entrando…" : "Entrar"; };

if (!configurado) mostrarErro(falha("sem-config"));

$("loginForm").onsubmit = async e => {
  e.preventDefault(); limpaErro();
  if (!configurado) return mostrarErro(falha("sem-config"));
  const u = $("lu").value.trim(), p = $("lp").value;
  ocupado(true);
  try {
    if (u.includes("@")) await comPrazo(signInWithEmailAndPassword(auth, u, p));
    else if (u.toLowerCase() === "admin" && p === "admin") await comPrazo(entrarProvisorio());
    else throw falha("x", u.toLowerCase() === "admin" ? "Senha incorreta para o usuário admin." : "Para outros administradores, entre com o e-mail cadastrado.");
    // a partir daqui quem conclui é o onAuthStateChanged
  } catch (err) { console.error(err); mostrarErro(err); ocupado(false); }
};
// "admin/admin" → conta técnica do Firebase Auth (criada automaticamente no 1º uso)
async function entrarProvisorio() {
  try { await signInWithEmailAndPassword(auth, BOOT_EMAIL, BOOT_PASS); }
  catch (e) {
    if (!/user-not-found|invalid-credential|invalid-login/.test(e.code)) throw e;
    try { await createUserWithEmailAndPassword(auth, BOOT_EMAIL, BOOT_PASS); }
    catch (e2) { throw e2.code === "auth/email-already-in-use" ? falha("boot-ocupado") : e2; }
  }
}
$("sair").onclick = () => signOut(auth);

async function carregarPerfil(u) {
  const r = doc(db, "admins", u.uid);
  let s = await comPrazo(getDoc(r));
  if (!s.exists() && u.email === BOOT_EMAIL) {
    try {
      await comPrazo(setDoc(r, { nome: "Admin provisório", email: u.email, nivel: "master", ativo: true, bootstrap: true, criadoEm: serverTimestamp() }));
    } catch (e) {
      if (e.code === "permission-denied") {
        const seg = await getDoc(doc(db, "config", "seguranca")).catch(() => null);
        if (seg?.data()?.bootstrapDesativado) throw falha("boot-desativado");
      }
      throw e;
    }
    s = await comPrazo(getDoc(r));
  }
  if (!s.exists() || s.data().ativo !== true) throw falha(u.email === BOOT_EMAIL ? "boot-desativado" : "sem-acesso");
  return { uid: u.uid, ...s.data() };
}
if (configurado) onAuthStateChanged(auth, async u => {
  parar();
  if (!u) { $("login").hidden = false; $("painel").hidden = true; S.me = null; ocupado(false); return; }
  ocupado(true);
  try {
    S.me = await carregarPerfil(u);
    limpaErro(); $("lp").value = "";
    iniciar();
  } catch (err) {
    console.error(err); mostrarErro(err);
    await signOut(auth);
  }
  ocupado(false);
});

function parar() {
  unsubs.forEach(f => f()); unsubs = []; if (unsubMsgs) unsubMsgs(); unsubMsgs = null; if (unsubProg) unsubProg(); unsubProg = null;
  S.chatSel = null; S.detId = null; S.opcoesOk = false;
  document.querySelectorAll("dialog[open]").forEach(d => d.close()); fecharFicha();
  document.title = "Painel ADM · Studio 3D";
}
function sub(q, fn) {
  unsubs.push(onSnapshot(q, fn, e => {
    console.error(e);
    if (e.code !== "permission-denied") return toast(msgErro(e));
    $("regrasAviso").hidden = false;
    $("regrasAviso").innerHTML = `<span>⛔ Parte do painel foi bloqueada pelo banco. Publique os arquivos <b>firestore.rules</b> e <b>storage.rules</b> desta versão.</span><a class="ghost" target="_blank" rel="noopener" href="${esc(consoleURL("firestore/rules"))}">Abrir regras ↗</a>`;
  }));
}
// escuta uma coleção e informa o que chegou de NOVO depois do primeiro carregamento
function subLista(q, fn) {
  let primeira = true;
  sub(q, s => {
    const novos = primeira ? [] : s.docChanges().filter(c => c.type === "added" && !c.doc.metadata.hasPendingWrites).map(c => ({ id: c.doc.id, ...c.doc.data() }));
    primeira = false;
    fn(s.docs.map(d => ({ id: d.id, ...d.data() })), novos);
  });
}

function iniciar() {
  $("login").hidden = true; $("painel").hidden = false; $("regrasAviso").hidden = true;
  $("quem").innerHTML = `<b>${esc(S.me.nome)}</b> · ${S.me.nivel === "master" ? "Admin Master" : "Produção"}`;
  renderBoot();
  document.querySelectorAll("[data-master]").forEach(b => b.hidden = !isMaster());
  $("fst").innerHTML = [["todos", "Todos"], ["ativos", "Em andamento"], ...PROD.map(p => [p, p])].map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join("");
  pintarSom();
  trocarAba("fila");

  subLista(query(collection(db, "pedidos"), orderBy("criadoEm", "asc")), (lista, novos) => {
    S.pedidos = lista; renderFila(); renderKpis(); renderChatList(); refreshDet(); contadores();
    if (novos.length) alertar(novos.length === 1 ? `🆕 Novo pedido ${novos[0].ticket} de ${novos[0].nome}` : `🆕 ${novos.length} novos pedidos`);
  });
  let naoLidas = null;
  sub(query(collection(db, "chats"), orderBy("ultimaEm", "desc")), s => {
    S.chats = s.docs.map(d => ({ id: d.id, ...d.data() }));
    const chegou = naoLidas && S.chats.find(c => (c.naoLidasAdmin || 0) > (naoLidas.get(c.id) || 0) && !(S.tab === "chat" && S.chatSel === c.id && !document.hidden));
    naoLidas = new Map(S.chats.map(c => [c.id, c.naoLidasAdmin || 0]));
    renderChatList(); autoLer(); contadores();
    if (chegou) alertar(`💬 Nova mensagem de ${chegou.nome}`);
  });
  subLista(collection(db, "comprovantes"), (lista, novos) => {
    S.comps = lista.sort((a, b) => (a.criadoEm?.toMillis?.() ?? 0) - (b.criadoEm?.toMillis?.() ?? 0));
    renderFila(); refreshDet(); contadores();
    if (novos.length) alertar(`🧾 Comprovante recebido no ticket ${novos[0].ticket}`);
  });
  sub(collection(db, "opcoes"), s => { S.opcoes = s.docs.map(d => ({ id: d.id, ...d.data() })); S.opcoesOk = true; renderInit(); renderPrecos(); renderEstoqueAviso(); });
  sub(collection(db, "estoque"), s => { S.estoque = Object.fromEntries(s.docs.map(d => [d.id, d.data()])); renderPrecos(); renderEstoqueAviso(); refreshDet(); });
  sub(collection(db, "catalogo"), s => { S.catalogo = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.nome).localeCompare(b.nome)); renderCatalogo(); });
  if (isMaster()) {
    sub(doc(db, "config", "geral"), s => { S.cfg = s.data() || {}; renderPrecos(); });
    sub(collection(db, "cupons"), s => { S.cupons = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.id).localeCompare(b.id)); renderCupons(); });
    sub(collection(db, "avaliacoes"), s => { S.avals = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.criadoEm?.toMillis?.() ?? 0) - (a.criadoEm?.toMillis?.() ?? 0)); renderAvals(); });
    sub(query(collection(db, "portfolio"), orderBy("criadoEm", "desc")), s => { S.port = s.docs.map(d => ({ id: d.id, ...d.data() })); renderPort(); });
    sub(collection(db, "admins"), s => { S.admins = s.docs.map(d => ({ id: d.id, ...d.data() })); renderEquipe(); renderBoot(); });
  }
}

/* ================================================================== ALERTAS AO VIVO */
const lerSom = () => { try { return localStorage.getItem("l3d_som") === "1"; } catch { return false; } };
let somLigado = lerSom(), audio = null;
function tocar() {
  if (!somLigado) return;
  try {
    audio ||= new AudioContext(); audio.resume();
    [[660, 0], [880, .13]].forEach(([freq, quando]) => {
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + quando;
      o.frequency.value = freq; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.07, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .22);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .24);
    });
  } catch (e) { console.warn(e); }
}
// o navegador só libera áudio após um clique
addEventListener("pointerdown", () => { if (somLigado) { try { audio ||= new AudioContext(); audio.resume(); } catch { /* sem áudio */ } } }, { once: true });
function pintarSom() { $("somBtn").textContent = somLigado ? "🔔 Som ligado" : "🔕 Som desligado"; $("somBtn").setAttribute("aria-pressed", somLigado); }
function alertar(m) { toast(m); tocar(); $("painel").classList.remove("pisca"); void $("painel").offsetWidth; $("painel").classList.add("pisca"); }
const ehNovo = p => p.producao === "Na Fila" && !p.vistoEm;
const compsDe = p => S.comps.filter(c => c.ticket === p.ticket);
function contadores() {
  const pedidos = S.pedidos.filter(ehNovo).length, comps = S.comps.filter(c => !c.vistoEm).length;
  const chat = S.chats.reduce((s, c) => s + (Number(c.naoLidasAdmin) || 0), 0);
  const selo = (id, n) => { $(id).hidden = !n; $(id).textContent = n; };
  selo("badgeFila", pedidos + comps); selo("badgeChat", chat);
  $("vistosBtn").hidden = !(pedidos + comps);
  const total = pedidos + comps + chat;
  if (!document.body.classList.contains("imprimindo")) document.title = `${total ? `(${total}) ` : ""}Painel ADM · Studio 3D`;
}
async function marcarVisto(pedidos, comps) {
  const itens = [...pedidos.filter(p => !p.vistoEm).map(p => doc(db, "pedidos", p.id)), ...comps.filter(c => !c.vistoEm).map(c => doc(db, "comprovantes", c.id))];
  try {
    for (let i = 0; i < itens.length; i += 400) { const b = writeBatch(db); itens.slice(i, i + 400).forEach(r => b.update(r, { vistoEm: serverTimestamp() })); await b.commit(); }
  } catch (e) { toast(msgErro(e)); }
}

/* ================================================================== ABAS / EVENTOS */
function trocarAba(t) {
  S.tab = t;
  document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === t));
  document.querySelectorAll(".tab").forEach(s => s.hidden = s.id !== "t-" + t);
  if (t === "chat") autoLer();
}
$("tabs").onclick = e => { const b = e.target.closest("[data-tab]"); if (b && !b.hidden) trocarAba(b.dataset.tab); };

const achaPed = id => S.pedidos.find(x => x.id === id);
const achaOp = id => S.opcoes.find(x => x.id === id);
const ACTS = {
  fechaDlg: (d, el) => el.closest("dialog").close(),
  view: d => { S.view = d.v; document.querySelectorAll("[data-act=view]").forEach(b => b.classList.toggle("on", b.dataset.v === d.v)); renderFila(); },
  som: () => { somLigado = !somLigado; try { localStorage.setItem("l3d_som", somLigado ? "1" : "0"); } catch { /* modo privado */ } pintarSom(); tocar(); },
  det: d => abrirDetalhe(d.id),
  progresso: d => { abrirDetalhe(d.id); $("secDiario")?.scrollIntoView({ block: "start" }); },
  visto: d => { const p = achaPed(d.id); return p && marcarVisto([p], compsDe(p)); },
  todosVistos: () => marcarVisto(S.pedidos.filter(ehNovo), S.comps),
  mov: async d => {
    const p = achaPed(d.id); if (!p) return;
    const i = PROD.indexOf(p.producao) + Number(d.d); if (i < 0 || i >= PROD.length) return;
    await salvarPedido(p, { producao: PROD[i] });
  },
  verImg: async d => { const u = await urlDe(d.path); if (!u) return toast("Não consegui abrir a foto."); verImagem(u); },
  verUrl: d => verImagem(d.url),
  chatPed: d => {
    const p = achaPed(d.id), c = p && chatDoPedido(p);
    if (!c) return toast("O cliente ainda não abriu o chat — use o WhatsApp.");
    if ($("dlg").open) $("dlg").close(); trocarAba("chat"); abrirConversa(c.id);
  },
  verPed: d => { trocarAba("fila"); $("busca").value = d.tk; S.busca = d.tk; renderFila(); },
  delPed: async d => {
    const p = achaPed(d.id); if (!p || !confirm(`Excluir o pedido ${p.ticket} de ${p.nome}? Fotos, comprovantes e diário também serão apagados. Isso não pode ser desfeito.`)) return;
    const k = chaveTk(p);
    try {
      const prog = await getDocs(collection(db, "tickets_publicos", k, "progresso"));
      const comps = compsDe(p);
      const b = writeBatch(db);
      prog.docs.forEach(x => b.delete(x.ref)); comps.forEach(c => b.delete(doc(db, "comprovantes", c.id)));
      b.delete(doc(db, "pedidos", p.id)); b.delete(doc(db, "tickets_publicos", k));
      await b.commit();
      [...(p.referencias || []), ...comps.map(c => c.path), ...prog.docs.map(x => x.data().path)].forEach(apagarArquivo);
      if ($("dlg").open) $("dlg").close(); toast("Pedido excluído.");
    } catch (e) { toast(msgErro(e)); }
  },
  selChat: d => abrirConversa(d.id),
  desativaBoot: async () => {
    const outros = S.admins.filter(a => a.nivel === "master" && a.ativo && !a.bootstrap);
    if (!outros.length) return alert("Antes, cadastre pelo menos um Admin Master com seu e-mail na aba Equipe.");
    if (!confirm("Desativar o acesso provisório para sempre? Você será desconectado.")) return;
    try {
      await setDoc(doc(db, "config", "seguranca"), { bootstrapDesativado: true });
      await updateDoc(doc(db, "admins", S.me.uid), { ativo: false });
      await signOut(auth);
    } catch (e) { toast(msgErro(e)); }
  },
  // ficha de bancada
  ficha: d => { const p = achaPed(d.id); if (p) abrirFicha(p); },
  fichaFecha: () => fecharFicha(),
  fichaPrint: () => window.print(),
  // preços e estoque
  seed: () => iniciarTabela(),
  opEdit: d => {
    const o = achaOp(d.id); if (!o) return;
    const e = S.estoque[o.id] || {};
    const campos = [{ k: "nome", label: "Nome", value: o.nome }, { k: "desc", label: "Descrição curta", value: o.desc || "" }, { k: "valor", label: "Acréscimo (R$)", type: "number", step: "0.01", value: o.valor || 0 },
      { k: "diasExtras", label: "Dias extras no prazo", type: "number", step: "1", value: o.diasExtras || 0 }];
    if (o.tipo === "tamanho") campos.push({ k: "alturaCm", label: "Altura real em cm (usada na régua)", type: "number", step: "0.1", value: alturaCm(o) || "" });
    if (o.tipo === "filamento") campos.push({ k: "gramas", label: "Estoque atual (g) — vazio = sem controle", type: "number", step: "1", value: e.gramas ?? "" },
      { k: "consumoG", label: "Consumo médio por peça (g)", type: "number", step: "1", value: e.consumoG ?? "" },
      { k: "alertaG", label: "Avisar quando chegar em (g) — vazio = automático", type: "number", step: "1", value: e.alertaG ?? "" },
      { k: "pausarZerado", label: "Pausar a cor no site quando zerar", type: "check", value: e.pausarZerado ?? true });
    formDlg("Editar opção", campos, async v => {
      const b = writeBatch(db), x = { nome: v.nome.trim(), desc: v.desc.trim(), valor: Number(v.valor) || 0, diasExtras: diasExtrasDe(v), exemplo: false };
      if (!x.nome) throw new Error("Informe o nome.");
      if (o.tipo === "tamanho") x.alturaCm = Number(v.alturaCm) > 0 ? Number(v.alturaCm) : deleteField();
      if (o.tipo === "filamento") x.semEstoque = gravarEstoque(b, o.id, v, !!S.estoque[o.id]);
      b.update(doc(db, "opcoes", o.id), x);
      await b.commit();
    });
  },
  estAjuste: d => {
    const o = achaOp(d.id), e = o && S.estoque[o.id]; if (!e) return;
    formDlg(`Estoque · ${o.nome}`, [{ k: "gramas", label: "Quanto há agora (g)? Some o rolo novo, se repôs.", type: "number", step: "1", value: e.gramas }], async v => {
      const g = Number(v.gramas); if (v.gramas === "" || !(g >= 0)) throw new Error("Informe o peso em gramas.");
      const b = writeBatch(db);
      b.update(doc(db, "estoque", o.id), { gramas: g, atualizadoEm: serverTimestamp() });
      b.update(doc(db, "opcoes", o.id), { semEstoque: !!(e.pausarZerado && g <= 0) });
      await b.commit(); toast("Estoque atualizado ✓");
    });
  },
  estBaixa: async d => { const p = achaPed(d.id); if (p) toast(await baixarEstoque(p) ? "Baixa registrada no estoque ✓" : "Nada a baixar: confira o estoque e o consumo médio do filamento."); },
  opTog: d => { const o = achaOp(d.id); return updateDoc(doc(db, "opcoes", d.id), { ativo: !o.ativo }).catch(e => toast(msgErro(e))); },
  opDel: async d => {
    const o = achaOp(d.id); if (!confirm(`Excluir "${o.nome}"?`)) return;
    const b = writeBatch(db); b.delete(doc(db, "opcoes", o.id)); if (S.estoque[o.id]) b.delete(doc(db, "estoque", o.id));
    await b.commit().catch(e => toast(msgErro(e)));
  },
  // custos / comprovantes / diário
  compVisto: d => marcarVisto([], S.comps.filter(c => c.id === d.id)),
  progDel: async d => {
    const p = achaPed(S.detId); if (!p || !confirm("Apagar esta foto do diário?")) return;
    try { await deleteDoc(doc(db, "tickets_publicos", chaveTk(p), "progresso", d.id)); apagarArquivo(d.path); } catch (e) { toast(msgErro(e)); }
  },
  // catálogo
  catEdit: d => {
    const m = S.catalogo.find(x => x.id === d.id); if (!m) return;
    formDlg("Editar modelo", [{ k: "nome", label: "Nome", value: m.nome }, { k: "desc", label: "Descrição curta", value: m.desc || "" }, { k: "valor", label: "Acréscimo (R$)", type: "number", step: "0.01", value: m.valor || 0 },
      { k: "diasExtras", label: "Dias extras no prazo", type: "number", step: "1", value: m.diasExtras || 0 }, { k: "foto", label: "Trocar foto (opcional)", type: "file" }], async v => {
      const x = { nome: v.nome.trim(), desc: v.desc.trim(), valor: Number(v.valor) || 0, diasExtras: diasExtrasDe(v) };
      if (!x.nome) throw new Error("Informe o nome.");
      if (v.foto?.size) Object.assign(x, await subirFoto(v.foto, "catalogo"));
      await updateDoc(doc(db, "catalogo", m.id), x);
      if (x.fotoPath) apagarArquivo(m.fotoPath);
    });
  },
  catTog: d => { const m = S.catalogo.find(x => x.id === d.id); return updateDoc(doc(db, "catalogo", d.id), { ativo: !m.ativo }).catch(e => toast(msgErro(e))); },
  catDel: async d => {
    const m = S.catalogo.find(x => x.id === d.id); if (!confirm(`Excluir "${m.nome}" do catálogo?`)) return;
    try { await deleteDoc(doc(db, "catalogo", m.id)); apagarArquivo(m.fotoPath); } catch (e) { toast(msgErro(e)); }
  },
  // portfólio
  ptEdit: d => {
    const p = S.port.find(x => x.id === d.id); if (!p) return;
    formDlg("Editar peça", [{ k: "titulo", label: "Título", value: p.titulo }, { k: "descricao", label: "Descrição", type: "textarea", value: p.descricao || "" }, { k: "youtube", label: "URL do YouTube", value: p.youtube || "" },
      { k: "altura", label: "Altura (ex.: 22 cm)", value: p.altura || "" }, { k: "camada", label: "Camada (ex.: 0,12 mm)", value: p.camada || "" },
      { k: "cats", label: "Categorias", type: "cats", value: p.categorias || [] }, { k: "destaque", label: "⭐ Destaque na Home", type: "check", value: !!p.destaque },
      { k: "foto", label: "Trocar foto pronta/pintada (opcional)", type: "file" }, { k: "fotoCrua", label: p.fotoCruaUrl ? "Trocar foto crua (opcional)" : "Foto crua, antes da pintura (opcional)", type: "file" },
      ...(p.fotoCruaUrl ? [{ k: "semCrua", label: "Remover a foto crua", type: "check", value: false }] : [])],
      async v => {
        if (v.youtube.trim() && !ytId(v.youtube)) throw new Error("URL do YouTube inválida.");
        const x = { titulo: v.titulo.trim(), descricao: v.descricao.trim(), youtube: v.youtube.trim(), altura: v.altura.trim(), camada: v.camada.trim(), categorias: v.cats, destaque: v.destaque };
        const velhos = [];
        if (v.foto?.size) { Object.assign(x, await subirFoto(v.foto)); velhos.push(p.fotoPath); }
        if (v.fotoCrua?.size) { const f = await subirFoto(v.fotoCrua); x.fotoCruaUrl = f.fotoUrl; x.fotoCruaPath = f.fotoPath; velhos.push(p.fotoCruaPath); }
        else if (v.semCrua) { x.fotoCruaUrl = deleteField(); x.fotoCruaPath = deleteField(); velhos.push(p.fotoCruaPath); }
        if (!x.youtube) x.youtube = deleteField();
        await updateDoc(doc(db, "portfolio", p.id), x);
        velhos.forEach(apagarArquivo);
      });
  },
  ptStar: d => { const p = S.port.find(x => x.id === d.id); return updateDoc(doc(db, "portfolio", d.id), { destaque: !p.destaque }).catch(e => toast(msgErro(e))); },
  ptDel: async d => {
    const p = S.port.find(x => x.id === d.id); if (!confirm(`Excluir "${p.titulo}" do portfólio?`)) return;
    try { await deleteDoc(doc(db, "portfolio", p.id)); apagarArquivo(p.fotoPath); apagarArquivo(p.fotoCruaPath); } catch (e) { toast(msgErro(e)); }
  },
  // cupons e avaliações
  cupTog: d => { const c = S.cupons.find(x => x.id === d.id); return c && updateDoc(doc(db, "cupons", c.id), { ativo: !c.ativo }).catch(e => toast(msgErro(e))); },
  cupEdit: d => {
    const c = S.cupons.find(x => x.id === d.id); if (!c) return;
    const fim = c.validade?.toDate ? c.validade.toDate() : null;
    const iso = fim ? `${fim.getFullYear()}-${String(fim.getMonth() + 1).padStart(2, "0")}-${String(fim.getDate()).padStart(2, "0")}` : "";
    formDlg(`Editar cupom ${c.id}`, [
      { k: "valor", label: c.tipo === "percent" ? "Desconto (%)" : "Desconto (R$)", type: "number", step: "0.01", value: c.valor },
      { k: "minimo", label: "Pedido mínimo (R$)", type: "number", step: "0.01", value: c.minimo || 0 },
      { k: "validade", label: "Válido até (vazio = sem validade)", type: "date", value: iso },
      { k: "usosMax", label: "Limite de usos (0 = ilimitado)", type: "number", step: "1", value: c.usosMax || 0 }], async v => {
      const x = dadosCupom(c.tipo, v); await updateDoc(doc(db, "cupons", c.id), x); toast("Cupom atualizado ✓");
    });
  },
  cupZero: async d => { if (confirm(`Zerar o contador de usos do cupom ${d.id}?`)) await updateDoc(doc(db, "cupons", d.id), { usos: 0 }).catch(e => toast(msgErro(e))); },
  cupDel: async d => { if (confirm(`Excluir o cupom ${d.id}? Pedidos já feitos com ele continuam guardados.`)) await deleteDoc(doc(db, "cupons", d.id)).catch(e => toast(msgErro(e))); },
  avalTog: d => { const a = S.avals.find(x => x.id === d.id); return a && updateDoc(doc(db, "avaliacoes", a.id), { ativo: !a.ativo }).catch(e => toast(msgErro(e))); },
  avalDel: async d => { if (confirm("Excluir esta avaliação?")) await deleteDoc(doc(db, "avaliacoes", d.id)).catch(e => toast(msgErro(e))); },
  // equipe
  admTog: async d => {
    const a = S.admins.find(x => x.id === d.id);
    if (a.id === S.me.uid) return toast("Você não pode desativar o próprio acesso.");
    if (a.ativo && a.nivel === "master" && S.admins.filter(x => x.nivel === "master" && x.ativo).length < 2) return toast("É preciso manter ao menos um Admin Master ativo.");
    await updateDoc(doc(db, "admins", a.id), { ativo: !a.ativo }).catch(e => toast(msgErro(e)));
  },
  admDel: async d => {
    const a = S.admins.find(x => x.id === d.id);
    if (a.id === S.me.uid) return toast("Você não pode remover a si mesmo.");
    if (a.ativo && a.nivel === "master" && S.admins.filter(x => x.nivel === "master" && x.ativo).length < 2) return toast("É preciso manter ao menos um Admin Master ativo.");
    if (confirm(`Remover o acesso de ${a.nome}? (A conta de login continua no Firebase Authentication, mas sem permissão alguma.)`)) await deleteDoc(doc(db, "admins", a.id)).catch(e => toast(msgErro(e)));
  }
};
document.addEventListener("click", e => {
  const b = e.target.closest("[data-act]"); if (!b) return;
  const f = ACTS[b.dataset.act]; if (f) { e.preventDefault(); f(b.dataset, b); }
});
const CHG = {
  chk: (d, el) => updateDoc(doc(db, "pedidos", d.id), { ["checklist." + d.k]: el.checked }).catch(e => toast(msgErro(e))),
  prod: (d, el) => salvarPedido(achaPed(d.id), { producao: el.value }),
  pag: (d, el) => mudarPagamento(achaPed(d.id), el.value),
  nivel: (d, el) => updateDoc(doc(db, "admins", d.id), { nivel: el.value }).catch(e => toast(msgErro(e)))
};
document.addEventListener("change", e => { const el = e.target.closest("[data-chg]"); if (el) CHG[el.dataset.chg](el.dataset, el); });
document.addEventListener("submit", e => {
  const f = e.target.closest("[data-form]"); if (!f) return;
  e.preventDefault(); FORMS[f.dataset.form](f, e);
});
document.addEventListener("input", e => {
  if (e.target.closest("#t-precos form[data-key]")) e.target.dataset.sujo = "1";
  if (e.target.closest("#custoForm")) previaLucro();
  if (e.target.matches('[data-form="progAdd"] [name="etapa"]')) e.target.dataset.manual = "1";
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("ficha").hidden) fecharFicha(); });
$("ord").onchange = renderFila;
$("fst").onchange = renderFila;
$("busca").oninput = e => { S.busca = e.target.value; renderFila(); };
$("dlg").addEventListener("close", () => { S.detId = null; if (unsubProg) unsubProg(); unsubProg = null; $("dlg").innerHTML = ""; });
$("dlgImg").onclick = () => $("dlgImg").close();
const verImagem = u => { $("dlgImg").innerHTML = `<img src="${esc(u)}" alt="Imagem ampliada">`; $("dlgImg").showModal(); };

/* ================================================================== PEDIDOS */
const ordem = d => d.criadoEm?.toMillis?.() ?? 0;
const chaveTk = p => String(p.ticket).replace("#", "");
const espelho = (p, x) => ({ ticket: p.ticket, producao: x.producao ?? p.producao, pagamento: x.pagamento ?? p.pagamento, prazo: p.prazo, criadoEm: p.criadoEm });
const recebido = p => Number(p.valorPago ?? (p.pagamento === "Pago Integral" ? p.total : 0)) || 0;
const custoDe = p => (Number(p.custoMaterial) || 0) + (Number(p.custoOutros) || 0);
const temCusto = p => p.custoMaterial != null || p.custoOutros != null;
const clsPag = p => p.pagamento === "Pago Integral" ? "ok" : p.pagamento === "Sinal Pago" ? "vio" : "warn";

// grava o pedido E o espelho público (tickets_publicos) na mesma operação
async function salvarPedido(p, campos) {
  if (!p) return;
  const b = writeBatch(db);
  b.update(doc(db, "pedidos", p.id), p.vistoEm ? campos : { ...campos, vistoEm: serverTimestamp() });
  if (campos.producao || campos.pagamento) b.set(doc(db, "tickets_publicos", chaveTk(p)), espelho(p, campos), { merge: true });
  try { await b.commit(); } catch (e) { toast(msgErro(e)); return renderFila(); }
  // saiu da fila: o filamento foi para a impressora → baixa automática no estoque (uma única vez)
  if (campos.producao && campos.producao !== "Na Fila" && p.producao === "Na Fila" && !p.estoqueBaixa) await baixarEstoque(p);
}
async function mudarPagamento(p, v) {
  if (v === "Aguardando Pagamento") return salvarPedido(p, { pagamento: v, valorPago: 0, pagoEm: deleteField() });
  if (v === "Pago Integral") return salvarPedido(p, { pagamento: v, valorPago: p.total, pagoEm: p.pagoEm || serverTimestamp() });
  formDlg(`Sinal de ${p.ticket}`, [{ k: "valor", label: `Valor do sinal recebido (total do pedido: ${brl(p.total)})`, type: "number", step: "0.01", value: p.valorPago || Math.round(p.total / 2) }],
    v2 => { const n = Number(v2.valor); if (!(n >= 0) || n > p.total) throw new Error("Informe um valor entre 0 e o total do pedido."); return salvarPedido(p, { pagamento: "Sinal Pago", valorPago: n, pagoEm: p.pagoEm || serverTimestamp() }); },
    "Confirmar sinal");
  renderFila(); refreshDet(); // desfaz a seleção visual caso cancele
}
const chatDoPedido = p => S.chats.find(c => c.id === p.chatId) || S.chats.find(c => c.ticket && c.ticket === p.ticket);

function renderKpis() {
  const P = S.pedidos;
  const ativos = P.filter(p => ATIVOS.includes(p.producao)).length;
  const aguardando = P.filter(p => p.pagamento === "Aguardando Pagamento").length;
  const pagos = P.filter(p => p.pagamento !== "Aguardando Pagamento" && ATIVOS.includes(p.producao)).length;
  const receita = P.reduce((s, p) => s + recebido(p), 0), custos = P.reduce((s, p) => s + custoDe(p), 0), lucro = receita - custos;
  const semCusto = P.filter(p => recebido(p) > 0 && !temCusto(p)).length;
  $("kpis").innerHTML = [
    ["Pedidos ativos na fila", ativos, "var(--amber)"], ["Aguardando pagamento", aguardando, "var(--warn)"], ["Pagos / em produção", pagos, "var(--vio)"],
    ["Receita confirmada", brl(receita), "var(--ok)"], ["Custos registrados", brl(custos), "var(--bad)"],
    ["Lucro líquido", brl(lucro), lucro < 0 ? "var(--bad)" : "var(--ok)", semCusto ? `${semCusto} pedido(s) com pagamento ainda sem custo lançado` : "receita recebida − custos"]
  ].map(([t, v, c, n]) => `<div class="glass kpi" style="--c:${c}"><small>${t}</small><strong>${v}</strong>${n ? `<span class="meta">${n}</span>` : ""}</div>`).join("");
}
function filtrados() {
  const q = (S.busca || "").toLowerCase().trim(), st = $("fst").value;
  let l = S.pedidos.filter(p => !q || [p.ticket, p.nome, p.fone].some(x => String(x || "").toLowerCase().includes(q)));
  const base = [...l].sort((a, b) => ordem(a) - ordem(b));
  if ($("ord").value === "pago") {
    const pagos = base.filter(p => p.pagoEm).sort((a, b) => (a.pagoEm.toMillis?.() ?? 0) - (b.pagoEm.toMillis?.() ?? 0));
    l = [...pagos, ...base.filter(p => !p.pagoEm)];
  } else l = base;
  return { tudo: l, lista: l.filter(p => st === "todos" ? true : st === "ativos" ? ATIVOS.includes(p.producao) : p.producao === st) };
}
const itensChecklist = p => {
  const it = TIPOS.filter(t => p.specs?.[t.id]).map(t => ({ k: t.id, t: `${t.curto}: ${p.specs[t.id].nome}` }));
  if (p.modelo) it.unshift({ k: "modelo", t: `Modelo do catálogo: ${p.modelo.nome}` });
  if (p.referencias?.length) it.push({ k: "refs", t: `Fotos de referência conferidas (${p.referencias.length})` });
  return it;
};
const checklist = p => itensChecklist(p).map(i => `<label class="chk"><input type="checkbox" data-chg="chk" data-id="${esc(p.id)}" data-k="${i.k}" ${p.checklist?.[i.k] ? "checked" : ""}><span>${esc(i.t)}</span></label>`).join("");
const miniRefs = p => p.referencias?.length ? `<div class="refs">${p.referencias.map(x => `<button type="button" class="ref" data-act="verImg" data-path="${esc(x)}" aria-label="Ampliar referência"><img data-path="${esc(x)}" alt=""></button>`).join("")}</div>` : "";
const modeloCat = p => p.modelo && S.catalogo.find(m => m.id === p.modelo.id);

function cardPedido(p, detalhe = false) {
  const comps = compsDe(p), novoComp = comps.some(c => !c.vistoEm), m = modeloCat(p), id = esc(p.id);
  return `<article class="glass pedido ${ehNovo(p) || novoComp ? "novo" : ""}">
    <header><div><b class="tk">${esc(p.ticket)}</b> <span class="pill ${clsPag(p)}">${esc(p.pagamento)}</span>
      ${ehNovo(p) ? `<span class="pill novo-p">NOVO</span>` : ""}${comps.length ? `<span class="pill ${novoComp ? "warn" : ""}">🧾 ${comps.length} comprovante${comps.length > 1 ? "s" : ""}</span>` : ""}</div>
      <span class="meta">${dataHoraBR(p.criadoEm)} · prazo ${dataBR(p.prazo)}${p.diasExtras ? ` (+${Number(p.diasExtras)}d das opções)` : ""}</span></header>
    <div class="cli"><b>${esc(p.nome)}</b> · <a href="https://wa.me/${foneWa(p.fone)}" target="_blank" rel="noopener">${esc(p.fone)}</a></div>
    <div class="vals"><strong>${brl(p.total)}</strong><small>recebido: ${brl(recebido(p))}</small></div>
    ${p.cupom ? `<p class="meta">🏷 Cupom <b>${esc(p.cupom)}</b>: − ${brl(p.desconto)} (subtotal ${brl(p.subtotal)})</p>` : ""}
    <p class="meta">${temCusto(p) ? `Custo ${brl(custoDe(p))} · <b class="${p.total - custoDe(p) < 0 ? "neg" : "pos"}">lucro líquido ${brl(p.total - custoDe(p))}</b>` : "Custo ainda não lançado"}</p>
    ${p.modelo ? `<div class="modelo-ped">${m?.fotoUrl ? `<button type="button" class="ref" data-act="verUrl" data-url="${esc(m.fotoUrl)}"><img src="${esc(m.fotoUrl)}" alt=""></button>` : ""}<span><small>Modelo do catálogo</small><b>${esc(p.modelo.nome)}</b></span></div>` : ""}
    <div class="chks">${checklist(p)}</div>
    ${p.obs ? `<p class="obs">${esc(p.obs)}</p>` : ""}
    ${miniRefs(p)}
    <div class="ctrl">
      <label>Pagamento<select data-chg="pag" data-id="${id}">${PAG.map(x => `<option ${x === p.pagamento ? "selected" : ""}>${x}</option>`).join("")}</select></label>
      <label>Produção<select data-chg="prod" data-id="${id}">${PROD.map(x => `<option ${x === p.producao ? "selected" : ""}>${x}</option>`).join("")}</select></label>
    </div>
    <div class="acts">
      ${detalhe ? "" : `<button class="ghost destaque-b" data-act="det" data-id="${id}" type="button">💰 Custos & detalhes</button><button class="ghost" data-act="progresso" data-id="${id}" type="button">📷 Foto de progresso</button>`}
      <button class="ghost" data-act="ficha" data-id="${id}" type="button">🖨 Imprimir ficha</button>
      <button class="ghost" data-act="chatPed" data-id="${id}" type="button">💬 Responder no chat</button>
      <a class="ghost" target="_blank" rel="noopener" href="https://wa.me/${foneWa(p.fone)}?text=${encodeURIComponent(`Olá ${p.nome}! Sobre o seu pedido ${p.ticket}: `)}">🟢 WhatsApp</a>
      ${ehNovo(p) || novoComp ? `<button class="ghost" data-act="visto" data-id="${id}" type="button">✓ Visto</button>` : ""}
      ${isMaster() ? `<button class="ghost danger" data-act="delPed" data-id="${id}" type="button">Excluir</button>` : ""}
    </div></article>`;
}
function renderFila() {
  const { tudo, lista } = filtrados();
  if (!S.pedidos.length) { $("filaOut").innerHTML = `<p class="vazio">Nenhum pedido ainda. Quando um cliente confirmar um orçamento no site, ele aparece aqui em tempo real.</p>`; return; }
  if (S.view === "kanban") {
    $("filaOut").innerHTML = `<div class="kanban">${PROD.map(col => {
      const itens = tudo.filter(p => p.producao === col);
      return `<div class="kcol" data-col="${esc(col)}"><h4>${col}<span>${itens.length}</span></h4>${itens.map(p => `
        <div class="kcard ${ehNovo(p) ? "novo" : ""}" draggable="true" data-id="${esc(p.id)}">
          <div class="row2"><b>${esc(p.ticket)}</b><span class="pill ${clsPag(p)}">${p.pagamento === "Aguardando Pagamento" ? "Aguarda" : p.pagamento === "Sinal Pago" ? "Sinal" : "Pago"}</span></div>
          <div>${esc(p.nome)}${compsDe(p).some(c => !c.vistoEm) ? " 🧾" : ""}</div>
          <div class="row2"><span>${brl(p.total)} · ${dataBR(p.prazo)}</span>
            <span class="mv"><button data-act="mov" data-id="${esc(p.id)}" data-d="-1" type="button" aria-label="Etapa anterior">‹</button><button data-act="det" data-id="${esc(p.id)}" type="button" aria-label="Detalhes">⋯</button><button data-act="mov" data-id="${esc(p.id)}" data-d="1" type="button" aria-label="Próxima etapa">›</button></span></div>
        </div>`).join("") || `<p class="meta" style="padding:8px">—</p>`}</div>`;
    }).join("")}</div>`;
  } else {
    $("filaOut").innerHTML = lista.length ? `<div class="lista">${lista.map(p => cardPedido(p)).join("")}</div>` : `<p class="vazio">Nenhum pedido encontrado com esses filtros.</p>`;
  }
  resolverArquivos($("filaOut"));
}
// arrastar e soltar (Kanban)
let dragId = null;
document.addEventListener("dragstart", e => { const c = e.target.closest?.(".kcard"); if (c) { dragId = c.dataset.id; c.classList.add("drag"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", dragId); } });
document.addEventListener("dragend", e => { e.target.closest?.(".kcard")?.classList.remove("drag"); document.querySelectorAll(".kcol.over").forEach(c => c.classList.remove("over")); });
document.addEventListener("dragover", e => { const c = e.target.closest?.(".kcol"); if (c) { e.preventDefault(); document.querySelectorAll(".kcol.over").forEach(x => x !== c && x.classList.remove("over")); c.classList.add("over"); } });
document.addEventListener("drop", e => {
  const c = e.target.closest?.(".kcol"); if (!c || !dragId) return;
  e.preventDefault(); c.classList.remove("over");
  const p = achaPed(dragId); dragId = null;
  if (p && p.producao !== c.dataset.col) salvarPedido(p, { producao: c.dataset.col });
});
// arquivos privados (referências e comprovantes): a URL é obtida com a sessão do ADM
const cacheUrl = new Map();
async function urlDe(path) {
  if (String(path || "").startsWith("data:")) return path; // foto guardada no próprio documento
  if (!cacheUrl.has(path)) cacheUrl.set(path, Promise.resolve().then(() => getDownloadURL(ref(storage, path))).catch(() => { cacheUrl.delete(path); return null; }));
  return cacheUrl.get(path);
}
async function resolverArquivos(root) {
  await Promise.all([
    ...[...root.querySelectorAll("img[data-path]:not([src])")].map(async img => { const u = await urlDe(img.dataset.path); if (u) img.src = u; else img.alt = "indisponível"; }),
    ...[...root.querySelectorAll("a[data-arquivo]:not([href])")].map(async a => { const u = await urlDe(a.dataset.arquivo); if (u) a.href = u; else a.textContent = "indisponível"; })
  ]);
}
function apagarArquivo(path) { if (path && !String(path).startsWith("data:")) Promise.resolve().then(() => deleteObject(ref(storage, path))).catch(() => { }); }

/* ================================================================== DETALHE: custos, comprovantes, diário, estoque */
function abrirDetalhe(id) {
  const p = achaPed(id); if (!p) return;
  const d = $("dlg"); if (unsubProg) unsubProg();
  S.detId = id; d.className = "wide";
  d.innerHTML = `<button class="x" data-act="fechaDlg" type="button" aria-label="Fechar">×</button><div class="det">
    <div id="detCard"></div>
    <section class="bloco"><h3>💰 Custos e lucro líquido <small>visível só para a equipe</small></h3>
      <form id="custoForm" data-form="custos" data-id="${esc(p.id)}">
        <div class="form-row">
          <label>Material / filamento (R$)<input name="material" type="number" min="0" step="0.01" value="${esc(p.custoMaterial ?? "")}"></label>
          <label>Outros insumos: tinta, primer, frete… (R$)<input name="outros" type="number" min="0" step="0.01" value="${esc(p.custoOutros ?? "")}"></label>
          <label>Anotação<input name="nota" maxlength="200" value="${esc(p.custoObs || "")}"></label>
          <button class="btn">Salvar custos</button>
        </div>
        <p id="previaLucro" class="previa" aria-live="polite"></p>
      </form><div id="detEstoque"></div></section>
    <section class="bloco"><h3>🧾 Comprovantes enviados pelo cliente</h3><div id="detComp"></div>
      <p class="meta">Confira o crédito no extrato antes de marcar como pago: um comprovante pode ser falso.</p></section>
    <section class="bloco" id="secDiario"><h3>📷 Diário de produção <small>aparece no rastreio do cliente</small></h3>
      <form data-form="progAdd" data-id="${esc(p.id)}">
        <div class="form-row">
          <label>Foto(s)<input name="fotos" type="file" accept="${ACCEPT_FOTO}" multiple required></label>
          <label>Etapa<select name="etapa">${ETAPAS_FOTO.map(x => `<option ${x === (p.producao === "Pronto/Entregue" ? "Pronto" : p.producao) ? "selected" : ""}>${x}</option>`).join("")}</select></label>
          <label>Legenda (opcional)<input name="legenda" maxlength="200"></label>
          <button class="btn" id="progBtn">Postar no ticket</button>
        </div>
        <p class="meta">Quem souber o número do ticket vê estas fotos. Evite rostos, endereços ou documentos.</p>
      </form><div id="detProg" class="prog-adm"></div></section>
  </div>`;
  d.showModal(); d.scrollTop = 0;
  refreshDet(); previaLucro();
  unsubProg = onSnapshot(query(collection(db, "tickets_publicos", chaveTk(p), "progresso"), orderBy("criadoEm", "asc")), s => {
    const box = $("detProg"); if (!box) return;
    box.innerHTML = s.docs.length ? s.docs.map(x => { const f = x.data(); return `<figure><button type="button" data-act="verUrl" data-url="${esc(f.url)}"><img src="${esc(f.url)}" alt=""></button>
      <figcaption><b>${esc(f.etapa)}</b> ${dataBR(f.criadoEm)}<br>${esc(f.legenda || "")}</figcaption><button type="button" class="ghost danger" data-act="progDel" data-id="${esc(x.id)}" data-path="${esc(f.path)}">Apagar</button></figure>`; }).join("")
      : `<p class="meta">Nenhuma foto postada ainda.</p>`;
  }, e => toast(msgErro(e)));
  marcarVisto([p], compsDe(p));
}
// atualiza só as partes "ao vivo", sem apagar o que está sendo digitado nos formulários
function refreshDet() {
  if (!S.detId || !$("dlg").open) return;
  const p = achaPed(S.detId); if (!p) return $("dlg").close();
  $("detCard").innerHTML = cardPedido(p, true);
  const etapa = $("dlg").querySelector('[data-form="progAdd"] [name="etapa"]'); // acompanha a etapa atual, salvo escolha manual
  if (etapa && !etapa.dataset.manual) etapa.value = p.producao === "Pronto/Entregue" ? "Pronto" : p.producao;
  const comps = compsDe(p);
  $("detComp").innerHTML = comps.length ? `<ul class="comps">${comps.map(c => `<li>
      ${String(c.tipo).startsWith("image/") ? `<img data-path="${esc(c.path)}" alt="Comprovante">` : `<span class="pdf">PDF</span>`}
      <span><b>${esc(c.nome)}</b><small>${dataHoraBR(c.criadoEm)}${c.vistoEm ? "" : " · novo"}</small></span>
      <a class="ghost" target="_blank" rel="noopener" data-arquivo="${esc(c.path)}">Abrir ↗</a>
      ${c.vistoEm ? "" : `<button type="button" class="ghost" data-act="compVisto" data-id="${esc(c.id)}">✓ Visto</button>`}</li>`).join("")}</ul>`
    : `<p class="meta">Nenhum comprovante enviado.</p>`;
  const o = filDoPedido(p), e = o && S.estoque[o.id];
  $("detEstoque").innerHTML = p.estoqueBaixa ? `<p class="meta">✓ Baixa de ${Number(p.estoqueBaixa.gramas)} g registrada no filamento ${esc(p.estoqueBaixa.nome || "")}.</p>`
    : e?.consumoG > 0 ? `<p class="meta">Filamento ${esc(o.nome)}: ${Number(e.gramas)} g em estoque. A baixa de ${Number(e.consumoG)} g acontece quando o pedido sai de “Na Fila”. <button type="button" class="ghost" data-act="estBaixa" data-id="${esc(p.id)}">Dar baixa agora</button></p>` : "";
  resolverArquivos($("dlg"));
}
function previaLucro() {
  const f = $("custoForm"), p = f && achaPed(f.dataset.id); if (!p) return;
  const c = (Number(f.material.value) || 0) + (Number(f.outros.value) || 0), l = p.total - c;
  $("previaLucro").innerHTML = `Total ${brl(p.total)} − custos ${brl(c)} = <b class="${l < 0 ? "neg" : "pos"}">lucro líquido ${brl(l)}</b>${p.total ? ` (margem ${Math.round(l / p.total * 100)}%)` : ""}`;
}

/* ================================================================== FICHA DE BANCADA (impressão / PDF) */
function abrirFicha(p) {
  if ($("dlg").open) $("dlg").close();
  const m = modeloCat(p), f = $("ficha");
  const caixa = (ok, texto) => `<li><i>${ok ? "✔" : ""}</i><span>${esc(texto)}</span></li>`;
  const etapa = PROD.indexOf(p.producao);
  const fotos = [...(m?.fotoUrl ? [`<figure><img src="${esc(m.fotoUrl)}" alt=""><figcaption>Modelo do catálogo</figcaption></figure>`] : []),
    ...(p.referencias || []).map((x, i) => `<figure><img data-path="${esc(x)}" alt=""><figcaption>Referência ${i + 1}</figcaption></figure>`)];
  f.innerHTML = `<div class="ficha-barra"><button class="btn" id="fichaPrint" data-act="fichaPrint" type="button" disabled>Carregando fotos…</button><button class="ghost" data-act="fichaFecha" type="button">Fechar</button></div>
  <article class="folha">
    <header><div><small>Studio 3D · Ficha de bancada</small><h1>${esc(p.ticket)}</h1></div><dl><dt>Pedido em</dt><dd>${dataHoraBR(p.criadoEm)}</dd><dt>Entregar até</dt><dd><b>${dataBR(p.prazo)}</b></dd></dl></header>
    <section><h2>Cliente</h2><p><b>${esc(p.nome)}</b> · ${esc(p.fone)}</p><p>Pagamento: ${esc(p.pagamento)} · Total ${brl(p.total)} · Recebido ${brl(recebido(p))}</p>${p.cupom ? `<p>Cupom ${esc(p.cupom)}: − ${brl(p.desconto)} (subtotal ${brl(p.subtotal)})</p>` : ""}</section>
    <section><h2>Especificações</h2><table>${p.modelo ? `<tr><th>Modelo do catálogo</th><td>${esc(p.modelo.nome)}</td></tr>` : ""}${TIPOS.filter(t => p.specs?.[t.id]).map(t => `<tr><th>${t.curto}</th><td>${esc(p.specs[t.id].nome)}</td></tr>`).join("")}</table></section>
    <div class="duas"><section><h2>Conferência</h2><ul>${itensChecklist(p).map(i => caixa(p.checklist?.[i.k], i.t)).join("")}</ul></section>
      <section><h2>Etapas</h2><ul>${["Imprimir", "Lixar", "Pintar", "Revisar e embalar", "Entregar"].map((t, i) => caixa(etapa === 4 || etapa > i + 1, t)).join("")}</ul></section></div>
    <section><h2>Observações do cliente</h2><p class="pre">${esc(p.obs || "Nenhuma.")}</p></section>
    <section><h2>Anotações da bancada</h2><div class="linhas"></div></section>
    ${fotos.length ? `<section><h2>Fotos de referência</h2><div class="fotos">${fotos.join("")}</div></section>` : ""}
  </article>`;
  f.hidden = false; f.scrollTop = 0; document.body.classList.add("imprimindo");
  document.title = `Ficha ${chaveTk(p)}`; // vira o nome sugerido do PDF
  const espera = ms => new Promise(r => setTimeout(r, ms));
  const prontas = resolverArquivos(f).then(() => Promise.all([...f.querySelectorAll("img")].map(i => i.getAttribute("src") ? i.decode().catch(() => { }) : null)));
  Promise.race([prontas, espera(12000)]).then(() => { const b = $("fichaPrint"); if (b) { b.disabled = false; b.textContent = "🖨 Imprimir / Salvar PDF"; } });
}
function fecharFicha() {
  const f = $("ficha"); if (f.hidden) return;
  f.hidden = true; f.innerHTML = ""; document.body.classList.remove("imprimindo"); contadores();
}

/* ================================================================== CHAT */
function renderChatList() {
  $("chatList").innerHTML = S.chats.length ? S.chats.map(c => `
    <button class="citem ${c.id === S.chatSel ? "on" : ""}" data-act="selChat" data-id="${esc(c.id)}" type="button">
      <span class="l1"><b>${esc(c.nome)}</b>${c.naoLidasAdmin ? `<span class="badge">${Number(c.naoLidasAdmin) || "•"}</span>` : `<small>${horaBR(c.ultimaEm)}</small>`}</span>
      ${c.ticket ? `<span class="pill vio" style="align-self:flex-start">${esc(c.ticket)}</span>` : ""}
      <small>${esc(c.ultimaMsg || "(sem mensagens)")}</small></button>`).join("") : `<p class="vazio" style="margin:8px">Nenhuma conversa ainda.</p>`;
}
function abrirConversa(id) {
  S.chatSel = id; renderChatList();
  const c = S.chats.find(x => x.id === id); if (!c) return;
  const p = S.pedidos.find(x => x.chatId === id || (c.ticket && x.ticket === c.ticket));
  $("chatWin").innerHTML = `<header><div><b>${esc(c.nome)}</b> ${c.ticket ? `<span class="pill vio">${esc(c.ticket)}</span>` : ""}</div>
      <div class="acts">${p ? `<button class="ghost" data-act="verPed" data-tk="${esc(p.ticket)}" type="button">Ver pedido</button><a class="ghost" target="_blank" rel="noopener" href="https://wa.me/${foneWa(p.fone)}">🟢 WhatsApp</a>` : ""}</div></header>
    <div class="msgs" id="admMsgs"></div>
    <form class="sendbar" data-form="chatSend"><input name="texto" maxlength="1000" placeholder="Responder ${esc(c.nome)}…" autocomplete="off" required><button class="btn">Enviar</button></form>`;
  if (unsubMsgs) unsubMsgs();
  unsubMsgs = onSnapshot(query(collection(db, "chats", id, "mensagens"), orderBy("em")), s => {
    const box = $("admMsgs"); if (!box) return;
    box.innerHTML = s.docs.length ? s.docs.map(d => { const m = d.data(); return `<div class="msg ${m.de === "admin" ? "cliente" : "admin"}">${esc(m.texto)}<small>${m.de === "admin" ? esc(m.autor || "Você") + " · " : ""}${horaBR(m.em)}</small></div>`; }).join("") : `<p class="vazio">Sem mensagens.</p>`;
    box.scrollTop = box.scrollHeight;
  }, e => toast(msgErro(e)));
  autoLer();
}
function autoLer() {
  const c = S.chats.find(x => x.id === S.chatSel);
  if (c?.naoLidasAdmin && S.tab === "chat" && !document.hidden) updateDoc(doc(db, "chats", c.id), { naoLidasAdmin: 0 }).catch(() => { });
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && S.me) autoLer(); });

/* ================================================================== PREÇOS + ESTOQUE */
const filDoPedido = p => S.opcoes.find(o => o.tipo === "filamento" && o.id === p.specs?.filamento?.id) || S.opcoes.find(o => o.tipo === "filamento" && o.nome === p.specs?.filamento?.nome);
const limiteDe = e => e.alertaG ?? Math.max((Number(e.consumoG) || 0) * 2, 100);
const baixo = e => e.gramas <= limiteDe(e);
function seloEstoque(o) {
  const e = S.estoque[o.id]; if (!e) return `<span class="meta">sem controle</span>`;
  const pecas = e.consumoG > 0 ? ` · ≈${Math.floor(e.gramas / e.consumoG)} peça(s)` : "";
  return `<button type="button" class="pill ${e.gramas <= 0 ? "bad" : baixo(e) ? "warn" : "ok"}" data-act="estAjuste" data-id="${esc(o.id)}" title="Ajustar estoque">${Number(e.gramas)} g${pecas}${o.semEstoque ? " · pausada" : ""}</button>`;
}
// grava (ou remove) o controle de estoque de um filamento e devolve se a cor deve ficar pausada
function gravarEstoque(batch, id, v, existia) {
  const r = doc(db, "estoque", id);
  if (v.gramas === "" || v.gramas == null) { if (existia) batch.delete(r); return false; }
  const g = Math.max(0, Number(v.gramas) || 0), x = { gramas: g, consumoG: Math.max(0, Number(v.consumoG) || 0), pausarZerado: !!v.pausarZerado, atualizadoEm: serverTimestamp() };
  if (v.alertaG !== "" && v.alertaG != null) x.alertaG = Math.max(0, Number(v.alertaG) || 0);
  batch.set(r, x);
  return x.pausarZerado && g <= 0;
}
async function baixarEstoque(p) {
  const o = filDoPedido(p); if (!o || !(S.estoque[o.id]?.consumoG > 0)) return false;
  try {
    const feito = await runTransaction(db, async tx => {
      const rp = doc(db, "pedidos", p.id), re = doc(db, "estoque", o.id), ro = doc(db, "opcoes", o.id);
      const sp = await tx.get(rp), se = await tx.get(re), so = await tx.get(ro);
      if (!sp.exists() || sp.data().estoqueBaixa || !se.exists() || !(se.data().consumoG > 0)) return null;
      const antes = Number(se.data().gramas) || 0, uso = Math.min(antes, Number(se.data().consumoG)), resta = Math.round((antes - uso) * 10) / 10;
      tx.update(re, { gramas: resta, atualizadoEm: serverTimestamp() });
      tx.update(rp, { estoqueBaixa: { opcaoId: o.id, nome: o.nome, gramas: uso } });
      if (resta <= 0 && se.data().pausarZerado && so.exists()) tx.update(ro, { semEstoque: true });
      return { resta, dados: se.data() };
    });
    if (feito && feito.resta <= limiteDe({ ...feito.dados, gramas: feito.resta })) toast(`⚠️ ${o.nome}: restam ${feito.resta} g${feito.resta <= 0 && feito.dados.pausarZerado ? " — cor pausada no site" : ""}.`);
    return !!feito;
  } catch (e) { toast("Estoque não atualizado: " + msgErro(e)); return false; }
}
function renderEstoqueAviso() {
  const l = S.opcoes.filter(o => o.tipo === "filamento" && S.estoque[o.id] && baixo(S.estoque[o.id]));
  $("estoqueAviso").hidden = !l.length;
  $("estoqueAviso").innerHTML = l.length ? `<span>🧵 <b>Estoque baixo de filamento.</b> Toque para ajustar.</span><div class="acts">${l.map(o => `<span>${esc(o.nome)}</span>${seloEstoque(o)}`).join("")}</div>` : "";
}
function renderInit() {
  const vazio = S.opcoesOk && !S.opcoes.length;
  $("initAviso").hidden = !vazio;
  $("initAviso").innerHTML = vazio ? (isMaster()
    ? `<span><b>Sua tabela de preços está vazia.</b> Crie a tabela base com 1 clique. Os valores são fictícios e ficam marcados como “exemplo” (o site já passa a aceitar pedidos, então ajuste-os em seguida).</span><button class="btn" id="initBtn" data-act="seed" type="button">⚡ Inicializar tabela base</button>`
    : `<span><b>A tabela de preços está vazia.</b> Peça ao Admin Master para inicializá-la.</span>`) : "";
  if (vazio && new URLSearchParams(location.search).has("inicializar")) $("initBtn")?.focus();
}
async function iniciarTabela() {
  if (!isMaster()) return;
  const faltam = TABELA_BASE.filter(b => !achaOp(b.id));
  if (!faltam.length) return toast("A tabela base já está criada.");
  if (S.opcoes.length && !confirm(`Adicionar ${faltam.length} opções de EXEMPLO (valores fictícios) à sua tabela? As opções existentes não são alteradas.`)) return;
  const b = writeBatch(db);
  faltam.forEach(({ id, ...x }) => b.set(doc(db, "opcoes", id), { ...x, ativo: true, exemplo: true }));
  if (S.cfg.diasPorPedido == null) b.set(doc(db, "config", "geral"), { diasPorPedido: 3 }, { merge: true });
  try {
    await b.commit(); toast("Tabela base criada ✓ Agora ajuste os valores reais.");
    history.replaceState(null, "", location.pathname); trocarAba("precos");
  } catch (e) { toast(msgErro(e)); }
}
// redesenha sem perder o que está sendo digitado
function redesenhar(raiz, desenhar) {
  const sujos = [...raiz.querySelectorAll("[data-sujo]")].map(el => ({ key: el.form.dataset.key, nome: el.name, v: el.type === "checkbox" ? el.checked : el.value, foco: el === document.activeElement }));
  desenhar();
  sujos.forEach(s => {
    const el = raiz.querySelector(`form[data-key="${s.key}"]`)?.elements[s.nome]; if (!el) return;
    if (el.type === "checkbox") el.checked = s.v; else el.value = s.v;
    el.dataset.sujo = "1"; if (s.foco) el.focus();
  });
}
function limparForm(key) {
  const f = document.querySelector(`form[data-key="${key}"]`); if (!f) return;
  f.querySelectorAll("[data-sujo]").forEach(el => delete el.dataset.sujo); f.reset();
}
function renderPrecos() {
  if (!isMaster()) return;
  redesenhar($("t-precos"), () => {
    const c = S.cfg;
    $("cfgBox").innerHTML = `<h3>Prazos, contato e Pix <small>aparecem no site</small></h3>
      <form class="form-row" data-form="cfg" data-key="cfg">
        <label>Dias médios por pedido<input name="dias" type="number" min="1" max="90" value="${esc(c.diasPorPedido ?? 3)}"></label>
        <label>WhatsApp de Atendimento (DDI+DDD+número)<input name="whats" value="${esc(c.whatsapp || WHATSAPP)}" inputmode="numeric"></label>
        <label>Chave Pix<input name="pixChave" maxlength="77" value="${esc(c.pixChave || "")}" placeholder="e-mail, +55…, CPF/CNPJ ou aleatória"></label>
        <label>Nome do recebedor<input name="pixNome" maxlength="60" value="${esc(c.pixNome || "")}"></label>
        <label>Cidade do recebedor<input name="pixCidade" maxlength="40" value="${esc(c.pixCidade || "")}" placeholder="libera o Copia e Cola"></label>
        <button class="btn">Salvar</button>
      </form>
      <p class="meta" style="margin-top:10px">Chave de telefone: use <b>+5519999999999</b>. CPF/CNPJ: só números. A chave fica <b>pública</b> no site. Faça um Pix de teste antes de divulgar.</p>
      <p style="margin-top:12px"><button class="ghost" data-act="seed" type="button">Completar com a tabela base (exemplo)</button></p>`;
    $("precosOut").innerHTML = TIPOS.map(t => {
      const l = S.opcoes.filter(o => o.tipo === t.id).sort((a, b) => (a.valor || 0) - (b.valor || 0) || String(a.nome).localeCompare(b.nome));
      const fil = t.id === "filamento";
      return `<div class="glass painel-card"><h3>${t.titulo} <small>${l.length} opç${l.length === 1 ? "ão" : "ões"}</small></h3>
        ${l.length ? `<div class="rolo"><table class="t"><thead><tr><th>Nome</th><th class="r">Acréscimo</th><th class="r">Prazo</th>${fil ? "<th>Estoque</th>" : ""}<th></th></tr></thead><tbody>${l.map(o => `
          <tr class="${o.ativo ? "" : "off"}"><td><b>${esc(o.nome)}</b>${o.exemplo ? `<span class="ex">exemplo</span>` : ""}<small>${esc(o.desc || "")}</small></td><td class="r">${brl(o.valor)}</td><td class="r">${o.diasExtras ? "+" + Number(o.diasExtras) + "d" : "—"}</td>${fil ? `<td>${seloEstoque(o)}</td>` : ""}
          <td><div class="ac"><button class="ghost" data-act="opTog" data-id="${esc(o.id)}" type="button">${o.ativo ? "Desativar" : "Ativar"}</button><button class="ghost" data-act="opEdit" data-id="${esc(o.id)}" type="button">Editar</button><button class="ghost danger" data-act="opDel" data-id="${esc(o.id)}" type="button">Excluir</button></div></td></tr>`).join("")}</tbody></table></div>` : `<p class="meta" style="margin-bottom:12px">Nenhuma opção cadastrada.</p>`}
        <form class="form-row" data-form="opAdd" data-tipo="${t.id}" data-key="add-${t.id}"><label>Nome<input name="nome" required maxlength="60"></label><label>Descrição curta<input name="desc" maxlength="120"></label><label>Acréscimo (R$)<input name="valor" type="number" step="0.01" min="0" value="0"></label><label>Dias extras<input name="diasExtras" type="number" min="0" max="365" value="0"></label>
          ${t.id === "tamanho" ? `<label>Altura (cm)<input name="alturaCm" type="number" step="0.1" min="0"></label>` : ""}
          ${fil ? `<label>Estoque atual (g)<input name="gramas" type="number" min="0"></label><label>Consumo médio por peça (g)<input name="consumoG" type="number" min="0"></label><label>Alertar em (g)<input name="alertaG" type="number" min="0" placeholder="automático"></label><label class="chk"><input name="pausarZerado" type="checkbox" checked><span>Pausar ao zerar</span></label>` : ""}
          <button class="btn">Adicionar</button></form></div>`;
    }).join("");
  });
}

/* ================================================================== CUPONS E AVALIAÇÕES */
function dadosCupom(tipo, v, criar = false) {
  const t = tipo === "fixo" ? "fixo" : "percent", valor = Math.round((Number(v.valor) || 0) * 100) / 100;
  if (!(valor > 0)) throw new Error("Informe um valor de desconto maior que zero.");
  if (t === "percent" && valor > 100) throw new Error("A porcentagem não pode passar de 100.");
  const x = { tipo: t, valor, minimo: Math.max(0, Number(v.minimo) || 0), usosMax: Math.max(0, Math.round(Number(v.usosMax) || 0)) };
  if (v.validade) { const d = new Date(v.validade + "T23:59:59"); if (isNaN(d)) throw new Error("Data de validade inválida."); x.validade = Timestamp.fromDate(d); }
  else if (!criar) x.validade = deleteField();   // deleteField só vale em update
  return x;
}
function statusCupom(c) {
  const fim = c.validade?.toMillis ? c.validade.toMillis() : null, max = Number(c.usosMax) || 0;
  if (!c.ativo) return ["", "Inativo"];
  if (fim && fim < Date.now()) return ["bad", "Expirado"];
  if (max && (Number(c.usos) || 0) >= max) return ["warn", "Esgotado"];
  return ["ok", "Ativo"];
}
function renderCupons() {
  if (!isMaster()) return;
  $("cupOut").innerHTML = `<h3>Cupons cadastrados <small>${S.cupons.length}</small></h3>` + (S.cupons.length ? `<div class="rolo"><table class="t"><thead><tr><th>Código</th><th>Desconto</th><th class="r">Mínimo</th><th>Validade</th><th class="r">Usos</th><th>Status</th><th></th></tr></thead><tbody>${S.cupons.map(c => {
    const [cls, rot] = statusCupom(c);
    return `<tr class="${c.ativo ? "" : "off"}"><td><b>${esc(c.id)}</b></td><td>${esc(rotuloCupom(c))}</td><td class="r">${c.minimo ? brl(c.minimo) : "—"}</td><td>${c.validade ? dataBR(c.validade) : "sem validade"}</td><td class="r">${Number(c.usos) || 0}${c.usosMax ? ` / ${Number(c.usosMax)}` : ""}</td><td><span class="pill ${cls}">${rot}</span></td>
      <td><div class="ac"><button class="ghost" data-act="cupTog" data-id="${esc(c.id)}" type="button">${c.ativo ? "Desativar" : "Ativar"}</button><button class="ghost" data-act="cupEdit" data-id="${esc(c.id)}" type="button">Editar</button><button class="ghost" data-act="cupZero" data-id="${esc(c.id)}" type="button">Zerar usos</button><button class="ghost danger" data-act="cupDel" data-id="${esc(c.id)}" type="button">Excluir</button></div></td></tr>`;
  }).join("")}</tbody></table></div>` : `<p class="meta">Nenhum cupom ainda. Crie o primeiro no formulário acima.</p>`);
}
function renderAvals() {
  if (!isMaster()) return;
  $("avalOut").innerHTML = `<h3>Avaliações publicadas <small>${S.avals.length}</small></h3>` + (S.avals.length ? `<div class="rolo"><table class="t"><thead><tr><th>Cliente</th><th>Nota</th><th>Depoimento</th><th></th></tr></thead><tbody>${S.avals.map(a => `
    <tr class="${a.ativo ? "" : "off"}"><td><b>${esc(a.nome)}</b>${a.peca ? `<small>${esc(a.peca)}</small>` : ""}</td><td>${"★".repeat(Number(a.nota) || 0)}</td><td>${esc(a.texto)}</td>
    <td><div class="ac"><button class="ghost" data-act="avalTog" data-id="${esc(a.id)}" type="button">${a.ativo ? "Ocultar" : "Mostrar"}</button><button class="ghost danger" data-act="avalDel" data-id="${esc(a.id)}" type="button">Excluir</button></div></td></tr>`).join("")}</tbody></table></div>` : `<p class="meta">Nenhuma avaliação publicada. Enquanto não houver, o site mostra um aviso neutro na seção.</p>`);
}

/* ================================================================== CATÁLOGO */
function renderCatalogo() {
  $("catOut").innerHTML = S.catalogo.length ? S.catalogo.map(m => `
    <article class="glass pitem ${m.ativo ? "" : "off"}"><div class="ph">${m.fotoUrl ? `<img src="${esc(m.fotoUrl)}" alt="" loading="lazy">` : ""}</div>
    <div class="bd"><h4>${esc(m.nome)}</h4><p class="meta">${esc(m.desc || "")}</p>
      <div class="tags"><span class="tag">${m.valor ? "+ " + brl(m.valor) : "sem acréscimo"}</span>${m.diasExtras ? `<span class="tag">+${Number(m.diasExtras)}d</span>` : ""}${m.ativo ? "" : `<span class="tag">oculto</span>`}</div>
      <div class="acts" style="margin-top:auto"><button class="ghost" data-act="catTog" data-id="${esc(m.id)}" type="button">${m.ativo ? "Ocultar" : "Mostrar"}</button><button class="ghost" data-act="catEdit" data-id="${esc(m.id)}" type="button">Editar</button><button class="ghost danger" data-act="catDel" data-id="${esc(m.id)}" type="button">Excluir</button></div></div></article>`).join("")
    : `<p class="vazio" style="grid-column:1/-1">Nenhum modelo no catálogo. Use o formulário acima.</p>`;
}

/* ================================================================== PORTFÓLIO */
let setRot = null; // atualiza o texto do botão/aviso do formulário que está enviando
const subirFoto = (file, pasta = "portfolio") => subirFotoPublica(file, pasta, { onEtapa: t => setRot?.(t) });
const thumbOf = p => p.fotoUrl || p.fotoCruaUrl || (ytId(p.youtube) ? `https://img.youtube.com/vi/${ytId(p.youtube)}/hqdefault.jpg` : "");
function renderPort() {
  $("portOut").innerHTML = S.port.length ? S.port.map(p => `
    <article class="glass pitem"><div class="ph">${thumbOf(p) ? `<img src="${esc(thumbOf(p))}" alt="" loading="lazy">` : ""}</div>
    <div class="bd"><h4>${p.destaque ? "⭐ " : ""}${esc(p.titulo)}</h4>
      <div class="tags">${(p.categorias || []).filter(c => CATS[c]).map(c => `<span class="tag">${CATS[c]}</span>`).join("")}${ytId(p.youtube) ? `<span class="tag">▶ vídeo</span>` : ""}${p.fotoCruaUrl ? `<span class="tag">⇆ antes & depois</span>` : ""}</div>
      <div class="acts" style="margin-top:auto"><button class="ghost" data-act="ptStar" data-id="${esc(p.id)}" type="button">${p.destaque ? "Tirar destaque" : "Destacar"}</button><button class="ghost" data-act="ptEdit" data-id="${esc(p.id)}" type="button">Editar</button><button class="ghost danger" data-act="ptDel" data-id="${esc(p.id)}" type="button">Excluir</button></div></div></article>`).join("")
    : `<p class="vazio" style="grid-column:1/-1">Nenhuma peça publicada. Use o formulário acima.</p>`;
}

/* ================================================================== EQUIPE */
// Acesso provisório de instalação: o aviso do topo some assim que existe um Admin Master real;
// a opção de desativá-lo fica sempre clara na aba Equipe ADM (sem expor credenciais).
const masterReal = () => S.admins.some(a => a.nivel === "master" && a.ativo && !a.bootstrap);
function renderBoot() {
  const provisorio = Boolean(S.me?.bootstrap), temMaster = masterReal();
  $("bootAviso").hidden = !provisorio || temMaster;
  const card = $("bootCard");
  card.hidden = !provisorio;
  if (!provisorio) { card.innerHTML = ""; return; }
  card.innerHTML = temMaster
    ? `<h3>Acesso provisório de instalação <small>ainda ativo</small></h3>
       <p class="meta">Já existe um Admin Master cadastrado. Desative o acesso provisório para encerrar a instalação com segurança. Você será desconectado e deverá entrar com seu e-mail.</p>
       <p style="margin-top:12px"><button class="btn" data-act="desativaBoot" type="button">Desativar acesso provisório</button></p>`
    : `<h3>Acesso provisório de instalação <small>ainda ativo</small></h3>
       <p class="meta">Você entrou com a conta técnica de instalação. Cadastre abaixo um Admin Master com e-mail real e senha forte; depois entre com ele e desative o acesso provisório aqui.</p>`;
}
function renderEquipe() {
  $("equipeOut").innerHTML = `<h3>Administradores cadastrados <small>${S.admins.length}</small></h3>
  <table class="t"><thead><tr><th>Nome</th><th>Nível</th><th>Status</th><th></th></tr></thead><tbody>${S.admins.map(a => `
    <tr class="${a.ativo ? "" : "off"}"><td><b>${esc(a.nome)}</b>${a.bootstrap ? `<span class="ex">provisório</span>` : ""}${a.id === S.me.uid ? `<span class="ex" style="color:var(--ok)">você</span>` : ""}<small>${esc(a.email)}</small></td>
    <td><select data-chg="nivel" data-id="${esc(a.id)}" ${a.id === S.me.uid ? "disabled" : ""}><option value="master" ${a.nivel === "master" ? "selected" : ""}>Admin Master</option><option value="producao" ${a.nivel === "producao" ? "selected" : ""}>Produção</option></select></td>
    <td><span class="pill ${a.ativo ? "ok" : "bad"}">${a.ativo ? "Ativo" : "Desativado"}</span></td>
    <td><div class="ac"><button class="ghost" data-act="admTog" data-id="${esc(a.id)}" type="button">${a.ativo ? "Desativar" : "Ativar"}</button><button class="ghost danger" data-act="admDel" data-id="${esc(a.id)}" type="button">Remover</button></div></td></tr>`).join("")}</tbody></table>`;
}

/* ================================================================== FORMULÁRIOS */
// desabilita o botão enquanto envia
async function enviando(form, rotulo, tarefa) {
  const b = form.querySelector("button.btn"), antes = b.textContent;
  let st = form.querySelector(".up-status");
  if (!st) { st = document.createElement("p"); st.setAttribute("role", "status"); st.setAttribute("aria-live", "polite"); form.appendChild(st); }
  const aviso = (t, cls = "") => { st.textContent = t; st.className = "up-status " + cls; st.hidden = !t; };
  b.disabled = true; b.textContent = rotulo; aviso("");
  setRot = t => { b.textContent = t; aviso(t); };
  try { await tarefa(); aviso("✓ Concluído.", "ok"); }
  catch (e) { console.error(e); const m = msgErro(e); aviso("✗ " + m, "erro"); toast(m); }
  finally { setRot = null; b.disabled = false; b.textContent = antes; }
}
const FORMS = {
  cfg: async f => {
    const v = Object.fromEntries(new FormData(f));
    if (v.pixChave.trim() && !v.pixNome.trim()) return toast("Informe também o nome do recebedor do Pix.");
    try {
      await setDoc(doc(db, "config", "geral"), { diasPorPedido: Math.max(1, Number(v.dias) || 3), whatsapp: String(v.whats).replace(/\D/g, ""), pixChave: v.pixChave.trim(), pixNome: v.pixNome.trim(), pixCidade: v.pixCidade.trim() }, { merge: true });
      limparForm("cfg"); toast("Configurações salvas ✓");
    } catch (e) { toast(msgErro(e)); }
  },
  opAdd: async f => {
    const v = Object.fromEntries(new FormData(f)), tipo = f.dataset.tipo, key = f.dataset.key;
    try {
      const r = doc(collection(db, "opcoes")), b = writeBatch(db);
      const x = { tipo, nome: v.nome.trim(), desc: v.desc.trim(), valor: Number(v.valor) || 0, diasExtras: diasExtrasDe(v), ativo: true };
      if (tipo === "tamanho" && Number(v.alturaCm) > 0) x.alturaCm = Number(v.alturaCm);
      if (tipo === "filamento") x.semEstoque = gravarEstoque(b, r.id, v, false);
      b.set(r, x); await b.commit(); limparForm(key); toast("Opção adicionada ✓");
    } catch (e) { toast(msgErro(e)); }
  },
  custos: async f => {
    const v = Object.fromEntries(new FormData(f)), num = s => s === "" ? deleteField() : Math.max(0, Number(s) || 0);
    await enviando(f, "Salvando…", async () => { await updateDoc(doc(db, "pedidos", f.dataset.id), { custoMaterial: num(v.material), custoOutros: num(v.outros), custoObs: v.nota.trim() }); toast("Custos salvos ✓"); });
  },
  progAdd: async f => {
    const p = achaPed(f.dataset.id); if (!p) return;
    const fd = new FormData(f), fotos = fd.getAll("fotos").filter(x => x.size), k = chaveTk(p);
    if (!fotos.length) return toast("Escolha ao menos uma foto.");
    await enviando(f, "Enviando…", async () => {
      for (const [i, file] of fotos.entries()) {
        setRot?.(`Preparando foto ${i + 1}/${fotos.length}…`);
        const p = await fotoParaDataUrl(file, { maxBytes: 260 * 1024 });
        const path = `progresso/${k}/${Date.now()}_${i}.jpg`; // só um identificador: a imagem fica no documento
        await addDoc(collection(db, "tickets_publicos", k, "progresso"), { url: p.dataUrl, path, etapa: fd.get("etapa"), legenda: String(fd.get("legenda") || "").trim(), criadoEm: serverTimestamp() });
      }
      f.reset(); toast("Diário atualizado — o cliente já pode ver ✓");
    });
  },
  catAdd: async f => {
    const fd = new FormData(f), foto = fd.get("foto");
    if (!foto?.size) return toast("Envie a foto do modelo.");
    await enviando(f, "Enviando…", async () => {
      const x = { nome: String(fd.get("nome")).trim(), desc: String(fd.get("desc") || "").trim(), valor: Number(fd.get("valor")) || 0, diasExtras: diasExtrasDe({ diasExtras: fd.get("diasExtras") }), ativo: true, criadoEm: serverTimestamp(), ...await subirFoto(foto, "catalogo") };
      await addDoc(collection(db, "catalogo"), x); f.reset(); toast("Modelo adicionado ao catálogo ✓");
    });
  },
  portAdd: async f => {
    const fd = new FormData(f), foto = fd.get("foto"), crua = fd.get("fotoCrua"), yt = String(fd.get("youtube") || "").trim();
    if (!foto?.size && !ytId(yt)) return toast("Envie a foto pronta ou informe uma URL válida do YouTube.");
    if (yt && !ytId(yt)) return toast("URL do YouTube inválida.");
    await enviando(f, "Publicando…", async () => {
      const txt = k => String(fd.get(k) || "").trim();
      const x = { titulo: txt("titulo"), descricao: txt("descricao"), altura: txt("altura"), camada: txt("camada"), categorias: Object.keys(CATS).filter(c => fd.get("cat_" + c)), destaque: !!fd.get("destaque"), criadoEm: serverTimestamp() };
      if (yt) x.youtube = yt;
      if (foto?.size) Object.assign(x, await subirFoto(foto));
      if (crua?.size) { const c = await subirFoto(crua); x.fotoCruaUrl = c.fotoUrl; x.fotoCruaPath = c.fotoPath; }
      await addDoc(collection(db, "portfolio"), x); f.reset(); toast("Peça publicada ✓");
    });
  },
  cupAdd: async f => {
    const v = Object.fromEntries(new FormData(f)), id = cupomKey(v.codigo);
    if (id.length < 3) return toast("O código precisa de ao menos 3 letras ou números.");
    await enviando(f, "Criando…", async () => {
      const r = doc(db, "cupons", id);
      if ((await getDoc(r)).exists()) throw new Error(`Já existe um cupom ${id}. Edite o existente ou escolha outro código.`);
      await setDoc(r, { codigo: id, ...dadosCupom(v.tipo, v, true), usos: 0, ativo: true, criadoEm: serverTimestamp() });
      f.reset(); toast(`Cupom ${id} criado ✓`);
    });
  },
  avalAdd: async f => {
    const v = Object.fromEntries(new FormData(f));
    await enviando(f, "Publicando…", async () => {
      const x = { nome: v.nome.trim(), texto: v.texto.trim(), nota: Math.min(5, Math.max(1, Number(v.nota) || 5)), ativo: true, criadoEm: serverTimestamp() };
      if (v.peca.trim()) x.peca = v.peca.trim();
      if (!x.nome || !x.texto) throw new Error("Preencha o nome e o depoimento.");
      await addDoc(collection(db, "avaliacoes"), x); f.reset(); toast("Avaliação publicada ✓");
    });
  },
  chatSend: async (f) => {
    const texto = new FormData(f).get("texto").trim(), id = S.chatSel; if (!texto || !id) return;
    f.reset();
    try {
      await addDoc(collection(db, "chats", id, "mensagens"), { de: "admin", texto, autor: S.me.nome, em: serverTimestamp() });
      await updateDoc(doc(db, "chats", id), { ultimaMsg: "Você: " + texto.slice(0, 110), ultimaEm: serverTimestamp(), naoLidasCliente: increment(1) });
    } catch (e) { toast(msgErro(e)); }
  },
  admAdd: async f => {
    const v = Object.fromEntries(new FormData(f)), email = v.email.trim().toLowerCase();
    if (v.senha && v.senha.length < 6) return toast("A senha precisa de ao menos 6 caracteres.");
    $("admBtn").disabled = true;
    const sapp = initializeApp(firebaseConfig, "sec-" + Date.now()); // instância secundária: não derruba a sua sessão
    try {
      const sauth = getAuth(sapp), convite = !v.senha;
      const senha = v.senha || crypto.randomUUID() + "Aa1";
      const cred = await createUserWithEmailAndPassword(sauth, email, senha);
      await setDoc(doc(db, "admins", cred.user.uid), { nome: v.nome.trim(), email, nivel: v.nivel, ativo: true, criadoEm: serverTimestamp(), criadoPor: S.me.uid });
      if (convite) await sendPasswordResetEmail(sauth, email);
      await signOut(sauth);
      f.reset(); toast(convite ? "Administrador criado — convite enviado por e-mail ✓" : "Administrador cadastrado ✓");
    } catch (e) { toast(msgErro(e)); }
    deleteApp(sapp).catch(() => { }); $("admBtn").disabled = false;
  }
};

// Diálogo genérico de formulário
function formDlg(titulo, campos, ok, label = "Salvar") {
  const d = $("dlgForm");
  d.innerHTML = `<form class="dform" id="dF"><h3>${esc(titulo)}</h3>${campos.map(c => {
    if (c.type === "cats") return `<div><label>${esc(c.label)}</label><div class="catboxes">${Object.entries(CATS).map(([k, n]) => `<label><input type="checkbox" name="cat_${k}" ${c.value.includes(k) ? "checked" : ""}>${n}</label>`).join("")}</div></div>`;
    if (c.type === "check") return `<div class="catboxes"><label><input type="checkbox" name="${c.k}" ${c.value ? "checked" : ""}>${esc(c.label)}</label></div>`;
    if (c.type === "textarea") return `<label>${esc(c.label)}<textarea name="${c.k}" rows="3">${esc(c.value)}</textarea></label>`;
    if (c.type === "file") return `<label>${esc(c.label)}<input type="file" name="${c.k}" accept="${ACCEPT_FOTO}"></label>`;
    return `<label>${esc(c.label)}<input name="${c.k}" type="${c.type || "text"}" ${c.step ? `step="${c.step}" min="0"` : ""} value="${esc(c.value)}"></label>`;
  }).join("")}<div class="row"><button type="button" class="ghost" data-act="fechaDlg">Cancelar</button><button class="btn">${label}</button></div></form>`;
  d.showModal();
  $("dF").onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(e.target), v = {};
    for (const c of campos) {
      if (c.type === "cats") v.cats = Object.keys(CATS).filter(k => fd.get("cat_" + k));
      else if (c.type === "check") v[c.k] = !!fd.get(c.k);
      else v[c.k] = fd.get(c.k);
    }
    const b = e.submitter, antes = b?.textContent; if (b) b.disabled = true;
    let st = e.target.querySelector(".up-status");
    if (!st) { st = document.createElement("p"); st.setAttribute("role", "status"); st.setAttribute("aria-live", "polite"); e.target.insertBefore(st, e.target.querySelector(".row")); }
    const aviso = (t, cls = "") => { st.textContent = t; st.className = "up-status " + cls; st.hidden = !t; };
    aviso(""); setRot = t => { if (b) b.textContent = t; aviso(t); };
    try { await ok(v); d.close(); }
    catch (err) { console.error(err); const m = msgErro(err); aviso("✗ " + m, "erro"); toast(m); if (b) { b.disabled = false; b.textContent = antes; } }
    finally { setRot = null; }
  };
}
