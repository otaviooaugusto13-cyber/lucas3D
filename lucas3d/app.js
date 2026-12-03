// Studio 3D — site público: showcase, portfólio, orçamento (referências ou catálogo), Pix, ticket, diário e chat
import {
  db, storage, configurado, WHATSAPP, brl, esc, ytId, ATIVOS, TIPOS, CATS, TABELA_BASE, dataBR, horaBR, ticketKey, safeName,
  alturaCm, diasExtrasDe, pixCopiaCola, copiar
} from "./firebase.js";
import {
  collection, getDocs, getDoc, doc, query, where, orderBy, runTransaction, serverTimestamp, Timestamp,
  onSnapshot, addDoc, updateDoc, setDoc, increment
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { prepararFoto, enviarFoto, msgFoto, ehErroDeFoto, comExt, tipoDe, ACCEPT_FOTO } from "./upload.js";

window.l3dOk = true; // avisa o index.html que o código carregou

const $ = id => document.getElementById(id);
const ls = {
  get: k => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* modo privado */ } },
  json: k => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch { return []; } }
};
const ETAPAS = ["Na Fila", "Imprimindo", "Lixando", "Pintando", "Pronto"];
const MAX_FOTOS = 6;
const MAX_COMPROVANTE = 8 * 1024 * 1024;

const S = {
  opts: {}, sel: {}, files: [], port: [], catalogo: [], modelo: null, modo: "refs", filtro: "todos",
  cfg: { dias: 3, whats: WHATSAPP, pixChave: "", pixNome: "", pixCidade: "" },
  ativos: 0, demo: false, estadoTabela: "carregando", refRegua: "lata",
  chatId: ls.get("l3d_chat") || crypto.randomUUID(),
  ticketChat: ""
};
ls.set("l3d_chat", S.chatId);

const seguro = async (fn, fb) => { try { return await fn(); } catch (e) { console.warn(e); return fb; } };
const TOAST = $("toast");
document.querySelectorAll("dialog").forEach(d => d.addEventListener("close", () => document.body.appendChild(TOAST)));
function toast(m) {
  const t = TOAST; t.textContent = m; t.classList.add("on");
  // com um <dialog> aberto, o aviso precisa estar dentro dele para aparecer por cima
  (document.querySelector("dialog[open]") || document.body).appendChild(t);
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("on"), 3400);
}
const waLink = txt => `https://wa.me/${S.cfg.whats}${txt ? "?text=" + encodeURIComponent(txt) : ""}`;

/* ------------------------------------------------------------------ navegação */
$("burger").onclick = () => document.body.classList.toggle("menu");
document.querySelectorAll(".links a").forEach(a => a.onclick = () => document.body.classList.remove("menu"));
document.querySelectorAll("dialog [data-close]").forEach(b => b.onclick = () => b.closest("dialog").close());
document.querySelectorAll("dialog.modal").forEach(d => d.addEventListener("click", e => { if (e.target === d) d.close(); }));
// barra de resumo (mobile) só aparece quando a seção de orçamento está na tela
new IntersectionObserver(([e]) => document.body.classList.toggle("calc-on", e.isIntersecting), { threshold: 0.02 })
  .observe($("orcamento"));
$("resumoToggle").onclick = () => {
  if (!matchMedia("(max-width:860px)").matches) return;
  const o = $("resumo").classList.toggle("open"); $("resumoToggle").setAttribute("aria-expanded", o);
};

/* ------------------------------------------------------------------ carga inicial */
async function carregar() {
  if (!configurado) {
    $("cfgAviso").hidden = false;
    S.estadoTabela = "semConfig";
    aplicarOpcoes([]);
    showcase();
    $("galeria").innerHTML = `<p class="vazio">Portfólio indisponível: configure o Firebase em <code>firebase.js</code>.</p>`;
    return;
  }
  const [cfg, opts, port, fila, cat] = await Promise.all([
    seguro(() => getDoc(doc(db, "config", "geral")), null),
    seguro(() => getDocs(query(collection(db, "opcoes"), where("ativo", "==", true))), null),
    seguro(() => getDocs(query(collection(db, "portfolio"), orderBy("criadoEm", "desc"))), null),
    seguro(() => getDocs(query(collection(db, "tickets_publicos"), where("producao", "in", ATIVOS))), null),
    seguro(() => getDocs(query(collection(db, "catalogo"), where("ativo", "==", true))), null)
  ]);
  if (cfg?.exists()) {
    const c = cfg.data();
    S.cfg.dias = Number(c.diasPorPedido) || 3;
    if (c.whatsapp) S.cfg.whats = String(c.whatsapp).replace(/\D/g, "");
    S.cfg.pixChave = c.pixChave || ""; S.cfg.pixNome = c.pixNome || ""; S.cfg.pixCidade = c.pixCidade || "";
  }
  $("optWa").href = waLink("Olá! Vim pelo site do Studio 3D.");

  const n = fila ? fila.size : null;
  S.ativos = n || 0;
  $("stFila").textContent = n === null ? "—" : n === 0 ? "Livre" : `${n} ${n === 1 ? "peça" : "peças"}`;
  $("stEspera").textContent = n === null ? "—" : `~${(n + 1) * S.cfg.dias} dias`;
  $("stDias").textContent = `${S.cfg.dias} ${S.cfg.dias === 1 ? "dia" : "dias"}`;

  S.catalogo = cat ? cat.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.nome).localeCompare(b.nome)) : [];
  const lista = opts ? opts.docs.map(d => ({ id: d.id, ...d.data() })) : [];
  S.estadoTabela = !opts ? "erro" : lista.length ? "ok" : "vazia";
  aplicarOpcoes(lista);

  S.port = port ? port.docs.map(d => ({ id: d.id, ...d.data() })) : [];
  renderGaleria();
  showcase();

  if (ls.get("l3d_nome") && ls.get("l3d_chat_on")) ouvirChat();
}

function aplicarOpcoes(lista) {
  TIPOS.forEach(t => S.opts[t.id] = []);
  lista.forEach(o => S.opts[o.tipo]?.push(o));
  TIPOS.forEach(t => {
    S.opts[t.id].sort((a, b) => (t.id === "tamanho" ? alturaCm(a) - alturaCm(b) : 0) || (a.valor || 0) - (b.valor || 0) || String(a.nome).localeCompare(b.nome));
    S.sel[t.id] = S.opts[t.id].find(o => !o.semEstoque) || null;
  });
  renderAvisoTabela(); renderGrupos(); renderCatalogo(); resumo();
}

/* ------------------------------------------------------------------ banco vazio: aviso + demonstração */
function renderAvisoTabela() {
  const el = $("avisoTabela"), e = S.estadoTabela;
  if (e === "ok" || e === "carregando") { el.hidden = true; return; }
  const txt = S.demo
    ? "<b>Modo demonstração.</b> Opções e valores fictícios, só para você conhecer o orçamento. O envio de pedidos fica desativado."
    : e === "erro" ? "<b>Não consegui carregar a tabela de preços.</b> Pode ser a conexão ou as regras do Firestore ainda não publicadas."
      : e === "semConfig" ? "<b>Orçamento em preparação.</b> O Firebase ainda não foi configurado."
        : "<b>A tabela de preços ainda está sendo preparada.</b> Você pode conhecer o orçamento em modo demonstração.";
  el.hidden = false;
  el.innerHTML = `<span>${txt}</span><div class="acoes">
    <button class="ghost" id="btnDemo" type="button">${S.demo ? "Sair da demonstração" : "👀 Ver demonstração"}</button>
</div>`;
  $("btnDemo").onclick = () => {
    S.demo = !S.demo; S.modelo = null;
    if (S.demo) { S.catalogoReal = S.catalogo; S.catalogo = CATALOGO_DEMO; } else S.catalogo = S.catalogoReal || [];
    aplicarOpcoes(S.demo ? TABELA_BASE : []);
  };
}
const CATALOGO_DEMO = [
  { id: "demo1", nome: "Guardião de Bancada", desc: "Modelo fictício de demonstração", valor: 30, diasExtras: 1 },
  { id: "demo2", nome: "Explorador Espacial", desc: "Modelo fictício de demonstração", valor: 45, diasExtras: 2 }
];

/* ------------------------------------------------------------------ hero: comparador cru x pintado */
// Ilustração original (não é uma peça real): o mesmo desenho com a paleta "filamento cru" ou "pintado"
function figura(pintado) {
  const c = pintado
    ? { capa: "#8e2145", corpo: "#3b4fb0", claro: "#6f86e8", metal: "#d9dde8", ouro: "#ffb53d", pele: "#f0b58c", escuro: "#1d2138", gema: "#4dffd0", base: "#2a2a36" }
    : { capa: "#8d8f99", corpo: "#a3a5ae", claro: "#b4b6be", metal: "#abadb6", ouro: "#b0b2bb", pele: "#adafb8", escuro: "#6e7079", gema: "#c2c4cb", base: "#767882" };
  const id = pintado ? "p" : "c";
  return `<svg viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><radialGradient id="bg-${id}" cx=".5" cy=".42" r=".7"><stop stop-color="${pintado ? "#33235a" : "#2b2c35"}"/><stop offset="1" stop-color="#0d0d14"/></radialGradient>
      <linearGradient id="luz-${id}" x1="0" x2="1"><stop stop-color="#fff" stop-opacity="${pintado ? .28 : .14}"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></linearGradient>
      <pattern id="camada-${id}" width="6" height="4" patternUnits="userSpaceOnUse"><path d="M0 3.4H6" stroke="#000" stroke-opacity=".3" stroke-width="1.1"/></pattern>
      <g id="forma-${id}"><path d="M150 152q-52 80-46 178l60-18 36 20 36-20 60 18q6-98-46-178z"/><path d="M164 146h72l14 92h-100z"/><path d="M164 238h32l-4 92h-36zM204 238h32l8 92h-36z"/><circle cx="200" cy="106" r="42"/><path d="M158 154l-34 76 22 10 34-62zM242 154l34 66-20 14-34-56z"/><path d="M112 340h176l14 30H98z"/></g></defs>
    <rect width="400" height="400" fill="url(#bg-${id})"/>
    <ellipse cx="200" cy="372" rx="128" ry="14" fill="#000" opacity=".5"/>
    <path d="M150 152q-52 80-46 178l60-18 36 20 36-20 60 18q6-98-46-178z" fill="${c.capa}"/>
    <path d="M164 238h32l-4 92h-36zM204 238h32l8 92h-36z" fill="${c.escuro}"/>
    <path d="M152 306h42l-2 28h-42zM206 306h42l4 28h-42z" fill="${c.metal}"/>
    <path d="M164 146h72l14 92h-100z" fill="${c.corpo}"/><path d="M164 146h36l-8 92h-42z" fill="${c.claro}"/>
    <path d="M152 226h96l2 16H150z" fill="${c.ouro}"/>
    <path d="M200 170l17 20-17 22-17-22z" fill="${c.gema}" stroke="${c.ouro}" stroke-width="4"/>
    <path d="M158 154l-34 76 22 10 34-62zM242 154l34 66-20 14-34-56z" fill="${c.corpo}"/>
    <circle cx="166" cy="157" r="20" fill="${c.metal}"/><circle cx="234" cy="157" r="20" fill="${c.metal}"/>
    <circle cx="135" cy="240" r="13" fill="${c.pele}"/><circle cx="268" cy="232" r="13" fill="${c.pele}"/>
    <path d="M264 92h9v150h-9z" fill="${c.metal}"/><path d="M268.500 66l10 28h-20z" fill="${c.metal}"/><path d="M250 214h37v9h-37z" fill="${c.ouro}"/>
    <circle cx="200" cy="106" r="42" fill="${c.metal}"/><path d="M174 102h52v30q-26 20-52 0z" fill="${c.pele}"/>
    <path d="M171 99h58v13h-58z" fill="${c.escuro}"/><circle cx="187" cy="105.500" r="3.500" fill="${c.gema}"/><circle cx="213" cy="105.500" r="3.500" fill="${c.gema}"/>
    <path d="M195 40q28 4 38 34-22-12-33-10z" fill="${c.capa}"/><path d="M196 63h8v36h-8z" fill="${c.ouro}"/>
    <path d="M112 340h176l14 30H98z" fill="${c.base}"/><path d="M112 340h176" stroke="${c.ouro}" stroke-width="3"/>
    <use href="#forma-${id}" fill="url(#luz-${id})"/>
    ${pintado ? "" : `<use href="#forma-${id}" fill="url(#camada-${id})"/>`}
  </svg>`;
}
function escolherDestaque() {
  const par = p => p.fotoUrl && p.fotoCruaUrl;
  return S.port.find(p => p.destaque && par(p)) || S.port.find(p => p.destaque) || S.port.find(par) || S.port[0] || null;
}
let animacao = 0;
function showcase() {
  const el = $("destaque"), p = escolherDestaque();
  cancelAnimationFrame(animacao);
  const comparar = !p || !!(p.fotoUrl && p.fotoCruaUrl);
  const badges = p
    ? [p.altura && ["Altura", p.altura], p.camada && ["Camada", p.camada], (p.categorias || []).includes("pintado") && ["Acabamento", "Pintura à mão"], (p.categorias || []).includes("crua") && ["Acabamento", "Impressão crua"]].filter(Boolean)
    : [["Altura", "22 cm"], ["Camada", "0,12 mm"], ["Acabamento", "Pintura à mão"]];
  const media = comparar
    ? `<div class="cmp" id="cmp" style="--pos:50%">
        <div class="cmp-l">${p ? `<img src="${esc(p.fotoUrl)}" alt="${esc(p.titulo)} com pintura artística">` : figura(true)}</div>
        <div class="cmp-l crua">${p ? `<img src="${esc(p.fotoCruaUrl)}" alt="${esc(p.titulo)} em impressão crua">` : figura(false)}</div>
        <span class="cmp-tag e">Impressão crua</span><span class="cmp-tag d">Pintura artística</span>
        <i class="cmp-linha" aria-hidden="true"><b>⇆</b></i>
        <input id="cmpRange" type="range" min="0" max="100" value="50" aria-label="Comparar impressão crua e pintura artística">
      </div>
      <div class="cmp-btns" role="group" aria-label="Alternar visualização">
        <button type="button" class="chip" data-pos="100">Crua</button><button type="button" class="chip on" data-pos="50">Comparar</button><button type="button" class="chip" data-pos="0">Pintada</button>
      </div>`
    : `<button class="dest-img" data-abrir="${esc(p.id)}" type="button" aria-label="Abrir ${esc(p.titulo)}"><img src="${esc(thumb(p))}" alt="${esc(p.titulo)}"></button>`;
  el.innerHTML = `<div class="sc-top"><span class="sc-tag">${!p ? "Ilustração demonstrativa" : p.destaque ? "⭐ Peça em destaque" : "Trabalho do portfólio"}</span></div>
    ${media}
    ${badges.length ? `<ul class="specs">${badges.map(([k, v]) => `<li><small>${k}</small><b>${esc(v)}</b></li>`).join("")}</ul>` : ""}
    <div class="dest-info"><h3>${p ? esc(p.titulo) : "Do filamento à peça de vitrine"}</h3>
      <p>${p ? esc((p.descricao || "").slice(0, 110)) : "Arraste o controle para ver a diferença que o lixamento e a pintura fazem."}</p>
      ${p ? `<div class="hero-cta mini"><button class="btn" data-parecido="${esc(p.id)}" type="button">Quero um parecido</button><button class="btn ghost" data-abrir="${esc(p.id)}" type="button">Ver detalhes</button></div>` : `<a class="btn" href="#orcamento">Começar a minha</a>`}</div>`;
  if (comparar) iniciarComparador();
}
function iniciarComparador() {
  const box = $("cmp"), range = $("cmpRange"); if (!box) return;
  const set = v => { box.style.setProperty("--pos", v + "%"); range.value = v; };
  const parar = () => { cancelAnimationFrame(animacao); animacao = 0; };
  range.oninput = () => { parar(); box.classList.remove("suave"); set(range.value); marcar(range.value); };
  const marcar = v => document.querySelectorAll("[data-pos]").forEach(b => b.classList.toggle("on", Number(b.dataset.pos) === Number(v)));
  document.querySelectorAll("[data-pos]").forEach(b => b.onclick = () => { parar(); box.classList.add("suave"); set(b.dataset.pos); marcar(b.dataset.pos); });
  range.onpointerdown = parar;
  // alternância suave de apresentação (uma ida e volta), interrompida assim que a pessoa interage
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const ini = performance.now() + 700;
  const passo = t => {
    const k = Math.min(1, Math.max(0, (t - ini) / 3600));
    set(50 + 32 * Math.sin(k * Math.PI * 2));
    animacao = k < 1 ? requestAnimationFrame(passo) : 0;
  };
  animacao = requestAnimationFrame(passo);
}

/* ------------------------------------------------------------------ portfólio */
const thumb = p => p.fotoUrl || p.fotoCruaUrl || (ytId(p.youtube) ? `https://img.youtube.com/vi/${ytId(p.youtube)}/hqdefault.jpg` : "");
const catTags = p => (p.categorias || []).filter(c => CATS[c]).map(c => `<span class="tag">${CATS[c]}</span>`).join("");

function renderGaleria() {
  const f = S.filtro;
  const lista = S.port.filter(p => f === "todos" ? true : f === "video" ? !!ytId(p.youtube) : (p.categorias || []).includes(f));
  if (!S.port.length) { $("galeria").innerHTML = `<p class="vazio">Em breve: novas peças do nosso estúdio aparecem aqui.</p>`; return; }
  if (!lista.length) { $("galeria").innerHTML = `<p class="vazio">Nenhuma peça nesta categoria ainda.</p>`; return; }
  $("galeria").innerHTML = lista.map(p => `
    <button class="pcard" data-id="${esc(p.id)}" type="button">
      <div class="ph"><img src="${esc(thumb(p))}" alt="${esc(p.titulo)}" loading="lazy"></div>
      ${ytId(p.youtube) ? `<span class="yt">▶ Vídeo</span>` : ""}
      <div class="cap"><h3>${esc(p.titulo)}</h3><div class="tags">${catTags(p)}</div></div>
    </button>`).join("");
}
$("filtros").onclick = e => {
  const b = e.target.closest("[data-f]"); if (!b) return;
  S.filtro = b.dataset.f;
  document.querySelectorAll("#filtros .chip").forEach(c => c.classList.toggle("on", c === b));
  renderGaleria();
};
$("galeria").onclick = e => { const c = e.target.closest("[data-id]"); if (c) abrirLightbox(c.dataset.id); };

function abrirLightbox(id) {
  const p = S.port.find(x => x.id === id); if (!p) return;
  const y = ytId(p.youtube);
  $("lbBody").innerHTML = `<div class="lb-in">
    <div class="lb-media">
      ${p.fotoUrl ? `<img src="${esc(p.fotoUrl)}" alt="${esc(p.titulo)}">` : ""}
      ${p.fotoCruaUrl ? `<figure><img src="${esc(p.fotoCruaUrl)}" alt="${esc(p.titulo)} antes da pintura"><figcaption>Antes: impressão crua</figcaption></figure>` : ""}
      ${y ? `<div class="player"><iframe src="https://www.youtube-nocookie.com/embed/${y}" title="${esc(p.titulo)}" allow="accelerometer;encrypted-media;picture-in-picture" allowfullscreen loading="lazy"></iframe></div>` : ""}
    </div>
    <div class="lb-info">
      <div class="tags">${catTags(p)}</div>
      <h3>${esc(p.titulo)}</h3>
      ${p.descricao ? `<p>${esc(p.descricao)}</p>` : ""}
      <button class="btn" data-parecido="${esc(p.id)}" type="button">Quero um parecido</button>
    </div></div>`;
  $("lb").showModal();
}
function verFoto(url, legenda) {
  $("lbBody").innerHTML = `<div class="lb-media"><img src="${esc(url)}" alt="${esc(legenda)}">${legenda ? `<p class="meta">${esc(legenda)}</p>` : ""}</div>`;
  $("lb").showModal();
}
$("lb").addEventListener("close", () => { $("lbBody").innerHTML = ""; }); // interrompe vídeo ao fechar
$("lbBody").onclick = e => { const b = e.target.closest("[data-parecido]"); if (b) querParecido(b.dataset.parecido); };
$("destaque").onclick = e => {
  const b = e.target.closest("[data-abrir]"); if (b) abrirLightbox(b.dataset.abrir);
  const q = e.target.closest("[data-parecido]"); if (q) querParecido(q.dataset.parecido);
};
function querParecido(id) {
  const p = S.port.find(x => x.id === id); if (!p) return;
  if ($("lb").open) $("lb").close();
  const base = `Quero uma peça parecida com: "${p.titulo}" (do portfólio).`;
  const o = $("obs"); o.value = o.value.includes(base) ? o.value : (base + (o.value ? "\n" + o.value : ""));
  $("orcamento").scrollIntoView({ behavior: "smooth" });
  toast("Referência adicionada às observações do orçamento ✓");
}

/* ------------------------------------------------------------------ calculadora */
const total = () => TIPOS.reduce((s, t) => s + (Number(S.sel[t.id]?.valor) || 0), 0) + (S.modo === "catalogo" ? Number(S.modelo?.valor) || 0 : 0);
const extras = () => TIPOS.reduce((s, t) => s + diasExtrasDe(S.sel[t.id]), 0) + (S.modo === "catalogo" ? diasExtrasDe(S.modelo) : 0);
const diasPrazo = (naFila = S.ativos) => (naFila + 1) * S.cfg.dias + extras();
const plural = n => `${n} ${n === 1 ? "dia" : "dias"}`;

function renderGrupos() {
  const aberto = S.estadoTabela === "ok" || S.demo;
  $("grupos").innerHTML = TIPOS.map((t, i) => `
    <section class="grupo"><h3><span class="n">${i + 1}</span>${t.titulo}</h3>
    <div class="opts" role="radiogroup" aria-label="${t.titulo}">${(S.opts[t.id] || []).map(o => `
      <button type="button" class="opt ${S.sel[t.id]?.id === o.id ? "on" : ""}" role="radio" aria-checked="${S.sel[t.id]?.id === o.id}" data-t="${t.id}" data-id="${esc(o.id)}" ${o.semEstoque ? "disabled" : ""}>
        <b>${esc(o.nome)}</b><small>${esc(o.desc || "")}</small><em>${o.semEstoque ? "Em reposição" : o.valor ? "+ " + brl(o.valor) : "incluso"}</em>
        ${diasExtrasDe(o) ? `<span class="dias">+${plural(diasExtrasDe(o))} no prazo</span>` : ""}
      </button>`).join("") || `<p class="vazio mini">${aberto ? "Sem opções neste item por enquanto." : "Disponível em breve."}</p>`}</div>
    ${t.id === "tamanho" ? `<div id="regua"></div>` : ""}</section>`).join("");
  renderRegua();
}
$("grupos").onclick = e => {
  const r = e.target.closest("[data-regua]");
  if (r) { S.refRegua = r.dataset.regua; return renderRegua(); }
  const b = e.target.closest("[data-t]"); if (!b) return;
  selecionar(b.dataset.t, b.dataset.id);
};
$("grupos").onkeydown = e => {
  const g = e.target.closest("g[data-t]");
  if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); selecionar(g.dataset.t, g.dataset.id); }
};
function selecionar(tipo, id) {
  const o = S.opts[tipo].find(x => x.id === id); if (!o || o.semEstoque) return;
  S.sel[tipo] = o;
  document.querySelectorAll(`.opt[data-t="${tipo}"]`).forEach(x => { const on = x.dataset.id === id; x.classList.toggle("on", on); x.setAttribute("aria-checked", on); });
  if (tipo === "tamanho") renderRegua();
  resumo();
}

/* régua visual de escala: tudo desenhado na mesma proporção (px por cm) */
const REFERENCIAS = {
  lata: { rotulo: "Lata 350 ml", cm: 12.2, larg: 6.6 },
  celular: { rotulo: "Celular", cm: 16, larg: 7.6 },
  a4: { rotulo: "Folha A4", cm: 29.7, larg: 21 }
};
function renderRegua() {
  const el = $("regua"); if (!el) return;
  const tams = (S.opts.tamanho || []).filter(o => alturaCm(o) > 0);
  if (!tams.length) { el.innerHTML = ""; return; }
  const rf = REFERENCIAS[S.refRegua];
  const maxCm = Math.ceil(Math.max(rf.cm, ...tams.map(alturaCm)) / 5) * 5;
  const base = 232, k = 200 / maxCm, col = 96, x0 = 44;
  const refW = Math.max(col, rf.larg * k + 30), W = x0 + refW + tams.length * col + 10;
  let eixo = "";
  for (let c = 0; c <= maxCm; c += 5) eixo += `<path d="M${x0 - 6} ${base - c * k}H${W - 6}" class="grade"/><text x="${x0 - 11}" y="${base - c * k + 4}" text-anchor="end">${c}</text>`;
  const cx = x0 + refW / 2, rw = rf.larg * k, rh = rf.cm * k, ry = base - rh;
  const objeto = S.refRegua === "lata"
    ? `<rect x="${cx - rw / 2}" y="${ry}" width="${rw}" height="${rh}" rx="${rw * .18}"/><path d="M${cx - rw / 2} ${ry + rh * .1}h${rw}M${cx - rw / 2} ${base - rh * .08}h${rw}"/>`
    : S.refRegua === "celular"
      ? `<rect x="${cx - rw / 2}" y="${ry}" width="${rw}" height="${rh}" rx="${rw * .16}"/><path d="M${cx - rw * .18} ${ry + 6}h${rw * .36}"/>`
      : `<path d="M${cx - rw / 2} ${ry}h${rw * .78}l${rw * .22} ${rw * .22}V${base}H${cx - rw / 2}z"/>`;
  const bonecos = tams.map((o, i) => {
    const h = alturaCm(o) * k, x = x0 + refW + i * col + col / 2, s = h / 100, on = S.sel.tamanho?.id === o.id;
    return `<g class="boneco ${on ? "on" : ""}" data-t="tamanho" data-id="${esc(o.id)}" tabindex="0" role="button" aria-label="Selecionar ${esc(o.nome)}">
      <rect class="alvo" x="${x - col / 2}" y="8" width="${col}" height="${base + 14}"/>
      <path transform="translate(${x} ${base - h}) scale(${s})" d="M0 0a12 12 0 1 1-.1 0zM-13 26h26l13 27-7 4-9-17 2 27 6 26v2h6v5H5l-5-28-5 28h-19v-5h6v-2l6-26 2-27-9 17-7-4z"/>
      <text x="${x}" y="${base - h - 7}" text-anchor="middle" class="cm">${alturaCm(o).toLocaleString("pt-BR")} cm</text>
      <text x="${x}" y="${base + 19}" text-anchor="middle">${esc(String(o.nome).slice(0, 13))}</text></g>`;
  }).join("");
  const sel = S.sel.tamanho, razao = sel && alturaCm(sel) ? alturaCm(sel) / rf.cm : 0;
  el.innerHTML = `<div class="regua glass">
    <div class="regua-top"><b>📏 Tamanho real, lado a lado</b><div class="regua-refs" role="group" aria-label="Objeto de comparação">${Object.entries(REFERENCIAS).map(([id, r]) => `<button type="button" class="chip ${id === S.refRegua ? "on" : ""}" data-regua="${id}">${r.rotulo}</button>`).join("")}</div></div>
    <div class="regua-rolo"><svg viewBox="0 0 ${W} ${base + 30}" style="max-width:${W * 1.35}px;min-width:${Math.min(W, 520)}px">${eixo}<path d="M${x0 - 6} ${base}H${W - 6}" class="chao"/>
      <g class="objeto">${objeto}<text x="${cx}" y="${ry - 7}" text-anchor="middle" class="cm">${rf.cm.toLocaleString("pt-BR")} cm</text><text x="${cx}" y="${base + 19}" text-anchor="middle">${rf.rotulo}</text></g>${bonecos}</svg></div>
    <p class="meta">${razao ? `<b>${esc(sel.nome)}</b> tem ${razao.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}× a altura de: ${rf.rotulo.toLowerCase()}. ` : ""}Escala em cm; medidas da referência são aproximadas.</p></div>`;
}

function resumo() {
  const t = total();
  const linhas = TIPOS.filter(x => S.sel[x.id]).map(x => `<li><span>${x.curto}</span><b>${esc(S.sel[x.id].nome)}${S.sel[x.id].valor ? ` · ${brl(S.sel[x.id].valor)}` : ""}</b></li>`);
  if (S.modo === "catalogo" && S.modelo) linhas.push(`<li><span>Modelo</span><b>${esc(S.modelo.nome)}${S.modelo.valor ? ` · ${brl(S.modelo.valor)}` : ""}</b></li>`);
  const temOpcao = TIPOS.some(x => S.sel[x.id]);
  if (temOpcao) {
    const d = diasPrazo();
    linhas.push(`<li class="prazo"><span>Prazo estimado</span><b>~${plural(d)} · até ${new Date(Date.now() + d * 864e5).toLocaleDateString("pt-BR")}${extras() ? `<small>inclui +${plural(extras())} das opções</small>` : ""}</b></li>`);
  }
  $("resumoLista").innerHTML = linhas.join("") || `<li class="vz">Nenhuma opção disponível ainda</li>`;
  $("total").textContent = $("totalMini").textContent = brl(t);
  $("parc").innerHTML = t ? `Pague em <b>3x de ${brl(t / 3)}</b> sem juros na maquininha` : `Pague em até <b>3x sem juros</b> na maquininha`;
  botaoEnviar();
}
function botaoEnviar() {
  const b = $("enviar");
  b.textContent = S.demo ? "Demonstração: envio desativado" : "Confirmar pedido";
  b.disabled = S.demo || !TIPOS.some(x => S.sel[x.id]);
}

/* referência: fotos próprias OU modelo do catálogo */
$("modos").onclick = e => { const b = e.target.closest("[data-modo]"); if (b) trocarModo(b.dataset.modo); };
function trocarModo(m) {
  S.modo = m;
  document.querySelectorAll("[data-modo]").forEach(b => { const on = b.dataset.modo === m; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
  $("modoRefs").hidden = m !== "refs"; $("modoCatalogo").hidden = m !== "catalogo";
  resumo();
}
function renderCatalogo() {
  const sel = S.modelo;
  $("modeloSel").innerHTML = sel ? `<div class="modelo-sel">✓ Referência escolhida: <b>${esc(sel.nome)}</b><button type="button" class="ghost" data-limpa>Trocar</button></div>` : "";
  $("catalogo").innerHTML = S.catalogo.length ? S.catalogo.map(m => `
    <button type="button" class="mcard ${sel?.id === m.id ? "on" : ""}" data-modelo="${esc(m.id)}" aria-pressed="${sel?.id === m.id}">
      <div class="ph">${m.fotoUrl ? `<img src="${esc(m.fotoUrl)}" alt="" loading="lazy">` : "<span>🗿</span>"}</div>
      <b>${esc(m.nome)}</b><small>${esc(m.desc || "")}</small>
      <em>${m.valor ? "+ " + brl(m.valor) : "sem acréscimo"}${diasExtrasDe(m) ? ` · +${plural(diasExtrasDe(m))}` : ""}</em></button>`).join("")
    : `<p class="vazio">O catálogo ainda está sendo montado. Por enquanto, envie suas próprias referências.</p>`;
}
$("modoCatalogo").onclick = e => {
  if (e.target.closest("[data-limpa]")) S.modelo = null;
  else {
    const b = e.target.closest("[data-modelo]"); if (!b) return;
    S.modelo = S.catalogo.find(m => m.id === b.dataset.modelo) || null;
    if (S.modelo) toast(`Modelo "${S.modelo.nome}" adicionado ao orçamento ✓`);
  }
  renderCatalogo(); resumo();
};

/* upload de referências */
const drop = $("drop");
let preparando = 0;
function statusRefs(msg, cls = "") {
  const el = $("refsStatus"); if (!el) return;
  el.textContent = msg; el.className = "up-status " + cls; el.hidden = !msg;
}
async function addFiles(list) {
  const avisos = [];
  for (const f of list) {
    if (S.files.length >= MAX_FOTOS) { avisos.push(`Máximo de ${MAX_FOTOS} fotos por pedido.`); break; }
    preparando++;
    try {
      statusRefs(`Preparando “${f.name}”…`);
      const p = await prepararFoto(f, { maxMB: 8 });   // valida formato, corrige orientação, reduz e comprime
      S.files.push({ id: crypto.randomUUID(), nome: p.nome, blob: p.blob, tipo: p.tipo, url: URL.createObjectURL(p.blob) });
      renderPrev();
    } catch (e) { console.warn(e); avisos.push(msgFoto(e, { publico: true })); }
    finally { preparando--; }
  }
  renderPrev();
  if (avisos.length) statusRefs("⚠ " + avisos.join(" "), "erro");
  else statusRefs(S.files.length ? `✓ ${S.files.length} foto${S.files.length > 1 ? "s" : ""} pronta${S.files.length > 1 ? "s" : ""} para enviar.` : "", "ok");
}
function renderPrev() {
  $("prev").innerHTML = S.files.map(f => `<div><img src="${f.url}" alt="Referência"><button type="button" data-rm="${f.id}" aria-label="Remover foto">×</button></div>`).join("");
}
$("refs").accept = ACCEPT_FOTO;
$("refs").onchange = e => { const lista = [...e.target.files]; e.target.value = ""; addFiles(lista); };
$("prev").onclick = e => {
  const b = e.target.closest("[data-rm]"); if (!b) return;
  const f = S.files.find(x => x.id === b.dataset.rm); if (f) URL.revokeObjectURL(f.url);
  S.files = S.files.filter(x => x.id !== b.dataset.rm); renderPrev();
  statusRefs(S.files.length ? `${S.files.length} foto${S.files.length > 1 ? "s" : ""} selecionada${S.files.length > 1 ? "s" : ""}.` : "");
};
["dragenter", "dragover"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("over"); }));
drop.addEventListener("drop", e => addFiles([...e.dataTransfer.files].filter(f => f.type.startsWith("image/") || tipoDe(f))));
drop.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("refs").click(); } });

/* ------------------------------------------------------------------ criar pedido + ticket */
$("enviar").onclick = async () => {
  if (S.demo) return;
  if (!configurado) return toast("Configure o Firebase em firebase.js para enviar pedidos.");
  if (preparando) return toast("Aguarde: as fotos ainda estão sendo preparadas.");
  const nome = $("nome").value.trim(), fone = $("fone").value.trim(), obs = $("obs").value.trim();
  if (S.modo === "catalogo" && !S.modelo) { toast("Escolha um modelo do catálogo (ou envie suas referências)."); return $("referencia").scrollIntoView({ behavior: "smooth", block: "center" }); }
  if (!nome) { toast("Informe seu nome."); $("dadosCliente").scrollIntoView({ behavior: "smooth", block: "center" }); return $("nome").focus(); }
  if (fone.replace(/\D/g, "").length < 10) { toast("Informe um WhatsApp com DDD."); $("dadosCliente").scrollIntoView({ behavior: "smooth", block: "center" }); return $("fone").focus(); }

  const btn = $("enviar");
  btn.disabled = true;
  try {
    const naFila = (await getDocs(query(collection(db, "tickets_publicos"), where("producao", "in", ATIVOS)))).size;
    const diasExtras = extras(), tot = total();
    const prazo = Timestamp.fromDate(new Date(Date.now() + diasPrazo(naFila) * 864e5));
    const pedRef = doc(collection(db, "pedidos")), cont = doc(db, "contadores", "tickets");
    const modelo = S.modo === "catalogo" ? { id: S.modelo.id, nome: String(S.modelo.nome).slice(0, 80), valor: Number(S.modelo.valor) || 0, diasExtras: diasExtrasDe(S.modelo) } : null;
    const fotos = S.modo === "refs" ? S.files : [];

    const refs = [];
    for (let i = 0; i < fotos.length; i++) {
      const f = fotos[i], rot = `Enviando foto ${i + 1}/${fotos.length}`;
      btn.textContent = rot + "…"; statusRefs(rot + "…");
      const path = `referencias/${pedRef.id}/${i}_${safeName(comExt(f.nome, f.tipo))}`;
      await enviarFoto(path, f.blob, { onProgress: p => { const t = `${rot} — ${Math.round(p * 100)}%`; btn.textContent = t; statusRefs(t); } });
      refs.push(path);
    }
    if (fotos.length) statusRefs(`✓ ${fotos.length} foto${fotos.length > 1 ? "s" : ""} enviada${fotos.length > 1 ? "s" : ""}.`, "ok");
    btn.textContent = "Gerando ticket…";
    const specs = {}; TIPOS.forEach(t => { const o = S.sel[t.id]; if (o) specs[t.id] = { id: o.id, nome: o.nome, valor: Number(o.valor) || 0, diasExtras: diasExtrasDe(o) }; });

    const k = await runTransaction(db, async tx => {
      const c = await tx.get(cont), n = (c.exists() ? c.data().ultimo : 0) + 1, key = "TK-" + String(n).padStart(4, "0");
      tx.set(cont, { ultimo: n });
      const pedido = { ticket: "#" + key, nome, fone, obs, referencias: refs, specs, total: tot, diasExtras, pagamento: "Aguardando Pagamento", producao: "Na Fila", prazo, chatId: S.chatId, criadoEm: serverTimestamp() };
      if (modelo) pedido.modelo = modelo;
      tx.set(pedRef, pedido);
      // espelho público: SÓ status/prazo — sem nome, telefone, fotos ou valores
      tx.set(doc(db, "tickets_publicos", key), { ticket: "#" + key, producao: "Na Fila", pagamento: "Aguardando Pagamento", prazo, criadoEm: serverTimestamp() });
      return key;
    });

    const linhasSpec = TIPOS.filter(t => specs[t.id]).map(t => `• ${t.curto}: ${specs[t.id].nome}`);
    const texto = [`Olá! Gerei o ticket #${k} pelo site.`, `Nome: ${nome}`, modelo ? `Modelo do catálogo: ${modelo.nome}` : "", ...linhasSpec,
      `Total: ${brl(tot)} (ou 3x de ${brl(tot / 3)} sem juros)`, `Previsão: ${dataBR(prazo)}`,
      refs.length ? `Fotos de referência enviadas: ${refs.length}` : "", obs ? `Obs.: ${obs}` : ""].filter(Boolean).join("\n");
    const rec = ls.json("l3d_tickets"); rec.unshift(k); ls.set("l3d_tickets", JSON.stringify([...new Set(rec)].slice(0, 5)));
    ls.set("l3d_nome", nome); recentes();
    S.files.forEach(f => URL.revokeObjectURL(f.url)); S.files = []; renderPrev(); statusRefs(""); $("obs").value = ""; S.modelo = null; renderCatalogo();
    S.ativos = naFila + 1;
    mostrarTicket(k, { specs, modelo, tot, prazo, texto });
  } catch (e) {
    console.error(e);
    if (ehErroDeFoto(e)) {
      const m = msgFoto(e, { publico: true });
      statusRefs("✗ " + m + " Suas fotos continuam selecionadas: toque em “Confirmar pedido” para tentar de novo.", "erro");
      toast("Não foi possível enviar as fotos.");
      $("referencia").scrollIntoView({ behavior: "smooth", block: "center" });
    } else toast(e.code === "permission-denied" ? "Não foi possível registrar o pedido (permissão negada). Fale com a gente pelo WhatsApp." : "Não foi possível enviar: " + (e.message || e));
  }
  resumo();
};

function mostrarTicket(k, d) {
  $("tkModalBody").innerHTML = `<div class="tk-ok">
    <div class="check">✓</div><h3>Pedido criado!</h3><div class="code">#${k}</div>
    <p style="color:var(--mut)">Guarde este código — é por ele que você acompanha tudo.</p>
    <ul>${d.modelo ? `<li><span>Modelo</span><b>${esc(d.modelo.nome)}</b></li>` : ""}${TIPOS.filter(t => d.specs[t.id]).map(t => `<li><span>${t.curto}</span><b>${esc(d.specs[t.id].nome)}</b></li>`).join("")}
      <li><span>Previsão de entrega</span><b>${dataBR(d.prazo)}</b></li>
      <li><span>Total</span><b>${brl(d.tot)} · 3x de ${brl(d.tot / 3)}</b></li></ul>
    ${blocoPix(k, d.tot)}
    <div class="tk-btns">
      <a class="btn" target="_blank" rel="noopener" href="${waLink(d.texto)}">Encaminhar no WhatsApp</a>
      <button class="btn ghost" id="mCopiar" type="button">Copiar resumo</button>
      <button class="btn ghost" id="mChat" type="button">Abrir chat do pedido</button>
    </div></div>`;
  $("mCopiar").onclick = async () => toast(await copiar(d.texto) ? "Resumo copiado ✓" : "Não consegui copiar — selecione manualmente.");
  $("mChat").onclick = () => { $("tkModal").close(); abrirChat("#" + k); };
  $("tkModal").showModal();
}

/* ------------------------------------------------------------------ Pix + comprovante */
function blocoPix(k, valor) {
  const c = S.cfg; if (!c.pixChave) return "";
  const br = pixCopiaCola({ chave: c.pixChave, nome: c.pixNome, cidade: c.pixCidade, valor, txid: k });
  const enviado = ls.json("l3d_comprovantes").includes(k);
  return `<div class="pix">
    <h4>💠 Pagamento via Pix</h4>
    <div class="pix-dado"><small>Chave Pix</small><b>${esc(c.pixChave)}</b></div>
    ${c.pixNome ? `<div class="pix-dado"><small>Recebedor</small><b>${esc(c.pixNome)}</b></div>` : ""}
    <div class="pix-btns"><button type="button" class="btn" data-copia="${esc(c.pixChave)}">Copiar Chave Pix</button>
      ${br ? `<button type="button" class="btn ghost" data-copia="${esc(br)}">Copiar Pix Copia e Cola${valor ? ` (${brl(valor)})` : ""}</button>` : ""}</div>
    <p class="meta">Confira o nome do recebedor no app do banco antes de confirmar.</p>
    <label class="pix-envio">Já pagou? Envie o comprovante (imagem ou PDF, até 8 MB)
      <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif,.pdf,application/pdf" data-comprovante="${k}"></label>
    <p class="pix-status ${enviado ? "ok" : ""}" aria-live="polite">${enviado ? "✓ Comprovante já enviado por este aparelho. Nossa equipe vai conferir." : ""}</p>
  </div>`;
}
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-copia]"); if (!b) return;
  toast(await copiar(b.dataset.copia) ? "Copiado ✓ Cole no app do seu banco." : "Não consegui copiar — selecione manualmente.");
});
document.addEventListener("change", async e => {
  const input = e.target.closest("[data-comprovante]"); if (!input) return;
  const f = input.files[0]; if (!f) return;
  const k = input.dataset.comprovante, status = input.closest(".pix").querySelector(".pix-status");
  const avisa = (m, cls) => { status.textContent = m; status.className = "pix-status " + cls; };
  const ehPdf = f.type === "application/pdf" || /\.pdf$/i.test(f.name);
  input.disabled = true; avisa("Preparando comprovante…", "");
  try {
    let blob, tipo;
    if (ehPdf) {
      if (f.size >= MAX_COMPROVANTE) throw new Error("O PDF passa de 8 MB.");
      blob = f.type === "application/pdf" ? f : new Blob([f], { type: "application/pdf" }); tipo = "application/pdf";
    } else { const p = await prepararFoto(f, { maxMB: 8 }); blob = p.blob; tipo = p.tipo; }
    const path = `comprovantes/${k}/${crypto.randomUUID()}_${safeName(ehPdf ? f.name : comExt(f.name, tipo))}`;
    await enviarFoto(path, blob, { onProgress: p => avisa(`Enviando comprovante — ${Math.round(p * 100)}%`, "") });
    await addDoc(collection(db, "comprovantes"), { ticket: "#" + k, path, nome: safeName(f.name), tipo, criadoEm: serverTimestamp() });
    ls.set("l3d_comprovantes", JSON.stringify([...new Set([k, ...ls.json("l3d_comprovantes")])].slice(0, 20)));
    avisa("✓ Comprovante enviado! Nossa equipe vai conferir e atualizar o status do pagamento.", "ok");
  } catch (err) {
    console.warn(err);
    avisa("✗ " + (ehErroDeFoto(err) ? msgFoto(err, { publico: true }) : /permission/.test(err.code || "") ? "Não consegui registrar o comprovante. Mande-o pelo WhatsApp." : "Não consegui enviar: " + (err.message || err)), "erro");
  }
  input.disabled = false; input.value = "";
});

/* ------------------------------------------------------------------ rastrear ticket + diário de produção */
function recentes() {
  const r = ls.json("l3d_tickets");
  $("tkRecente").innerHTML = r.length ? `Seus tickets: ${r.map(k => `<button class="chip" data-tk="${esc(k)}" type="button">#${esc(k)}</button>`).join("")}` : "";
}
$("tkRecente").onclick = e => { const b = e.target.closest("[data-tk]"); if (b) { $("tk").value = b.dataset.tk; rastrear(b.dataset.tk); } };
$("tkForm").onsubmit = e => { e.preventDefault(); rastrear($("tk").value); };

let consulta = 0;
async function rastrear(raw) {
  const out = $("tkOut"), k = ticketKey(raw), vez = ++consulta;
  if (!configurado) return void (out.innerHTML = `<div class="glass tk-msg">Configure o Firebase para consultar tickets.</div>`);
  if (!k) return void (out.innerHTML = `<div class="glass tk-msg">Digite o número do ticket, por exemplo <b>TK-0012</b>.</div>`);
  out.innerHTML = `<div class="glass tk-msg">Buscando…</div>`;
  try {
    const s = await getDoc(doc(db, "tickets_publicos", k));
    if (vez !== consulta) return;
    if (!s.exists()) return void (out.innerHTML = `<div class="glass tk-msg">Ticket <b>#${k}</b> não encontrado. Confira o código.</div>`);
    const p = s.data(), ativo = ATIVOS.includes(p.producao);
    const [fila, prog] = await Promise.all([
      ativo ? seguro(() => getDocs(query(collection(db, "tickets_publicos"), where("producao", "in", ATIVOS))), null) : null,
      seguro(() => getDocs(query(collection(db, "tickets_publicos", k, "progresso"), orderBy("criadoEm", "asc"))), null)
    ]);
    if (vez !== consulta) return;
    const pos = fila ? fila.docs.filter(d => (d.data().criadoEm?.toMillis() ?? 0) < (p.criadoEm?.toMillis() ?? 0)).length + 1 : null;
    const idx = Math.max(0, ETAPAS.indexOf(p.producao === "Pronto/Entregue" ? "Pronto" : p.producao)), fim = idx === 4;
    const pagCls = p.pagamento === "Pago Integral" ? "ok" : p.pagamento === "Sinal Pago" ? "vio" : "warn";
    const fotos = prog ? prog.docs.map(d => d.data()) : [];
    out.innerHTML = `<div class="glass tk-card">
      <div class="tk-top"><div><small style="color:var(--mut)">Seu ticket</small><h3>${esc(p.ticket)}</h3></div><span class="pill ${fim ? "ok" : "vio"}">${fim ? "Pronto 🎉" : esc(p.producao)}</span></div>
      <ol class="tl">${ETAPAS.map((e, i) => `<li class="${fim || i < idx ? "done" : i === idx ? "now" : ""}"><i></i>${e}</li>`).join("")}</ol>
      <div class="tk-info">
        <div><small>Posição na fila</small><b>${ativo ? (pos ? pos + "º" : "—") : fim ? "Concluído" : "—"}</b></div>
        <div><small>Pagamento</small><b><span class="pill ${pagCls}">${esc(p.pagamento)}</span></b></div>
        <div><small>Previsão</small><b>${dataBR(p.prazo)}</b></div>
        <div><small>Pedido feito em</small><b>${dataBR(p.criadoEm)}</b></div>
      </div>
      <div class="diario"><h4>📸 Diário de produção</h4>${fotos.length ? `<ol>${fotos.map(f => `
        <li><div class="quando"><b>${esc(f.etapa || "")}</b><small>${dataBR(f.criadoEm)} ${horaBR(f.criadoEm)}</small></div>
          <button type="button" data-foto="${esc(f.url)}" data-leg="${esc(f.legenda || f.etapa || "")}"><img src="${esc(f.url)}" alt="${esc(f.legenda || "Foto do progresso")}" loading="lazy"></button>
          ${f.legenda ? `<p>${esc(f.legenda)}</p>` : ""}</li>`).join("")}</ol>` : `<p class="meta">As fotos de bastidores aparecem aqui conforme nossa equipe avança na sua peça.</p>`}</div>
      ${p.pagamento !== "Pago Integral" ? blocoPix(k, 0) : ""}
      <p style="margin-top:18px"><button class="btn ghost" data-chat-tk="${esc(p.ticket)}" type="button">Falar sobre este ticket</button></p></div>`;
  } catch (e) {
    console.warn(e);
    out.innerHTML = `<div class="glass tk-msg">Não consegui consultar agora. Tente novamente em instantes.</div>`;
  }
}
$("tkOut").onclick = e => {
  const b = e.target.closest("[data-chat-tk]"); if (b) abrirChat(b.dataset.chatTk);
  const f = e.target.closest("[data-foto]"); if (f) verFoto(f.dataset.foto, f.dataset.leg);
};

/* ------------------------------------------------------------------ chat (site + WhatsApp) */
let unsubM = null, unsubC = null;
const painel = $("chatPanel");
const vista = v => {
  ["chatMenu", "chatForm", "chatConv"].forEach(x => $(x).hidden = x !== v);
  $("chatBack").hidden = v === "chatMenu";
};
function abrirChat(ticket) {
  painel.hidden = false;
  if (ticket) { S.ticketChat = ticket; chatSite(); } else vista(ls.get("l3d_chat_on") ? "chatConv" : "chatMenu");
  if (!$("chatConv").hidden) lerTudo();
}
async function chatSite() {
  if (!configurado) return toast("Chat indisponível até configurar o Firebase.");
  const n = ls.get("l3d_nome");
  if (n) return iniciarChat(n, S.ticketChat);
  $("cfNome").value = ""; $("cfTicket").value = (S.ticketChat || "").replace("#", ""); vista("chatForm"); $("cfNome").focus();
}
async function iniciarChat(nome, ticket) {
  try {
    const r = doc(db, "chats", S.chatId), s = await getDoc(r);
    const tk = ticketKey(ticket); const t = tk ? "#" + tk : "";
    if (s.exists()) { const up = { nome }; if (t) up.ticket = t; await updateDoc(r, up); }
    else await setDoc(r, { nome, ticket: t, ultimaMsg: "", ultimaEm: serverTimestamp(), naoLidasAdmin: 0, naoLidasCliente: 0, criadoEm: serverTimestamp() });
    ls.set("l3d_nome", nome); ls.set("l3d_chat_on", "1");
    ouvirChat(); vista("chatConv"); $("chatTxt").focus();
  } catch (e) { console.warn(e); toast("Não foi possível abrir o chat agora."); }
}
function ouvirChat() {
  if (unsubM) return;
  unsubM = onSnapshot(query(collection(db, "chats", S.chatId, "mensagens"), orderBy("em")), s => {
    const box = $("chatMsgs");
    box.innerHTML = s.docs.length ? s.docs.map(d => { const m = d.data(); return `<div class="msg ${m.de === "admin" ? "admin" : "cliente"}">${esc(m.texto)}<small>${m.de === "admin" ? "Studio 3D · " : ""}${horaBR(m.em)}</small></div>`; }).join("")
      : `<p class="vazio">Mande sua mensagem — nossa equipe responde por aqui.</p>`;
    box.scrollTop = box.scrollHeight;
  }, e => console.warn(e));
  unsubC = onSnapshot(doc(db, "chats", S.chatId), s => {
    const n = s.data()?.naoLidasCliente || 0;
    const aberto = !painel.hidden && !$("chatConv").hidden;
    if (n && aberto) { updateDoc(doc(db, "chats", S.chatId), { naoLidasCliente: 0 }).catch(() => { }); return; }
    $("chatBadge").hidden = !n; $("chatBadge").textContent = n;
  }, e => console.warn(e));
}
const lerTudo = () => { $("chatBadge").hidden = true; updateDoc(doc(db, "chats", S.chatId), { naoLidasCliente: 0 }).catch(() => { }); };
$("chatSend").onsubmit = async e => {
  e.preventDefault();
  const texto = $("chatTxt").value.trim(); if (!texto) return;
  $("chatTxt").value = "";
  try {
    await addDoc(collection(db, "chats", S.chatId, "mensagens"), { de: "cliente", texto, em: serverTimestamp() });
    await updateDoc(doc(db, "chats", S.chatId), { ultimaMsg: texto.slice(0, 120), ultimaEm: serverTimestamp(), naoLidasAdmin: increment(1) });
  } catch (err) { console.warn(err); $("chatTxt").value = texto; toast("Mensagem não enviada. Tente de novo."); }
};
$("chatForm").onsubmit = e => { e.preventDefault(); iniciarChat($("cfNome").value.trim(), $("cfTicket").value); };
$("optSite").onclick = chatSite;
$("optWa").href = waLink("Olá! Vim pelo site do Studio 3D.");
$("chatFab").onclick = () => { painel.hidden ? abrirChat() : (painel.hidden = true); };
$("navChat").onclick = () => { document.body.classList.remove("menu"); abrirChat(); };
$("chatClose").onclick = () => painel.hidden = true;
$("chatBack").onclick = () => vista("chatMenu");

recentes();
carregar();
