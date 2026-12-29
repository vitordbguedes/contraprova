// @ts-check
/** Os números que entram nas frases, no formato de cada língua. */

/** @typedef {import('./copia.js').Idioma} Idioma */
const LOCAL = { pt: 'pt-BR', en: 'en-US', es: 'es-ES' };

/** @param {number} v @param {Idioma} i @param {number} [casas] */
export const num = (v, i, casas = 0) => v.toLocaleString(LOCAL[i], { minimumFractionDigits: casas, maximumFractionDigits: casas, useGrouping: /** @type {any} */ ('always') }).replace(/ /g, ' ');
/** @param {number} v @param {Idioma} i @param {number} [casas] */
export const pct = (v, i, casas = 0) => `${num(v * 100, i, casas)}%`;
/** @param {number} s segundos @param {Idioma} i */
export const segundos = (s, i) => (s >= 10 ? `${num(s, i)} s` : `${num(s, i, 1)} s`);
/** Data curta, sem depender do fuso de quem lê. @param {string} iso @param {Idioma} i */
export const dia = (iso, i) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(LOCAL[i], { day: '2-digit', month: i === 'en' ? 'short' : '2-digit', year: 'numeric', timeZone: 'UTC' });

/** Valor de um indicador na unidade dele. @param {string} m @param {number} v @param {Idioma} i */
export function valorDe(m, v, i) {
  if (m === 'pedidos') return num(v, i);
  if (m === 'receita') return `R$ ${num(v, i)}`;
  if (m === 'tempo') return `${num(v, i, 1)} ${{ pt: 'dias', en: 'days', es: 'días' }[i]}`;
  return pct(v, i, 1);
}

/** @param {any} d dados do site @param {Idioma} i @returns {Record<string, string>} */
export function valores(d, i) {
  const { cena, contas, n8n, prova, caso, testes } = d;
  const fator = Object.fromEntries(cena.fatores.map((/** @type {any} */ f) => [f.nome, f]));
  return {
    ...Object.fromEntries(Object.entries(contas).map(([k, v]) => [k, num(/** @type {number} */ (v), i)])), pressa: num(contas.pressaAcerta, i),
    atraso: pct(caso.valor, i, 1), esperado: pct(caso.esperado, i, 1), onde: pct(caso.explica, i), peso: pct(caso.peso, i),
    promessa: pct(fator.promessa.parte, i), preparo: pct(fator.preparo.parte, i), transito: pct(fator.transito.parte, i), promessaAntes: num(fator.promessa.antes, i, 1), promessaAgora: num(fator.promessa.agora, i, 1),
    entregas: num(cena.entregas.length, i), atrasoAgora: pct(cena.prazo.atrasoAgora, i, 1), atrasoCom: pct(cena.prazo.atrasoCom, i, 1), prazoAgora: num(cena.prazo.agora, i), prazoNovo: num(cena.prazo.sugerido, i),
    tempoMediano: segundos(n8n.mediana, i), rodadas: num(n8n.semanasComCaso, i), n8n: n8n.versao, modelo: n8n.modelo,
    vozTotal: num(n8n.voz.total, i), vozEntrega: num(n8n.voz.entrega, i), vozBatem: num(n8n.voz.batem, i),
    plantados: num(prova.total, i), naoViu: pct(1 - prova.geral.viu, i), testes: num(testes, i),
  };
}

/** @param {string} t @param {Record<string, string>} v */
export const preencher = (t, v) => t.replace(/\{(\w+)\}/g, (tudo, k) => v[k] ?? tudo);
