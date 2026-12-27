// @ts-check
import { desvioRobusto, inclinacao, mediana } from './estatistica.js';
import { valorDe } from './catalogo.js';

/** Quantas semanas formam a referência e até onde procurar por elas. */
export const JANELA = 8;
const ALCANCE = 20;
/** Largura da faixa em desvios, o padrão das cartas de controle desde Shewhart. */
export const LARGURA = 3;
/** Quanto da tendência recente é levado para a semana seguinte nas métricas de volume. */
export const TENDENCIA = 0.5;
/** Semanas seguidas fora, no mesmo sentido, para o desvio ser aceito como novo patamar. */
export const PATAMAR = 4;
/** A mediana de 8 semanas também erra: este fator soma esse erro à largura da faixa. */
const ERRO_DO_CENTRO = Math.sqrt(1 + Math.PI / 2 / JANELA);

/**
 * @typedef {{
 *   semana: number, valor: number, esperado: number, inferior: number, superior: number,
 *   desvios: number, fora: boolean, sentido: 'acima'|'abaixo', ruim: boolean, referencia: number[]
 * }} Leitura
 */

/**
 * Carta de controle robusta. Compara a semana com as 8 semanas normais anteriores.
 * Semanas já marcadas como fora ficam de fora da referência: a crise não pode virar régua.
 *
 * Taxas usam o p' de Laney (variação entre semanas somada ao erro da amostra).
 * Volumes são medidos em escala logarítmica, com metade da tendência recente.
 *
 * @param {import('./catalogo.js').Metrica} metrica
 * @param {import('./catalogo.js').Ponto[]} serie
 * @param {number} semana
 * @param {Set<number>} [foras]
 * @returns {Leitura | null} null quando ainda não há 8 semanas de referência
 */
export function lerSemana(metrica, serie, semana, foras = new Set()) {
  const referencia = [];
  for (let s = semana - 1; s >= Math.max(0, semana - ALCANCE) && referencia.length < JANELA; s--)
    if (!foras.has(s) && serie[s].denominador >= 30) referencia.unshift(s);
  if (referencia.length < JANELA || !serie[semana]?.denominador) return null;

  const atual = serie[semana];
  const valor = valorDe(metrica, atual);
  const historico = referencia.map((s) => valorDe(metrica, serie[s]));
  let esperado, folga, emDesvios, limite;

  if (metrica.tipo === 'soma') {
    const y = historico.map(Math.log);
    const b = inclinacao(referencia, y) * TENDENCIA;
    const centro = mediana(y.map((v, k) => v + b * (semana - referencia[k])));
    const unidade = metrica.nome === 'pedidos' ? 1 : mediana(referencia.map((s) => serie[s].quadrados / serie[s].numerador));
    esperado = Math.exp(centro);
    const amostra = Math.sqrt(unidade / esperado);
    folga = Math.max(desvioRobusto(y.map((v, k) => v - b * referencia[k])), amostra);
    emDesvios = (Math.log(valor) - centro) / folga;
    limite = /** @param {number} k */ (k) => Math.exp(centro + k * folga);
  } else if (metrica.tipo === 'taxa') {
    esperado = mediana(historico);
    const p = Math.max(esperado, 0.002);
    const erro = /** @param {number} n */ (n) => Math.sqrt((p * (1 - p)) / n);
    const z = referencia.map((s, k) => (historico[k] - p) / erro(serie[s].denominador));
    folga = erro(atual.denominador) * Math.max(1, desvioRobusto(z));
    emDesvios = (valor - esperado) / folga;
    limite = /** @param {number} k */ (k) => Math.min(1, Math.max(0, esperado + k * folga));
  } else {
    esperado = mediana(historico);
    const dentro = mediana(referencia.map((s) => {
      const p = serie[s], m = p.numerador / p.denominador;
      return Math.sqrt(Math.max(0, p.quadrados / p.denominador - m * m));
    }));
    folga = Math.max(desvioRobusto(historico), dentro / Math.sqrt(atual.denominador));
    emDesvios = (valor - esperado) / folga;
    limite = /** @param {number} k */ (k) => Math.max(0, esperado + k * folga);
  }

  folga *= ERRO_DO_CENTRO;
  emDesvios /= ERRO_DO_CENTRO;
  const relevante = metrica.tipo === 'soma'
    ? Math.abs(valor / esperado - 1) >= metrica.piso
    : Math.abs(valor - esperado) >= metrica.piso;
  const sentido = valor >= esperado ? 'acima' : 'abaixo';
  return {
    semana, valor, esperado, inferior: limite(-LARGURA), superior: limite(LARGURA),
    desvios: emDesvios, fora: Math.abs(emDesvios) > LARGURA && relevante, sentido,
    ruim: (sentido === 'acima') === (metrica.melhor === 'desce'), referencia,
  };
}

/**
 * Lê as semanas em ordem, como o fluxo faz a cada segunda-feira.
 *
 * Um desvio fica fora da referência por até 4 semanas. Se ele continua no mesmo sentido
 * depois disso, deixou de ser desvio: as semanas voltam para a referência e a leitura sai
 * marcada como novo patamar, que é um pedido de decisão e não mais um alarme.
 *
 * @param {import('./catalogo.js').Metrica} metrica
 * @param {import('./catalogo.js').Ponto[]} serie
 * @param {number} de
 * @param {number} ate
 * @returns {(Leitura & { patamar: boolean })[]}
 */
export function lerTodas(metrica, serie, de, ate) {
  const foras = new Set();
  const leituras = [];
  /** @type {number[]} */
  let corrida = [];
  let sentido = '';
  for (let s = de; s <= ate; s++) {
    const l = lerSemana(metrica, serie, s, foras);
    if (!l) continue;
    let patamar = false;
    if (!l.fora || l.sentido !== sentido) corrida = [];
    if (l.fora) {
      sentido = l.sentido;
      corrida.push(s);
      foras.add(s);
      if (corrida.length >= PATAMAR) {
        corrida.forEach((x) => foras.delete(x));
        corrida = [];
        patamar = true;
      }
    }
    leituras.push({ ...l, patamar });
  }
  return leituras;
}
