// @ts-check
import { abrir } from '../avaliacao/abrir.js';
import { ateODia, primeiroDia, ultimoDia } from '../motor/base.js';
import { HISTORICO, refazer } from '../motor/casos.js';

export const { base, dicionario } = abrir();
/** O que se sabia no fim da semana. @param {number} s */
export const naSemana = (s, de = base) => ateODia(de, ultimoDia(s), primeiroDia(Math.max(0, s - HISTORICO)));

/** @type {ReturnType<typeof refazer> | undefined} */
let guardada;
/** As 59 semanas refeitas uma vez só, para todos os testes do arquivo. */
export const historia = () => (guardada ??= refazer(base, 26, 84));
/** O laudo de um indicador em uma semana. @param {string} metrica @param {number} semana */
export function laudoDe(metrica, semana) {
  const l = historia().casos.flatMap((c) => c.laudos).find((x) => x.metrica === metrica && x.leitura.semana === semana);
  if (!l) throw new Error(`sem laudo de ${metrica} na semana ${semana}`);
  return l;
}
/** Nomes dos estados apontados. @param {ReturnType<typeof laudoDe>} l */
export const estados = (l) => l.onde.filtros.filter((f) => f.dimensao === 'uf').flatMap((f) => f.valores.map((v) => dicionario.uf[v]));
