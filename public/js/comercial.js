// Comercial: catálogo de serviços com preços, modelo de contrato, despesas fixas e reserva.
// Tudo fica em espacos/hyper/config/comercial (só quem tem Financeiro e vê todos os clientes lê; só admin grava).
// Os dados reais (preços, dados da Hyper) entram pelo app (Financeiro → Configurar), nunca no repositório.
import { dados } from "./db.js";
import { esc, fmtMoeda, hojeISO, addDias, dataDe } from "./ui.js";

export const configComercial = () => dados.config.find((c) => c.id === "comercial") || {};

/** Serviços que já vêm prontos (sem preço: o preço é definido em Financeiro → Configurar). */
export const SERVICOS_PADRAO = [
  { id: "trafego", nome: "Gestão de tráfego pago (Meta Ads e Google Ads)", tipo: "mensal", preco: 0, trafego: true,
    descricao: "Criação, acompanhamento e otimização das campanhas, com relatório mensal de resultados.",
    entregas: ["Configuração e organização das contas (Meta Ads e Google Ads);", "Criação, acompanhamento e otimização das campanhas;", "Textos e orientações para os criativos dos anúncios;", "Relatório mensal simples com os resultados."],
    itens: [
      "Manutenção e organização das informações específicas dos canais (Meta Ads e Google Ads) e manutenção do investimento em anúncios;",
      "Acompanhamento do desempenho de cada campanha, assegurando a melhor cobertura dos públicos e/ou dos mercados objetivados, sendo de responsabilidade da CONTRATANTE o pagamento do valor de mídia a ser utilizado;",
      "Revisão e manutenção de textos para criativos, com técnicas adequadas de SEO (Search Engine Optimization), de acordo com os temas pré-definidos pela CONTRATANTE e em encontro ao surgimento de novas demandas nos canais;",
      "Monitoramento do engajamento do público e disponibilização de ferramentas e/ou tutoriais que ajudem a CONTRATANTE a verificar relatórios simples mensais, baseados nos resultados apresentados pelas próprias plataformas;"
    ] },
  { id: "social", nome: "Gestão de redes sociais (social media)", tipo: "mensal", preco: 0,
    descricao: "Planejamento mensal, criação de artes e textos, publicação e relatório.",
    entregas: ["Planejamento mensal com calendário para aprovação;", "Conteúdos estáticos, carrosséis e stories;", "Textos (copy) seguindo o tom de voz da marca;", "Publicação e agendamento dos posts aprovados;", "Relatório mensal simples dos perfis."],
    itens: [
      "Planejamento mensal de conteúdo, com calendário de publicações enviado para aprovação da CONTRATANTE;",
      "Criação de artes e textos (copy) para as publicações, seguindo a identidade visual e o tom de voz da marca;",
      "Publicação e agendamento dos conteúdos aprovados nos perfis da CONTRATANTE;",
      "Relatório mensal simples com os principais resultados dos perfis;"
    ] },
  { id: "video", nome: "Edição de vídeos (Reels)", tipo: "mensal", preco: 0,
    descricao: "Edição de vídeos curtos para as redes sociais.",
    itens: ["Edição de vídeos curtos para as redes sociais, a partir do material bruto enviado pela CONTRATANTE ou captado em gravações agendadas;"] },
  { id: "landing", nome: "Criação de landing page", tipo: "unico", preco: 0,
    descricao: "Página de captura para coleta de leads e redirecionamento para o contato.",
    itens: ["Criação de Landing Page para coleta de leads e redirecionamento de contato;"] },
  { id: "manutencao-lp", nome: "Manutenção de landing page", tipo: "mensal", preco: 0,
    descricao: "Ajustes de textos, imagens e integrações da página.",
    itens: ["Manutenção da Landing Page, com ajustes de textos, imagens e integrações quando necessário;"] },
  { id: "identidade", nome: "Identidade visual", tipo: "unico", preco: 0,
    descricao: "Logo, paleta de cores, tipografia e aplicações básicas.",
    itens: ["Criação de identidade visual (logo, paleta de cores, tipografia e aplicações básicas), com até 2 (duas) rodadas de ajustes;"] }
];
export const servicosCatalogo = () => configComercial().servicos?.length ? configComercial().servicos : SERVICOS_PADRAO;

/* ---------------- Tabelas de preço (por cidade) ---------------- */
// Cada serviço pode ter um preço por tabela (ex.: Itararé e Curitiba): { precos: { "Itararé": 150, "Curitiba": 200 } }.
// `preco` continua sendo o da 1ª tabela (contratos e telas antigas usam ele). Serviço "sob consulta" não tem preço.
// Também: `categoria` (agrupa no orçamento) e `unidade` (Conteúdo, Hora, Peça, Projeto, Mensal…).
export const tabelasPreco = () => configComercial().tabelas || [];
export const precoNa = (s, tabela, variacao = "") => {
  const v = variacao && (s?.variacoes || []).find((x) => x.nome === variacao);
  const fonte = v || s;
  return tabela && fonte?.precos && fonte.precos[tabela] != null ? Number(fonte.precos[tabela]) || 0 : Number(fonte?.preco ?? s?.preco) || 0;
};
/** Tipo de preço: "fixo", "a_partir" (valor inicial) ou "sob_orcamento" (sem preço; antigo `sobConsulta`). */
export const tipoPreco = (s) => s?.tipoPreco || (s?.sobConsulta ? "sob_orcamento" : "fixo");
export const ativo = (s) => (s?.status || "ativo") !== "inativo";
export const pedidoMinimo = () => Number(configComercial().pedidoMinimo) || 0;
/** Hora de referência (Financeiro → Configurar): para ver quanto tempo um preço "paga". */
export const horaReferencia = () => Number(configComercial().horaReferencia) || 0;
export const tempoEquivalente = (preco) => {
  const h = horaReferencia(); if (!h || !preco) return "";
  const min = Math.round((preco / h) * 60);
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${min % 60 ? String(min % 60).padStart(2, "0") : ""}`;
};
const chaveNome = (n) => String(n || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
const numeroBR = (t) => {
  const s = String(t || "").trim();
  if (/consulta|or[cç]amento/i.test(s)) return null;
  if (!/\d/.test(s)) return undefined;
  const n = Number(s.replace(/[^\d,.-]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : undefined;
};

/**
 * Lê uma tabela colada (de um documento ou planilha: colunas separadas por tabulação).
 * Cabeçalho "Serviço | Unidade | <tabela 1> | <tabela 2>…" define as tabelas (cidades); a linha de texto logo
 * antes do cabeçalho vira a categoria. Cabeçalho "Contrato | <opção 1> | <opção 2>" (planos recorrentes) vira um
 * serviço mensal por plano e opção (ex.: "Gestão Meta ou Google · contrato trimestral"); "mensal avulso" fica de fora,
 * porque já é um serviço da tabela. Linhas de texto (observações) são ignoradas.
 */
export function lerTabelaColada(texto) {
  const linhas = String(texto || "").split(/\r?\n/);
  const servicos = [], tabelas = [];
  let categoria = "", modo = null, colunas = [], ultimaFrase = "";
  let anterior = null; // último serviço lido (as linhas "↳" são variações dele)
  for (const bruta of linhas) {
    // Tabela em markdown ("| a | b |") também vale; a linha "|---|---|" é ignorada
    const md = /^\s*\|/.test(bruta);
    const cols = md ? bruta.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim()) : bruta.split("\t").map((c) => c.trim());
    if (md && cols.every((c) => /^:?-+:?$/.test(c))) continue;
    const titulo = bruta.replace(/^#+\s*/, "").replace(/^categoria\s*\d+\s*[—–-]\s*/i, "").replace(/\*\*/g, "").trim();
    if (cols.length < 3 || !cols[0]) {
      const t = titulo;
      // Título = linha curta que não termina em ponto (um parágrafo explicativo depois do título não o substitui).
      // Texto colado às vezes junta o fim de um parágrafo com o título seguinte ("…ao público.Estratégia e planejamento").
      const ultimoTrecho = t.split(/(?<=[.:!?])\s*(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ])/).pop().trim();
      if (t && ultimoTrecho.length <= 70 && !/[.:;!?]$/.test(ultimoTrecho) && !/^\*/.test(ultimoTrecho)) ultimaFrase = ultimoTrecho;
      if (t) modo = null;
      continue;
    }
    if (/^servi[cç]o$/i.test(cols[0])) {
      modo = "servicos"; colunas = cols.slice(2); categoria = ultimaFrase || categoria;
      for (const c of colunas) if (!tabelas.includes(c)) tabelas.push(c);
      continue;
    }
    if (/^contrato$/i.test(cols[0])) { modo = "planos"; colunas = cols.slice(1); categoria = ultimaFrase || "Planos recorrentes"; continue; }
    if (modo === "servicos") {
      const precos = {}; let semPreco = 0, aPartir = false;
      colunas.forEach((tab, i) => {
        const bruto = cols[2 + i] || "";
        if (/a partir/i.test(bruto)) aPartir = true;
        const n = numeroBR(bruto); if (n === null) semPreco++; else if (n !== undefined) precos[tab] = n;
      });
      const unidade = cols[1] || "";
      const nome = cols[0].replace(/\*+$/, "").trim();
      // "↳ Trimestral": variação do serviço anterior (a 1ª variação é a padrão e dá o preço base)
      if (/^↳/.test(nome) && anterior) {
        const v = { nome: nome.replace(/^↳\s*/, ""), precos };
        if (!anterior.variacaoPadrao) { anterior.variacaoPadrao = v.nome; anterior.precos = { ...precos }; }
        else anterior.variacoes.push(v);
        continue;
      }
      const tipoPreco = semPreco && semPreco === colunas.length ? "sob_orcamento" : aPartir ? "a_partir" : "fixo";
      anterior = { nome, categoria, unidade, tipo: /m[eê]s|mensal/i.test(unidade) ? "mensal" : "unico", precos, tipoPreco, sobConsulta: tipoPreco === "sob_orcamento", variacoes: [], variacaoPadrao: "",
        terceiro: /terceiro/i.test(nome), // ex.: "Cachê de influenciador (custo de terceiro)": entra no orçamento como repasse
        trafego: /tr[aá]fego|ads/i.test(categoria + " " + nome) && /m[eê]s|mensal/i.test(unidade) };
      servicos.push(anterior);
    } else if (modo === "planos") {
      if (/avulso/i.test(cols[0])) continue;
      colunas.forEach((opcao, i) => {
        const n = numeroBR(cols[1 + i]);
        if (n == null) return;
        servicos.push({ nome: `Gestão ${opcao} · contrato ${cols[0].toLowerCase()}`, categoria, unidade: "Mensal", tipo: "mensal", precos: {}, precoUnico: n, sobConsulta: false, trafego: true });
      });
    }
  }
  // Planos valem igual em todas as tabelas
  for (const s of servicos) if (s.precoUnico != null) { for (const t of tabelas) s.precos[t] = s.precoUnico; delete s.precoUnico; }
  return { tabelas, servicos };
}

/** Junta a tabela colada ao catálogo: atualiza preço, unidade e categoria de quem já existe (pelo nome) e acrescenta os novos. Entregas e itens do contrato ficam. */
export function juntarTabela(atual, lida) {
  const lista = atual.map((s) => ({ ...s }));
  let novos = 0, atualizados = 0;
  for (const n of lida.servicos) {
    const preco = precoNa(n, lida.tabelas[0]);
    const existente = lista.find((s) => chaveNome(s.nome) === chaveNome(n.nome));
    const valores = { categoria: n.categoria, unidade: n.unidade, tipo: n.tipo, precos: n.precos, preco, sobConsulta: n.sobConsulta, tipoPreco: n.tipoPreco || (n.sobConsulta ? "sob_orcamento" : "fixo"),
      variacoes: n.variacoes || [], variacaoPadrao: n.variacaoPadrao || "", status: "ativo", ...(n.trafego ? { trafego: true } : {}), ...(n.terceiro ? { terceiro: true } : {}) };
    if (existente) { Object.assign(existente, valores); atualizados++; }
    else { lista.push({ id: `s-${chaveNome(n.nome).slice(0, 40)}`, nome: n.nome, descricao: "", itens: [], ...valores }); novos++; }
  }
  return { servicos: lista, novos, atualizados };
}
export const servicoPorNome = (nome) => servicosCatalogo().find((s) => s.nome === nome);
export const despesasFixas = () => configComercial().despesasFixas || [];
export const reserva = () => Number(configComercial().reserva) || 0;

/* ---------------- Datas e valores por extenso ---------------- */

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
export const dataExtenso = (iso) => { const [a, m, d] = iso.split("-"); return `${d} de ${MESES[Number(m) - 1]} de ${a}`; };
export const dataCurta = (iso) => iso.split("-").reverse().join("/");

/** N-ésimo dia útil do mês (segunda a sexta; feriados não entram na conta). */
export function diaUtil(mes, n) {
  let conta = 0;
  for (let d = `${mes}-01`; d.startsWith(mes); d = addDias(d, 1)) {
    const s = dataDe(d).getDay();
    if (s !== 0 && s !== 6 && ++conta === n) return d;
  }
  return addDias(`${mes}-01`, 27);
}

const UNIDADES = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const DEZENAS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const CENTENAS = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];
function ate999(n) {
  if (n === 100) return "cem";
  const c = Math.floor(n / 100), r = n % 100, partes = [];
  if (c) partes.push(CENTENAS[c]);
  if (r) partes.push(r < 20 ? UNIDADES[r] : DEZENAS[Math.floor(r / 10)] + (r % 10 ? " e " + UNIDADES[r % 10] : ""));
  return partes.join(" e ");
}
function inteiroExtenso(n) {
  if (n === 0) return "zero";
  const grupos = [[Math.floor(n / 1e6), (g) => (g === 1 ? "um milhão" : ate999(g) + " milhões")], [Math.floor((n % 1e6) / 1000), (g) => (g === 1 ? "mil" : ate999(g) + " mil")], [n % 1000, ate999]]
    .filter(([g]) => g > 0);
  return grupos.map(([g, f], i) => (i && i === grupos.length - 1 && (g < 100 || g % 100 === 0) ? "e " : "") + f(g)).join(" ");
}
/** 1234.5 → "mil duzentos e trinta e quatro reais e cinquenta centavos" */
export function valorExtenso(valor) {
  const centavos = Math.round((Number(valor) || 0) * 100);
  const reais = Math.floor(centavos / 100), cent = centavos % 100;
  const partes = [];
  if (reais || !cent) partes.push(reais === 1 ? "um real" : inteiroExtenso(reais) + (reais % 1e6 === 0 && reais ? " de reais" : " reais"));
  if (cent) partes.push(cent === 1 ? "um centavo" : ate999(cent) + " centavos");
  return partes.join(" e ");
}
export const valorComExtenso = (v) => `${fmtMoeda(v)} (${valorExtenso(v)})`;

const ORDINAIS = ["", "primeiro", "segundo", "terceiro", "quarto", "quinto", "sexto", "sétimo", "oitavo", "nono", "décimo"];
/** "até o quinto dia útil de cada mês" ou "todo dia 15 de cada mês". */
export function textoVencimento({ vencimentoUtil, diaVencimento }) {
  const d = Number(diaVencimento) || 10;
  return vencimentoUtil ? `até o ${ORDINAIS[d] || d + "º"} dia útil de cada mês` : `até o dia ${String(d).padStart(2, "0")} de cada mês`;
}

/* ---------------- Contrato ---------------- */

// Modelo padrão. {{CAMPOS}} são trocados pelos dados do formulário. Pode ser trocado em Financeiro → Configurar.
export const MODELO_CONTRATO = `CONTRATO PARTICULAR DE PRESTAÇÃO DE SERVIÇOS

Pelo presente instrumento particular de Contrato de Prestação de Serviços, a CONTRATANTE {{CONTRATANTE}}{{DOC_CONTRATANTE}} e a CONTRATADA {{CONTRATADA}}{{DOC_CONTRATADA}} ajustam entre si as cláusulas e condições do presente contrato, conforme disposto a seguir.

CLÁUSULA PRIMEIRA: DA PRESTAÇÃO DE SERVIÇOS

1º - Este contrato tem como objetivo a prestação de serviços de {{OBJETO}} e será desenvolvido consoante os pontos explicados logo abaixo:

{{ITENS}}

CLÁUSULA SEGUNDA: DAS CONDIÇÕES DA PRESTAÇÃO DOS SERVIÇOS

Item I - Obrigações da CONTRATADA

A CONTRATADA compromete-se a:

Prestar os serviços completos descritos acima, incluindo todas as ações e estratégias necessárias para o bom desempenho das campanhas e conteúdos.

Proteger a imagem da CONTRATANTE, adotando práticas éticas e em conformidade com o Código de Defesa do Consumidor (Lei nº 8.078/1990) e o Código Brasileiro de Autorregulamentação Publicitária.

Estudar o conceito, marca, produto ou serviço da CONTRATANTE, analisando suas características, pontos fortes e fracos, bem como sua posição no mercado, público e concorrência, quando aplicável.

Seguir as regras, políticas e termos de uso das plataformas utilizadas (como Meta Ads), reconhecendo que eventuais penalidades ou bloqueios impostos pelas plataformas podem ocorrer por motivos fora de seu controle. A CONTRATADA somente será responsabilizada por tais sanções caso se comprove que resultaram exclusivamente de sua conduta inadequada.

Manter qualidade, padrão e regularidade nos serviços prestados, respeitando prazos e condições previamente definidas, e mantendo comunicação constante com a CONTRATANTE durante todo o processo.

Item II - Obrigações da CONTRATANTE

A CONTRATANTE se compromete a:

Fornecer à CONTRATADA todas as informações, materiais, textos, ideias e imagens necessários para o desenvolvimento dos serviços, em formato digital e dentro do prazo máximo de 48 horas úteis, a fim de evitar atrasos no cronograma.

Cumprir os prazos estabelecidos para pagamentos e entregas de materiais, garantindo o andamento regular do projeto.

Sugerir conteúdos e informações para divulgação, sendo integralmente responsável pela veracidade e legalidade desses dados, incluindo eventuais infrações relacionadas a propaganda enganosa, atos ilícitos ou violação de direitos autorais.

Arcar com todos os tributos decorrentes deste contrato, conforme definido pela legislação vigente. Caso seja responsável por reter e recolher impostos na fonte, deverá fazê-lo dentro dos prazos legais.

CLÁUSULA TERCEIRA: PRAZO

Parágrafo único. O início da prestação do serviço e do contrato aqui disposto se dará a partir do dia {{INICIO}}, com vigência de {{MESES}} meses, encerrando-se no dia {{FIM}}.

CLÁUSULA QUARTA: VALORES E FORMAS DE PAGAMENTO

1º - Pelos serviços prestados, a CONTRATANTE pagará à CONTRATADA {{VALORES}}

2º - Em caso de rescisão contratual, não haverá devolução de valores já pagos à CONTRATADA. A CONTRATANTE poderá encerrar o contrato a qualquer momento, mediante aviso prévio, caso identifique descumprimento das cláusulas ou insatisfação com os serviços.

3º - O não pagamento dos serviços em até 5 (cinco) dias após o vencimento resultará na suspensão imediata dos serviços, podendo gerar cobrança judicial ou extrajudicial.

4º - A CONTRATADA executará apenas os serviços previstos neste contrato. Qualquer solicitação adicional será cobrada à parte, com orçamento e aprovação prévia de ambas as partes.
{{VERBA}}
CLÁUSULA QUINTA: RESCISÃO DE CONTRATO

1º - Em caso de rescisão contratual por qualquer uma das partes sem o cumprimento do aviso prévio de 30 (trinta) dias, será aplicada uma multa equivalente a 50% (cinquenta por cento) do valor mensal contratado, a ser paga pela parte que der causa à rescisão.

2º - O presente contrato poderá ser rescindido por extinção de qualquer das partes, decretação de falência ou decurso natural do prazo.

CLÁUSULA SEXTA: DISPOSIÇÕES GERAIS

1º - Todos os direitos autorais do projeto pertencem à CONTRATADA, incluindo o direito de divulgar o trabalho em seus canais, mesmo após o fim do contrato.

2º - Os arquivos abertos (editáveis) são de propriedade da CONTRATADA, que poderá decidir se os entrega ou não à CONTRATANTE. No entanto, a CONTRATANTE tem uso comercial completo das peças finalizadas, desde que os pagamentos estejam em dia.

3º - A CONTRATADA pode subcontratar ou transferir serviços, permanecendo responsável pela execução e qualidade do trabalho.

4º - A CONTRATANTE não será responsabilizada por questões legais ou administrativas relacionadas ao trabalho da CONTRATADA.

5º - As partes declaram que seus representantes são legalmente autorizados a firmar este contrato e responder por suas obrigações.

6º - CONTRATANTE e CONTRATADA são independentes, sem qualquer vínculo empregatício ou de representação comercial. Nenhuma das partes pode assumir compromissos em nome da outra.

7º - A tolerância com atrasos ou falhas não implica renúncia de direitos. As partes podem exigir o cumprimento do contrato a qualquer momento.

8º - Caso o serviço não possa ser executado por informações incorretas ou omissões da CONTRATANTE, isso não será considerado falha da CONTRATADA, caracterizando descumprimento por parte da CONTRATANTE.

9º - Fica definido o foro da cidade de {{FORO}} como o local para resolver qualquer conflito decorrente deste contrato.

10º - Este contrato segue as leis brasileiras aplicáveis, incluindo a Lei nº 4.680/65, os Decretos nº 57.690/66 e nº 4.563/02, a Lei de Direitos Autorais (Lei nº 9.610/98), as Normas da Atividade Publicitária e o Código de Ética dos Profissionais de Propaganda.

CLÁUSULA SÉTIMA: CONFIDENCIALIDADE E PRIVACIDADE

1º - Ambas as partes se comprometem a manter sigilo absoluto sobre quaisquer informações, dados ou documentos confidenciais compartilhados durante a vigência deste contrato, incluindo, mas não se limitando, a estratégias de marketing, valores, dados de clientes e quaisquer materiais exclusivos. A confidencialidade também abrange metodologias, ferramentas e estratégias utilizadas pela CONTRATADA.

CLÁUSULA OITAVA: REVISÃO E RENOVAÇÃO CONTRATUAL

1º - Este contrato poderá ser revisado a qualquer momento, mediante solicitação de uma das partes, desde que a solicitação seja formalizada por escrito e devidamente acordada entre as partes.

2º - Caso ambas as partes concordem, este contrato poderá ser renovado automaticamente por mais 12 (doze) meses, mediante reajuste do valor mensal conforme índice inflacionário oficial ou acordo prévio entre as partes.

3º - A renovação automática será considerada aceita caso nenhuma das partes manifeste interesse em encerrar o contrato com, pelo menos, 30 (trinta) dias de antecedência do término da vigência atual.

Justo e acordado o presente instrumento, CONTRATANTE e CONTRATADA assinam o presente instrumento em 02 (duas) vias de igual teor e diante de duas testemunhas.

{{CIDADE}}, {{DATA}}

{{ASSINATURAS}}`;

const LETRAS = "abcdefghijklmnopqrstuvwxyz";

/**
 * Monta o texto do contrato. v: { contratante, documento, servicos: [nomes], mensalidade, valorUnico, condicaoUnico,
 * inicio, meses, vencimentoUtil, diaVencimento, pagamento: "pre"|"pos", verba, data }
 */
export function textoContrato(v) {
  const cfg = configComercial();
  const hyper = cfg.contratada || {};
  const servicos = (v.servicos || []).map(servicoPorNome).filter(Boolean);
  const unicos = servicos.filter((s) => s.tipo === "unico");
  const itens = servicos.flatMap((s) => s.itens || []).map((t, i) => `(${LETRAS[i] || i + 1}) ${t}`);
  if (itens.length) itens[itens.length - 1] = itens[itens.length - 1].replace(/;$/, ".");
  const objeto = servicos.map((s) => s.nome.replace(/ \(.*\)$/, "").toLowerCase());
  const objetoTexto = objeto.length > 1 ? `${objeto.slice(0, -1).join(", ")} e ${objeto.at(-1)}` : objeto[0] || "marketing digital";
  const meses = Number(v.meses) || 12;
  const fim = addDias(addMeses(v.inicio || hojeISO(), meses), -1);
  const valores = [];
  if (Number(v.mensalidade) > 0) valores.push(`o valor mensal de ${valorComExtenso(v.mensalidade)}, via PIX, ${textoVencimento(v)}${v.pagamento === "pre" ? ", de forma antecipada (referente ao mês de prestação)" : v.pagamento === "pos" ? ", referente ao mês anterior de prestação" : ""}`);
  if (Number(v.valorUnico) > 0) valores.push(`o valor único de ${valorComExtenso(v.valorUnico)} referente a ${unicos.map((s) => s.nome.toLowerCase()).join(" e ") || "projeto"}${v.condicaoUnico ? `, ${v.condicaoUnico}` : ""}`);
  const temTrafego = servicos.some((s) => s.trafego);
  const verba = temTrafego ? `
5º - O valor destinado aos anúncios (verba de mídia${v.verba ? `, previsto em ${v.verba}` : ""}) é de responsabilidade da CONTRATANTE e deverá ser pago diretamente à CONTRATADA, por depósito, transferência bancária ou cartão de crédito, até o dia 05 (cinco) de cada mês, ou conforme acordo prévio entre as partes, para garantir a continuidade das campanhas.
` : "";
  const linha = "_____________________________________";
  const assinaturas = `Assinatura: ${linha}\n${(hyper.nome || "CONTRATADA").toUpperCase()} - CONTRATADA${hyper.documento ? `\n${hyper.documento}` : ""}\n\nAssinatura: ${linha}\n${(v.contratante || "CONTRATANTE").toUpperCase()} - CONTRATANTE${v.documento ? `\n${v.documento}` : ""}`;
  const trocas = {
    CONTRATANTE: (v.contratante || "").toUpperCase(),
    DOC_CONTRATANTE: v.documento ? `, registrada sob o ${v.documento},` : ",",
    CONTRATADA: (hyper.nome || "").toUpperCase(),
    DOC_CONTRATADA: hyper.documento ? `, registrada sob o ${hyper.documento},` : ",",
    OBJETO: objetoTexto,
    ITENS: itens.join("\n\n"),
    INICIO: dataCurta(v.inicio || hojeISO()),
    MESES: `${meses} (${inteiroExtenso(meses)})`,
    FIM: dataCurta(fim),
    VALORES: (valores.join("; e ") || "o valor combinado") + ".",
    VERBA: verba,
    FORO: hyper.foro || hyper.cidade || "",
    CIDADE: (hyper.cidade || "").split("/")[0].toUpperCase(),
    DATA: dataExtenso(v.data || hojeISO()),
    ASSINATURAS: assinaturas
  };
  return (cfg.modeloContrato || MODELO_CONTRATO).replace(/\{\{([A-Z_]+)\}\}/g, (_, k) => trocas[k] ?? "");
}

function addMeses(iso, n) {
  const [a, m, d] = iso.split("-").map(Number);
  const alvo = new Date(a, m - 1 + n, 1);
  const ultimo = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
  return `${alvo.getFullYear()}-${String(alvo.getMonth() + 1).padStart(2, "0")}-${String(Math.min(d, ultimo)).padStart(2, "0")}`;
}

/* ---------------- Documentos (PDF pelo navegador e Word) ---------------- */

const base = () => location.origin + location.pathname.replace(/[^/]*$/, "");

/** Texto do contrato → HTML simples (títulos em negrito, parágrafos justificados). */
export function htmlContrato(texto) {
  return texto.split(/\n{2,}/).map((bloco, i) => {
    const linhas = bloco.split("\n").map(esc).join("<br>");
    if (i === 0) return `<h1>${linhas}</h1>`;
    if (/^(CLÁUSULA|Item [IVX]+)/.test(bloco)) return `<h2>${linhas}</h2>`;
    if (/^Assinatura:/.test(bloco)) return `<p class="assinatura">${linhas}</p>`;
    return `<p>${linhas}</p>`;
  }).join("\n");
}

const CSS_DOC = `body{font-family:Arial,Helvetica,sans-serif;font-size:11.5pt;line-height:1.5;color:#1A1A1A;max-width:760px;margin:32px auto;padding:0 24px}
h1{font-size:14pt;text-align:center;margin:0 0 24px}h2{font-size:11.5pt;margin:20px 0 8px}p{text-align:justify;margin:0 0 10px}
.assinatura{text-align:left;margin-top:28px}@media print{@page{size:A4;margin:20mm}body{margin:0;padding:0}}`;

export function documentoContrato(titulo, texto) {
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(titulo)}</title><style>${CSS_DOC}</style></head><body>${htmlContrato(texto)}</body></html>`;
}

/**
 * Abre o documento numa aba nova e chama a impressão (Salvar como PDF). Aceita o HTML ou uma promessa dele:
 * a aba abre na hora do clique (senão o navegador bloqueia) e recebe o documento quando ficar pronto.
 */
export async function abrirParaPDF(html) {
  const janela = window.open("", "_blank");
  if (!janela) return false;
  janela.document.write("<p style='font-family:sans-serif;padding:40px'>Montando o PDF…</p>");
  const pronto = (await html).replace("</body>", "<script>window.onload=()=>setTimeout(()=>window.print(),700)<\/script></body>");
  janela.location.href = URL.createObjectURL(new Blob([pronto], { type: "text/html" }));
  return true;
}

/** Baixa um .doc (HTML que o Word abre e edita normalmente). */
export function baixarWord(html, nome) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿", html], { type: "application/msword" }));
  a.download = `${nome}.doc`;
  document.body.append(a);
  a.click();
  a.remove();
}

/* ---------------- Orçamento (proposta) ---------------- */

/** Totais do orçamento: itens [{ nome, tipo, preco, qtd }], desconto em %. */
/**
 * Totais do orçamento. Desconto e acréscimo (ex.: urgência) valem sobre os serviços da Hyper; repasse de terceiro
 * (terceiro: "hyper") entra no total sem desconto; custo pago direto pelo cliente (terceiro: "cliente") fica fora.
 * Custos: repasses + custo estimado dos serviços (quando cadastrado). Sem custo cadastrado, a margem fica "não calculada".
 */
export function totaisOrcamento(o) {
  const itens = (o.itens || []).filter((i) => i.terceiro !== "cliente");
  const valor = (i) => (Number(i.preco) || 0) * (Number(i.qtd) || 1);
  const soma = (tipo, terceiro) => itens.filter((i) => (i.tipo === "unico") === (tipo === "unico") && !!i.terceiro === terceiro).reduce((s, i) => s + valor(i), 0);
  const fator = (1 - (Number(o.desconto) || 0) / 100) * (1 + (Number(o.acrescimo) || 0) / 100);
  const r = (n) => Math.round(n * 100) / 100;
  const mensalBruto = soma("mensal", false) + soma("mensal", true), unicoBruto = soma("unico", false) + soma("unico", true);
  const mensal = r(soma("mensal", false) * fator + soma("mensal", true)), unico = r(soma("unico", false) * fator + soma("unico", true));
  const terceiros = itens.filter((i) => i.terceiro === "hyper").reduce((s, i) => s + (Number(i.custo) || valor(i)), 0);
  const proprios = itens.filter((i) => !i.terceiro);
  const comCusto = proprios.filter((i) => Number(i.custo) > 0);
  const custo = terceiros + comCusto.reduce((s, i) => s + Number(i.custo) * (Number(i.qtd) || 1), 0);
  const custoCompleto = proprios.length === comCusto.length;
  const diretoCliente = (o.itens || []).filter((i) => i.terceiro === "cliente").reduce((s, i) => s + valor(i), 0);
  return { mensalBruto, unicoBruto, mensal, unico, custo: r(custo), custoCompleto, margem: custoCompleto && (mensal + unico) ? r(mensal + unico - custo) : null, diretoCliente };
}

/** Condições de pagamento sugeridas: "Pagamento em 2x de R$ 625,00 ou desconto de 5% para pagamento à vista (R$ 1.187,50)". */
export function textoPagamento(o) {
  const t = totaisOrcamento(o);
  const partes = [];
  if (t.unico) {
    const n = Number(o.parcelas) || 1, d = Number(o.descontoAvista) || 0;
    const opcoes = [];
    if (n > 1) opcoes.push(`Pagamento em ${n}x de ${fmtMoeda(t.unico / n)}`);
    if (d > 0) opcoes.push(`${opcoes.length ? "desconto" : "Desconto"} de ${String(d).replace(".", ",")}% para pagamento à vista (${fmtMoeda(t.unico * (1 - d / 100))})`);
    if (opcoes.length) partes.push(opcoes.join(" ou ") + "!");
  }
  if (t.mensal) partes.push(`Mensalidade de ${fmtMoeda(t.mensal)}, a partir do início dos serviços.`);
  return partes.join(" ");
}

/** Entregas de um serviço na proposta (as do catálogo ou a descrição). */
export const entregasDe = (s) => (s?.entregas?.length ? s.entregas : s?.descricao ? [s.descricao] : []);

const paragrafos = (texto) => String(texto || "").split(/\n{2,}|\n/).map((l) => l.trim()).filter(Boolean).map((l) => `<p>${esc(l)}</p>`).join("");

/** Proposta no formato da Hyper: apresentação, sobre, escopo numerado, organização, investimento e condições. */
export async function documentoOrcamento(o) {
  const t = totaisOrcamento(o);
  const cfg = configComercial();
  const hyper = cfg.contratada || {};
  const itens = (o.itens || []).filter((i) => i.nome && i.terceiro !== "cliente");
  const diretos = (o.itens || []).filter((i) => i.nome && i.terceiro === "cliente");
  const escopo = itens.map((i, n) => `<section class="bloco-escopo"><h3>${n + 1}. ${esc((i.variacao ? `${i.nome} · ${i.variacao}` : i.nome).toUpperCase())}</h3>
    ${(i.detalhes || []).length ? `<ul>${i.detalhes.map((d) => `<li>${esc(d)}</li>`).join("")}</ul>` : ""}
    ${i.nota ? `<p class="nota">${esc(i.nota)}</p>` : ""}</section>`).join("");
  const investimento = itens.map((i) => `<li><span>${esc(i.variacao ? `${i.nome} (${i.variacao})` : i.nome)}${Number(i.qtd) > 1 ? ` (${i.qtd}x)` : ""}</span><strong>${i.aPartir ? "a partir de " : ""}${fmtMoeda((Number(i.preco) || 0) * (Number(i.qtd) || 1))}${i.tipo === "unico" ? "" : "/mês"}</strong></li>`).join("")
    + diretos.map((i) => `<li class="direto"><span>${esc(i.nome)} · pago diretamente pelo cliente</span><strong>${fmtMoeda((Number(i.preco) || 0) * (Number(i.qtd) || 1))}</strong></li>`).join("");
  const totais = [t.unico ? `Valor total do projeto: ${fmtMoeda(t.unico)}` : "", t.mensal ? `Mensalidade: ${fmtMoeda(t.mensal)}` : ""].filter(Boolean);
  const pagamento = o.condicoes || textoPagamento(o);
  const validade = o.validade ? dataCurta(addDias(o.data || hojeISO(), Number(o.validade))) : "";
  const contato = [hyper.instagram, hyper.email, hyper.whatsapp, hyper.contato].filter(Boolean).map(esc).join(" | ");
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Orçamento ${esc(o.titulo || "")} - ${esc(o.para || "")}</title>
<link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@1,800&family=Montserrat:wght@300;400;600;700&display=swap" rel="stylesheet">
<style>
body{font-family:Montserrat,Arial,sans-serif;color:#1A1A1A;font-size:11.5pt;line-height:1.55;max-width:780px;margin:0 auto;padding:0 28px 28px}
.capa{background:#4E2CA3;color:#fff;padding:28px 32px;margin:0 -28px 24px;display:flex;gap:24px;align-items:center}
.capa img{height:44px}.capa small{letter-spacing:.3em;text-transform:uppercase;font-size:9pt;color:#C9D5E3}
.capa h1{font:italic 800 30pt "Barlow Condensed",Arial,sans-serif;margin:2px 0;line-height:1}.capa p{margin:2px 0;color:#C9D5E3}
h2{font:italic 800 16pt "Barlow Condensed",Arial,sans-serif;color:#4E2CA3;margin:22px 0 6px;text-transform:uppercase}
h3{font-size:11.5pt;margin:14px 0 4px}ul{margin:4px 0 6px;padding-left:20px}li{margin:2px 0}p{margin:0 0 8px;text-align:justify}
.nota{font-style:italic;color:#444}.investimento{list-style:none;padding:0}.investimento li{display:flex;justify-content:space-between;gap:16px;border-bottom:1px solid #C9D5E3;padding:6px 0}
.total{font:italic 800 18pt "Barlow Condensed",Arial,sans-serif;color:#4E2CA3;margin:12px 0 4px}.pagamento{font-style:italic}
.desconto{font-size:9.5pt;color:#606060}footer{margin-top:28px;padding-top:12px;border-top:2px solid #4E2CA3;font-size:9.5pt}
footer strong{color:#4E2CA3}@media print{@page{size:A4;margin:12mm}body{-webkit-print-color-adjust:exact;print-color-adjust:exact}.capa{margin:0 0 20px;border-radius:8px}}
</style></head><body>
<header class="capa"><img src="${base()}img/logo-branco.png" alt="Hyper"><div><small>Orçamento</small>
<h1>${esc((o.titulo || o.para || "").toUpperCase())}</h1><p><strong>${esc(o.para || "")}</strong> · Desenvolvido por Hyper</p>
<p>${dataExtenso(o.data || hojeISO())}${validade ? ` · válido até ${validade}` : ""}</p></div></header>
${paragrafos(o.apresentacao)}
${o.sobre ? `<h2>Sobre a proposta</h2>${paragrafos(o.sobre)}` : ""}
${escopo ? `<h2>Escopo das entregas</h2>${escopo}` : ""}
${o.organizacao ? `<h2>Organização do projeto</h2>${paragrafos(o.organizacao)}` : ""}
<h2>Investimento</h2>
<ul class="investimento">${investimento}</ul>
${totais.map((x) => `<p class="total">${x}</p>`).join("")}
${Number(o.acrescimo) ? `<p class="desconto">Inclui ${String(o.acrescimo).replace(".", ",")}% de acréscimo${o.motivoAcrescimo ? ` (${esc(o.motivoAcrescimo)})` : ""}.</p>` : ""}
${Number(o.desconto) ? `<p class="desconto">Já com ${String(o.desconto).replace(".", ",")}% de desconto sobre a tabela (de ${[t.unicoBruto && fmtMoeda(t.unicoBruto), t.mensalBruto && fmtMoeda(t.mensalBruto) + "/mês"].filter(Boolean).join(" e ")}).</p>` : ""}
${pagamento ? `<p class="pagamento">${esc(pagamento)}</p>` : ""}
${t.mensal && itens.some((i) => /tráfego/i.test(i.nome)) ? `<p class="desconto">A verba de anúncios (mídia) não está incluída e é paga pelo cliente.</p>` : ""}
${(cfg.condicoesGerais || "").trim() ? `<h2>Condições gerais</h2><ul class="condicoes-gerais">${cfg.condicoesGerais.split("\n").map((l) => l.trim().replace(/^[-•]\s*/, "")).filter(Boolean).map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : ""}
<footer><strong>Hyper - Estratégia Digital</strong><br><em>${esc(hyper.slogan || "Conteúdo e estratégia digital para pequenos e grandes negócios!")}</em>${contato ? `<br>${contato}` : ""}</footer>
</body></html>`;
}
