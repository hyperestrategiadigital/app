// Atualiza as páginas públicas com o conteúdo padrão (public/landing/conteudo.js), já pronto no HTML.
// Rodar sempre que mudar conteudo.js, montar.js ou privacidade.js:  node ferramentas/gerar-landing.mjs
// Com --conferir, só avisa se alguma página está desatualizada (usado nos testes).
import { readFileSync, writeFileSync } from "node:fs";
import { PADRAO } from "../public/landing/conteudo.js";
import { montar } from "../public/landing/montar.js";
import { montarPrivacidade } from "../public/landing/privacidade.js";

const [INICIO, FIM] = ["<!-- início do conteúdo gerado -->", "<!-- fim do conteúdo gerado -->"];
for (const [nome, html] of [["index.html", montar(PADRAO)], ["privacidade/index.html", montarPrivacidade(PADRAO)]]) {
  const arquivo = new URL(`../public/${nome}`, import.meta.url);
  const antes = readFileSync(arquivo, "utf8");
  const a = antes.indexOf(INICIO) + INICIO.length, b = antes.indexOf(FIM);
  if (b < a) throw new Error(`Marcas do conteúdo gerado não encontradas em ${nome}.`);
  const depois = antes.slice(0, a) + `<div id="pagina">${html.trim()}</div>` + antes.slice(b);
  if (!process.argv.includes("--conferir")) { writeFileSync(arquivo, depois); console.log(`${nome} atualizado.`); }
  else if (antes !== depois) { console.error(`${nome} desatualizado: rode node ferramentas/gerar-landing.mjs`); process.exitCode = 1; }
}
