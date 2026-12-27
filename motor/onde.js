// @ts-check
import { linhasPorSemana } from './catalogo.js';
import { verossimilhanca } from './estatistica.js';

/**
 * Onde: procura o menor conjunto de recortes que explica o desvio.
 *
 * O método é a varredura por subconjuntos com base esperada (Neill, 2012), da vigilância
 * de surtos: em cada dimensão, ordena os valores pela razão entre observado e esperado,
 * testa os conjuntos formados pelos primeiros da fila e fica com o de maior verossimilhança.
 * Cada valor a mais no conjunto paga uma multa, então a explicação curta vence.
 *
 * Tamanho não é causa: São Paulo tem 42% dos pedidos e aparece no topo de qualquer lista
 * de "maior contribuição". Aqui o que conta é ter saído do esperado para o tamanho que tem.
 */

/** @typedef {'uf'|'ufLoja'|'rota'|'categoria'|'loja'|'pagamento'} Dimensao */

/** Quantos valores uma explicação pode juntar. Mais que isso deixa de ser "onde". */
export const MAX_CONJUNTO = 5;
/** Peso da média geral na referência de recortes pequenos. */
const APOIO = 30;

/** @type {Record<Dimensao, (b: import('./base.js').Base, i: number) => number>} */
const CHAVE = {
  uf: (b, i) => b.uf[i],
  ufLoja: (b, i) => b.ufLoja[i],
  rota: (b, i) => (b.uf[i] === b.ufLoja[i] ? 0 : 1),
  categoria: (b, i) => b.categoria[i],
  loja: (b, i) => b.loja[i],
  pagamento: (b, i) => b.pagamento[i],
};
export const DIMENSOES = /** @type {Dimensao[]} */ (Object.keys(CHAVE));

/**
 * @typedef {{ valor: number, observado: number, esperado: number, variancia: number, n: number, n0: number, taxa: number, taxa0: number, f: number }} Celula
 * @typedef {{
 *   dimensao: Dimensao, conjunto: number[], forca: number, geral: number, explica: number,
 *   peso: number, desproporcao: number, semEle: number, resto: { observado: number, esperado: number, desvios: number },
 *   mistura: number, dispersao: number, mesmoSentido: number, celulas: Celula[]
 * }} Varredura
 */

/**
 * @param {import('./base.js').Base} base
 * @param {import('./catalogo.js').Metrica} metrica
 * @param {import('./carta.js').Leitura} leitura
 * @param {{ dimensoes?: Dimensao[], filtro?: (i: number) => boolean, linhas?: Map<number, number[]> }} [opcoes]
 * @returns {Varredura[]} da explicação mais forte para a mais fraca
 */
export function varrer(base, metrica, leitura, opcoes = {}) {
  const porSemana = opcoes.linhas ?? linhasPorSemana(base, metrica);
  const filtro = opcoes.filtro;
  const pega = /** @param {number} s */ (s) => {
    const l = porSemana.get(s) ?? [];
    return filtro ? l.filter(filtro) : l;
  };
  const agora = pega(leitura.semana);
  const antes = leitura.referencia.map(pega);
  return (opcoes.dimensoes ?? DIMENSOES)
    .map((d) => varrerDimensao(base, metrica, leitura, d, agora, antes, !filtro))
    .filter((v) => v !== null)
    .sort((a, b) => b.forca - a.forca);
}

/**
 * @param {import('./base.js').Base} base
 * @param {import('./catalogo.js').Metrica} metrica
 * @param {import('./carta.js').Leitura} leitura
 * @param {Dimensao} dimensao
 * @param {number[]} agora
 * @param {number[][]} antes
 * @param {boolean} inteiro
 * @returns {Varredura | null}
 */
function varrerDimensao(base, metrica, leitura, dimensao, agora, antes, inteiro) {
  const chave = CHAVE[dimensao];
  const semanas = antes.length;
  /** @type {Map<number, { n1: number, c1: number, n0: number[], c0: number[], q0: number }>} */
  const mapa = new Map();
  const abre = /** @param {number} v */ (v) => {
    let r = mapa.get(v);
    if (!r) mapa.set(v, (r = { n1: 0, c1: 0, n0: Array(semanas).fill(0), c0: Array(semanas).fill(0), q0: 0 }));
    return r;
  };
  for (const i of agora) {
    const r = abre(chave(base, i));
    r.n1++;
    r.c1 += metrica.parcela(base, i);
  }
  antes.forEach((linhas, k) => {
    for (const i of linhas) {
      const r = abre(chave(base, i));
      const x = metrica.parcela(base, i);
      r.n0[k]++;
      r.c0[k] += x;
      r.q0 += x * x;
    }
  });

  let N0 = 0, C0 = 0, Q0 = 0, N1 = 0, C1 = 0;
  for (const r of mapa.values()) {
    N1 += r.n1; C1 += r.c1; Q0 += r.q0;
    for (let k = 0; k < semanas; k++) { N0 += r.n0[k]; C0 += r.c0[k]; }
  }
  if (!N0 || !N1) return null;
  const geral0 = C0 / N0;
  const somaTipo = metrica.tipo === 'soma';
  // a referência por recorte é ajustada para fechar com a linha central da carta
  const ajuste = !inteiro ? 1 : somaTipo ? leitura.esperado / (C0 / semanas) : leitura.esperado / geral0;
  const variancia1 = Math.max(1e-9, Q0 / N0 - (metrica.tipo === 'media' ? geral0 * geral0 : 0));

  /** @type {Celula[]} */
  const celulas = [];
  let somaQui = 0, graus = 0;
  for (const [valor, r] of mapa) {
    const n0 = r.n0.reduce((a, b) => a + b, 0);
    const c0 = r.c0.reduce((a, b) => a + b, 0);
    let esperado, variancia, taxa0;
    if (somaTipo) {
      taxa0 = (c0 / semanas) * ajuste;
      esperado = taxa0;
      // Poisson composto: pedidos esperados vezes o quadrado médio do valor de um pedido
      variancia = metrica.nome === 'pedidos' ? Math.max(esperado, 0.5) : Math.max(((n0 / semanas) * ajuste * (r.q0 + APOIO * variancia1)) / (n0 + APOIO), 0.5 * variancia1);
    } else {
      taxa0 = ((c0 + APOIO * geral0) / (n0 + APOIO)) * ajuste;
      esperado = r.n1 * taxa0;
      variancia = metrica.tipo === 'taxa' ? Math.max(esperado * (1 - Math.min(0.95, taxa0)), 0.25) : Math.max(r.n1 * variancia1, 1e-9);
    }
    // dispersão: quanto cada recorte costuma variar além do acaso, semana a semana
    const media = somaTipo ? c0 / semanas : c0 / Math.max(1, n0);
    for (let k = 0; k < semanas; k++) {
      const e = somaTipo ? media : media * r.n0[k];
      if (n0 / semanas < 3) continue;
      const v = metrica.nome === 'receita' ? Math.max(1e-9, r.q0 / semanas) : metrica.tipo === 'media' ? r.n0[k] * variancia1 : Math.max(e, 0.25);
      if (!v) continue;
      somaQui += (r.c0[k] - e) ** 2 / v;
      graus += 1 - 1 / semanas;
    }
    celulas.push({ valor, observado: r.c1, esperado, variancia, n: r.n1, n0, taxa: somaTipo ? r.c1 : r.n1 ? r.c1 / r.n1 : NaN, taxa0, f: 0 });
  }
  const dispersao = Math.max(1, graus ? somaQui / graus : 1);

  const sobe = leitura.sentido === 'acima';
  const usaPoisson = metrica.nome === 'pedidos' || metrica.tipo === 'taxa';
  /** @param {number} c @param {number} b @param {number} v */
  const forca = (c, b, v) => {
    if (sobe ? c <= b : c >= b) return 0;
    return (usaPoisson ? verossimilhanca(c, b) : (c - b) ** 2 / (2 * v)) / dispersao;
  };
  for (const c of celulas) c.f = forca(c.observado, c.esperado, c.variancia);

  const B = celulas.reduce((s, c) => s + c.esperado, 0);
  const V = celulas.reduce((s, c) => s + c.variancia, 0);
  const candidatos = celulas
    .filter((c) => c.f > 0)
    .sort((a, b) => (sobe ? -1 : 1) * ((a.observado - a.esperado) / a.variancia - (b.observado - b.esperado) / b.variancia));
  const multa = Math.log(Math.max(2, celulas.length));

  let melhor = { forca: -Infinity, k: 0 };
  let c = 0, b = 0, v = 0;
  // a fila por razão é a ordem ótima; recortes sem força própria só atrapalham a leitura
  const fila = candidatos.filter((x) => x.f > 1).slice(0, 60);
  const testa = /** @param {Celula[]} f */ (f) => {
    let cc = 0, bb = 0, vv = 0, topo = { forca: -Infinity, k: 0 };
    f.slice(0, MAX_CONJUNTO).forEach((x, j) => {
      cc += x.observado; bb += x.esperado; vv += x.variancia;
      const t = forca(cc, bb, vv) - multa * (j + 1);
      if (t > topo.forca) topo = { forca: t, k: j + 1 };
    });
    return topo;
  };
  const porForca = [...fila].sort((x, y) => y.f - x.f);
  const t1 = testa(fila), t2 = testa(porForca);
  const vencedora = t2.forca >= t1.forca ? porForca : fila;
  melhor = t2.forca >= t1.forca ? t2 : t1;
  const conjunto = vencedora.slice(0, melhor.k);
  for (const x of conjunto) { c += x.observado; b += x.esperado; v += x.variancia; }

  const desvio = C1 - (somaTipo ? B : leitura.esperado * N1);
  const n = conjunto.reduce((s, x) => s + x.n, 0);
  const peso = somaTipo ? b / B : n / N1;
  const explica = desvio ? (c - b) / desvio : 0;
  const semEle = somaTipo ? C1 - (c - b) : (C1 - (c - b)) / N1;
  const restoV = (V - v) * dispersao;
  const comVolume = celulas.filter((x) => (somaTipo ? x.esperado > 0 : x.n > 0));
  const volume = comVolume.reduce((s, x) => s + (somaTipo ? x.esperado : x.n), 0);
  const mesmoSentido = comVolume.reduce((s, x) => s + ((sobe ? x.observado > x.esperado : x.observado < x.esperado) ? (somaTipo ? x.esperado : x.n) : 0), 0) / volume;

  return {
    dimensao, conjunto: conjunto.map((x) => x.valor), forca: melhor.forca, geral: forca(C1, B, V),
    explica, peso, desproporcao: peso ? explica / peso : 0, semEle,
    resto: { observado: C1 - c, esperado: B - b, desvios: restoV > 0 ? (C1 - c - (B - b)) / Math.sqrt(restoV) : 0 },
    mistura: somaTipo ? 0 : B / N1 - leitura.esperado, dispersao, mesmoSentido,
    celulas: celulas.sort((x, y) => y.f - x.f),
  };
}
