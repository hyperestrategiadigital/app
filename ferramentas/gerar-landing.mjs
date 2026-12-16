// Atualiza o index.html da landing com o conteúdo padrão (public/landing/conteudo.js), já pronto no HTML.
// Rodar sempre que mudar conteudo.js ou montar.js:  node ferramentas/gerar-landing.mjs
// Com --conferir, só avisa se o index.html está desatualizado (usado nos testes).
import { readFileSync, writeFileSync } from "node:fs";
import { PADRAO } from "../public/landing/conteudo.js";
import { montar } from "../public/landing/montar.js";

const arquivo = new URL("../public/index.html", import.meta.url);
const antes = readFileSync(arquivo, "utf8");
const [inicio, fim] = ["<!-- início do conteúdo gerado -->", "<!-- fim do conteúdo gerado -->"];
const a = antes.indexOf(inicio) + inicio.length, b = antes.indexOf(fim);
if (b < a) throw new Error("Marcas do conteúdo gerado não encontradas no index.html.");
const depois = antes.slice(0, a) + `<div id="pagina">${montar(PADRAO).trim()}</div>` + antes.slice(b);
if (process.argv.includes("--conferir")) {
  if (antes !== depois) { console.error("index.html desatualizado: rode node ferramentas/gerar-landing.mjs"); process.exit(1); }
} else { writeFileSync(arquivo, depois); console.log("index.html atualizado."); }
