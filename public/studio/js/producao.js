// Produção da semana: os posts planejados entram na tarefa "Produzir semana" do cliente (rotina de produção),
// como uma checklist, e não aparecem soltos nas listas de tarefas. Ficam soltos só os posts extras
// (criados à mão, marcados como "extra") e as sugestões dos clientes. No calendário todos os posts aparecem.
// Vídeo precisa de roteiro antes: o roteiro dos vídeos da semana S entra no "Produzir semana" de S-7
// (produzido duas semanas antes da publicação), e a produção do vídeo entra no da própria semana.
import { dados } from "./db.js";
import { addDias } from "./ui.js";
import { TIPO_CONTEUDO, FORMATO_VIDEO } from "./constantes.js";

let cache = { ref: null, tamanho: -1, lista: [] };
/** Tarefas "Produzir semana" (têm semanaInicio). */
function producoes() {
  if (cache.ref !== dados.tarefas || cache.tamanho !== dados.tarefas.length)
    cache = { ref: dados.tarefas, tamanho: dados.tarefas.length, lista: dados.tarefas.filter((t) => t.semanaInicio) };
  return cache.lista;
}

const dataDoPost = (t) => t.dataPublicacao || t.prazo || "";
/** Post que fica solto nas tarefas, fora da produção da semana. */
export const ehAvulso = (t) => !!(t.extra || t.sugeridoPeloCliente);
/**
 * Semanas (segundas-feiras) que a produção cobre: a dela e as que foram juntadas (`semanasJuntas`),
 * ex.: antes das férias, produzir três semanas num card só.
 */
export const semanasDaProducao = (producao) => [...new Set([producao.semanaInicio, ...(producao.semanasJuntas || [])])].filter(Boolean).sort();
const naSemana = (d, semana) => d >= semana && d <= addDias(semana, 6);
const cobre = (producao, t) => {
  const d = dataDoPost(t);
  return !!d && (!producao.clienteId || producao.clienteId === t.clienteId) && semanasDaProducao(producao).some((s) => naSemana(d, s));
};

/** A tarefa "Produzir semana" que inclui este post, ou null. Se outra produção juntou a semana, é ela que vale. */
export function producaoDoPost(t) {
  if (t?.tipo !== TIPO_CONTEUDO || ehAvulso(t)) return null;
  const candidatas = producoes().filter((p) => cobre(p, t));
  return candidatas.find((p) => (p.semanasJuntas || []).some((s) => naSemana(dataDoPost(t), s))) || candidatas[0] || null;
}

/** A produção do cliente que juntou esta semana (para a rotina não criar o "Produzir semana" dela de novo). */
export const producaoQueJuntou = (clienteId, semana) =>
  producoes().find((p) => (p.clienteId || "") === (clienteId || "") && (p.semanasJuntas || []).includes(semana)) || null;
/** Post que está dentro de um "Produzir semana" (não aparece solto nas listas de tarefas). */
export const dentroDaProducao = (t) => !!producaoDoPost(t);

/** Posts da semana de uma tarefa "Produzir semana" (e das semanas juntadas), por data. */
export function postsDaProducao(producao) {
  return dados.tarefas.filter((t) => t.tipo === TIPO_CONTEUDO && !ehAvulso(t) && cobre(producao, t) && producaoDoPost(t)?.id === producao.id)
    .sort((a, b) => (dataDoPost(a) + (a.hora || "")).localeCompare(dataDoPost(b) + (b.hora || "")));
}

/**
 * Vídeos da semana SEGUINTE à da produção: o roteiro deles é feito agora (campo `roteiroPronto` no post).
 * Com semanas juntadas, é a semana depois da última (os vídeos das semanas juntadas já estão nos posts).
 */
export function roteirosDaProducao(producao) {
  const semanas = semanasDaProducao(producao);
  const seguinte = { ...producao, semanaInicio: addDias(semanas[semanas.length - 1], 7), semanasJuntas: [] };
  return dados.tarefas.filter((t) => t.tipo === TIPO_CONTEUDO && t.formato === FORMATO_VIDEO && !t.videoGravado && !ehAvulso(t) && cobre(seguinte, t))
    .sort((a, b) => dataDoPost(a).localeCompare(dataDoPost(b)));
}

/** Posts da produção que publicam em até 2 dias e ainda não foram produzidos. */
export const postsAtrasando = (producao, hoje) => postsDaProducao(producao)
  .filter((t) => !t.produzido && t.statusConteudo !== "publicado" && dataDoPost(t) <= addDias(hoje, 2));
