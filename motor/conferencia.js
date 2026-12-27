// @ts-check
/**
 * Confere o texto da IA contra as evidências. A IA escreve, mas não é testemunha: todo número
 * precisa estar em uma evidência citada na mesma frase.
 *
 * @typedef {{ texto: string, fatos: string[] }} Frase
 * @typedef {{ frases: Frase[] }} TextoDaIA
 * @typedef {{ aprovado: boolean, numeros: number, comProva: number, semProva: { frase: number, trecho: string, motivo: 'numero'|'nome'|'fato'|'certeza' }[] }} Conferencia
 */

const NUMERO = /\d+(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?/g;
const UFS = /\b(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)\b/g;
/** Palavra de certeza não cabe em caso inconclusivo. */
const CERTEZA = /\b(comprovad[oa]|com certeza|sem dúvida|certamente|confirmad[oa])\b/gi;

/** @param {string} t */
const numeros = (t) => (t.match(NUMERO) ?? []).map((x) => ({ texto: x, valor: Number(x.replace(/\./g, '').replace(',', '.')) }));

/** 9,4 sustenta 9 e 9,4, mas não 10: vale o arredondamento, não a aproximação. @param {{ texto: string, valor: number }} dito @param {number} prova */
function bate(dito, prova) {
  const casas = (dito.texto.split(',')[1] ?? '').length;
  return Math.abs(dito.valor - prova) <= 0.5 * 10 ** -casas + 1e-9;
}

/**
 * @param {TextoDaIA} texto
 * @param {import('./texto.js').Evidencia[]} evidencias
 * @param {{ inconclusivo?: boolean }} [opcoes]
 * @returns {Conferencia}
 */
export function conferirTexto(texto, evidencias, { inconclusivo = false } = {}) {
  const porId = new Map(evidencias.map((e) => [e.id, e.texto]));
  const tudo = evidencias.map((e) => e.texto).join(' ');
  /** @type {Conferencia['semProva']} */
  const semProva = [];
  let total = 0;
  texto.frases.forEach((f, k) => {
    const citadas = f.fatos.filter((id) => porId.has(id));
    if (!citadas.length || citadas.length < f.fatos.length) semProva.push({ frase: k, trecho: f.fatos.join(', ') || '-', motivo: 'fato' });
    const provas = numeros(citadas.map((id) => porId.get(id)).join(' ')).map((x) => x.valor);
    // o código da evidência não é número do negócio
    for (const dito of numeros(f.texto.replace(/\[?\bE\d+\b\]?/g, ''))) {
      total++;
      if (!provas.some((p) => bate(dito, p))) semProva.push({ frase: k, trecho: dito.texto, motivo: 'numero' });
    }
    for (const uf of f.texto.match(UFS) ?? []) if (!new RegExp(`\\b${uf}\\b`).test(tudo)) semProva.push({ frase: k, trecho: uf, motivo: 'nome' });
    if (inconclusivo) for (const c of f.texto.match(CERTEZA) ?? []) semProva.push({ frase: k, trecho: c, motivo: 'certeza' });
  });
  const ruins = semProva.filter((x) => x.motivo === 'numero').length;
  return { aprovado: texto.frases.length > 0 && semProva.length === 0, numeros: total, comProva: total - ruins, semProva };
}

/** O pedido feito à IA. Só vai o que está nas evidências. @param {{ titulo: string, fazer: string, evidencias: import('./texto.js').Evidencia[], inconclusivo: boolean, erros?: Conferencia['semProva'] }} a */
export function pedirTexto({ titulo, fazer, evidencias, inconclusivo, erros = [] }) {
  const sistema = [
    'Você escreve para quem decide em uma operação de loja online. Escreva em português do Brasil, direto, sem jargão.',
    'Escreva exatamente 3 frases curtas: o que mudou, por que mudou, o que fazer.',
    'Use só as evidências. Em cada frase, liste em "fatos" os códigos das evidências usadas.',
    'Copie os números como estão. Não some, não arredonde, não invente número, nome ou causa.',
    inconclusivo ? 'Este caso é inconclusivo: diga que ainda não dá para afirmar a causa e o que já foi descartado.' : 'Na segunda frase, diga a causa apontada no parecer.',
    'Não ponha os códigos das evidências dentro do texto.',
  ].join('\n');
  const usuario = `Parecer: ${titulo}.\nAção proposta: ${fazer}\n\nEvidências:\n${evidencias.map((e) => `${e.id}: ${e.texto}`).join('\n')}${erros.length ? `\n\nA versão anterior foi recusada. Corrija: ${erros.map((e) => `na frase ${e.frase + 1}, "${e.trecho}" não está nas evidências citadas`).join('; ')}.` : ''}`;
  return [{ role: 'system', content: sistema }, { role: 'user', content: usuario }];
}

/** Formato da resposta, no padrão JSON Schema. */
export const FORMATO_DO_TEXTO = {
  type: 'object', additionalProperties: false, required: ['frases'],
  properties: { frases: { type: 'array', minItems: 3, maxItems: 3, items: { type: 'object', additionalProperties: false, required: ['texto', 'fatos'], properties: { texto: { type: 'string' }, fatos: { type: 'array', minItems: 1, items: { type: 'string' } } } } } },
};
