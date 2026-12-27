// @ts-check
import { ateODia, primeiroDia, ultimoDia } from './base.js';
import { lerSemana, reler } from './carta.js';
import { METRICAS, NOMES, serieSemanal } from './catalogo.js';
import { investigar, vigiar } from './contraprovas.js';
import { propor } from './acao.js';
import { filtrar } from './onde.js';

/** Semanas de histórico que o fluxo pede ao banco. */
export const HISTORICO = 30;
/** Um desvio que aparece em 4 das últimas 5 semanas vira novo patamar. */
const PATAMAR = { vezes: 4, em: 5 };
/** Semanas seguidas dentro da faixa para dizer que voltou. */
const VOLTA = 2;

/**
 * O que o fluxo lembra entre uma semana e outra. Cabe em duas tabelas do banco.
 *
 * @typedef {'aberto'|'voltou'|'novo_patamar'} Estado
 * @typedef {ReturnType<typeof investigar> & { acao: import('./acao.js').Acao }} Laudo
 * @typedef {{ id: string, metrica: import('./catalogo.js').NomeMetrica, sentido: string, abriu: number, estado: Estado, fechou: number | null, semanas: number[], dentro: number, laudos: Laudo[], filtros: import('./onde.js').Filtro[], nivel: string }} Caso
 * @typedef {{ foras: Record<string, number[]>, casos: Caso[] }} Memoria
 */

/** @returns {Memoria} */
export const memoriaVazia = () => ({ foras: Object.fromEntries(NOMES.map((n) => [n, []])), casos: [] });

/**
 * Roda uma semana inteira: lê as seis métricas, abre ou atualiza casos, investiga e propõe.
 * É o mesmo passo que o n8n dá toda segunda-feira.
 *
 * @param {import('./base.js').Base} base pedidos como se conhecia no fim da semana
 * @param {number} semana
 * @param {Memoria} memoria é atualizada aqui
 * @returns {{ metrica: import('./catalogo.js').NomeMetrica, leitura: import('./carta.js').Leitura, caso: Caso | null }[]}
 */
export function rodarSemana(base, semana, memoria) {
  return NOMES.flatMap((nome) => {
    const metrica = METRICAS[nome];
    const foras = memoria.foras[nome];
    const leitura = lerSemana(metrica, serieSemanal(base, metrica, semana), semana, new Set(foras));
    if (!leitura) return [];
    const achado = vigiar(base, metrica, leitura);
    const vivo = memoria.casos.find((c) => c.metrica === nome && c.estado === 'aberto') ?? null;
    if (leitura.fora) foras.push(semana);
    const caso = achado ? registrar(base, metrica, leitura, achado, memoria, vivo) : vivo;
    if (caso && !achado && ++caso.dentro >= VOLTA) Object.assign(caso, { estado: 'voltou', fechou: semana });
    if (caso && achado) {
      const recentes = caso.semanas.filter((s) => s > semana - PATAMAR.em);
      if (achado.nivel === 'total' && recentes.length >= PATAMAR.vezes) {
        // não é mais desvio: é o novo normal, e as semanas voltam para a referência
        Object.assign(caso, { estado: 'novo_patamar', fechou: semana });
        memoria.foras[nome] = foras.filter((s) => !recentes.includes(s));
      }
    }
    return [{ metrica: nome, leitura, caso }];
  });
}

/**
 * @param {import('./base.js').Base} base
 * @param {import('./catalogo.js').Metrica} metrica
 * @param {import('./carta.js').Leitura} total
 * @param {NonNullable<ReturnType<typeof vigiar>>} achado
 * @param {Memoria} memoria
 * @param {Caso | null} vivo
 */
function registrar(base, metrica, total, achado, memoria, vivo) {
  const investigado = investigar(base, metrica, total, achado);
  const laudo = { ...investigado, acao: propor(base, metrica, investigado) };
  let caso = vivo;
  if (!caso || caso.sentido !== achado.leitura.sentido) {
    if (caso) Object.assign(caso, { estado: 'voltou', fechou: total.semana });
    caso = { id: `${metrica.nome}-${total.semana}`, metrica: metrica.nome, sentido: achado.leitura.sentido, abriu: total.semana, estado: 'aberto', fechou: null, semanas: [], dentro: 0, laudos: [], filtros: [], nivel: '' };
    memoria.casos.push(caso);
  }
  caso.semanas.push(total.semana);
  caso.dentro = 0;
  caso.laudos.push(laudo);
  caso.filtros = laudo.onde.filtros.filter((f) => f.valores.length);
  caso.nivel = achado.nivel;
  return caso;
}

/**
 * Mede o retorno de um caso: o indicador do recorte, na régua de antes do problema.
 * @param {import('./base.js').Base} base
 * @param {Pick<Caso, 'metrica'|'filtros'|'sentido'> & { leitura: import('./carta.js').Leitura }} caso
 * @param {number} semana
 */
export function medirRetorno(base, caso, semana) {
  const metrica = METRICAS[caso.metrica];
  const serie = serieSemanal(base, metrica, semana, filtrar(base, caso.filtros));
  const leitura = reler(metrica, serie, { ...caso.leitura, semana });
  if (!leitura) return null;
  const pior = leitura.fora && leitura.sentido === caso.sentido;
  return { semana, valor: leitura.valor, esperado: leitura.esperado, inferior: leitura.inferior, superior: leitura.superior, desvios: leitura.desvios, voltou: !pior };
}

/**
 * Refaz a história semana a semana, sem olhar o futuro.
 * @param {import('./base.js').Base} base base completa
 * @param {number} de
 * @param {number} ate
 */
export function refazer(base, de, ate) {
  const memoria = memoriaVazia();
  const semanas = [];
  for (let s = de; s <= ate; s++) {
    const sabido = ateODia(base, ultimoDia(s), primeiroDia(Math.max(0, s - HISTORICO)));
    semanas.push({ semana: s, metricas: rodarSemana(sabido, s, memoria) });
  }
  return { semanas, casos: memoria.casos };
}
