// Lucas 3D — configuração do Firebase + utilitários compartilhados (site e painel ADM)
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

// 2) WhatsApp do Lucas (DDI+DDD+número, só dígitos). Também pode ser trocado no painel (Preços e Prazos).
export const WHATSAPP = "5519999999999";

// Acesso provisório "admin / admin": é traduzido para esta conta do Firebase Auth (criada no 1º uso).
// Desative-o no painel assim que cadastrar um Admin Master de verdade (veja README).
export const BOOT_EMAIL = "admin@lucas3d.app";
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
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&", "<": "<", ">": ">", '"': """, "'": "'" }[c]));
export const ytId = u => (String(u || "").match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/) || [])[1];
export const dataBR = t => (t && t.toDate ? t.toDate().toLocaleDateString("pt-BR") : "—");
export const dataHoraBR = t => (t && t.toDate ? t.toDate().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—");
export const horaBR = t => (t && t.toDate ? t.toDate().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "");
export const safeName = n => String(n || "arquivo").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w.-]+/g, "_").slice(-60);
// "1", "tk-1", "#TK-0001" → "TK-0001"
export const ticketKey = raw => { const d = String(raw || "").replace(/\D/g, ""); return d ? "TK-" + d.padStart(4, "0") : null; };
export const foneWa = f => { const d = String(f || "").replace(/\D/g, ""); return d.length <= 11 ? "55" + d : d; };
