// Landing page da Hyper: mostra o conteúdo publicado pelo painel (Hyper Studio → Administração → Site).
// O index.html já traz o conteúdo padrão pronto; aqui ele é trocado pelo publicado, lido do Firestore pela API REST
// (sem o SDK, para abrir rápido). Com ?previa=1, dentro do painel, mostra o rascunho que o painel manda.
import { completar } from "./conteudo.js";
import { montar as montarLanding, linkWhatsapp, idPixel, idGoogle, temRastreio } from "./montar.js";
import { montarPrivacidade } from "./privacidade.js";
import { firebaseConfig } from "../studio/js/firebase-config.js";

const CHAVE = "hyper-landing";
const previa = new URLSearchParams(location.search).has("previa") && window.parent !== window;
// A mesma página serve a landing e a /privacidade/: só muda quem monta o HTML
const montar = document.documentElement.dataset.pagina === "privacidade" ? montarPrivacidade : montarLanding;
const raiz = document.getElementById("pagina");
const mostrar = () => document.documentElement.classList.remove("espera");
const endereco = (banco, id) => `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${banco}/documents/espacos/hyper/site/${id}?key=${firebaseConfig.apiKey}`;

let bancoCerto = ""; // o banco que respondeu
/** O banco pode se chamar "(default)" ou "default" (como no Hyper Studio): vale o que responder. */
async function ler(id) {
  return Promise.any(["(default)", "default"].map(async (banco) => {
    const r = await fetch(endereco(banco, id));
    if (!r.ok) throw new Error(`site/${id}: ${r.status}`);
    bancoCerto = banco;
    return (await r.json()).fields;
  }));
}

/* ---------------- Formulário → Leads (Hyper Studio) ---------------- */
// As regras do banco só aceitam a ficha com estes campos, sempre como "novo", e poucas por minuto: o id é
// "<minuto>-<0 a 9>", então cada minuto tem 10 vagas (freia robô sem travar visitante).
const PARAMS = new URLSearchParams(location.search);
const ORIGEM = "hyper-origem";
function origemDaVisita() {
  let o = null;
  try { o = JSON.parse(sessionStorage.getItem(ORIGEM)); } catch { /* sem armazenamento */ }
  if (!o || PARAMS.get("utm_source")) {
    let site = "";
    try { const u = new URL(document.referrer); if (u.host !== location.host) site = u.hostname.replace(/^(www|l|lm|m)\./, ""); } catch { /* visita direta */ }
    o = { origem: (PARAMS.get("utm_source") || site || "direto").slice(0, 80), campanha: (PARAMS.get("utm_campaign") || "").slice(0, 120) };
    try { sessionStorage.setItem(ORIGEM, JSON.stringify(o)); } catch { /* sem armazenamento */ }
  }
  return o;
}
async function gravarLead(lead) {
  const campos = Object.fromEntries(Object.entries(lead).map(([k, v]) => [k, typeof v === "number" ? { integerValue: String(v) } : typeof v === "boolean" ? { booleanValue: v } : { stringValue: v }]));
  let erro = "";
  for (const banco of bancoCerto ? [bancoCerto] : ["(default)", "default"]) {
    for (let t = 0; t < 4; t++) {
      const id = `${Math.floor(Date.now() / 60000)}-${Math.floor(Math.random() * 10)}`;
      const r = await fetch(`https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${banco}/documents/espacos/hyper/leads?documentId=${id}&key=${firebaseConfig.apiKey}`,
        { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fields: campos }) });
      if (r.ok) return;
      erro = String(r.status);
      if (r.status === 404) break; // o banco tem o outro nome
      if (r.status !== 409 && r.status !== 403) break; // 409/403: vaga ocupada, tenta outra
    }
  }
  throw new Error(erro || "sem resposta");
}
async function enviarFicha(f) {
  const v = (n) => f.elements[n].value.trim();
  const erro = f.querySelector(".erro"), botao = f.querySelector("button"), rotulo = botao.textContent;
  const falha = (texto, campo) => { erro.textContent = texto; erro.hidden = false; campo?.focus(); };
  erro.hidden = true;
  const digitos = v("whatsapp").replace(/\D/g, "");
  if (v("nome").length < 2) return falha("Escreva o seu nome.", f.elements.nome);
  if (digitos.length < 10 || digitos.length > 13) return falha("Confira o WhatsApp, com o DDD.", f.elements.whatsapp);
  const conversa = linkWhatsapp(conteudoAtual.contato, `Oi! Sou ${v("nome")} e deixei meu contato no site da Hyper.${f.elements.interesse.selectedIndex === f.elements.interesse.length - 1 ? "" : ` Quero saber mais sobre ${v("interesse")}.`}`);
  botao.disabled = true; botao.textContent = "Enviando…";
  try {
    // Campo escondido preenchido = robô: finge que deu certo e não grava
    if (!v("site")) await gravarLead({ nome: v("nome"), whatsapp: v("whatsapp"), interesse: v("interesse").slice(0, 120), mensagem: v("mensagem"), ...origemDaVisita(),
      aparelho: /Mobi|Android|iPhone/i.test(navigator.userAgent) ? "celular" : "computador", status: "novo", avisado: false, criadoEm: Date.now() });
    medir("Lead", "generate_lead", v("interesse"));
    const ok = document.createElement("div");
    ok.className = "ficha ok"; ok.id = "fale"; ok.tabIndex = -1;
    const h = document.createElement("h3"), p = document.createElement("p"), a = document.createElement("a");
    h.textContent = conteudoAtual.formulario.sucessoTitulo; p.textContent = conteudoAtual.formulario.sucessoTexto;
    Object.assign(a, { className: "botao", href: conversa, target: "_blank", rel: "noopener", textContent: "Continuar no WhatsApp" });
    ok.append(h, p, a); f.replaceWith(ok); ok.focus({ preventScroll: true });
  } catch (e) {
    console.warn("Formulário:", e.message);
    botao.disabled = false; botao.textContent = rotulo;
    falha("Não consegui enviar agora. ");
    const a = document.createElement("a");
    Object.assign(a, { href: conversa, target: "_blank", rel: "noopener", textContent: "Mande direto pelo WhatsApp" });
    erro.append(a, ".");
  }
}
raiz.addEventListener("submit", (e) => { if (e.target.matches(".ficha")) { e.preventDefault(); if (!previa) enviarFicha(e.target); } });
raiz.addEventListener("click", (e) => {
  const chama = e.target.closest("[data-interesse]"), zap = e.target.closest('a[href*="wa.me"]');
  if (chama) { const s = raiz.querySelector(".ficha select"); if (s) s.value = chama.dataset.interesse; }
  if (zap && !previa) medir("Contact", "contact", zap.closest(".produto")?.id || "geral");
});

/* ---------------- Pixel da Meta e Google (só quando preenchidos no painel) ---------------- */
let medindo = false;
function ligarMedicao() {
  if (medindo || previa) return;
  const pixel = idPixel(conteudoAtual), google = idGoogle(conteudoAtual);
  if (!pixel && !google) return;
  medindo = true;
  const carregar = (src) => document.head.append(Object.assign(document.createElement("script"), { async: true, src }));
  if (pixel) {
    const fbq = window.fbq = function (...a) { fbq.callMethod ? fbq.callMethod(...a) : fbq.queue.push(a); };
    Object.assign(fbq, { push: fbq, loaded: true, version: "2.0", queue: [] }); window._fbq = fbq;
    carregar("https://connect.facebook.net/pt_BR/fbevents.js");
    fbq("init", pixel); fbq("track", "PageView");
  }
  if (google) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    carregar(`https://www.googletagmanager.com/gtag/js?id=${google}`);
    window.gtag("js", new Date()); window.gtag("config", google);
  }
}
/* Cookies: sem código de medição não há o que perguntar. Com código, nada carrega antes do "Aceitar". */
const COOKIES = "hyper-cookies";
const escolhaCookies = () => { try { return localStorage.getItem(COOKIES) || ""; } catch { return ""; } };
function cuidarDosCookies() {
  if (!temRastreio(conteudoAtual)) return;
  if (escolhaCookies() === "sim") ligarMedicao();
  else if (!escolhaCookies()) perguntarCookies();
}
function perguntarCookies() {
  if (document.querySelector(".cookies")) return;
  const caixa = document.createElement("section");
  caixa.className = "cookies"; caixa.setAttribute("aria-label", "Cookies");
  caixa.innerHTML = `<p>Podemos usar cookies para medir as visitas e os nossos anúncios? O site funciona igual se você recusar. <a href="/privacidade/">Saiba mais</a></p>
<div><button type="button" data-cookies="nao">Recusar</button><button type="button" data-cookies="sim">Aceitar</button></div>`;
  document.body.append(caixa);
}
document.addEventListener("click", (e) => {
  const escolha = e.target.closest("[data-cookies]")?.dataset.cookies;
  if (e.target.closest(".abrir-cookies") && !previa) perguntarCookies();
  if (!escolha) return;
  try { localStorage.setItem(COOKIES, escolha); } catch { /* sem armazenamento: vale só para esta visita */ }
  e.target.closest(".cookies").remove();
  if (escolha === "sim") ligarMedicao();
  else if (medindo) location.reload(); // mudou de ideia: recarrega sem a medição
});
function medir(evento, eventoGoogle, sobre) {
  window.fbq?.("track", evento, { content_name: sobre });
  window.gtag?.("event", eventoGoogle, { item_name: sobre });
}

/* Imagens enviadas pelo painel: cada uma é um documento. O id muda quando a imagem muda, então dá para guardar no navegador. */
const imagens = new Map();
async function buscarImagem(id) {
  let guarda = null;
  try { guarda = await caches.open("hyper-landing-img"); const r = await guarda.match(`/landing/${id}`); if (r) return r.text(); } catch { /* navegador sem guarda */ }
  const dados = (await ler(id)).dados?.stringValue || "";
  if (!/^data:image\/(jpeg|png|webp);base64,/.test(dados)) throw new Error("imagem inválida");
  try { await guarda?.put(`/landing/${id}`, new Response(dados)); } catch { /* sem espaço */ }
  return dados;
}
function preencherImagens() {
  raiz.querySelectorAll("img[data-img]").forEach(async (img) => {
    const id = img.dataset.img;
    if (!imagens.has(id)) imagens.set(id, buscarImagem(id));
    try { img.src = await imagens.get(id); } catch (e) { imagens.delete(id); img.remove(); console.warn("Imagem:", e.message); }
  });
}

let conteudoAtual = completar(null), atual = raiz.innerHTML.trim();
function desenhar(conteudo) {
  conteudoAtual = completar(conteudo);
  const html = montar(conteudoAtual).trim();
  if (html !== atual) { raiz.innerHTML = html; atual = html; preencherImagens(); }
  mostrar();
}

if (previa) {
  document.documentElement.classList.add("previa");
  window.addEventListener("message", (e) => {
    if (e.origin !== location.origin || e.source !== window.parent) return;
    for (const [id, dados] of Object.entries(e.data?.imagens || {})) imagens.set(id, Promise.resolve(dados));
    if (e.data?.conteudo) { const y = scrollY; desenhar(e.data.conteudo); scrollTo(0, y); }
    if (e.data?.irPara) {
      const alvo = [...document.querySelectorAll("[data-edita]")].filter((x) => x.dataset.edita === e.data.irPara).pop();
      alvo?.scrollIntoView({ block: "start" });
    }
  });
  // Na prévia, tocar num trecho abre o campo dele no painel (em vez de sair da página)
  document.addEventListener("click", (e) => {
    const trecho = e.target.closest("[data-edita]");
    if (e.target.closest("a")) e.preventDefault();
    if (trecho) window.parent.postMessage({ edita: trecho.dataset.edita }, location.origin);
  });
  window.parent.postMessage({ previaPronta: true }, location.origin);
  mostrar();
} else {
  let guardado = null;
  try { guardado = JSON.parse(localStorage.getItem(CHAVE)); } catch { /* sem armazenamento */ }
  origemDaVisita();
  if (guardado) desenhar(guardado);
  const ancora = location.hash.slice(1);
  ler("publicado").then((campos) => {
    const texto = campos.conteudo?.stringValue;
    if (!texto) return;
    desenhar(JSON.parse(texto));
    cuidarDosCookies();
    try { localStorage.setItem(CHAVE, texto); } catch { /* sem armazenamento */ }
    if (ancora) document.getElementById(decodeURIComponent(ancora))?.scrollIntoView();
  }).catch((e) => console.warn("Conteúdo publicado:", e.errors?.map((x) => x.message).join("; ") || e.message)).finally(mostrar);
}
