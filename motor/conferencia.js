// @ts-check
/**
 * Confere o texto da IA contra as evidências. A IA escreve, mas não é testemunha: todo número
 * precisa estar em uma evidência citada na mesma frase, e com o mesmo sentido.
 *
 * O sentido entrou depois do primeiro teste real. A evidência dizia que o prazo "responde por 81%
 * da mudança", e a IA escreveu que o prazo "encurtou 81%". O número existia, a frase era falsa.
 *
 * @typedef {'o_que_mudou'|'por_que'|'o_que_fazer'} Parte
 * @typedef {{ texto: string, fatos: string[] }} Frase
 * @typedef {Record<Parte, Frase>} TextoDaIA
 * @typedef {'numero'|'sentido'|'nome'|'fato'|'certeza'} Motivo
 * @typedef {{ aprovado: boolean, numeros: number, comProva: number, semProva: { parte: Parte, trecho: string, motivo: Motivo }[] }} Conferencia
 * @typedef {{ texto: string, valor: number, antes: string, depois: string }} Dito
 */

export const PARTES = /** @type {Parte[]} */ (['o_que_mudou', 'por_que', 'o_que_fazer']);
const NUMERO = /\d+(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?/g;
const UFS = /\b(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)\b/g;
/** Palavra de certeza não cabe em caso inconclusivo. */
const CERTEZA = /\b(comprovad[oa]|com certeza|sem dúvida|certamente|confirmad[oa])\b/gi;
const PARTE_DO_TODO = /^% d[aeo]s? (?:[\p{L}]+ )?(mudança|desvio|variação|aumento|alta|queda|piora)/iu;
/** "subiu 179% da mudança" não quer dizer nada */
const VERBO_DE_MUDANCA = /\b(sub|ca[iíe]|aument|diminu|pior|melhor|encurt|cresc|reduz)\S*(?: (?:em|para|de|cerca de))* $/i;
const REFERENCIA = /esper|previs|normal|faixa|costum|habitual|limite/i;

/** @param {string} t @returns {Dito[]} */
const numeros = (t) => [...t.matchAll(NUMERO)].map((x) => ({
  texto: x[0], valor: Number(x[0].replace(/\./g, '').replace(',', '.')), antes: t.slice(0, x.index), depois: t.slice(x.index + x[0].length),
}));

/** 9,4 sustenta 9 e 9,4, mas não 10: vale o arredondamento, não a aproximação. @param {Dito} dito @param {Dito} prova */
function bate(dito, prova) {
  const casas = (dito.texto.split(',')[1] ?? '').length;
  return Math.abs(dito.valor - prova.valor) <= 0.5 * 10 ** -casas + 1e-9;
}

/** O número foi usado com o papel que tem na evidência? @param {Dito} dito @param {Dito} prova */
function mesmoSentido(dito, prova) {
  if (PARTE_DO_TODO.test(prova.depois)) return PARTE_DO_TODO.test(dito.depois) && !VERBO_DE_MUDANCA.test(dito.antes);
  if (/(esperado era|faixa de|faixa de \S+ a) (R\$ )?$/.test(prova.antes) || /^\S* (esperad|no normal)/.test(prova.depois)) return REFERENCIA.test(dito.antes.slice(-60) + dito.depois.slice(0, 40));
  // "de 17,8 para 11,6" não pode virar "de 11,6 para 17,8"
  if (/\bde (R\$ )?$/.test(prova.antes) && /^\S* (dias )?para /.test(prova.depois)) return !/\bpara (R\$ )?$/.test(dito.antes);
  if (/\bpara (R\$ )?$/.test(prova.antes)) return !(/\bde (R\$ )?$/.test(dito.antes) && /^\S* (dias )?para /.test(dito.depois));
  return true;
}

/**
 * @param {TextoDaIA | null} texto
 * @param {import('./texto.js').Evidencia[]} evidencias
 * @param {{ inconclusivo?: boolean }} [opcoes]
 * @returns {Conferencia}
 */
export function conferirTexto(texto, evidencias, { inconclusivo = false } = {}) {
  const porId = new Map(evidencias.map((e) => [e.id, e.texto]));
  const tudo = evidencias.map((e) => e.texto).join(' ');
  /** @type {Conferencia['semProva']} */
  const semProva = [];
  let total = 0, comProva = 0;
  for (const parte of PARTES) {
    const f = texto?.[parte];
    if (!f?.texto) { semProva.push({ parte, trecho: '-', motivo: 'fato' }); continue; }
    const citadas = f.fatos.filter((id) => porId.has(id));
    if (!citadas.length || citadas.length < f.fatos.length) semProva.push({ parte, trecho: f.fatos.join(', ') || '-', motivo: 'fato' });
    const provas = citadas.flatMap((id) => numeros(porId.get(id) ?? ''));
    // o código da evidência não é número do negócio
    for (const dito of numeros(f.texto.replace(/\[?\bE\d+\b\]?/g, ''))) {
      total++;
      const iguais = provas.filter((p) => bate(dito, p));
      if (!iguais.length) semProva.push({ parte, trecho: dito.texto, motivo: 'numero' });
      else if (!iguais.some((p) => mesmoSentido(dito, p))) semProva.push({ parte, trecho: dito.texto + (dito.depois.startsWith('%') ? '%' : ''), motivo: 'sentido' });
      else comProva++;
    }
    for (const uf of f.texto.match(UFS) ?? []) if (!new RegExp(`\\b${uf}\\b`).test(tudo)) semProva.push({ parte, trecho: uf, motivo: 'nome' });
    if (inconclusivo) for (const c of f.texto.match(CERTEZA) ?? []) semProva.push({ parte, trecho: c, motivo: 'certeza' });
  }
  return { aprovado: semProva.length === 0, numeros: total, comProva, semProva };
}

const RECUSA = /** @type {Record<Motivo, (trecho: string) => string>} */ ({
  numero: (t) => `o número ${t} não está nas evidências citadas`,
  sentido: (t) => `o número ${t} foi usado com outro sentido; copie também as palavras em volta dele`,
  nome: (t) => `${t} não aparece nas evidências`,
  fato: () => 'cite só códigos de evidência que existem',
  certeza: (t) => `o caso é inconclusivo, então "${t}" não cabe`,
});

/** Um caso inventado só para mostrar o formato. Fica no começo do pedido, que o servidor guarda em cache. */
const EXEMPLO = `Evidências do exemplo:
E1: Na semana de 03/02/2020, 12,0% das entregas chegaram depois do prazo. O esperado era 5,0%, com faixa de 3,0% a 8,0%.
E2: O grupo GO concentra 90% do desvio, com 10% das entregas.
E3: Tempo de postagem da loja: de 2,0 para 6,0 dias, o que responde por 88% da mudança.
E4: A mesma explicação apareceu nas duas metades dos pedidos, separadas ao meio.
E5: Ação proposta: cobrar a postagem dos 40 pedidos parados.
Resposta do exemplo:
{"o_que_mudou":{"texto":"Em GO, 12,0% das entregas chegaram depois do prazo, e o esperado era 5,0%. O estado concentra 90% do desvio.","fatos":["E1","E2"]},"por_que":{"texto":"As lojas passaram a postar em 6,0 dias, e antes levavam 2,0. Isso responde por 88% da mudança e apareceu nas duas metades dos pedidos.","fatos":["E3","E4"]},"o_que_fazer":{"texto":"Cobre a postagem dos 40 pedidos parados.","fatos":["E5"]}}`;

/** O pedido feito à IA. Só vai o que está nas evidências. @param {{ titulo: string, evidencias: import('./texto.js').Evidencia[], inconclusivo: boolean, erros?: Conferencia['semProva'] }} a */
export function pedirTexto({ titulo, evidencias, inconclusivo, erros = [] }) {
  const sistema = [
    'Você escreve o recado que chega para quem cuida da operação de uma loja online. Português do Brasil, frases curtas, sem jargão.',
    'o_que_mudou: o indicador, o lugar, o valor da semana e o esperado.',
    'por_que: a causa do parecer e o teste que a sustenta. Se o parecer disser que não dá para afirmar a causa, diga isso e o que já foi descartado.',
    'o_que_fazer: a ação proposta, com o número que a justifica.',
    'Em "fatos", liste os códigos das evidências usadas em cada parte, sem pôr os códigos no texto.',
    'Copie cada número com o sentido que ele tem na evidência. "Responde por 88% da mudança" não é "subiu 88%". Não some, não arredonde, não invente número, nome ou causa.',
    EXEMPLO,
  ].join('\n');
  const usuario = `Parecer: ${titulo}.${inconclusivo ? ' O caso é inconclusivo.' : ''}\n\nEvidências:\n${evidencias.map((e) => `${e.id}: ${e.texto}`).join('\n')}${erros.length ? `\n\nA versão anterior foi recusada: ${erros.map((e) => `em ${e.parte}, ${RECUSA[e.motivo](e.trecho)}`).join('; ')}. Reescreva.` : ''}`;
  return [{ role: 'system', content: sistema }, { role: 'user', content: usuario }];
}

const FRASE = { type: 'object', additionalProperties: false, required: ['texto', 'fatos'], properties: { texto: { type: 'string' }, fatos: { type: 'array', minItems: 1, maxItems: 4, items: { type: 'string' } } } };
/** Formato da resposta, no padrão JSON Schema. */
export const FORMATO_DO_TEXTO = { type: 'object', additionalProperties: false, required: PARTES, properties: Object.fromEntries(PARTES.map((p) => [p, FRASE])) };
