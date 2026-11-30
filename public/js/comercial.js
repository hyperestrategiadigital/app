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
export const MODELO_CONTRATO = `CONTRATO PARTICULAR DE PRESTAÇÃO DE SERVIÇOS DE MARKETING E ESTRATÉGIA DIGITAL

Pelo presente instrumento particular, de um lado, a CONTRATANTE, {{CONTRATANTE}}{{DOC_CONTRATANTE}} e, de outro lado, a CONTRATADA, {{CONTRATADA}}{{DOC_CONTRATADA}} resolvem celebrar o presente Contrato Particular de Prestação de Serviços de Marketing e Estratégia Digital, mediante as cláusulas e condições a seguir.

CLÁUSULA PRIMEIRA — DO OBJETO E ESCOPO DOS SERVIÇOS

1.1. O presente contrato tem como objeto a prestação de serviços de {{OBJETO}}, conforme os serviços, quantidades, condições e entregáveis descritos abaixo:

{{ITENS}}

1.2. A prestação dos serviços observará o escopo comercial aprovado pela CONTRATANTE e as condições específicas do Anexo I, que integram o presente instrumento para fins de definição das entregas, responsabilidades e condições específicas.

1.3. A CONTRATADA executará exclusivamente os serviços expressamente previstos no escopo contratado, não estando obrigada à realização de atividades adicionais sem prévia negociação e aprovação comercial.

1.4. Solicitações que impliquem ampliação de escopo, aumento de quantidade, alteração de complexidade, inclusão de canais, plataformas ou novas entregas serão objeto de orçamento complementar.

1.5. A CONTRATADA possui autonomia técnica e criativa para definir os métodos, ferramentas e processos utilizados na execução dos serviços, respeitando o alinhamento estratégico, as diretrizes da marca e as condições acordadas entre as partes.

CLÁUSULA SEGUNDA — DAS OBRIGAÇÕES DA CONTRATADA

2.1. São obrigações da CONTRATADA:

I — Executar os serviços contratados com diligência, qualidade técnica, responsabilidade profissional e observância das condições previamente estabelecidas.

II — Desenvolver estratégias e materiais compatíveis com os objetivos da CONTRATANTE, considerando as informações disponíveis e as particularidades do negócio, quando aplicável ao escopo contratado.

III — Zelar pela imagem e reputação da CONTRATANTE, adotando práticas éticas e observando a legislação e as normas publicitárias aplicáveis.

IV — Respeitar os cronogramas acordados, desde que a CONTRATANTE cumpra suas obrigações relativas ao fornecimento de informações, materiais, acessos, aprovações e pagamentos.

V — Manter comunicação adequada com a CONTRATANTE, pelos canais estabelecidos entre as partes, durante o período de prestação dos serviços.

VI — Informar à CONTRATANTE sobre situações relevantes que possam comprometer a execução dos serviços ou exigir ajustes no planejamento.

VII — Observar as políticas, diretrizes e termos de utilização das plataformas digitais empregadas na prestação dos serviços.

VIII — Disponibilizar relatórios, análises e informações de desempenho conforme a periodicidade e o escopo contratados.

IX — Adotar medidas razoáveis de segurança e confidencialidade no tratamento de informações, documentos, credenciais e dados disponibilizados pela CONTRATANTE.

CLÁUSULA TERCEIRA — DAS OBRIGAÇÕES DA CONTRATANTE

3.1. São obrigações da CONTRATANTE:

I — Fornecer informações, materiais, imagens, documentos, acessos, credenciais e demais recursos necessários à execução dos serviços contratados.

II — Disponibilizar os recursos solicitados e apresentar aprovações ou solicitações de ajustes no prazo de até 2 (dois) dias úteis, salvo quando outro prazo for expressamente acordado entre as partes.

III — Garantir a veracidade, atualização e legalidade das informações comerciais, técnicas e institucionais fornecidas à CONTRATADA.

IV — Assegurar que possui os direitos, licenças e autorizações necessários para a utilização dos materiais, imagens, marcas, depoimentos e demais conteúdos que disponibilizar.

V — Realizar os pagamentos nas condições e nos prazos estabelecidos neste contrato.

VI — Informar previamente alterações relevantes em produtos, serviços, preços, condições comerciais, disponibilidade, horários, políticas internas ou quaisquer informações que possam impactar as estratégias e materiais desenvolvidos.

VII — Designar um responsável pela comunicação, validação e aprovação das entregas, evitando orientações conflitantes.

VIII — Respeitar os prazos, cronogramas e procedimentos estabelecidos para a execução dos serviços.

3.2. A CONTRATANTE é responsável pelas informações, alegações comerciais, condições promocionais e características de produtos ou serviços por ela fornecidas, sem prejuízo das responsabilidades legais da CONTRATADA por suas próprias condutas.

3.3. Nos segmentos sujeitos a regulamentações específicas, a CONTRATANTE deverá fornecer as informações técnicas e orientações necessárias, bem como realizar a validação profissional dos conteúdos quando exigida pela legislação ou pelos órgãos reguladores competentes.

3.4. Cada parte será responsável pelos tributos e obrigações fiscais que legalmente lhe competirem, observadas eventuais retenções obrigatórias na fonte.

CLÁUSULA QUARTA — DOS PRAZOS, APROVAÇÕES E ALTERAÇÕES

4.1. Os cronogramas de execução considerarão a natureza dos serviços contratados, a disponibilidade operacional da CONTRATADA e os prazos acordados entre as partes.

4.2. Atrasos no envio de informações, materiais, acessos ou aprovações por parte da CONTRATANTE poderão ocasionar a readequação proporcional dos prazos e do cronograma, sem que isso caracterize descumprimento contratual pela CONTRATADA.

4.3. Salvo disposição específica no escopo contratado, estão inclusas até 2 (duas) rodadas de alterações por entrega, desde que relacionadas ao briefing e ao direcionamento originalmente aprovados.

4.4. Cada rodada de alterações corresponde ao conjunto consolidado de solicitações encaminhadas pela CONTRATANTE sobre determinada entrega.

4.5. Alterações adicionais, mudanças de conceito, refações decorrentes de novas orientações ou modificações solicitadas após aprovação poderão ser cobradas separadamente, mediante orçamento prévio.

4.6. Correções de erros ou desconformidades comprovadamente atribuíveis à CONTRATADA não serão contabilizadas como rodadas de alterações adicionais.

4.7. A aprovação de materiais poderá ocorrer por e-mail, WhatsApp, plataforma de gestão ou outro canal de comunicação acordado, sendo os respectivos registros considerados evidências do alinhamento realizado.

4.8. A ausência de manifestação da CONTRATANTE dentro do prazo de aprovação poderá ocasionar o adiamento da publicação ou execução correspondente, sem que o silêncio seja considerado autorização automática para divulgação de materiais.

4.9. Demandas não executadas em razão de atrasos, omissões ou indisponibilidade da CONTRATANTE não serão automaticamente acumuladas para períodos posteriores. Eventual reprogramação dependerá de alinhamento entre as partes e da disponibilidade operacional da CONTRATADA, respeitados os serviços efetivamente devidos.

4.10. Solicitações urgentes ou realizadas fora do cronograma estarão sujeitas à disponibilidade da CONTRATADA e poderão receber acréscimo comercial, mediante aprovação prévia.

CLÁUSULA QUINTA — DA NATUREZA DOS SERVIÇOS E DOS RESULTADOS

5.1. Os serviços de marketing, estratégia digital, publicidade e gestão de campanhas possuem natureza predominantemente de obrigação de meio, comprometendo-se a CONTRATADA a aplicar seus conhecimentos, recursos e esforços profissionais na execução do escopo contratado.

5.2. A CONTRATADA não garante resultados comerciais específicos, incluindo, mas não se limitando a:

I — Volume de vendas ou faturamento.

II — Quantidade de leads ou contatos comerciais.

III — Número de seguidores, visualizações ou interações.

IV — Alcance, posicionamento ou distribuição de conteúdos.

V — Retorno sobre investimento publicitário.

VI — Taxas de conversão ou custos específicos de aquisição de clientes.

5.3. Os resultados das estratégias digitais dependem de fatores diversos, incluindo condições de mercado, concorrência, investimento publicitário, características dos produtos e serviços, preços, atendimento comercial, reputação da marca, comportamento do público e funcionamento das plataformas utilizadas.

5.4. Metas, projeções, estimativas e indicadores apresentados pela CONTRATADA possuem caráter estratégico e orientativo, não constituindo promessa ou garantia de desempenho.

5.5. A ausência de determinado resultado comercial, isoladamente, não caracteriza descumprimento contratual, desde que a CONTRATADA tenha executado adequadamente os serviços assumidos.

5.6. O disposto nesta cláusula não afasta a responsabilidade da CONTRATADA pela efetiva entrega dos serviços contratados, nem por erros, omissões ou descumprimentos que lhe sejam legalmente atribuíveis.

CLÁUSULA SEXTA — DOS VALORES E CONDIÇÕES DE PAGAMENTO

6.1. Pelos serviços contratados, a CONTRATANTE pagará à CONTRATADA os valores estabelecidos abaixo:

{{VALORES}}

6.2. Os pagamentos deverão ser realizados conforme os vencimentos, condições e meios estabelecidos na proposta comercial e neste instrumento.

6.3. Em caso de atraso, poderá incidir multa moratória de 2% (dois por cento) sobre o valor vencido, acrescida de juros de mora de 1% (um por cento) ao mês, calculados proporcionalmente aos dias de atraso, observados os limites legais aplicáveis.

6.4. Caso o pagamento permaneça pendente por mais de 5 (cinco) dias corridos após o vencimento, a CONTRATADA poderá suspender total ou parcialmente a prestação dos serviços, mediante comunicação à CONTRATANTE.

6.5. A suspensão decorrente de inadimplência não configura descumprimento contratual pela CONTRATADA, não afasta os valores já devidos e poderá implicar a readequação dos cronogramas.

6.6. A retomada dos serviços ocorrerá após a regularização das pendências financeiras, respeitando a disponibilidade operacional da CONTRATADA.

6.7. Valores vencidos poderão ser objeto de cobrança extrajudicial ou judicial, observadas as disposições legais aplicáveis.

6.8. Serviços adicionais, ampliações de escopo e despesas extraordinárias somente serão executados ou assumidos mediante aprovação prévia da CONTRATANTE.

6.9. Salvo quando expressamente contemplados no escopo contratado, não estão inclusos nos honorários da CONTRATADA:

I — Investimentos em plataformas de anúncios.

II — Mensalidades e licenças de ferramentas utilizadas exclusivamente pela CONTRATANTE.

III — Domínios, hospedagens e serviços de terceiros.

IV — Cachês de influenciadores, modelos, atores e demais profissionais externos.

V — Locações, equipamentos especiais e despesas de produção.

VI — Impressões e produção de materiais físicos.

VII — Deslocamentos, hospedagens, alimentação e demais despesas relacionadas a atividades presenciais.

6.10. Os custos de terceiros deverão ser previamente informados e aprovados, podendo ser pagos diretamente pela CONTRATANTE ou por intermédio da CONTRATADA, conforme acordado.

{{VERBA}}

CLÁUSULA SÉTIMA — DAS PLATAFORMAS DIGITAIS E ATIVOS DO CLIENTE

7.1. Quando aplicável, a CONTRATANTE deverá conceder à CONTRATADA os acessos e permissões necessários à execução dos serviços contratados.

7.2. As contas de anúncios, perfis comerciais, páginas, domínios e demais ativos digitais pertencentes à CONTRATANTE permanecerão sob sua titularidade, salvo disposição específica formalmente acordada.

7.3. A CONTRATADA não possui controle sobre decisões, políticas, algoritmos, instabilidades, indisponibilidades, restrições ou alterações promovidas por plataformas externas.

7.4. Bloqueios de contas, reprovações de anúncios, interrupções de serviços ou outras penalidades impostas por plataformas não caracterizarão automaticamente falha da CONTRATADA, que responderá pelas consequências de condutas que lhe sejam comprovadamente atribuíveis, nos termos da legislação aplicável.

7.5. Caso ocorram situações dessa natureza, a CONTRATADA deverá comunicar a CONTRATANTE e prestar o suporte razoavelmente necessário, dentro do escopo contratado.

7.6. A CONTRATANTE deverá evitar alterações não alinhadas em campanhas, configurações, acessos e estruturas administradas pela CONTRATADA, especialmente quando puderem comprometer a execução das estratégias.

7.7. Ao término do contrato, a CONTRATADA deverá colaborar com o encerramento de seus acessos e a devolução das informações e ativos pertencentes à CONTRATANTE, sem prejuízo da cobrança de eventuais valores pendentes.

CLÁUSULA OITAVA — DOS DIREITOS AUTORAIS E DA PROPRIEDADE INTELECTUAL

8.1. Permanecem sob titularidade da CONTRATADA, ou de seus respectivos titulares legítimos, os direitos relativos a metodologias, processos, ferramentas, sistemas, estruturas, modelos, arquivos internos, conhecimentos técnicos e demais recursos próprios empregados na prestação dos serviços.

8.2. Após a quitação dos valores correspondentes às entregas, a CONTRATANTE receberá autorização de uso comercial dos materiais finalizados desenvolvidos especificamente para sua marca, por prazo indeterminado e sem limitação territorial, para utilização em seus canais institucionais, comerciais e publicitários, respeitadas as licenças e restrições de terceiros.

8.3. A autorização de uso dos materiais finalizados permanece válida após o encerramento do contrato, desde que os valores correspondentes estejam integralmente quitados.

8.4. Arquivos abertos, editáveis, projetos-fonte, arquivos brutos de gravações e demais materiais intermediários não integram automaticamente as entregas contratadas, podendo ser disponibilizados mediante previsão expressa no escopo ou negociação complementar.

8.5. Marcas, logotipos, imagens, documentos e demais materiais originalmente pertencentes à CONTRATANTE permanecem sob sua respectiva titularidade.

8.6. Materiais provenientes de bancos de imagens, bibliotecas de fontes, trilhas sonoras, plataformas tecnológicas e outros fornecedores estarão sujeitos às condições de licenciamento dos respectivos titulares.

8.7. A CONTRATADA deverá observar os direitos autorais, direitos de imagem e licenças dos materiais por ela incorporados às entregas.

8.8. A utilização dos materiais finalizados pela CONTRATADA em portfólios, apresentações comerciais, redes sociais e estudos de caso dependerá de autorização da CONTRATANTE, que poderá ser registrada na proposta comercial ou concedida posteriormente por escrito.

8.9. A divulgação de dados financeiros, informações estratégicas, indicadores internos ou outros conteúdos confidenciais dependerá de autorização específica.

8.10. Quando o objeto contratado exigir cessão de direitos patrimoniais de autor, como em determinados projetos de identidade visual ou criações exclusivas, as condições deverão ser estabelecidas expressamente no escopo ou em instrumento complementar.

CLÁUSULA NONA — DA SUBCONTRATAÇÃO E DAS FERRAMENTAS TECNOLÓGICAS

9.1. A CONTRATADA poderá utilizar profissionais, prestadores de serviços, fornecedores e parceiros especializados para a execução total ou parcial de atividades integrantes do escopo contratado.

9.2. A subcontratação não afasta a responsabilidade da CONTRATADA pela coordenação, qualidade e cumprimento das obrigações assumidas perante a CONTRATANTE, relativamente aos serviços sob sua responsabilidade.

9.3. Quando profissionais ou fornecedores forem contratados diretamente pela CONTRATANTE, suas respectivas responsabilidades deverão ser observadas conforme as condições da contratação correspondente.

9.4. A CONTRATADA poderá utilizar softwares, plataformas de automação, sistemas próprios, ferramentas de inteligência artificial e demais recursos tecnológicos para apoiar processos de planejamento, análise, criação, produção e execução dos serviços.

9.5. A utilização desses recursos não afasta a responsabilidade profissional da CONTRATADA pelas entregas realizadas.

9.6. A CONTRATADA compromete-se a utilizar tais ferramentas de maneira responsável, respeitando a confidencialidade, a proteção de dados pessoais, os direitos de terceiros e as condições de uso aplicáveis.

CLÁUSULA DÉCIMA — DA CONFIDENCIALIDADE E PROTEÇÃO DE DADOS

10.1. Ambas as partes comprometem-se a preservar a confidencialidade das informações estratégicas, comerciais, financeiras, técnicas e operacionais recebidas em decorrência deste contrato.

10.2. A obrigação de confidencialidade abrange, entre outras informações:

I — Estratégias e planejamentos de marketing.

II — Informações comerciais e financeiras.

III — Dados de clientes, consumidores e fornecedores.

IV — Credenciais e acessos a plataformas.

V — Metodologias, ferramentas e processos internos.

VI — Documentos e materiais não disponibilizados publicamente.

10.3. A obrigação de confidencialidade permanece válida após o encerramento do contrato enquanto as informações mantiverem natureza confidencial.

10.4. Não estão abrangidas pela obrigação de sigilo as informações comprovadamente públicas, legitimamente obtidas de terceiros, previamente conhecidas pela parte receptora ou cuja divulgação seja legalmente exigida.

10.5. As partes comprometem-se a observar a Lei Geral de Proteção de Dados Pessoais — LGPD (Lei nº 13.709/2018) e demais normas aplicáveis ao tratamento de dados pessoais.

10.6. Quando a CONTRATADA realizar tratamento de dados pessoais em nome da CONTRATANTE, atuará como operadora, observando as instruções lícitas da CONTRATANTE, que exercerá a função de controladora relativamente a essas operações.

10.7. Cada parte poderá atuar como controladora independente em relação aos tratamentos de dados realizados para suas próprias finalidades administrativas, contratuais, fiscais ou legalmente justificadas.

10.8. As partes deverão adotar medidas técnicas e administrativas adequadas para proteger os dados pessoais contra acessos não autorizados, perdas, vazamentos ou tratamentos inadequados.

10.9. A CONTRATADA poderá compartilhar dados com fornecedores e parceiros estritamente necessários à execução dos serviços, observando as obrigações legais, de segurança e confidencialidade aplicáveis.

10.10. Dados pessoais e informações confidenciais não poderão ser inseridos indiscriminadamente em ferramentas públicas de inteligência artificial, devendo sua utilização observar as finalidades contratadas, as instruções lícitas da CONTRATANTE e as salvaguardas aplicáveis.

10.11. Na ocorrência de incidente de segurança envolvendo dados pessoais tratados em decorrência deste contrato, a parte que identificar o incidente deverá comunicar a outra sem demora injustificada e colaborar com as medidas de contenção, investigação e cumprimento das obrigações legais.

10.12. Encerrado o contrato, os dados pessoais tratados em nome da CONTRATANTE deverão ser devolvidos ou eliminados conforme suas instruções lícitas, ressalvadas as hipóteses de conservação autorizadas ou exigidas pela legislação.

CLÁUSULA DÉCIMA PRIMEIRA — DA VIGÊNCIA

11.1. O período de prestação dos serviços terá início em {{INICIO}} e término em {{FIM}}, conforme as condições estabelecidas no escopo contratado.

11.2. O início das atividades dependerá da formalização da contratação, do cumprimento das condições iniciais de pagamento e da disponibilização dos recursos necessários pela CONTRATANTE, quando aplicável.

11.3. Nos projetos pontuais, a prestação dos serviços estará vinculada às etapas, entregas e cronogramas definidos na proposta comercial.

11.4. A prorrogação de prazos decorrente de alterações de escopo, atrasos de aprovação ou outras circunstâncias relevantes deverá ser formalizada entre as partes.

11.5. O término da vigência não extingue obrigações financeiras pendentes, direitos de propriedade intelectual, deveres de confidencialidade ou outras responsabilidades que, por sua natureza, devam permanecer vigentes.

CLÁUSULA DÉCIMA SEGUNDA — DA RESCISÃO CONTRATUAL

12.1. O presente contrato poderá ser encerrado:

I — Pelo término natural da vigência.

II — Pela conclusão dos serviços pontuais contratados.

III — Por comum acordo entre as partes.

IV — Por iniciativa unilateral de uma das partes, observadas as condições previstas nesta cláusula.

V — Por descumprimento de obrigação contratual relevante.

VI — Por impossibilidade superveniente de continuidade dos serviços, observada a legislação aplicável.

12.2. Nos contratos de prestação recorrente, qualquer das partes poderá solicitar o encerramento antecipado, sem necessidade de justificativa, mediante comunicação formal com antecedência mínima de 30 (trinta) dias corridos.

12.3. Durante o período de aviso prévio, permanecerão vigentes as obrigações contratuais, incluindo a prestação dos serviços e os pagamentos correspondentes, salvo acordo escrito em sentido contrário.

12.4. Caso uma das partes solicite o encerramento imediato ou não cumpra integralmente o período de aviso prévio, será devida à outra parte multa compensatória equivalente a 50% (cinquenta por cento) do valor mensal contratado, reduzida proporcionalmente ao período de aviso prévio efetivamente cumprido.

12.5. O regime de encerramento antecipado previsto nos itens anteriores constitui a política de cancelamento expressamente acordada pelas partes para contratos recorrentes, sem prejuízo de direitos e disposições legais cuja aplicação não possa ser afastada.

12.6. Nos projetos pontuais, em caso de cancelamento antecipado, serão apurados os valores correspondentes aos serviços efetivamente executados, às etapas iniciadas proporcionalmente ao trabalho realizado e às despesas não recuperáveis previamente autorizadas.

12.7. Em caso de descumprimento contratual relevante, a parte prejudicada poderá notificar a outra para regularização no prazo de 5 (cinco) dias úteis, quando a natureza da obrigação permitir sua correção.

12.8. Não havendo regularização, ou tratando-se de infração grave que impossibilite a continuidade da relação contratual, a parte prejudicada poderá rescindir o contrato, independentemente do aviso prévio previsto no item 12.2, preservados os direitos e responsabilidades legalmente aplicáveis.

12.9. Não será exigida multa por ausência de aviso prévio da parte que rescindir justificadamente o contrato em decorrência de descumprimento relevante imputável à outra parte, observadas as condições anteriores.

12.10. Os valores já pagos serão considerados na apuração financeira do encerramento, observando-se os serviços executados, despesas autorizadas, encargos e demais valores legitimamente devidos. Eventuais saldos deverão ser pagos ou restituídos à parte correspondente.

12.11. As penalidades previstas neste instrumento não serão cobradas em duplicidade pelo mesmo fato gerador.

12.12. O encerramento contratual não afasta a exigibilidade dos pagamentos vencidos ou dos valores legitimamente devidos pelos serviços prestados.

12.13. A presente cláusula deverá ser interpretada em conformidade com os direitos legais obrigatórios, inclusive aqueles decorrentes da legislação de proteção ao consumidor, quando aplicável.

CLÁUSULA DÉCIMA TERCEIRA — DA REVISÃO, RENOVAÇÃO E REAJUSTE

13.1. O presente contrato poderá ser revisado a qualquer momento, mediante acordo formal entre as partes.

13.2. Alterações de valores, quantidades, entregas, responsabilidades ou demais condições comerciais deverão ser formalizadas por proposta complementar, termo aditivo ou outro registro escrito aceito pelas partes.

13.3. A renovação contratual dependerá de concordância expressa das partes quanto ao novo período, escopo e condições comerciais.

13.4. O término da vigência não implicará renovação automática por novo período determinado, salvo quando essa modalidade estiver expressamente prevista nas condições específicas da contratação.

13.5. Nos contratos de prestação continuada, os valores poderão ser reajustados após o período mínimo de 12 (doze) meses, observada a legislação aplicável, com base na variação acumulada do Índice Nacional de Preços ao Consumidor Amplo (IPCA) ou outro índice legal que venha a substituí-lo.

13.6. A ampliação ou alteração efetiva do escopo poderá ser objeto de nova negociação comercial, independentemente do reajuste monetário periódico.

CLÁUSULA DÉCIMA QUARTA — DAS DISPOSIÇÕES GERAIS

14.1. As partes são independentes entre si, não havendo vínculo empregatício, societário, de representação comercial ou de exclusividade em decorrência deste contrato.

14.2. Nenhuma das partes poderá assumir obrigações ou compromissos em nome da outra sem autorização expressa.

14.3. A CONTRATADA poderá prestar serviços a outras empresas, inclusive do mesmo segmento de atuação da CONTRATANTE, desde que respeitadas as obrigações de confidencialidade e eventuais condições de exclusividade expressamente contratadas.

14.4. Nenhuma das partes será responsabilizada pelo descumprimento de obrigações diretamente decorrente de caso fortuito ou força maior, nos limites previstos pela legislação aplicável, devendo comunicar a outra parte e colaborar com a mitigação de seus efeitos.

14.5. A responsabilidade de cada parte será apurada conforme suas respectivas condutas, obrigações contratuais, nexo causal e legislação aplicável.

14.6. A tolerância quanto a atrasos ou descumprimentos pontuais não implica renúncia de direitos, alteração contratual ou obrigação de tolerância futura.

14.7. A eventual invalidade de uma disposição contratual não prejudicará as demais cláusulas, desde que preservada a finalidade essencial do contrato.

14.8. As comunicações, aprovações e notificações realizadas pelos canais oficiais acordados entre as partes poderão ser utilizadas como registros comprobatórios da relação contratual, desde que permitam identificar sua autoria e conteúdo.

14.9. A proposta comercial aprovada e os eventuais termos complementares expressamente aceitos integram o presente contrato. Em caso de divergência, as condições específicas formalmente pactuadas prevalecerão quanto ao respectivo objeto, respeitadas as disposições legais obrigatórias.

14.10. As partes declaram possuir capacidade e poderes legais suficientes para celebrar o presente instrumento e assumir as obrigações nele estabelecidas.

14.11. O presente contrato será interpretado conforme a legislação brasileira aplicável, especialmente o Código Civil, a legislação de direitos autorais, a Lei Geral de Proteção de Dados Pessoais, a regulamentação da atividade publicitária e o Código de Defesa do Consumidor, quando aplicável.

CLÁUSULA DÉCIMA QUINTA — DO FORO E DA ASSINATURA

15.1. As partes comprometem-se a buscar, preferencialmente, uma solução amigável para eventuais divergências decorrentes deste contrato.

15.2. Não sendo possível a composição amigável, fica eleito o foro da comarca de {{FORO}}, desde que observados os requisitos legais de competência territorial e ressalvados os direitos obrigatórios decorrentes da legislação aplicável.

15.3. As partes reconhecem a validade das assinaturas físicas ou eletrônicas realizadas por meios legalmente admitidos, desde que possibilitem a identificação dos signatários e a comprovação de sua manifestação de vontade.

15.4. Quando firmado eletronicamente, o presente instrumento poderá ser acompanhado dos respectivos registros de assinatura, autenticação e integridade documental, observados os requisitos legais aplicáveis.

15.5. A assinatura de testemunhas será realizada quando necessária ou considerada conveniente, observadas as hipóteses legais de dispensa para instrumentos eletrônicos.

E, por estarem de acordo com todas as cláusulas e condições estabelecidas, as partes firmam o presente instrumento.

{{CIDADE}}, {{DATA}}.

{{ASSINATURAS}}

{{ANEXO}}`;

const LETRAS = "abcdefghijklmnopqrstuvwxyz";

/** Versão do modelo padrão: fica guardada em cada contrato gerado e sai no fim do Anexo I. */
export const VERSAO_MODELO = "2027.1";

/** Ciclo do contrato. Proposta aprovada não é contrato assinado: o contrato tem a própria situação. */
export const STATUS_CONTRATO = [
  ["gerado", "Gerado"],
  ["aguardando", "Aguardando assinatura"],
  ["assinado", "Assinado"],
  ["ativo", "Ativo"],
  ["suspenso", "Suspenso"],
  ["encerrado", "Encerrado"],
  ["rescindido", "Rescindido"]
];
/** Situações em que o texto já foi assinado: ele fica guardado como estava (mudar o modelo não mexe nele). */
export const CONTRATO_ASSINADO = ["assinado", "ativo", "suspenso", "encerrado", "rescindido"];

/** Autorização de portfólio (proposta e contrato). */
export const textoPortfolio = (nome = "a Hyper") =>
  `O cliente autoriza ${nome} a divulgar os materiais finalizados e públicos desenvolvidos para a sua marca em portfólio, redes sociais e apresentações comerciais, preservando informações confidenciais e dados estratégicos.`;

/**
 * Áreas de serviço que puxam blocos do Anexo I. Olha a categoria do catálogo e o nome do item
 * (itens escritos à mão, sem catálogo, também entram).
 */
const AREAS = [
  ["estrategia", /estratégia e consultoria|consultoria|mentoria|diagnóstico|workshop|treinamento/i, "estratégia e consultoria em marketing digital"],
  ["social", /redes sociais|social media|conteúdo|design|carrossel|\bposts?\b|stories/i, "produção de conteúdo e gestão de redes sociais"],
  ["audiovisual", /audiovisual|vídeo|video|captação|filmagem|fotograf/i, "produção audiovisual"],
  ["influencia", /influenc|creator|\bugc\b/i, "marketing de influência"],
  ["trafego", /tráfego|anúncio|\bads\b|mídia paga|performance/i, "gestão de tráfego pago"],
  ["sites", /presença digital|site|landing|página|domínio|hospedagem/i, "desenvolvimento de sites e páginas"],
  ["automacao", /relacionamento|automaç|e-mail|email|whatsapp|crm|chatbot/i, "automação e relacionamento"]
];

/** Áreas presentes numa lista de itens [{ nome, categoria?, trafego? }]. */
export function areasDoContrato(itens = []) {
  const achadas = new Set();
  for (const i of itens) {
    const s = servicoPorNome(i.nome) || {};
    const texto = `${i.categoria || s.categoria || ""} ${i.nome || ""}`;
    if (s.trafego) achadas.add("trafego");
    for (const [id, re] of AREAS) if (re.test(texto)) achadas.add(id);
  }
  return AREAS.map(([id]) => id).filter((id) => achadas.has(id));
}

/** Blocos condicionais do Anexo I: só entram os das áreas contratadas. */
const BLOCOS_ANEXO = {
  trafego: (v) => ["TRÁFEGO PAGO", [
    `A verba de mídia (investimento nas plataformas de anúncios${v.verba ? `, prevista em ${v.verba}` : ""}) não integra os honorários da CONTRATADA e é definida pela CONTRATANTE, conforme o item 6.11.`,
    "As campanhas serão veiculadas em contas de anúncios da CONTRATANTE ou a ela vinculadas, com acesso concedido à CONTRATADA como parceira ou administradora, conforme a cláusula sétima.",
    "Estão incluídos a estruturação, a configuração, o acompanhamento e a otimização das campanhas nas plataformas previstas no escopo, além dos relatórios nele indicados. Criativos (artes, vídeos e textos dos anúncios) estão incluídos somente quando expressamente previstos no escopo.",
    "A CONTRATANTE é responsável pela veracidade das ofertas, preços e condições anunciados, pelo atendimento dos contatos gerados e pela conformidade dos produtos e serviços anunciados com a legislação e com as políticas das plataformas.",
    "Reprovações de anúncios, limitações de entrega e bloqueios de contas determinados pelas plataformas seguem o disposto nos itens 7.3 a 7.5."
  ]],
  social: () => ["PRODUÇÃO DE CONTEÚDO E REDES SOCIAIS", [
    "As quantidades de conteúdos, formatos e canais são as previstas no escopo. Conteúdos não utilizados no período por motivo atribuível à CONTRATANTE seguem o item 4.9.",
    "Os conteúdos serão apresentados para aprovação antes da publicação, pelo canal acordado, observado o prazo de 2 (dois) dias úteis para manifestação, salvo outro prazo combinado.",
    "Quando a publicação estiver incluída no escopo, a CONTRATADA publicará os conteúdos aprovados nas datas planejadas. Publicações feitas diretamente pela CONTRATANTE são de sua responsabilidade.",
    "Não estão incluídos, salvo previsão expressa no escopo: atendimento ao público, resposta a mensagens e comentários, gestão de crises, captação presencial e impulsionamento pago."
  ]],
  audiovisual: () => ["PRODUÇÃO AUDIOVISUAL", [
    "A captação será realizada em data, horário, local e duração combinados previamente. Locações, cenários, figurinos, produtos e autorizações de uso do local são de responsabilidade da CONTRATANTE, salvo previsão diferente no escopo.",
    "Reagendamentos solicitados pela CONTRATANTE com menos de 48 (quarenta e oito) horas de antecedência, ou ausência no horário combinado, poderão gerar cobrança de nova diária ou de deslocamento.",
    "A edição segue o número de vídeos, a duração e as rodadas de alteração previstas no escopo. Os arquivos brutos não integram a entrega, salvo previsão expressa, conforme o item 8.4.",
    "A CONTRATANTE deverá obter as autorizações de uso de imagem e voz das pessoas que indicar para participar das gravações. A CONTRATADA providenciará as autorizações dos profissionais que ela própria contratar."
  ]],
  influencia: () => ["MARKETING DE INFLUÊNCIA E TERCEIROS", [
    "Cachês, taxas e despesas de influenciadores, modelos e demais profissionais externos não integram os honorários da CONTRATADA e serão previamente informados e aprovados pela CONTRATANTE, podendo ser pagos diretamente ou por intermédio da CONTRATADA, conforme o item 6.10.",
    "As entregas de cada profissional (formatos, quantidade, datas de publicação e prazo de permanência no ar) e o prazo de uso das imagens pela CONTRATANTE serão definidos antes da contratação, por escrito.",
    "As publicações serão identificadas como publicidade, conforme as regras de autorregulamentação publicitária e a legislação aplicável.",
    "A CONTRATADA intermedia e acompanha a ação, mas não responde por manifestações pessoais, conduta ou descumprimentos do profissional externo, sem prejuízo do seu dever de coordenação previsto no item 9.2."
  ]],
  sites: () => ["SITES E LANDING PAGES", [
    "Domínio, hospedagem, plugins, temas e demais licenças são contratados em nome da CONTRATANTE e por ela pagos, salvo previsão diferente no escopo, e permanecem sob a sua titularidade.",
    "Após a publicação, a CONTRATADA corrigirá sem custo, por 30 (trinta) dias, falhas de funcionamento decorrentes do seu trabalho. Novas funcionalidades, mudanças de conteúdo e manutenção contínua dependem de contratação própria.",
    "Integrações com sistemas de terceiros (pagamento, CRM, agendas, pixels e outros) dependem do funcionamento e das regras desses serviços, que não estão sob controle da CONTRATADA.",
    "A CONTRATANTE é responsável pelos textos legais da página (política de privacidade, termos de uso e informações obrigatórias do seu segmento), podendo a CONTRATADA apresentar modelos de referência."
  ]],
  automacao: () => ["AUTOMAÇÃO, E-MAIL MARKETING E RELACIONAMENTO", [
    "Ferramentas e licenças (plataformas de e-mail, WhatsApp, CRM e chatbots) são contratadas em nome da CONTRATANTE e por ela pagas, salvo previsão diferente no escopo.",
    "As bases de contatos são fornecidas pela CONTRATANTE, que garante ter base legal para o envio das mensagens, nos termos da LGPD. A CONTRATADA atuará como operadora desses dados, conforme a cláusula décima.",
    "Limites de envio, regras de aprovação de modelos de mensagem e bloqueios de números ou domínios seguem as políticas de cada plataforma e não caracterizam falha da CONTRATADA.",
    "Fluxos e automações entregues seguem a configuração aprovada. Mudanças de lógica, novos fluxos e novas integrações são tratados como ampliação de escopo."
  ]],
  estrategia: () => ["ESTRATÉGIA E CONSULTORIA", [
    "Reuniões, encontros e sessões seguem a quantidade e a duração previstas no escopo. Remarcações devem ser solicitadas com, no mínimo, 24 (vinte e quatro) horas de antecedência; ausências sem aviso podem ser contabilizadas como realizadas.",
    "Os materiais entregues (diagnósticos, planos e apresentações) são de uso interno da CONTRATANTE, observado o disposto na cláusula oitava.",
    "A implementação das recomendações é de responsabilidade da CONTRATANTE, salvo quando a execução também estiver contratada no escopo."
  ]]
};

const ROMANOS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

/** Anexo I: blocos das áreas contratadas, autorização de portfólio e condições específicas da negociação. */
export function anexoContrato(v, areas) {
  const blocos = areas.map((a) => BLOCOS_ANEXO[a](v));
  blocos.push(["AUTORIZAÇÃO DE DIVULGAÇÃO", [v.autorizaPortfolio
    ? "A CONTRATANTE autoriza a CONTRATADA a divulgar os materiais finalizados e públicos desenvolvidos para a sua marca em portfólio, redes sociais e apresentações comerciais, preservando informações confidenciais e dados estratégicos, nos termos do item 8.8."
    : "A CONTRATANTE não concedeu, neste ato, autorização para divulgação dos materiais em portfólio. Eventual autorização futura poderá ser dada por escrito, nos termos do item 8.8."]]);
  const especiais = String(v.condicoesEspeciais || "").split("\n").map((l) => l.trim()).filter(Boolean);
  if (especiais.length) blocos.push(["CONDIÇÕES ESPECÍFICAS DA NEGOCIAÇÃO", especiais]);
  const partes = ["ANEXO I — CONDIÇÕES ESPECÍFICAS DOS SERVIÇOS CONTRATADOS",
    "Este anexo integra o contrato e reúne as condições aplicáveis aos serviços contratados. Para cada serviço, as condições deste anexo complementam as cláusulas gerais."];
  blocos.forEach(([titulo, itens], n) => {
    partes.push(`Item ${ROMANOS[n] || n + 1} — ${titulo}`);
    itens.forEach((t, k) => partes.push(`${n + 1}.${k + 1}. ${t}`));
  });
  partes.push(`Modelo de contrato ${v.versaoModelo || VERSAO_MODELO}.`);
  return partes.join("\n\n");
}

/** Qualificação da parte: ", registrada sob o CNPJ …, com sede em …, neste ato representada por …," (ou só ","). */
const qualificacao = (documento, endereco, representante) =>
  [documento && `registrada sob o ${documento}`, endereco && `com endereço em ${endereco}`, representante && `neste ato representada por ${representante}`]
    .filter(Boolean).map((t) => `, ${t}`).join("") + ",";

/** Escopo detalhado: cada item com quantidade, entregas, observação e valor (do orçamento ou do catálogo). */
function itensDoContrato(v, servicos) {
  const vindos = (v.itens || []).filter((i) => i.nome);
  if (!vindos.length) {
    const itens = servicos.flatMap((s) => s.itens || []).map((t, i) => `(${LETRAS[i] || i + 1}) ${t}`);
    if (itens.length) itens[itens.length - 1] = itens[itens.length - 1].replace(/;$/, ".");
    return itens.join("\n\n");
  }
  // Com desconto ou acréscimo, os valores por item seriam os de tabela: o total fica só na cláusula sexta
  const comPreco = !Number(v.descontoOrcamento) && !Number(v.acrescimo);
  return vindos.map((i, n) => {
    const qtd = Number(i.qtd) || 1;
    const valor = (Number(i.preco) || 0) * qtd;
    const quando = i.tipo === "unico" ? "" : " por mês";
    const custo = i.terceiro === "cliente" ? " Custo de terceiro pago diretamente pela CONTRATANTE ao fornecedor, fora dos honorários da CONTRATADA."
      : i.terceiro === "hyper" ? " Custo de terceiro, contratado e repassado pela CONTRATADA." : "";
    const nome = i.variacao ? `${i.nome} (${i.variacao})` : i.nome;
    const qtdTexto = qtd > 1 ? ` — ${qtd}x${quando}` : quando ? " — mensal" : "";
    const preco = comPreco && valor ? `: ${i.aPartir ? "a partir de " : ""}${fmtMoeda(valor)}${quando}` : "";
    const cabeca = `(${LETRAS[n] || n + 1}) ${nome}${qtdTexto}${preco}.${custo}`;
    const linhas = [cabeca, ...(i.detalhes || []).map((d) => `• ${d}`), i.nota ? `Observação: ${i.nota}` : ""].filter(Boolean);
    return linhas.join("\n");
  }).join("\n\n");
}

/**
 * Monta o texto do contrato. v: { contratante, documento, servicos: [nomes], itens?: itens do orçamento, mensalidade, valorUnico,
 * condicaoUnico, inicio, meses, vencimentoUtil, diaVencimento, pagamento: "pre"|"pos", verba, verbaPaga: "repasse"|"direto",
 * autorizaPortfolio, condicoesEspeciais, data }
 */
export function textoContrato(v) {
  const cfg = configComercial();
  const hyper = cfg.contratada || {};
  const servicos = (v.servicos || []).map(servicoPorNome).filter(Boolean);
  // Itens do orçamento: ficam os que continuam marcados (os escritos à mão, sem catálogo, ficam sempre)
  const itens = (v.itens || []).filter((i) => i.nome && (!servicoPorNome(i.nome) || (v.servicos || []).includes(i.nome)));
  const vv = { ...v, itens };
  const unicos = itens.length ? itens.filter((i) => i.tipo === "unico" && i.terceiro !== "cliente").map((i) => i.nome) : servicos.filter((s) => s.tipo === "unico").map((s) => s.nome);
  const areas = areasDoContrato(itens.length ? itens : servicos);
  const objeto = areas.map((a) => AREAS.find(([id]) => id === a)[2]);
  const objetoTexto = objeto.length > 1 ? `${objeto.slice(0, -1).join(", ")} e ${objeto.at(-1)}` : objeto[0] || "marketing digital";
  const meses = Number(v.meses) || 12;
  const fim = addDias(addMeses(v.inicio || hojeISO(), meses), -1);
  const valores = [];
  if (Number(v.mensalidade) > 0) valores.push(`Honorários mensais de ${valorComExtenso(v.mensalidade)}, via PIX, ${textoVencimento(v)}${v.pagamento === "pre" ? ", de forma antecipada (referente ao mês de prestação)" : v.pagamento === "pos" ? ", referente ao mês anterior de prestação" : ""}.`);
  if (Number(v.valorUnico) > 0) valores.push(`Valor único de ${valorComExtenso(v.valorUnico)} referente a ${unicos.map((n) => n.toLowerCase()).join(", ") || "projeto"}${v.condicaoUnico ? `, ${v.condicaoUnico}` : ""}.`);
  const diretos = itens.filter((i) => i.terceiro === "cliente");
  if (diretos.length) valores.push(`Custos de terceiros pagos diretamente pela CONTRATANTE aos fornecedores, fora dos honorários: ${diretos.map((i) => `${i.nome} (estimado em ${fmtMoeda((Number(i.preco) || 0) * (Number(i.qtd) || 1))})`).join("; ")}.`);
  const temTrafego = areas.includes("trafego");
  const verba = !temTrafego ? "" : `6.11. O investimento em mídia (verba de anúncios${v.verba ? `, previsto em ${v.verba}` : ""}) não integra os honorários da CONTRATADA e é de responsabilidade da CONTRATANTE. ${v.verbaPaga === "direto"
    ? "A verba será paga pela CONTRATANTE diretamente às plataformas de anúncios, por meio de pagamento de sua titularidade."
    : "A verba será repassada à CONTRATADA até o dia 05 (cinco) de cada mês, ou conforme acordo prévio entre as partes, para pagamento às plataformas e continuidade das campanhas, com prestação de contas dos valores aplicados nos relatórios."}`;
  const linha = "_____________________________________";
  const assinaturas = `Assinatura: ${linha}\n${(hyper.nome || "CONTRATADA").toUpperCase()} - CONTRATADA${hyper.documento ? `\n${hyper.documento}` : ""}\n\nAssinatura: ${linha}\n${(v.contratante || "CONTRATANTE").toUpperCase()} - CONTRATANTE${v.documento ? `\n${v.documento}` : ""}`;
  const anexo = anexoContrato(vv, areas);
  const trocas = {
    CONTRATANTE: (v.contratante || "").toUpperCase(),
    DOC_CONTRATANTE: qualificacao(v.documento, v.endereco, v.representante),
    CONTRATADA: (hyper.nome || "").toUpperCase(),
    DOC_CONTRATADA: qualificacao(hyper.documento, hyper.endereco, hyper.representante),
    OBJETO: objetoTexto,
    ITENS: itensDoContrato(vv, servicos),
    INICIO: dataCurta(v.inicio || hojeISO()),
    MESES: `${meses} (${inteiroExtenso(meses)})`,
    FIM: dataCurta(fim),
    VALORES: valores.length ? valores.map((t, i) => `${ROMANOS[i]} — ${t}`).join("\n\n") : "O valor combinado entre as partes na proposta comercial aprovada.",
    VERBA: verba,
    FORO: hyper.foro || hyper.cidade || "",
    CIDADE: (hyper.cidade || "").split("/")[0].toUpperCase(),
    DATA: dataExtenso(v.data || hojeISO()),
    ASSINATURAS: assinaturas,
    ANEXO: anexo
  };
  const modelo = cfg.modeloContrato || MODELO_CONTRATO;
  // Modelo personalizado antigo, sem {{ANEXO}}: o anexo entra no fim
  const comAnexo = modelo.includes("{{ANEXO}}") ? modelo : `${modelo}\n\n{{ANEXO}}`;
  return comAnexo.replace(/\{\{([A-Z_]+)\}\}/g, (_, k) => trocas[k] ?? "").replace(/\n{3,}/g, "\n\n").trim();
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
    if (/^(CLÁUSULA|ANEXO|Item [IVX]+)/.test(bloco)) return `<h2>${linhas}</h2>`;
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
${itens.some((i) => i.aPartir) ? `<p class="desconto">Itens "a partir de": o valor mostrado é o inicial. O valor final depende do tamanho da demanda e é confirmado com você antes de começar.</p>` : ""}
${itens.some((i) => i.terceiro === "hyper") ? `<p class="desconto">Repasse de terceiro: custo de um fornecedor externo (ex.: cachê), contratado por intermédio da Hyper e repassado no valor indicado (sem o desconto da proposta).</p>` : ""}
${diretos.length ? `<p class="desconto">Pago direto pelo cliente: custo de fornecedor externo pago por você diretamente a ele. Não entra no total da proposta.</p>` : ""}
${o.autorizaPortfolio ? `<h2>Autorização de divulgação</h2><p>${esc(textoPortfolio(hyper.nome || "a Hyper Estratégia Digital"))}</p>` : ""}
${(cfg.condicoesGerais || "").trim() ? `<h2>Condições gerais</h2><ul class="condicoes-gerais">${cfg.condicoesGerais.split("\n").map((l) => l.trim().replace(/^[-•]\s*/, "")).filter(Boolean).map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : ""}
<footer><strong>Hyper - Estratégia Digital</strong><br><em>${esc(hyper.slogan || "Conteúdo e estratégia digital para pequenos e grandes negócios!")}</em>${contato ? `<br>${contato}` : ""}</footer>
</body></html>`;
}
