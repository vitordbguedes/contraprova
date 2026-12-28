// @ts-check
import { METRICAS, linhasPorSemana } from '../motor/catalogo.js';
import { lugar, titulo } from '../motor/texto.js';

/**
 * Dados da maquete do topo do site. Roda na montagem, com a mesma história que a primeira aba
 * refaz no navegador, e vira um JSON pequeno que a página desenha sem esperar o motor.
 *
 * O relevo é a entrega fora do prazo por estado e semana de entrega. As paradas são os casos
 * firmes de atraso para cima: a camada que se levanta é o salto do recorte, do esperado ao
 * medido, com a parte de cada fator.
 *
 * @typedef {import('../motor/nomes.js').Idioma} Idioma
 * @typedef {{ nome: string, fracao: number }} FatorMaquete
 * @typedef {{
 *   caso: string, semana: number, estados: number[], antes: number, agora: number, firmeza: string,
 *   fatores: FatorMaquete[], titulo: Record<Idioma, string>, onde: Record<Idioma, string> | null
 * }} Parada
 * @typedef {{ metrica: 'atraso', de: number, ate: number, estados: string[], taxa: (number | null)[][], paradas: Parada[] }} Maquete
 */

/** Quantos estados entram, do que tem mais pedidos para o que tem menos. */
const ESTADOS = 10;
/** Latitude das capitais, para pôr os estados de norte a sul. */
const LATITUDE = /** @type {Record<string, number>} */ ({
  RR: 2.8, AP: 0, AM: -3.1, PA: -1.5, MA: -2.5, CE: -3.7, RN: -5.8, PI: -5.1, PB: -7.1, PE: -8.1, AC: -10, AL: -9.7, SE: -10.9,
  TO: -10.2, RO: -8.8, BA: -13, MT: -15.6, DF: -15.8, GO: -16.7, MG: -19.9, ES: -20.3, MS: -20.4, RJ: -22.9, SP: -23.6, PR: -25.4, SC: -27.6, RS: -30,
});
const IDIOMAS = /** @type {Idioma[]} */ (['pt', 'en', 'es']);
const arredondar = (/** @type {number} */ x) => Math.round(x * 1e4) / 1e4;

/**
 * @param {import('../motor/base.js').Base} base
 * @param {import('../motor/base.js').Dicionario} dicionario
 * @param {{ casos: import('../motor/casos.js').Caso[] }} historia o resultado de refazer(base, de, ate)
 * @param {number} de primeira semana
 * @param {number} ate última semana
 * @returns {Maquete}
 */
export function montarMaquete(base, dicionario, historia, de, ate) {
  const metrica = METRICAS.atraso;
  const pedidos = new Map();
  for (let i = 0; i < base.n; i++) pedidos.set(base.uf[i], (pedidos.get(base.uf[i]) ?? 0) + 1);
  const codigos = [...pedidos].sort((a, b) => b[1] - a[1]).slice(0, ESTADOS).map(([uf]) => uf)
    .sort((a, b) => (LATITUDE[dicionario.uf[b]] ?? 0) - (LATITUDE[dicionario.uf[a]] ?? 0));

  const porSemana = linhasPorSemana(base, metrica);
  const taxa = codigos.map((uf) => {
    const linha = [];
    for (let s = de; s <= ate; s++) {
      let n = 0, atrasou = 0;
      for (const i of porSemana.get(s) ?? []) {
        if (base.uf[i] !== uf) continue;
        n++;
        atrasou += metrica.parcela(base, i);
      }
      linha.push(n ? arredondar(atrasou / n) : null);
    }
    return linha;
  });

  /** @type {Parada[]} */
  const paradas = [];
  for (const caso of historia.casos) {
    if (caso.metrica !== 'atraso') continue;
    const achado = caso.laudos.map((laudo) => paradaDe(laudo, codigos)).find(Boolean);
    if (!achado) continue;
    const { laudo, estados, antes, agora } = achado;
    const { onde } = laudo;
    paradas.push({
      caso: caso.id,
      semana: laudo.leitura.semana,
      estados,
      antes: arredondar(antes),
      agora: arredondar(agora),
      firmeza: laudo.parecer.firmeza,
      fatores: laudo.como.fatores.map((f) => ({ nome: f.nome, fracao: arredondar(f.fracao) })),
      titulo: /** @type {Record<Idioma, string>} */ (Object.fromEntries(IDIOMAS.map((i) => [i, titulo(laudo, dicionario, i)]))),
      onde: onde.escopo === 'localizada'
        ? /** @type {Record<Idioma, string>} */ (Object.fromEntries(IDIOMAS.map((i) => [i, lugar(onde.filtros, dicionario, i)])))
        : null,
    });
  }
  return { metrica: 'atraso', de, ate, estados: codigos.map((uf) => dicionario.uf[uf]), taxa, paradas };
}

/**
 * A primeira semana do caso em que o parecer ficou firme, com o recorte no país todo ou em estados.
 * @param {import('../motor/casos.js').Laudo} laudo
 * @param {number[]} codigos estados da maquete
 */
function paradaDe(laudo, codigos) {
  if (laudo.parecer.firmeza !== 'firme' || laudo.leitura.sentido !== 'acima') return null;
  const { onde } = laudo;
  if (onde.escopo === 'geral') return { laudo, estados: codigos.map((_, k) => k), antes: laudo.leitura.esperado, agora: laudo.leitura.valor };
  if (onde.escopo !== 'localizada' || onde.filtros.length !== 1 || onde.filtros[0].dimensao !== 'uf') return null;
  const valores = onde.filtros[0].valores;
  const estados = codigos.flatMap((uf, k) => (valores.includes(uf) ? [k] : []));
  const so = laudo.provas.find((p) => p.id === 'sem_ele')?.numeros.so;
  if (!estados.length || !so) return null;
  return { laudo, estados, antes: so.esperado, agora: so.valor };
}
