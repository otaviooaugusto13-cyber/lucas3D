// Lucas 3D — site público: portfólio, orçamento interativo, ticket e chat
import { db, storage, configurado, WHATSAPP, brl, esc, ytId, ATIVOS, TIPOS, CATS, dataBR, horaBR, ticketKey, safeName } from "./firebase.js";
import {
  collection, getDocs, getDoc, doc, query, where, orderBy, runTransaction, serverTimestamp, Timestamp,
  onSnapshot, addDoc, updateDoc, setDoc, increment
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { ref, uploadBytes } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";

const $ = id => document.getElementById(id);
const ls = {
  get: k => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* modo privado */ } }
};
const ETAPAS = ["Na Fila", "Imprimindo", "Lixando", "Pintando", "Pronto"];
const MAX_FOTOS = 6;

const S = {
  opts: {}, sel: {}, files: [], port: [], filtro: "todos",
  cfg: { dias: 3, whats: WHATSAPP },
  chatId: ls.get("l3d_chat") || crypto.randomUUID(),
  ticketChat: ""
};
ls.set("l3d_chat", S.chatId);

const seguro = async (fn, fb) => { try { return await fn(); } catch (e) { console.warn(e); return fb; } };
function toast(m) {
  const t = $("toast"); t.textContent = m; t.classList.add("on");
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
    renderGrupos(); resumo(); destaque(null);
    $("galeria").innerHTML = `<p class="vazio">Portfólio indisponível: configure o Firebase em <code>firebase.js</code>.</p>`;
    return;
  }
  const [cfg, opts, port, fila] = await Promise.all([
    seguro(() => getDoc(doc(db, "config", "geral")), null),
    seguro(() => getDocs(query(collection(db, "opcoes"), where("ativo", "==", true))), null),
    seguro(() => getDocs(query(collection(db, "portfolio"), orderBy("criadoEm", "desc"))), null),
    seguro(() => getDocs(query(collection(db, "tickets_publicos"), where("producao", "in", ATIVOS))), null)
  ]);
  if (cfg?.exists()) {
    S.cfg.dias = Number(cfg.data().diasPorPedido) || 3;
    if (cfg.data().whatsapp) S.cfg.whats = String(cfg.data().whatsapp).replace(/\D/g, "");
  }
  $("optWa").href = waLink("Olá Lucas! Vim pelo site.");

  TIPOS.forEach(t => S.opts[t.id] = []);
  opts?.forEach(d => { const o = { id: d.id, ...d.data() }; S.opts[o.tipo]?.push(o); });
  TIPOS.forEach(t => {
    S.opts[t.id].sort((a, b) => (a.valor || 0) - (b.valor || 0) || String(a.nome).localeCompare(b.nome));
    S.sel[t.id] = S.opts[t.id][0] || null;
  });
  renderGrupos(); resumo();

  const n = fila ? fila.size : null;
  $("stFila").textContent = n === null ? "—" : n === 0 ? "Livre" : `${n} ${n === 1 ? "peça" : "peças"}`;
  $("stEspera").textContent = n === null ? "—" : `~${(n + 1) * S.cfg.dias} dias`;
  $("stDias").textContent = `${S.cfg.dias} ${S.cfg.dias === 1 ? "dia" : "dias"}`;
  S.ativos = fila ? fila.docs.map(d => d.data()) : [];

  S.port = port ? port.docs.map(d => ({ id: d.id, ...d.data() })) : [];
  renderGaleria();
  destaque(S.port.find(p => p.destaque) || null, S.port[0]);

  if (ls.get("l3d_nome") && ls.get("l3d_chat_on")) ouvirChat();
}

/* ------------------------------------------------------------------ portfólio */
const thumb = p => p.fotoUrl || (ytId(p.youtube) ? `https://img.youtube.com/vi/${ytId(p.youtube)}/hqdefault.jpg` : "");
const catTags = p => (p.categorias || []).filter(c => CATS[c]).map(c => `<span class="tag">${CATS[c]}</span>`).join("");

function renderGaleria() {
  const f = S.filtro;
  const lista = S.port.filter(p => f === "todos" ? true : f === "video" ? !!ytId(p.youtube) : (p.categorias || []).includes(f));
  if (!S.port.length) { $("galeria").innerHTML = `<p class="vazio">Em breve: as primeiras peças do Lucas aparecem aqui.</p>`; return; }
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
$("lbBody").onclick = e => { const b = e.target.closest("[data-parecido]"); if (b) querParecido(b.dataset.parecido); };
$("destaque").onclick = e => {
  const b = e.target.closest("[data-abrir]"); if (b) abrirLightbox(b.dataset.abrir);
  const q = e.target.closest("[data-parecido]"); if (q) querParecido(q.dataset.parecido);
};
function querParecido(id) {
  const p = S.port.find(x => x.id === id); if (!p) return;
  $("lb").close();
  const base = `Quero uma peça parecida com: "${p.titulo}" (do portfólio).`;
  const o = $("obs"); o.value = o.value.includes(base) ? o.value : (base + (o.value ? "\n" + o.value : ""));
  $("orcamento").scrollIntoView({ behavior: "smooth" });
  toast("Referência adicionada às observações do orçamento ✓");
}

function destaque(p, ultimo) {
  const el = $("destaque");
  const item = p || ultimo;
  if (!item) {
    // Fallback visual (ilustração) — não é uma peça real
    el.innerHTML = `
      <div class="dest-img" style="cursor:default">
        <span class="dest-tag">Sob encomenda</span>
        <svg viewBox="0 0 320 380" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs><linearGradient id="fg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ffa62b"/><stop offset="1" stop-color="#7c4dff"/></linearGradient>
          <radialGradient id="fb" cx=".5" cy=".4" r=".7"><stop stop-color="#241a3d"/><stop offset="1" stop-color="#0d0d14"/></radialGradient></defs>
          <rect width="320" height="380" fill="url(#fb)"/>
          <g stroke="rgba(255,255,255,.06)">${Array.from({ length: 9 }, (_, i) => `<path d="M0 ${40 * i + 20}H320"/>`).join("")}</g>
          <ellipse cx="160" cy="330" rx="96" ry="16" fill="#000" opacity=".5"/>
          <path d="M96 318h128l10 14H86z" fill="#1c1c28" stroke="rgba(255,255,255,.2)"/>
          <path d="M160 58l34 24v40l-34 22-34-22V82z" fill="url(#fg)"/><path d="M160 58l34 24-34 14-34-14z" fill="#fff" opacity=".22"/><path d="M160 96v48l34-22V82z" fill="#000" opacity=".2"/>
          <path d="M112 156l48-12 48 12 14 74-38 8-24-14-24 14-38-8z" fill="url(#fg)" opacity=".92"/><path d="M112 156l48-12 48 12-48 22z" fill="#fff" opacity=".2"/><path d="M160 178v60l24-14 38 8-14-74z" fill="#000" opacity=".22"/>
          <path d="M126 238l34-6 34 6-6 82h-26l-2-44-2 44h-26z" fill="url(#fg)" opacity=".85"/>
          <path d="M98 160 70 214l20 10 30-44zM222 160l28 54-20 10-30-44z" fill="url(#fg)" opacity=".75"/>
          <g stroke="#fff" stroke-opacity=".35" fill="none"><path d="M160 58v64M126 82l68 40M194 82l-68 40"/></g>
        </svg>
      </div>
      <div class="dest-info"><h3>Seu personagem, sua peça</h3><p>Cada figure é impressa, lixada e pintada sob encomenda. Monte o orçamento e comece a sua.</p><a class="btn" href="#orcamento">Começar agora</a></div>`;
    return;
  }
  el.innerHTML = `
    <button class="dest-img" data-abrir="${esc(item.id)}" type="button" aria-label="Abrir ${esc(item.titulo)}">
      <span class="dest-tag">${p ? "Peça em destaque" : "Último trabalho"}</span>
      <img src="${esc(thumb(item))}" alt="${esc(item.titulo)}">
    </button>
    <div class="dest-info"><h3>${esc(item.titulo)}</h3><p>${esc((item.descricao || "").slice(0, 110))}</p>
      <button class="btn" data-parecido="${esc(item.id)}" type="button">Quero um parecido</button></div>`;
}

/* ------------------------------------------------------------------ calculadora */
const total = () => TIPOS.reduce((s, t) => s + (S.sel[t.id]?.valor || 0), 0);

function renderGrupos() {
  $("grupos").innerHTML = TIPOS.map((t, i) => `
    <section class="grupo"><h3><span class="n">${i + 1}</span>${t.titulo}</h3>
    <div class="opts" role="radiogroup" aria-label="${t.titulo}">${(S.opts[t.id] || []).map(o => `
      <button type="button" class="opt ${S.sel[t.id]?.id === o.id ? "on" : ""}" role="radio" aria-checked="${S.sel[t.id]?.id === o.id}" data-t="${t.id}" data-id="${esc(o.id)}">
        <b>${esc(o.nome)}</b><small>${esc(o.desc || "")}</small><em>${o.valor ? "+ " + brl(o.valor) : "incluso"}</em>
      </button>`).join("") || `<p class="vazio" style="padding:18px">Ainda não configurado pelo Lucas.</p>`}</div></section>`).join("");
}
$("grupos").onclick = e => {
  const b = e.target.closest(".opt"); if (!b) return;
  S.sel[b.dataset.t] = S.opts[b.dataset.t].find(o => o.id === b.dataset.id);
  b.parentElement.querySelectorAll(".opt").forEach(x => { x.classList.toggle("on", x === b); x.setAttribute("aria-checked", x === b); });
  resumo();
};
function resumo() {
  const t = total();
  const linhas = TIPOS.filter(x => S.sel[x.id]).map(x => `<li><span>${x.curto}</span><b>${esc(S.sel[x.id].nome)}${S.sel[x.id].valor ? ` · ${brl(S.sel[x.id].valor)}` : ""}</b></li>`);
  $("resumoLista").innerHTML = linhas.join("") || `<li class="vz">Nenhuma opção disponível ainda</li>`;
  $("total").textContent = $("totalMini").textContent = brl(t);
  $("parc").innerHTML = t ? `Pague em <b>3x de ${brl(t / 3)}</b> sem juros na maquininha` : `Pague em até <b>3x sem juros</b> na maquininha`;
  $("enviar").disabled = !TIPOS.some(x => S.sel[x.id]);
}

/* upload de referências */
const drop = $("drop");
function addFiles(list) {
  for (const f of list) {
    if (!f.type.startsWith("image/")) { toast("Só imagens, por favor."); continue; }
    if (S.files.length >= MAX_FOTOS) { toast(`Máximo de ${MAX_FOTOS} fotos.`); break; }
    S.files.push({ id: crypto.randomUUID(), file: f, url: URL.createObjectURL(f) });
  }
  renderPrev();
}
function renderPrev() {
  $("prev").innerHTML = S.files.map(f => `<div><img src="${f.url}" alt="Referência"><button type="button" data-rm="${f.id}" aria-label="Remover foto">×</button></div>`).join("");
}
$("refs").onchange = e => { addFiles([...e.target.files]); e.target.value = ""; };
$("prev").onclick = e => {
  const b = e.target.closest("[data-rm]"); if (!b) return;
  const f = S.files.find(x => x.id === b.dataset.rm); if (f) URL.revokeObjectURL(f.url);
  S.files = S.files.filter(x => x.id !== b.dataset.rm); renderPrev();
};
["dragenter", "dragover"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("over"); }));
drop.addEventListener("drop", e => addFiles([...e.dataTransfer.files]));
drop.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); $("refs").click(); } });

async function reduzir(file) {
  try {
    if (file.size < 700 * 1024) return file;
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const b = await new Promise(r => c.toBlob(r, "image/jpeg", .86));
    return b && b.size < file.size ? b : file;
  } catch { return file; }
}

/* ------------------------------------------------------------------ criar pedido + ticket */
$("enviar").onclick = async () => {
  if (!configurado) return toast("Configure o Firebase em firebase.js para enviar pedidos.");
  const nome = $("nome").value.trim(), fone = $("fone").value.trim(), obs = $("obs").value.trim();
  if (!nome) { toast("Informe seu nome."); $("dadosCliente").scrollIntoView({ behavior: "smooth", block: "center" }); return $("nome").focus(); }
  if (fone.replace(/\D/g, "").length < 10) { toast("Informe um WhatsApp com DDD."); $("dadosCliente").scrollIntoView({ behavior: "smooth", block: "center" }); return $("fone").focus(); }

  const btn = $("enviar"), rotulo = btn.textContent;
  btn.disabled = true;
  try {
    const ativos = (await getDocs(query(collection(db, "tickets_publicos"), where("producao", "in", ATIVOS)))).size;
    const prazo = Timestamp.fromDate(new Date(Date.now() + (ativos + 1) * S.cfg.dias * 864e5));
    const pedRef = doc(collection(db, "pedidos")), cont = doc(db, "contadores", "tickets");

    const refs = [];
    for (let i = 0; i < S.files.length; i++) {
      btn.textContent = `Enviando fotos ${i + 1}/${S.files.length}…`;
      const blob = await reduzir(S.files[i].file);
      const path = `referencias/${pedRef.id}/${i}_${safeName(S.files[i].file.name)}`;
      await uploadBytes(ref(storage, path), blob, { contentType: blob.type || "image/jpeg" });
      refs.push(path);
    }
    btn.textContent = "Gerando ticket…";
    const specs = {}; TIPOS.forEach(t => { const o = S.sel[t.id]; if (o) specs[t.id] = { nome: o.nome, valor: o.valor || 0 }; });
    const tot = total();

    const k = await runTransaction(db, async tx => {
      const c = await tx.get(cont), n = (c.exists() ? c.data().ultimo : 0) + 1, key = "TK-" + String(n).padStart(4, "0");
      tx.set(cont, { ultimo: n });
      tx.set(pedRef, { ticket: "#" + key, nome, fone, obs, referencias: refs, specs, total: tot, pagamento: "Aguardando Pagamento", producao: "Na Fila", prazo, chatId: S.chatId, criadoEm: serverTimestamp() });
      // espelho público: SÓ status/prazo — sem telefone, fotos ou valores
      tx.set(doc(db, "tickets_publicos", key), { ticket: "#" + key, producao: "Na Fila", pagamento: "Aguardando Pagamento", prazo, criadoEm: serverTimestamp() });
      return key;
    });

    const linhasSpec = TIPOS.filter(t => specs[t.id]).map(t => `• ${t.curto}: ${specs[t.id].nome}`);
    const texto = [`Olá Lucas! Gerei o ticket #${k} pelo site.`, `Nome: ${nome}`, ...linhasSpec,
      `Total: ${brl(tot)} (ou 3x de ${brl(tot / 3)} sem juros)`, `Previsão: ${dataBR(prazo)}`,
      refs.length ? `Fotos de referência enviadas: ${refs.length}` : "", obs ? `Obs.: ${obs}` : ""].filter(Boolean).join("\n");
    mostrarTicket(k, { specs, tot, prazo, texto, nome });
    const rec = JSON.parse(ls.get("l3d_tickets") || "[]"); rec.unshift(k); ls.set("l3d_tickets", JSON.stringify([...new Set(rec)].slice(0, 5)));
    ls.set("l3d_nome", nome); recentes();
    S.files.forEach(f => URL.revokeObjectURL(f.url)); S.files = []; renderPrev(); $("obs").value = "";
  } catch (e) {
    console.error(e);
    toast(e.code === "permission-denied" ? "Sem permissão: publique as regras do Firebase (firestore.rules / storage.rules)." : "Não foi possível enviar: " + (e.message || e));
  }
  btn.textContent = rotulo; btn.disabled = !TIPOS.some(x => S.sel[x.id]);
};

function mostrarTicket(k, d) {
  $("tkModalBody").innerHTML = `<div class="tk-ok">
    <div class="check">✓</div><h3>Pedido criado!</h3><div class="code">#${k}</div>
    <p style="color:var(--mut)">Guarde este código — é por ele que você acompanha tudo.</p>
    <ul>${TIPOS.filter(t => d.specs[t.id]).map(t => `<li><span>${t.curto}</span><b>${esc(d.specs[t.id].nome)}</b></li>`).join("")}
      <li><span>Previsão de entrega</span><b>${dataBR(d.prazo)}</b></li>
      <li><span>Total</span><b>${brl(d.tot)} · 3x de ${brl(d.tot / 3)}</b></li></ul>
    <div class="tk-btns">
      <a class="btn" target="_blank" rel="noopener" href="${waLink(d.texto)}">Encaminhar no WhatsApp</a>
      <button class="btn ghost" id="mCopiar" type="button">Copiar resumo</button>
      <button class="btn ghost" id="mChat" type="button">Abrir chat do pedido</button>
    </div></div>`;
  $("mCopiar").onclick = async () => { try { await navigator.clipboard.writeText(d.texto); toast("Resumo copiado ✓"); } catch { toast("Não consegui copiar — selecione manualmente."); } };
  $("mChat").onclick = () => { $("tkModal").close(); abrirChat("#" + k); };
  $("tkModal").showModal();
}

/* ------------------------------------------------------------------ rastrear ticket */
function recentes() {
  const r = JSON.parse(ls.get("l3d_tickets") || "[]");
  $("tkRecente").innerHTML = r.length ? `Seus tickets: ${r.map(k => `<button class="chip" data-tk="${k}" type="button">#${k}</button>`).join("")}` : "";
}
$("tkRecente").onclick = e => { const b = e.target.closest("[data-tk]"); if (b) { $("tk").value = b.dataset.tk; rastrear(b.dataset.tk); } };
$("tkForm").onsubmit = e => { e.preventDefault(); rastrear($("tk").value); };

async function rastrear(raw) {
  const out = $("tkOut"), k = ticketKey(raw);
  if (!configurado) return void (out.innerHTML = `<div class="glass tk-msg">Configure o Firebase para consultar tickets.</div>`);
  if (!k) return void (out.innerHTML = `<div class="glass tk-msg">Digite o número do ticket, por exemplo <b>TK-0012</b>.</div>`);
  out.innerHTML = `<div class="glass tk-msg">Buscando…</div>`;
  try {
    const s = await getDoc(doc(db, "tickets_publicos", k));
    if (!s.exists()) return void (out.innerHTML = `<div class="glass tk-msg">Ticket <b>#${k}</b> não encontrado. Confira o código.</div>`);
    const p = s.data(), ativo = ATIVOS.includes(p.producao);
    let pos = null;
    if (ativo) {
      const a = await seguro(() => getDocs(query(collection(db, "tickets_publicos"), where("producao", "in", ATIVOS))), null);
      pos = a ? a.docs.filter(d => (d.data().criadoEm?.toMillis() ?? 0) < (p.criadoEm?.toMillis() ?? 0)).length + 1 : null;
    }
    const idx = Math.max(0, ETAPAS.indexOf(p.producao === "Pronto/Entregue" ? "Pronto" : p.producao)), fim = idx === 4;
    const pagCls = p.pagamento === "Pago Integral" ? "ok" : p.pagamento === "Sinal Pago" ? "vio" : "warn";
    out.innerHTML = `<div class="glass tk-card">
      <div class="tk-top"><div><small style="color:var(--mut)">Seu ticket</small><h3>${esc(p.ticket)}</h3></div><span class="pill ${fim ? "ok" : "vio"}">${fim ? "Pronto 🎉" : esc(p.producao)}</span></div>
      <ol class="tl">${ETAPAS.map((e, i) => `<li class="${fim || i < idx ? "done" : i === idx ? "now" : ""}"><i></i>${e}</li>`).join("")}</ol>
      <div class="tk-info">
        <div><small>Posição na fila</small><b>${ativo ? (pos ? pos + "º" : "—") : fim ? "Concluído" : "—"}</b></div>
        <div><small>Pagamento</small><b><span class="pill ${pagCls}">${esc(p.pagamento)}</span></b></div>
        <div><small>Previsão</small><b>${dataBR(p.prazo)}</b></div>
        <div><small>Pedido feito em</small><b>${dataBR(p.criadoEm)}</b></div>
      </div>
      <p style="margin-top:18px"><button class="btn ghost" data-chat-tk="${esc(p.ticket)}" type="button">Falar sobre este ticket</button></p></div>`;
  } catch (e) {
    console.warn(e);
    out.innerHTML = `<div class="glass tk-msg">Não consegui consultar agora. Tente novamente em instantes.</div>`;
  }
}
$("tkOut").onclick = e => { const b = e.target.closest("[data-chat-tk]"); if (b) abrirChat(b.dataset.chatTk); };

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
    box.innerHTML = s.docs.length ? s.docs.map(d => { const m = d.data(); return `<div class="msg ${m.de === "admin" ? "admin" : "cliente"}">${esc(m.texto)}<small>${m.de === "admin" ? "Lucas · " : ""}${horaBR(m.em)}</small></div>`; }).join("")
      : `<p class="vazio">Mande sua mensagem — o Lucas responde por aqui.</p>`;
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
$("optWa").href = waLink("Olá Lucas! Vim pelo site.");
$("chatFab").onclick = () => { painel.hidden ? abrirChat() : (painel.hidden = true); };
$("navChat").onclick = () => { document.body.classList.remove("menu"); abrirChat(); };
$("chatClose").onclick = () => painel.hidden = true;
$("chatBack").onclick = () => vista("chatMenu");

recentes();
carregar();
