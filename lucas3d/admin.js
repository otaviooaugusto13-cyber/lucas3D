// Lucas 3D — Painel ADM
// Login: "admin/admin" (provisório) ou e-mail/senha do Firebase Auth. Acesso real é decidido pelas REGRAS (coleção admins).
import {
  db, storage, auth, firebaseConfig, configurado, BOOT_EMAIL, BOOT_PASS,
  brl, esc, ytId, ATIVOS, PROD, PAG, TIPOS, CATS, dataBR, dataHoraBR, horaBR, safeName, foneWa, WHATSAPP
} from "./firebase.js";
import { initializeApp, deleteApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged, sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection, doc, getDoc, getDocs, addDoc, setDoc, updateDoc, deleteDoc, writeBatch, onSnapshot, query, orderBy,
  serverTimestamp, increment, deleteField
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { ref, uploadBytes, getDownloadURL, deleteObject } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";

const $ = id => document.getElementById(id);
const S = { me: null, pedidos: [], chats: [], opcoes: [], port: [], admins: [], cfg: {}, view: "lista", tab: "fila", chatSel: null, msgs: [], detId: null };
let unsubs = [], unsubMsgs = null;
const isMaster = () => S.me?.nivel === "master";

function toast(m) {
  const t = $("toast"); t.textContent = m; t.classList.add("on");
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("on"), 3600);
}
function msgErro(e) {
  const c = e?.code || "";
  if (/invalid-credential|wrong-password|user-not-found|invalid-login/.test(c)) return "Usuário ou senha inválidos.";
  if (c === "auth/email-already-in-use") return "Este e-mail já tem cadastro no Firebase Authentication.";
  if (c === "auth/weak-password") return "Senha fraca: use ao menos 6 caracteres.";
  if (c === "auth/operation-not-allowed") return "Ative o provedor E-mail/Senha no Firebase Authentication.";
  if (c === "auth/too-many-requests") return "Muitas tentativas. Aguarde um instante.";
  if (c === "permission-denied") return "Sem permissão (confira se as regras foram publicadas e seu nível de acesso).";
  return e?.message || "Erro inesperado.";
}

/* ================================================================== LOGIN */
if (!configurado) $("loginErr").textContent = "Firebase não configurado: preencha o firebaseConfig em firebase.js.";

$("loginForm").onsubmit = async e => {
  e.preventDefault(); $("loginErr").textContent = "";
  if (!configurado) return;
  const u = $("lu").value.trim(), p = $("lp").value;
  $("lbtn").disabled = true;
  try {
    if (u.includes("@")) await signInWithEmailAndPassword(auth, u, p);
    else if (u.toLowerCase() === "admin" && p === "admin") await entrarProvisorio();
    else throw Object.assign(new Error("Para outros administradores, entre com o e-mail cadastrado."), { code: "x" });
  } catch (err) { $("loginErr").textContent = msgErro(err); }
  $("lbtn").disabled = false;
};
// "admin/admin" → conta técnica do Firebase Auth (criada automaticamente no 1º uso)
async function entrarProvisorio() {
  try { await signInWithEmailAndPassword(auth, BOOT_EMAIL, BOOT_PASS); }
  catch (e) {
    if (/user-not-found|invalid-credential|invalid-login/.test(e.code)) {
      try { await createUserWithEmailAndPassword(auth, BOOT_EMAIL, BOOT_PASS); }
      catch (e2) {
        if (e2.code === "auth/email-already-in-use") throw Object.assign(new Error("O acesso provisório admin/admin já foi desativado. Entre com seu e-mail."), { code: "x" });
        throw e2;
      }
    } else throw e;
  }
}
$("sair").onclick = () => signOut(auth);

if (configurado) onAuthStateChanged(auth, async u => {
  parar();
  if (!u) { $("login").hidden = false; $("painel").hidden = true; S.me = null; return; }
  try {
    let s = await getDoc(doc(db, "admins", u.uid));
    if (!s.exists() && u.email === BOOT_EMAIL) {
      await setDoc(doc(db, "admins", u.uid), { nome: "Admin provisório", email: u.email, nivel: "master", ativo: true, bootstrap: true, criadoEm: serverTimestamp() });
      s = await getDoc(doc(db, "admins", u.uid));
    }
    if (!s.exists() || s.data().ativo !== true) {
      await signOut(auth);
      $("loginErr").textContent = "Este usuário não tem acesso ao painel (ou foi desativado).";
      return;
    }
    S.me = { uid: u.uid, ...s.data() };
    iniciar();
  } catch (err) {
    await signOut(auth); $("loginErr").textContent = msgErro(err);
  }
});

function parar() { unsubs.forEach(f => f()); unsubs = []; if (unsubMsgs) unsubMsgs(); unsubMsgs = null; S.chatSel = null; }
const sub = (q, fn) => unsubs.push(onSnapshot(q, fn, e => { console.error(e); toast(msgErro(e)); }));

function iniciar() {
  $("login").hidden = true; $("painel").hidden = false;
  $("quem").innerHTML = `<b>${esc(S.me.nome)}</b> · ${S.me.nivel === "master" ? "Admin Master" : "Produção"}`;
  $("bootAviso").hidden = !S.me.bootstrap;
  document.querySelectorAll("[data-master]").forEach(b => b.hidden = !isMaster());
  $("fst").innerHTML = [["todos", "Todos"], ["ativos", "Em andamento"], ...PROD.map(p => [p, p])].map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join("");
  trocarAba("fila");

  sub(query(collection(db, "pedidos"), orderBy("criadoEm", "asc")), s => { S.pedidos = s.docs.map(d => ({ id: d.id, ...d.data() })); renderFila(); renderKpis(); renderChatList(); refreshDet(); });
  sub(query(collection(db, "chats"), orderBy("ultimaEm", "desc")), s => { S.chats = s.docs.map(d => ({ id: d.id, ...d.data() })); renderChatList(); autoLer(); });
  if (isMaster()) {
    sub(collection(db, "opcoes"), s => { S.opcoes = s.docs.map(d => ({ id: d.id, ...d.data() })); renderPrecos(); });
    sub(doc(db, "config", "geral"), s => { S.cfg = s.data() || {}; renderPrecos(); });
    sub(query(collection(db, "portfolio"), orderBy("criadoEm", "desc")), s => { S.port = s.docs.map(d => ({ id: d.id, ...d.data() })); renderPort(); });
    sub(collection(db, "admins"), s => { S.admins = s.docs.map(d => ({ id: d.id, ...d.data() })); renderEquipe(); });
  }
}

/* ================================================================== ABAS / EVENTOS */
function trocarAba(t) {
  S.tab = t;
  document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === t));
  document.querySelectorAll(".tab").forEach(s => s.hidden = s.id !== "t-" + t);
  if (t === "chat") autoLer();
}
$("tabs").onclick = e => { const b = e.target.closest("[data-tab]"); if (b && !b.hidden) trocarAba(b.dataset.tab); };

const ACTS = {
  view: (d) => { S.view = d.v; document.querySelectorAll("[data-act=view]").forEach(b => b.classList.toggle("on", b.dataset.v === d.v)); renderFila(); },
  fechaDlg: () => $("dlg").close(),
  det: d => { S.detId = d.id; const p = S.pedidos.find(x => x.id === d.id); if (!p) return; $("dlg").className = "wide"; $("dlg").innerHTML = `<div style="padding:8px">${cardPedido(p)}</div>`; $("dlg").showModal(); resolverImgs($("dlg")); },
  mov: async d => {
    const p = S.pedidos.find(x => x.id === d.id); if (!p) return;
    const i = PROD.indexOf(p.producao) + Number(d.d); if (i < 0 || i >= PROD.length) return;
    await salvarPedido(p, { producao: PROD[i] });
  },
  verImg: async d => { const u = await urlDe(d.path); if (!u) return toast("Não consegui abrir a foto."); $("dlgImg").innerHTML = `<img src="${esc(u)}" alt="Referência">`; $("dlgImg").showModal(); },
  chatPed: d => {
    const p = S.pedidos.find(x => x.id === d.id), c = chatDoPedido(p);
    if (!c) return toast("O cliente ainda não abriu o chat — use o WhatsApp.");
    $("dlg").close(); trocarAba("chat"); abrirConversa(c.id);
  },
  verPed: d => { $("dlg").close?.(); trocarAba("fila"); $("busca").value = d.tk; S.busca = d.tk; renderFila(); },
  delPed: async d => {
    const p = S.pedidos.find(x => x.id === d.id); if (!p || !confirm(`Excluir o pedido ${p.ticket} de ${p.nome}? Isso não pode ser desfeito.`)) return;
    const b = writeBatch(db); b.delete(doc(db, "pedidos", p.id)); b.delete(doc(db, "tickets_publicos", p.ticket.replace("#", "")));
    try { await b.commit(); $("dlg").close?.(); toast("Pedido excluído."); } catch (e) { toast(msgErro(e)); }
  },
  selChat: d => abrirConversa(d.id),
  desativaBoot: async () => {
    const outros = S.admins.filter(a => a.nivel === "master" && a.ativo && !a.bootstrap);
    if (!outros.length) return alert("Antes, cadastre pelo menos um Admin Master com seu e-mail na aba Equipe.");
    if (!confirm("Desativar o login admin/admin para sempre? Você será desconectado.")) return;
    try {
      await setDoc(doc(db, "config", "seguranca"), { bootstrapDesativado: true });
      await updateDoc(doc(db, "admins", S.me.uid), { ativo: false });
      await signOut(auth);
    } catch (e) { toast(msgErro(e)); }
  },
  // preços
  opEdit: d => {
    const o = S.opcoes.find(x => x.id === d.id); if (!o) return;
    formDlg("Editar opção", [{ k: "nome", label: "Nome", value: o.nome }, { k: "desc", label: "Descrição curta", value: o.desc || "" }, { k: "valor", label: "Acréscimo (R$)", type: "number", step: "0.01", value: o.valor || 0 }],
      v => updateDoc(doc(db, "opcoes", o.id), { nome: v.nome.trim(), desc: v.desc.trim(), valor: Number(v.valor) || 0, exemplo: false }));
  },
  opTog: d => { const o = S.opcoes.find(x => x.id === d.id); return updateDoc(doc(db, "opcoes", d.id), { ativo: !o.ativo }).catch(e => toast(msgErro(e))); },
  opDel: async d => { const o = S.opcoes.find(x => x.id === d.id); if (confirm(`Excluir "${o.nome}"?`)) await deleteDoc(doc(db, "opcoes", d.id)).catch(e => toast(msgErro(e))); },
  seed: async () => {
    if (!confirm("Isto cria opções de EXEMPLO com valores FICTÍCIOS (marcadas como “exemplo”). Edite os valores reais em seguida. Continuar?")) return;
    const ex = [["tamanho", "15 cm", "Compacto, ótimo para mesa", 80], ["tamanho", "22 cm", "Tamanho clássico de action figure", 140], ["tamanho", "30 cm", "Peça de destaque na estante", 230],
      ["filamento", "Filamento Preto", "Acabamento sóbrio", 0], ["filamento", "Filamento Vermelho", "Cor sólida vibrante", 10], ["filamento", "Colorido / Multi-cor", "Combinação de cores na mesma peça", 40],
      ["qualidade", "Padrão", "Equilíbrio entre prazo e detalhe", 0], ["qualidade", "Alta Definição", "Camadas mais finas", 40], ["qualidade", "Ultra / Premium", "Máximo detalhe possível", 90],
      ["lixamento", "Sem lixamento", "Impressão crua", 0], ["lixamento", "Com lixamento e primer", "Superfície lisa, pronta para pintar", 50],
      ["pintura", "Sem pintura", "Cor do filamento", 0], ["pintura", "Pintado à mão", "Pintura artística com detalhes", 120]];
    const b = writeBatch(db); ex.forEach(([tipo, nome, desc, valor]) => b.set(doc(collection(db, "opcoes")), { tipo, nome, desc, valor, ativo: true, exemplo: true }));
    try { await b.commit(); toast("Opções de exemplo criadas — ajuste os valores."); } catch (e) { toast(msgErro(e)); }
  },
  // portfólio
  ptEdit: d => {
    const p = S.port.find(x => x.id === d.id); if (!p) return;
    formDlg("Editar peça", [{ k: "titulo", label: "Título", value: p.titulo }, { k: "descricao", label: "Descrição", type: "textarea", value: p.descricao || "" }, { k: "youtube", label: "URL do YouTube", value: p.youtube || "" },
      { k: "cats", label: "Categorias", type: "cats", value: p.categorias || [] }, { k: "destaque", label: "⭐ Destaque na Home", type: "check", value: !!p.destaque }, { k: "foto", label: "Trocar foto (opcional)", type: "file" }],
      async v => {
        if (v.youtube.trim() && !ytId(v.youtube)) throw new Error("URL do YouTube inválida.");
        const x = { titulo: v.titulo.trim(), descricao: v.descricao.trim(), youtube: v.youtube.trim(), categorias: v.cats, destaque: v.destaque };
        if (v.foto?.size) { Object.assign(x, await subirFoto(v.foto)); if (p.fotoPath) deleteObject(ref(storage, p.fotoPath)).catch(() => { }); }
        if (!x.youtube) x.youtube = deleteField();
        await updateDoc(doc(db, "portfolio", p.id), x);
      });
  },
  ptStar: d => { const p = S.port.find(x => x.id === d.id); return updateDoc(doc(db, "portfolio", d.id), { destaque: !p.destaque }).catch(e => toast(msgErro(e))); },
  ptDel: async d => {
    const p = S.port.find(x => x.id === d.id); if (!confirm(`Excluir "${p.titulo}" do portfólio?`)) return;
    try { if (p.fotoPath) await deleteObject(ref(storage, p.fotoPath)).catch(() => { }); await deleteDoc(doc(db, "portfolio", p.id)); } catch (e) { toast(msgErro(e)); }
  },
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
  prod: (d, el) => { const p = S.pedidos.find(x => x.id === d.id); return salvarPedido(p, { producao: el.value }); },
  pag: (d, el) => mudarPagamento(S.pedidos.find(x => x.id === d.id), el.value),
  nivel: (d, el) => updateDoc(doc(db, "admins", d.id), { nivel: el.value }).catch(e => toast(msgErro(e)))
};
document.addEventListener("change", e => { const el = e.target.closest("[data-chg]"); if (el) CHG[el.dataset.chg](el.dataset, el); });
document.addEventListener("submit", e => {
  const f = e.target.closest("[data-form]"); if (!f) return;
  e.preventDefault(); FORMS[f.dataset.form](f, e);
});
$("ord").onchange = renderFila;
$("fst").onchange = renderFila;
$("busca").oninput = e => { S.busca = e.target.value; renderFila(); };
$("dlg").addEventListener("close", () => { S.detId = null; });
$("dlgImg").onclick = () => $("dlgImg").close();

/* ================================================================== PEDIDOS */
const ordem = d => d.criadoEm?.toMillis?.() ?? 0;
const espelho = (p, x) => ({ ticket: p.ticket, producao: x.producao ?? p.producao, pagamento: x.pagamento ?? p.pagamento, prazo: p.prazo, criadoEm: p.criadoEm });

// grava o pedido E o espelho público (tickets_publicos) na mesma operação
async function salvarPedido(p, campos) {
  const b = writeBatch(db);
  b.update(doc(db, "pedidos", p.id), campos);
  if (campos.producao || campos.pagamento) b.set(doc(db, "tickets_publicos", p.ticket.replace("#", "")), espelho(p, campos), { merge: true });
  try { await b.commit(); } catch (e) { toast(msgErro(e)); renderFila(); }
}
async function mudarPagamento(p, v) {
  if (v === "Aguardando Pagamento") return salvarPedido(p, { pagamento: v, valorPago: 0, pagoEm: deleteField() });
  if (v === "Pago Integral") return salvarPedido(p, { pagamento: v, valorPago: p.total, pagoEm: p.pagoEm || serverTimestamp() });
  formDlg(`Sinal de ${p.ticket}`, [{ k: "valor", label: `Valor do sinal recebido (total do pedido: ${brl(p.total)})`, type: "number", step: "0.01", value: p.valorPago || Math.round(p.total / 2) }],
    v2 => { const n = Number(v2.valor); if (!(n >= 0) || n > p.total) throw new Error("Informe um valor entre 0 e o total do pedido."); return salvarPedido(p, { pagamento: "Sinal Pago", valorPago: n, pagoEm: p.pagoEm || serverTimestamp() }); },
    "Confirmar sinal");
  renderFila(); // desfaz a seleção visual caso cancele
}
const chatDoPedido = p => S.chats.find(c => c.id === p.chatId) || S.chats.find(c => c.ticket && c.ticket === p.ticket);

function renderKpis() {
  const P = S.pedidos;
  const ativos = P.filter(p => ATIVOS.includes(p.producao)).length;
  const aguardando = P.filter(p => p.pagamento === "Aguardando Pagamento").length;
  const pagos = P.filter(p => p.pagamento !== "Aguardando Pagamento" && ATIVOS.includes(p.producao)).length;
  const receita = P.reduce((s, p) => s + (p.valorPago ?? (p.pagamento === "Pago Integral" ? p.total : 0)), 0);
  $("kpis").innerHTML = [["Pedidos ativos na fila", ativos, "var(--amber)"], ["Aguardando pagamento", aguardando, "var(--warn)"], ["Pagos / em produção", pagos, "var(--vio)"], ["Receita confirmada", brl(receita), "var(--ok)"]]
    .map(([t, v, c]) => `<div class="glass kpi" style="--c:${c}"><small>${t}</small><strong>${v}</strong></div>`).join("");
}
function filtrados() {
  const q = (S.busca || "").toLowerCase().trim(), st = $("fst").value;
  let l = S.pedidos.filter(p => !q || [p.ticket, p.nome, p.fone].some(x => String(x || "").toLowerCase().includes(q)));
  const base = [...l].sort((a, b) => ordem(a) - ordem(b));
  if ($("ord").value === "pago") {
    const pagos = base.filter(p => p.pagoEm).sort((a, b) => a.pagoEm.toMillis() - b.pagoEm.toMillis());
    l = [...pagos, ...base.filter(p => !p.pagoEm)];
  } else l = base;
  return { tudo: l, lista: l.filter(p => st === "todos" ? true : st === "ativos" ? ATIVOS.includes(p.producao) : p.producao === st) };
}
function checklist(p) {
  const it = TIPOS.filter(t => p.specs?.[t.id]).map(t => ({ k: t.id, t: `${t.curto}: ${p.specs[t.id].nome}` }));
  if (p.referencias?.length) it.push({ k: "refs", t: `Fotos de referência conferidas (${p.referencias.length})` });
  return it.map(i => `<label class="chk"><input type="checkbox" data-chg="chk" data-id="${p.id}" data-k="${i.k}" ${p.checklist?.[i.k] ? "checked" : ""}><span>${esc(i.t)}</span></label>`).join("");
}
function cardPedido(p) {
  const cls = p.pagamento === "Pago Integral" ? "ok" : p.pagamento === "Sinal Pago" ? "vio" : "warn";
  return `<article class="glass pedido">
    <header><div><b class="tk">${esc(p.ticket)}</b> <span class="pill ${cls}">${esc(p.pagamento)}</span></div><span class="meta">${dataHoraBR(p.criadoEm)} · prazo ${dataBR(p.prazo)}</span></header>
    <div class="cli"><b>${esc(p.nome)}</b> · <a href="https://wa.me/${foneWa(p.fone)}" target="_blank" rel="noopener">${esc(p.fone)}</a></div>
    <div class="vals"><strong>${brl(p.total)}</strong><small>recebido: ${brl(p.valorPago ?? (p.pagamento === "Pago Integral" ? p.total : 0))}</small></div>
    <div class="chks">${checklist(p)}</div>
    ${p.obs ? `<p class="obs">${esc(p.obs)}</p>` : ""}
    ${p.referencias?.length ? `<div class="refs">${p.referencias.map(x => `<button type="button" class="ref" data-act="verImg" data-path="${esc(x)}" aria-label="Ampliar referência"><img data-path="${esc(x)}" alt=""></button>`).join("")}</div>` : ""}
    <div class="ctrl">
      <label>Pagamento<select data-chg="pag" data-id="${p.id}">${PAG.map(x => `<option ${x === p.pagamento ? "selected" : ""}>${x}</option>`).join("")}</select></label>
      <label>Produção<select data-chg="prod" data-id="${p.id}">${PROD.map(x => `<option ${x === p.producao ? "selected" : ""}>${x}</option>`).join("")}</select></label>
    </div>
    <div class="acts">
      <button class="ghost" data-act="chatPed" data-id="${p.id}" type="button">💬 Responder no chat</button>
      <a class="ghost" target="_blank" rel="noopener" href="https://wa.me/${foneWa(p.fone)}?text=${encodeURIComponent(`Olá ${p.nome}! Sobre o seu pedido ${p.ticket}: `)}">🟢 WhatsApp</a>
      ${isMaster() ? `<button class="ghost danger" data-act="delPed" data-id="${p.id}" type="button">Excluir</button>` : ""}
    </div></article>`;
}
function renderFila() {
  const { tudo, lista } = filtrados();
  if (!S.pedidos.length) { $("filaOut").innerHTML = `<p class="vazio">Nenhum pedido ainda. Quando um cliente confirmar um orçamento no site, ele aparece aqui em tempo real.</p>`; return; }
  if (S.view === "kanban") {
    $("filaOut").innerHTML = `<div class="kanban">${PROD.map(col => {
      const itens = tudo.filter(p => p.producao === col);
      return `<div class="kcol" data-col="${esc(col)}"><h4>${col}<span>${itens.length}</span></h4>${itens.map(p => `
        <div class="kcard" draggable="true" data-id="${p.id}">
          <div class="row2"><b>${esc(p.ticket)}</b><span class="pill ${p.pagamento === "Pago Integral" ? "ok" : p.pagamento === "Sinal Pago" ? "vio" : "warn"}">${p.pagamento === "Aguardando Pagamento" ? "Aguarda" : p.pagamento === "Sinal Pago" ? "Sinal" : "Pago"}</span></div>
          <div>${esc(p.nome)}</div>
          <div class="row2"><span>${brl(p.total)} · ${dataBR(p.prazo)}</span>
            <span class="mv"><button data-act="mov" data-id="${p.id}" data-d="-1" type="button" aria-label="Etapa anterior">‹</button><button data-act="det" data-id="${p.id}" type="button" aria-label="Detalhes">⋯</button><button data-act="mov" data-id="${p.id}" data-d="1" type="button" aria-label="Próxima etapa">›</button></span></div>
        </div>`).join("") || `<p class="meta" style="padding:8px">—</p>`}</div>`;
    }).join("")}</div>`;
  } else {
    $("filaOut").innerHTML = lista.length ? `<div class="lista">${lista.map(cardPedido).join("")}</div>` : `<p class="vazio">Nenhum pedido encontrado com esses filtros.</p>`;
  }
  resolverImgs($("filaOut"));
}
// arrastar e soltar (Kanban)
let dragId = null;
document.addEventListener("dragstart", e => { const c = e.target.closest?.(".kcard"); if (c) { dragId = c.dataset.id; c.classList.add("drag"); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", dragId); } });
document.addEventListener("dragend", e => { e.target.closest?.(".kcard")?.classList.remove("drag"); document.querySelectorAll(".kcol.over").forEach(c => c.classList.remove("over")); });
document.addEventListener("dragover", e => { const c = e.target.closest?.(".kcol"); if (c) { e.preventDefault(); document.querySelectorAll(".kcol.over").forEach(x => x !== c && x.classList.remove("over")); c.classList.add("over"); } });
document.addEventListener("drop", e => {
  const c = e.target.closest?.(".kcol"); if (!c || !dragId) return;
  e.preventDefault(); c.classList.remove("over");
  const p = S.pedidos.find(x => x.id === dragId); dragId = null;
  if (p && p.producao !== c.dataset.col) salvarPedido(p, { producao: c.dataset.col });
});
function refreshDet() {
  if (!S.detId || !$("dlg").open) return;
  const p = S.pedidos.find(x => x.id === S.detId); if (!p) return $("dlg").close();
  $("dlg").innerHTML = `<div style="padding:8px">${cardPedido(p)}</div>`; resolverImgs($("dlg"));
}
// fotos de referência são privadas: URL é obtida com a sessão do ADM
const cacheUrl = new Map();
async function urlDe(path) {
  if (!cacheUrl.has(path)) cacheUrl.set(path, getDownloadURL(ref(storage, path)).catch(() => null));
  return cacheUrl.get(path);
}
async function resolverImgs(root) {
  for (const img of root.querySelectorAll("img[data-path]:not([src])")) { const u = await urlDe(img.dataset.path); if (u) img.src = u; else img.alt = "indisponível"; }
}

/* ================================================================== CHAT */
function renderChatList() {
  const nao = S.chats.reduce((s, c) => s + (c.naoLidasAdmin || 0), 0);
  $("badgeChat").hidden = !nao; $("badgeChat").textContent = nao;
  $("chatList").innerHTML = S.chats.length ? S.chats.map(c => `
    <button class="citem ${c.id === S.chatSel ? "on" : ""}" data-act="selChat" data-id="${c.id}" type="button">
      <span class="l1"><b>${esc(c.nome)}</b>${c.naoLidasAdmin ? `<span class="badge">${c.naoLidasAdmin}</span>` : `<small>${horaBR(c.ultimaEm)}</small>`}</span>
      ${c.ticket ? `<span class="pill vio" style="align-self:flex-start">${esc(c.ticket)}</span>` : ""}
      <small>${esc(c.ultimaMsg || "(sem mensagens)")}</small></button>`).join("") : `<p class="vazio" style="margin:8px">Nenhuma conversa ainda.</p>`;
}
function abrirConversa(id) {
  S.chatSel = id; renderChatList();
  const c = S.chats.find(x => x.id === id); if (!c) return;
  const p = S.pedidos.find(x => x.id !== undefined && (x.chatId === id || (c.ticket && x.ticket === c.ticket)));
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
  if (c?.naoLidasAdmin && S.tab === "chat") updateDoc(doc(db, "chats", c.id), { naoLidasAdmin: 0 }).catch(() => { });
}

/* ================================================================== PREÇOS */
function renderPrecos() {
  if (!isMaster()) return;
  const ativoFocus = document.activeElement?.closest?.("#t-precos");
  if (ativoFocus && ["INPUT", "TEXTAREA"].includes(document.activeElement.tagName) && document.activeElement.value) return; // não apagar o que está sendo digitado
  $("cfgBox").innerHTML = `<h3>Prazos e contato <small>aparecem no site</small></h3>
    <form class="form-row" data-form="cfg">
      <label>Dias médios por pedido<input name="dias" type="number" min="1" max="90" value="${esc(S.cfg.diasPorPedido ?? 3)}"></label>
      <label>WhatsApp do Lucas (DDI+DDD+número)<input name="whats" value="${esc(S.cfg.whatsapp || WHATSAPP)}" inputmode="numeric"></label>
      <button class="btn">Salvar</button>
      <button class="ghost" data-act="seed" type="button" style="height:46px">Popular opções iniciais (exemplo)</button>
    </form>`;
  $("precosOut").innerHTML = TIPOS.map(t => {
    const l = S.opcoes.filter(o => o.tipo === t.id).sort((a, b) => (a.valor || 0) - (b.valor || 0) || String(a.nome).localeCompare(b.nome));
    return `<div class="glass painel-card"><h3>${t.titulo} <small>${l.length} opç${l.length === 1 ? "ão" : "ões"}</small></h3>
      ${l.length ? `<table class="t"><thead><tr><th>Nome</th><th class="r">Acréscimo</th><th></th></tr></thead><tbody>${l.map(o => `
        <tr class="${o.ativo ? "" : "off"}"><td><b>${esc(o.nome)}</b>${o.exemplo ? `<span class="ex">exemplo</span>` : ""}<small>${esc(o.desc || "")}</small></td><td class="r">${brl(o.valor)}</td>
        <td><div class="ac"><button class="ghost" data-act="opTog" data-id="${o.id}" type="button">${o.ativo ? "Desativar" : "Ativar"}</button><button class="ghost" data-act="opEdit" data-id="${o.id}" type="button">Editar</button><button class="ghost danger" data-act="opDel" data-id="${o.id}" type="button">Excluir</button></div></td></tr>`).join("")}</tbody></table>` : `<p class="meta" style="margin-bottom:12px">Nenhuma opção cadastrada.</p>`}
      <form class="form-row" data-form="opAdd" data-tipo="${t.id}"><label>Nome<input name="nome" required maxlength="60"></label><label>Descrição curta<input name="desc" maxlength="120"></label><label>Acréscimo (R$)<input name="valor" type="number" step="0.01" min="0" value="0"></label><button class="btn">Adicionar</button></form></div>`;
  }).join("");
}

/* ================================================================== PORTFÓLIO */
async function subirFoto(file) {
  if (file.size > 10 * 1024 * 1024) throw new Error("A foto passa de 10 MB.");
  const path = `portfolio/${Date.now()}_${safeName(file.name)}`;
  await uploadBytes(ref(storage, path), file, { contentType: file.type });
  return { fotoUrl: await getDownloadURL(ref(storage, path)), fotoPath: path };
}
const thumbOf = p => p.fotoUrl || (ytId(p.youtube) ? `https://img.youtube.com/vi/${ytId(p.youtube)}/hqdefault.jpg` : "");
function renderPort() {
  $("portOut").innerHTML = S.port.length ? S.port.map(p => `
    <article class="glass pitem"><div class="ph">${thumbOf(p) ? `<img src="${esc(thumbOf(p))}" alt="" loading="lazy">` : ""}</div>
    <div class="bd"><h4>${p.destaque ? "⭐ " : ""}${esc(p.titulo)}</h4>
      <div class="tags">${(p.categorias || []).filter(c => CATS[c]).map(c => `<span class="tag">${CATS[c]}</span>`).join("")}${ytId(p.youtube) ? `<span class="tag">▶ vídeo</span>` : ""}</div>
      <div class="acts" style="margin-top:auto"><button class="ghost" data-act="ptStar" data-id="${p.id}" type="button">${p.destaque ? "Tirar destaque" : "Destacar"}</button><button class="ghost" data-act="ptEdit" data-id="${p.id}" type="button">Editar</button><button class="ghost danger" data-act="ptDel" data-id="${p.id}" type="button">Excluir</button></div></div></article>`).join("")
    : `<p class="vazio" style="grid-column:1/-1">Nenhuma peça publicada. Use o formulário acima.</p>`;
}

/* ================================================================== EQUIPE */
function renderEquipe() {
  $("equipeOut").innerHTML = `<h3>Administradores cadastrados <small>${S.admins.length}</small></h3>
  <table class="t"><thead><tr><th>Nome</th><th>Nível</th><th>Status</th><th></th></tr></thead><tbody>${S.admins.map(a => `
    <tr class="${a.ativo ? "" : "off"}"><td><b>${esc(a.nome)}</b>${a.bootstrap ? `<span class="ex">provisório</span>` : ""}${a.id === S.me.uid ? `<span class="ex" style="color:var(--ok)">você</span>` : ""}<small>${esc(a.email)}</small></td>
    <td><select data-chg="nivel" data-id="${a.id}" ${a.id === S.me.uid ? "disabled" : ""}><option value="master" ${a.nivel === "master" ? "selected" : ""}>Admin Master</option><option value="producao" ${a.nivel === "producao" ? "selected" : ""}>Produção</option></select></td>
    <td><span class="pill ${a.ativo ? "ok" : "bad"}">${a.ativo ? "Ativo" : "Desativado"}</span></td>
    <td><div class="ac"><button class="ghost" data-act="admTog" data-id="${a.id}" type="button">${a.ativo ? "Desativar" : "Ativar"}</button><button class="ghost danger" data-act="admDel" data-id="${a.id}" type="button">Remover</button></div></td></tr>`).join("")}</tbody></table>`;
}

/* ================================================================== FORMULÁRIOS */
const FORMS = {
  cfg: async f => {
    const v = Object.fromEntries(new FormData(f));
    try { await setDoc(doc(db, "config", "geral"), { diasPorPedido: Math.max(1, Number(v.dias) || 3), whatsapp: String(v.whats).replace(/\D/g, "") }, { merge: true }); toast("Configurações salvas ✓"); } catch (e) { toast(msgErro(e)); }
  },
  opAdd: async f => {
    const v = Object.fromEntries(new FormData(f));
    try { await addDoc(collection(db, "opcoes"), { tipo: f.dataset.tipo, nome: v.nome.trim(), desc: v.desc.trim(), valor: Number(v.valor) || 0, ativo: true }); f.reset(); toast("Opção adicionada ✓"); } catch (e) { toast(msgErro(e)); }
  },
  portAdd: async f => {
    const fd = new FormData(f), foto = fd.get("foto"), yt = String(fd.get("youtube") || "").trim();
    if (!foto?.size && !ytId(yt)) return toast("Envie uma foto ou informe uma URL válida do YouTube.");
    if (yt && !ytId(yt)) return toast("URL do YouTube inválida.");
    $("portBtn").disabled = true; $("portBtn").textContent = "Publicando…";
    try {
      const x = { titulo: String(fd.get("titulo")).trim(), descricao: String(fd.get("descricao") || "").trim(), categorias: Object.keys(CATS).filter(c => fd.get("cat_" + c)), destaque: !!fd.get("destaque"), criadoEm: serverTimestamp() };
      if (yt) x.youtube = yt;
      if (foto?.size) Object.assign(x, await subirFoto(foto));
      await addDoc(collection(db, "portfolio"), x); f.reset(); toast("Peça publicada ✓");
    } catch (e) { toast(msgErro(e)); }
    $("portBtn").disabled = false; $("portBtn").textContent = "Publicar";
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
  const d = $("dlg"); d.className = "";
  d.innerHTML = `<form class="dform" id="dF"><h3>${esc(titulo)}</h3>${campos.map(c => {
    if (c.type === "cats") return `<div><label>${esc(c.label)}</label><div class="catboxes">${Object.entries(CATS).map(([k, n]) => `<label><input type="checkbox" name="cat_${k}" ${c.value.includes(k) ? "checked" : ""}>${n}</label>`).join("")}</div></div>`;
    if (c.type === "check") return `<div class="catboxes"><label><input type="checkbox" name="${c.k}" ${c.value ? "checked" : ""}>${esc(c.label)}</label></div>`;
    if (c.type === "textarea") return `<label>${esc(c.label)}<textarea name="${c.k}" rows="3">${esc(c.value)}</textarea></label>`;
    if (c.type === "file") return `<label>${esc(c.label)}<input type="file" name="${c.k}" accept="image/*"></label>`;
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
    const b = e.submitter; if (b) b.disabled = true;
    try { await ok(v); d.close(); } catch (err) { toast(msgErro(err)); if (b) b.disabled = false; }
  };
}
