// @ts-check
import { linhasPorSemana } from '../motor/catalogo.js';
import { CHAVE, DIMENSOES, celulasDe } from '../motor/onde.js';

/**
 * Os métodos com que o motor é comparado. Todos recebem a mesma semana, a mesma referência
 * e as mesmas dimensões. A diferença está só no critério de escolha.
 */

/** @param {import('../motor/base.js').Base} base @param {import('../motor/catalogo.js').Metrica} metrica @param {import('../motor/carta.js').Leitura} leitura */
function tabela(base, metrica, leitura) {
  const linhas = linhasPorSemana(base, metrica);
  const agora = linhas.get(leitura.semana) ?? [], antes = leitura.referencia.map((s) => linhas.get(s) ?? []);
  return DIMENSOES.map((dimensao) => ({
    dimensao,
    celulas: celulasDe(base, metrica, (i) => CHAVE[dimensao](base, i), agora, antes, leitura.esperado)?.celulas ?? [],
  }));
}

/** O valor que mais somou para o desvio, em qualquer dimensão. @type {Rival} */
export function maiorContribuicao(base, metrica, leitura) {
  const sinal = leitura.sentido === 'acima' ? 1 : -1;
  const todas = tabela(base, metrica, leitura).flatMap((t) => t.celulas.map((c) => ({ dimensao: t.dimensao, valores: [c.valor], q: sinal * (c.observado - c.esperado) })));
  return todas.length ? [todas.reduce((a, b) => (b.q > a.q ? b : a))] : [];
}

/** O valor que mais variou em proporção, entre os que têm pelo menos 30 pedidos esperados na semana. @type {Rival} */
export function maiorVariacao(base, metrica, leitura) {
  const sinal = leitura.sentido === 'acima' ? 1 : -1;
  const todas = tabela(base, metrica, leitura).flatMap((t) => t.celulas
    .filter((c) => (metrica.tipo === 'soma' ? c.n0 / leitura.referencia.length : c.n) >= 30)
    .map((c) => ({ dimensao: t.dimensao, valores: [c.valor], q: sinal * (c.observado / Math.max(c.esperado, 1e-9) - 1) })));
  return todas.length ? [todas.reduce((a, b) => (b.q > a.q ? b : a))] : [];
}

/**
 * Adtributor (Bhagwan e outros, Microsoft, NSDI 2014): em cada dimensão, junta os valores
 * mais surpreendentes que sozinhos explicam 10% da mudança até somarem 67%, e fica com a
 * dimensão de maior surpresa. É o método publicado mais citado para este problema.
 * @type {Rival}
 */
export function adtributor(base, metrica, leitura) {
  const minimo = 0.1, bastante = 0.67;
  let melhor = { surpresa: -1, dimensao: /** @type {any} */ (''), valores: /** @type {number[]} */ ([]) };
  for (const { dimensao, celulas } of tabela(base, metrica, leitura)) {
    const F = celulas.reduce((s, c) => s + c.esperado, 0), A = celulas.reduce((s, c) => s + c.observado, 0);
    const lista = celulas.map((c) => {
      const p = c.esperado / F, q = c.observado / A;
      const s = 0.5 * ((p > 0 ? p * Math.log((2 * p) / (p + q)) : 0) + (q > 0 ? q * Math.log((2 * q) / (p + q)) : 0));
      return { valor: c.valor, surpresa: s, explica: (c.observado - c.esperado) / (A - F) };
    }).sort((a, b) => b.surpresa - a.surpresa);
    let explica = 0, surpresa = 0;
    const valores = [];
    for (const c of lista) {
      if (c.explica <= minimo) continue;
      explica += c.explica; surpresa += c.surpresa;
      valores.push(c.valor);
      if (explica > bastante) break;
    }
    if (explica > bastante && surpresa > melhor.surpresa) melhor = { surpresa, dimensao, valores };
  }
  return melhor.valores.length ? [{ dimensao: melhor.dimensao, valores: melhor.valores }] : [];
}

/** @typedef {(base: import('../motor/base.js').Base, metrica: import('../motor/catalogo.js').Metrica, leitura: import('../motor/carta.js').Leitura) => import('../motor/onde.js').Filtro[]} Rival */
