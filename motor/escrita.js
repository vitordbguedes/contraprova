// @ts-check
import { FORMATO_DO_TEXTO, conferirTexto, pedirTexto } from './conferencia.js';
import { evidencias, fazer, numero, resumir, titulo } from './texto.js';

/** Ações que não corrigem nada: não gastam IA nem a atenção de ninguém. */
const SEM_DECISAO = ['entender_o_ganho', 'guardar_para_o_proximo_ano'];

/**
 * @param {import('./casos.js').Laudo} laudo
 * @param {import('./base.js').Dicionario} dicionario
 * @param {{ tema: string, clientes: number, batem: number }[]} vozes
 * @param {string} modelo
 */
export function prepararEscrita(laudo, dicionario, vozes, modelo) {
  const lista = evidencias(laudo, dicionario, 'pt');
  const lidos = vozes.reduce((s, v) => s + v.clientes, 0), nao = vozes.find((v) => v.tema === 'nao_recebeu');
  if (lidos && nao) lista.push({ id: `E${lista.length + 1}`, texto: `De ${numero(lidos, 'pt')} comentários lidos, ${numero(nao.clientes, 'pt')} dizem que o pedido não chegou, e em ${numero(nao.batem, 'pt')} deles o banco confirma.` });
  const inconclusivo = laudo.parecer.firmeza === 'inconclusiva';
  const contexto = { titulo: titulo(laudo, dicionario, 'pt'), fazer: fazer(laudo, dicionario, 'pt'), evidencias: lista, inconclusivo };
  return { contexto, modelo, reserva: resumir(laudo, dicionario, 'pt'), pede_acao: !SEM_DECISAO.includes(laudo.acao.acao), pedido: montar(modelo, contexto) };
}

/** @param {string} modelo @param {Parameters<typeof pedirTexto>[0]} contexto */
const montar = (modelo, contexto) => ({
  model: modelo, temperature: 0, max_tokens: 500, messages: pedirTexto(contexto),
  response_format: { type: 'json_schema', json_schema: { name: 'laudo', strict: true, schema: FORMATO_DO_TEXTO } },
});

/**
 * @param {ReturnType<typeof prepararEscrita>} inicial
 * @param {any} resposta corpo devolvido pelo serviço de IA, ou o erro dele
 * @param {number} tentativa
 */
export function conferirEscrita({ contexto, modelo }, resposta, tentativa) {
  /** @type {import('./conferencia.js').TextoDaIA} */
  let texto = { frases: [] };
  try { texto = JSON.parse(resposta.choices[0].message.content); } catch { /* resposta vazia ou quebrada conta como reprovada */ }
  const conferencia = conferirTexto(texto, contexto.evidencias, { inconclusivo: contexto.inconclusivo });
  const uso = { entrada: resposta?.usage?.prompt_tokens ?? null, saida: resposta?.usage?.completion_tokens ?? null, ms: resposta?.timings ? Math.round(resposta.timings.prompt_ms + resposta.timings.predicted_ms) : null };
  return { tentativa, texto: texto.frases.map((f) => f.texto).join(' '), frases: texto.frases, conferencia, uso, pedido: montar(modelo, { ...contexto, erros: conferencia.semProva }) };
}
