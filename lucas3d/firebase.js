// Studio 3D — configuração do Firebase + utilitários compartilhados (site e painel ADM)
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

export const firebaseConfig = {
  apiKey: "AIzaSyDtLubEfVHVtM6DGl9cQk3YzWrjuBqsTgQ",
  authDomain: "lucas3d-b8a57.firebaseapp.com",
  projectId: "lucas3d-b8a57",
  storageBucket: "lucas3d-b8a57.firebasestorage.app",
  messagingSenderId: "245409660424",
  appId: "1:245409660424:web:c8766855c945496a7b1bbd",
  measurementId: "G-43P1TW4161"
};

// 2) WhatsApp de atendimento (DDI+DDD+número, só dígitos). Também pode ser trocado no painel (Preços e Prazos).
export const WHATSAPP = "5519999999999";

// Acesso provisório "admin / admin": é traduzido para esta conta do Firebase Auth (criada no 1º uso).
// Desative-o no painel assim que cadastrar um Admin Master de verdade (veja README).
export const BOOT_EMAIL = "admin@studio3d.app";
export const BOOT_PASS = "admin-provisorio-3d";

export const configurado = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
const app = configurado ? initializeApp(firebaseConfig) : null;
export const db = app ? getFirestore(app) : null;
export const storage = app ? getStorage(app) : null;
export const auth = app ? getAuth(app) : null;

// ---------- Constantes de domínio ----------
export const ATIVOS = ["Na Fila", "Imprimindo", "Lixando", "Pintando"];
export const PROD = [...ATIVOS, "Pronto/Entregue"];
export const PAG = ["Aguardando Pagamento", "Sinal Pago", "Pago Integral"];
export const TIPOS = [
  { id: "tamanho", titulo: "Tamanho / Escala", curto: "Tamanho" },
  { id: "filamento", titulo: "Filamento / Cor / Combinação", curto: "Filamento" },
  { id: "qualidade", titulo: "Qualidade de impressão", curto: "Qualidade" },
  { id: "lixamento", titulo: "Lixamento", curto: "Lixamento" },
  { id: "pintura", titulo: "Pintura", curto: "Pintura" }
];
export const CATS = { pintado: "Pintados à Mão", crua: "Impressão Crua", games: "Games & Animes" };

// ---------- Utilitários ----------
export const brl = n => Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
// ATENÇÃO: as entidades abaixo usam \u0026 (= "&") de propósito. Copiar o arquivo por um visualizador que
// "decodifica HTML" transformava "&quot;" em aspas soltas e quebrava o site e o painel inteiros.
const ENT = { "&": "\u0026amp;", "<": "\u0026lt;", ">": "\u0026gt;", '"': "\u0026quot;", "'": "\u0026#39;" };
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ENT[c]);
export const ytId = u => (String(u || "").match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/) || [])[1];
export const dataBR = t => (t && t.toDate ? t.toDate().toLocaleDateString("pt-BR") : "—");
export const dataHoraBR = t => (t && t.toDate ? t.toDate().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—");
export const horaBR = t => (t && t.toDate ? t.toDate().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "");
export const safeName = n => String(n || "arquivo").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "_").slice(-60);
// "1", "tk-1", "#TK-0001" → "TK-0001"
export const ticketKey = raw => { const d = String(raw || "").replace(/\D/g, ""); return d ? "TK-" + d.padStart(4, "0") : null; };
export const foneWa = f => { const d = String(f || "").replace(/\D/g, ""); return d.length <= 11 ? "55" + d : d; };

// ---------- Cupons de desconto ----------
// O código do cupom é o próprio id do documento em "cupons" (maiúsculas, sem espaços).
export const cupomKey = raw => String(raw || "").toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 20);
const cents = n => Math.round((Number(n) || 0) * 100) / 100;
// valor do desconto em reais para um subtotal (nunca passa do subtotal)
export function calcDesconto(c, subtotal) {
  const sub = Number(subtotal) || 0; if (!c || sub <= 0) return 0;
  const v = Number(c.valor) || 0;
  const d = c.tipo === "percent" ? sub * Math.min(100, Math.max(0, v)) / 100 : v;
  return cents(Math.min(sub, Math.max(0, d)));
}
// { ok, motivo } — usada ao aplicar, ao mudar o orçamento e de novo na hora de confirmar o pedido
export function validaCupom(c, subtotal, agora = Date.now()) {
  if (!c) return { ok: false, motivo: "Cupom não encontrado. Confira o código." };
  if (c.ativo !== true) return { ok: false, motivo: "Este cupom não está ativo." };
  const fim = c.validade?.toMillis ? c.validade.toMillis() : null;
  if (fim && fim < agora) return { ok: false, motivo: "Este cupom expirou." };
  const max = Number(c.usosMax) || 0;
  if (max > 0 && (Number(c.usos) || 0) >= max) return { ok: false, motivo: "Este cupom já atingiu o limite de usos." };
  const min = Number(c.minimo) || 0;
  if (min > 0 && (Number(subtotal) || 0) < min) return { ok: false, motivo: `Este cupom vale para pedidos a partir de ${brl(min)}.` };
  if (calcDesconto(c, subtotal) <= 0) return { ok: false, motivo: "Este cupom não gera desconto neste pedido." };
  return { ok: true, motivo: "" };
}
export const rotuloCupom = c => c?.tipo === "percent" ? `${Number(c.valor)}% de desconto` : `${brl(c?.valor)} de desconto`;

// ---------- Busca de ticket pelo WhatsApp ----------
// Guardamos só um HASH do número (SHA-256) como id do documento em "buscas_fone": o telefone nunca fica legível no banco público.
export const foneDigitos = f => { let d = String(f || "").replace(/\D/g, ""); if (d.length > 11 && d.startsWith("55")) d = d.slice(2); return d; };
export async function hashFone(f) {
  const d = foneDigitos(f);
  if (d.length < 10 || !globalThis.crypto?.subtle) return null;
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("studio3d|" + d));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
}

// ---------- Tamanho / prazo ----------
// altura em cm: campo "alturaCm" da opção ou, na falta dele, o número escrito no nome ("22 cm")
export const alturaCm = o => {
  if (Number(o?.alturaCm) > 0) return Number(o.alturaCm);
  const m = String(o?.nome || "").match(/(\d+(?:[.,]\d+)?)\s*cm\b/i);
  return m ? Number(m[1].replace(",", ".")) : 0;
};
export const diasExtrasDe = o => Math.min(365, Math.max(0, Math.round(Number(o?.diasExtras) || 0)));

// ---------- Pix "copia e cola" (BR Code estático, padrão EMV do Banco Central) ----------
const semAcento = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9 ]/g, "").trim();
const campo = (id, v) => id + String(v.length).padStart(2, "0") + v;
export function crc16(texto) {
  let c = 0xFFFF;
  for (let i = 0; i < texto.length; i++) {
    c ^= texto.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) c = (c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1) & 0xFFFF;
  }
  return c.toString(16).toUpperCase().padStart(4, "0");
}
// Retorna "" se faltar chave, nome ou cidade (os três são obrigatórios no padrão)
export function pixCopiaCola({ chave, nome, cidade, valor, txid }) {
  chave = String(chave || "").trim();
  const n = semAcento(nome).slice(0, 25), c = semAcento(cidade).slice(0, 15);
  if (!chave || !n || !c || chave.length > 77) return "";
  const id = String(txid || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "***";
  const base = campo("00", "01") + campo("26", campo("00", "br.gov.bcb.pix") + campo("01", chave)) +
    campo("52", "0000") + campo("53", "986") + (valor > 0 ? campo("54", Number(valor).toFixed(2)) : "") +
    campo("58", "BR") + campo("59", n) + campo("60", c) + campo("62", campo("05", id)) + "6304";
  return base + crc16(base);
}

// ---------- Imagens ----------
// reduz fotos grandes no próprio navegador antes do upload
export async function reduzirImagem(file) {
  try {
    if (!file.type.startsWith("image/") || file.type === "image/gif" || file.size < 700 * 1024) return file;
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    const b = await new Promise(r => c.toBlob(r, "image/jpeg", .86));
    return b && b.size < file.size ? b : file;
  } catch { return file; }
}
export async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); return true; }
  catch {
    const t = document.createElement("textarea"); t.value = texto; t.style.position = "fixed"; t.style.opacity = "0";
    (document.querySelector("dialog[open]") || document.body).appendChild(t); t.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch { /* sem suporte */ }
    t.remove(); return ok;
  }
}

// ---------- Tabela base (valores FICTÍCIOS de exemplo): usada na inicialização em 1 clique e na demonstração ----------
export const TABELA_BASE = [
  { id: "base_tam_15", tipo: "tamanho", nome: "15 cm", desc: "Compacto, ótimo para mesa", valor: 80, alturaCm: 15 },
  { id: "base_tam_22", tipo: "tamanho", nome: "22 cm", desc: "Tamanho clássico de action figure", valor: 140, alturaCm: 22, diasExtras: 1 },
  { id: "base_tam_30", tipo: "tamanho", nome: "30 cm", desc: "Peça de destaque na estante", valor: 230, alturaCm: 30, diasExtras: 2 },
  { id: "base_fil_preto", tipo: "filamento", nome: "Filamento Preto", desc: "Acabamento sóbrio", valor: 0 },
  { id: "base_fil_vermelho", tipo: "filamento", nome: "Filamento Vermelho", desc: "Cor sólida vibrante", valor: 10 },
  { id: "base_fil_multi", tipo: "filamento", nome: "Colorido / Multi-cor", desc: "Combinação de cores na mesma peça", valor: 40, diasExtras: 1 },
  { id: "base_qua_padrao", tipo: "qualidade", nome: "Padrão", desc: "Equilíbrio entre prazo e detalhe", valor: 0 },
  { id: "base_qua_alta", tipo: "qualidade", nome: "Alta Definição", desc: "Camadas mais finas", valor: 40, diasExtras: 1 },
  { id: "base_qua_ultra", tipo: "qualidade", nome: "Ultra / Premium", desc: "Máximo detalhe possível", valor: 90, diasExtras: 2 },
  { id: "base_lix_sem", tipo: "lixamento", nome: "Sem lixamento", desc: "Impressão crua", valor: 0 },
  { id: "base_lix_com", tipo: "lixamento", nome: "Com lixamento e primer", desc: "Superfície lisa, pronta para pintar", valor: 50, diasExtras: 1 },
  { id: "base_pin_sem", tipo: "pintura", nome: "Sem pintura", desc: "Cor do filamento", valor: 0 },
  { id: "base_pin_mao", tipo: "pintura", nome: "Pintado à mão", desc: "Pintura artística com detalhes", valor: 120, diasExtras: 3 }
];
