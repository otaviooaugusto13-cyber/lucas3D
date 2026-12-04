// Studio 3D — envio de fotos (site público e painel ADM)
// Validação de formato/tamanho, compressão no navegador, upload com progresso e mensagens de erro claras.
import { storage, safeName } from "./firebase.js";
import { ref, uploadBytesResumable, getDownloadURL } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";

// Sem isso, se o Storage não responde (bucket inexistente, plano sem Storage, rede bloqueada) o SDK
// tenta de novo por até 10 minutos e a tela parece "travada, sem erro".
if (storage) { storage.maxUploadRetryTime = 30000; storage.maxOperationRetryTime = 30000; }

const EXT = { jpg: "image/jpeg", jpeg: "image/jpeg", jpe: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic", heif: "image/heif" };
const TIPOS_OK = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
const EXT_DE = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif" };
const MAX_ORIGEM = 40 * 1024 * 1024; // acima disso nem tentamos abrir (evita travar o navegador)

export const ACCEPT_FOTO = "image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif";

export class FotoErro extends Error {
  constructor(msg, code = "foto/invalida") { super(msg); this.name = "FotoErro"; this.code = code; }
}

const mb = n => (n / 1048576).toFixed(1).replace(".", ",") + " MB";

// Descobre o tipo real: usa o MIME do navegador e, se vier vazio/genérico (acontece em alguns celulares e
// ao arrastar arquivos), cai para a extensão do nome.
export function tipoDe(file) {
  const t = String(file?.type || "").toLowerCase().replace("image/jpg", "image/jpeg").replace("image/pjpeg", "image/jpeg");
  if (TIPOS_OK.includes(t)) return t;
  const ext = String(file?.name || "").split(".").pop().toLowerCase();
  return EXT[ext] || (t && t !== "application/octet-stream" ? t : "");
}

export function validarFoto(file) {
  const nome = file?.name || "arquivo";
  if (!file || !file.size) throw new FotoErro(`“${nome}” está vazio ou não pôde ser lido.`, "foto/vazia");
  const tipo = tipoDe(file);
  if (!TIPOS_OK.includes(tipo)) throw new FotoErro(`“${nome}” não é um formato aceito. Envie JPG, PNG ou WEBP.`, "foto/formato");
  if (file.size > MAX_ORIGEM) throw new FotoErro(`“${nome}” tem ${mb(file.size)}. O máximo antes da compressão é 40 MB.`, "foto/pesada");
  return tipo;
}

// nome com a extensão coerente com o tipo final (JPEG gerado a partir de PNG/HEIC vira .jpg)
export const comExt = (nome, tipo) => String(nome || "foto").replace(/\.[A-Za-z0-9]{1,5}$/, "") + "." + (EXT_DE[tipo] || "jpg");

const paraBlob = (canvas, q) => new Promise(r => canvas.toBlob(r, "image/jpeg", q));

// Valida, corrige a orientação, reduz (lado maior 1800 px) e comprime. Devolve { blob, tipo, nome }.
// O blob SEMPRE sai com o type correto (as regras do Storage exigem contentType de imagem).
export async function prepararFoto(file, { maxMB = 10, maxLado = 1800, qualidade = 0.86 } = {}) {
  const tipo = validarFoto(file), nome = file.name || "foto";
  const limite = maxMB * 1024 * 1024;
  const original = file.type === tipo ? file : new Blob([file], { type: tipo });
  const decodavel = tipo !== "image/heic" && tipo !== "image/heif";

  let bmp = null;
  try { bmp = await createImageBitmap(original, { imageOrientation: "from-image" }); }
  catch { try { bmp = await createImageBitmap(original); } catch { bmp = null; } }

  if (!bmp) {
    if (!decodavel) throw new FotoErro(`Não consegui abrir “${nome}” (HEIC/HEIF). Envie a foto em JPG ou PNG.`, "foto/heic");
    if (original.size >= limite) throw new FotoErro(`“${nome}” tem ${mb(original.size)} e não pôde ser reduzida. O máximo é ${maxMB} MB.`, "foto/pesada");
    return { blob: original, tipo, nome };
  }

  const k = Math.min(1, maxLado / Math.max(bmp.width, bmp.height));
  if (decodavel && k === 1 && original.size < 700 * 1024) { bmp.close?.(); return { blob: original, tipo, nome }; }

  const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, w, h);           // JPEG não tem transparência: fundo branco
  g.imageSmoothingQuality = "high"; g.drawImage(bmp, 0, 0, w, h); bmp.close?.();

  let q = qualidade, blob = await paraBlob(c, q);
  while (blob && blob.size >= limite && q > 0.5) { q -= 0.1; blob = await paraBlob(c, q); }

  if (!blob) {
    if (decodavel && original.size < limite) return { blob: original, tipo, nome };
    throw new FotoErro(`Não consegui processar “${nome}”. Tente outra foto.`, "foto/processar");
  }
  if (decodavel && original.size <= blob.size && original.size < limite) return { blob: original, tipo, nome };
  if (blob.size >= limite) throw new FotoErro(`“${nome}” continua com ${mb(blob.size)} mesmo comprimida. O máximo é ${maxMB} MB.`, "foto/pesada");
  return { blob, tipo: "image/jpeg", nome };
}

// Upload com progresso (0..1) e detecção de envio parado. Resolve com { path }.
export function enviarFoto(path, blob, { onProgress, parado = 25000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!storage) return reject(new FotoErro("Firebase não configurado em firebase.js.", "foto/sem-firebase"));
    if (!blob || !TIPOS_OK.includes(blob.type)) return reject(new FotoErro(`Tipo de arquivo inválido (${blob?.type || "desconhecido"}).`, "foto/formato"));
    let timer, task;
    const limpar = () => clearTimeout(timer);
    const armar = () => {
      limpar();
      timer = setTimeout(() => { try { task.cancel(); } catch { /* já terminou */ } reject(new FotoErro("O envio ficou parado, sem resposta do servidor.", "foto/timeout")); }, parado);
    };
    try { task = uploadBytesResumable(ref(storage, path), blob, { contentType: blob.type }); }
    catch (e) { return reject(e); }
    armar();
    task.on("state_changed",
      s => { armar(); if (onProgress) onProgress(s.totalBytes ? s.bytesTransferred / s.totalBytes : 0); },
      e => { limpar(); reject(e); },
      () => { limpar(); resolve({ path }); });
  });
}

// Envia e devolve a URL pública (catálogo, portfólio, diário).
// (Sem Storage) a foto vai para o próprio documento: fotoUrl = data URL; fotoPath fica vazio.
export async function subirFotoPublica(file, pasta, { onEtapa } = {}) {
  if (onEtapa) onEtapa("Preparando foto…");
  const p = await fotoParaDataUrl(file, { maxBytes: 260 * 1024 });
  return { fotoUrl: p.dataUrl, fotoPath: "" };
}

// ---------- Fotos dentro do Firestore (plano gratuito: não usa o Firebase Storage) ----------
// Cada documento do Firestore aceita no máx. 1 MiB; por isso a foto é reduzida até caber em "maxBytes"
// e guardada como data URL (texto base64, ~37% maior que o binário).
const blobParaDataUrl = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error("Não consegui ler a imagem.")); r.readAsDataURL(blob); });

export async function fotoParaDataUrl(file, { maxBytes = 260 * 1024, lados = [1200, 1000, 800, 640, 480] } = {}) {
  const tipo = validarFoto(file), nome = file.name || "foto";
  const original = file.type === tipo ? file : new Blob([file], { type: tipo });
  let bmp = null;
  try { bmp = await createImageBitmap(original, { imageOrientation: "from-image" }); }
  catch { try { bmp = await createImageBitmap(original); } catch { bmp = null; } }
  if (!bmp) throw new FotoErro(`Não consegui abrir “${nome}”${tipo.includes("hei") ? " (HEIC/HEIF). Envie em JPG ou PNG." : ". O arquivo pode estar corrompido."}`, "foto/abrir");
  try {
    for (const lado of lados) {
      const k = Math.min(1, lado / Math.max(bmp.width, bmp.height));
      const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = "high"; g.drawImage(bmp, 0, 0, c.width, c.height);
      for (const q of [0.82, 0.72, 0.62, 0.52]) {
        const blob = await paraBlob(c, q);
        if (blob && blob.size <= maxBytes) return { dataUrl: await blobParaDataUrl(blob), tipo: "image/jpeg", nome, bytes: blob.size };
      }
    }
  } finally { bmp.close?.(); }
  throw new FotoErro(`Não consegui reduzir “${nome}” o bastante. Tente uma foto menos detalhada.`, "foto/pesada");
}

export const ehErroDeFoto = e => e?.name === "FotoErro" || /^storage\//.test(e?.code || "");

// Mensagem legível. publico=true → texto para o cliente; false → texto técnico para a equipe.
export function msgFoto(e, { publico = false } = {}) {
  const c = e?.code || "";
  if (e?.name === "FotoErro" && c !== "foto/timeout") return e.message;
  const cod = c ? ` (${c})` : "";
  if (c === "invalid-argument" && /size|large|exceed|1048/i.test(e?.message || "")) return "As fotos juntas ficaram grandes demais para o pedido. Remova algumas ou envie fotos menores." ;
  if (c === "storage/unauthorized") return publico
    ? "O servidor recusou o envio das fotos. Tente de novo em instantes ou envie pelo WhatsApp." + cod
    : "O Storage recusou o envio. Publique o storage.rules deste projeto (Firebase → Storage → Regras) e confirme que você entrou como Admin Master (catálogo e portfólio exigem Master)." + cod;
  if (c === "storage/unauthenticated") return "Sua sessão expirou. Entre no painel novamente." + cod;
  if (c === "foto/timeout" || c === "storage/retry-limit-exceeded" || c === "storage/canceled") return publico
    ? "Sem resposta do servidor. Verifique sua internet e tente de novo." + cod
    : "O Storage não respondeu. Confirme no Firebase que o Storage foi criado (Storage → Começar) e que o plano do projeto permite usá-lo (projetos novos podem exigir o plano Blaze). Confira também a internet e os bloqueadores de anúncio." + cod;
  if (c === "storage/bucket-not-found" || c === "storage/project-not-found" || c === "storage/no-default-bucket") return publico
    ? "O envio de fotos está indisponível no momento. Fale com a gente pelo WhatsApp." + cod
    : "Bucket do Storage não encontrado. Confira o storageBucket em firebase.js e crie o Storage no console do Firebase." + cod;
  if (c === "storage/quota-exceeded") return publico ? "O envio de fotos está indisponível no momento. Fale com a gente pelo WhatsApp." + cod : "A cota do Storage acabou. Verifique o plano no console do Firebase." + cod;
  if (c === "storage/invalid-checksum" || c === "storage/server-file-wrong-size") return "A foto foi corrompida durante o envio. Tente de novo." + cod;
  if (c === "storage/unknown") return publico
    ? "Não foi possível enviar as fotos agora. Tente de novo ou fale com a gente pelo WhatsApp." + cod
    : "Erro desconhecido do Storage. Abra o console do navegador (F12 → Rede) e veja a resposta do envio: 403 = regras ou plano, 404 = bucket inexistente." + cod;
  return (e?.message || "Erro inesperado no envio.") + (c && !String(e?.message || "").includes(c) ? cod : "");
}
