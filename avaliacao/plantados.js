// @ts-check
import { writeFileSync } from 'node:fs';
import { ateODia, primeiroDia, ultimoDia } from '../motor/base.js';
import { lerTodas, reler } from '../motor/carta.js';
import { METRICAS, NOMES, linhasPorSemana, serieSemanal } from '../motor/catalogo.js';
import { investigar, vigiar } from '../motor/contraprovas.js';
import { CHAVE, filtrar } from '../motor/onde.js';
import { PROBLEMAS, plantar } from '../motor/plantar.js';
import { sorteador } from '../motor/sorteio.js';
import { abrir } from './abrir.js';
import { adtributor, maiorContribuicao, maiorVariacao } from './rivais.js';

/**
 * Prova com gabarito: planta problemas conhecidos em semanas reais e normais, um por vez,
 * e confere se o motor vê, onde aponta, que causa dá e quando admite que não sabe.
 *
 * uso: node avaliacao/plantados.js [problemas por tipo] [semente]
 */
const POR_TIPO = Number(process.argv[2] ?? 40), SEMENTE = Number(process.argv[3] ?? 2026);
const DE = 30, ATE = 84;
const FORCA = /** @type {Record<string, number[]>} */ ({
  transito: [4, 8, 12], promessa: [5, 9, 13], preparo: [4, 8, 12], pagamento: [0.2, 0.4, 0.7], carimbo: [0.2, 0.4, 0.7],
  produto: [0.3, 0.5, 0.8], nao_entregue: [0.1, 0.2, 0.4], queda: [0.5, 0.75, 1], preco: [0.6, 0.8, 1], sem_registro: [2, 3], repetido: [0.25, 0.4, 0.6],
});

const { base, dicionario } = abrir();
const sorte = sorteador(SEMENTE);
const escolhe = /** @template T @param {T[]} v @returns {T} */ (v) => v[Math.floor(sorte() * v.length)];
const rivais = { maiorContribuicao, maiorVariacao, adtributor };

/** Semanas em que a métrica estava dentro da faixa: é nelas que o problema é plantado. */
const normais = Object.fromEntries(NOMES.map((n) => {
  const m = METRICAS[n];
  const leituras = lerTodas(m, serieSemanal(base, m, ATE), 26, ATE);
  return [n, leituras.filter((l) => !l.fora && Math.abs(l.desvios) < 2 && l.semana >= DE)];
}));

/** Quanto dois grupos de pedidos coincidem: 1 é o mesmo grupo. @param {Set<number>} a @param {Set<number>} b */
function coincide(a, b) {
  let juntos = 0;
  for (const i of a) if (b.has(i)) juntos++;
  return juntos / (a.size + b.size - juntos || 1);
}

/** Recorte sorteado com volume para o problema aparecer. @param {import('../motor/base.js').Base} b @param {number[]} linhas @param {import('../motor/onde.js').Dimensao[]} dimensoes */
function sortearRecorte(b, linhas, dimensoes) {
  const dimensao = escolhe(dimensoes);
  /** @type {Map<number, number>} */
  const conta = new Map();
  for (const i of linhas) conta.set(CHAVE[dimensao](b, i), (conta.get(CHAVE[dimensao](b, i)) ?? 0) + 1);
  const possiveis = [...conta].filter(([, n]) => n / linhas.length >= 0.04 && n / linhas.length <= 0.85).map(([v]) => v);
  return possiveis.length ? [{ dimensao, valores: [escolhe(possiveis)] }] : null;
}

const CARTAO = /** @type {import('../motor/onde.js').Filtro} */ ({ dimensao: 'pagamento', valores: [dicionario.pagamento.indexOf('credit_card')] });

const casos = [];
const inicio = performance.now();
for (const nome of /** @type {import('../motor/plantar.js').NomeProblema[]} */ (Object.keys(PROBLEMAS))) {
  const ficha = PROBLEMAS[nome], metrica = METRICAS[ficha.metrica];
  for (let k = 0; k < POR_TIPO; k++) {
    const leitura0 = escolhe(normais[ficha.metrica]);
    const semana = leitura0.semana;
    const sabido = ateODia(base, ultimoDia(semana), primeiroDia(Math.max(0, semana - 30)));
    const linhas = linhasPorSemana(sabido, metrica).get(semana) ?? [];
    // um em cada quatro problemas é espalhado: não há culpado para apontar
    const espalhado = ficha.dimensoes.length > 0 && k % 4 === 3 && ficha.metrica !== 'aprovacao';
    const filtros = espalhado || !ficha.dimensoes.length ? [] : sortearRecorte(sabido, linhas, ficha.dimensoes);
    if (!filtros) continue;
    // boleto já passa de 24 horas por natureza: problema de aprovação é plantado no cartão
    if (ficha.metrica === 'aprovacao') filtros[k % 2 ? 'push' : 'splice'](.../** @type {any} */ (k % 2 ? [CARTAO] : [0, 1, CARTAO]));
    const forca = escolhe(FORCA[nome]);
    const { base: b, afetados } = plantar(sabido, { nome, semana, filtros, forca, semente: Math.floor(sorte() * 1e9) });
    const leitura = reler(metrica, serieSemanal(b, metrica, semana), leitura0);
    if (!leitura) continue;
    const aberto = vigiar(b, metrica, leitura);
    const caso = { nome, semana, filtros, forca, espalhado, afetados: afetados.length, viu: !!aberto, nivel: aberto?.nivel, desvios: leitura.desvios };
    casos.push(caso);
    if (!aberto) continue;

    const r = investigar(b, metrica, leitura, aberto);
    const lida = { ...leitura, sentido: aberto.leitura.sentido };
    const agora = linhasPorSemana(b, metrica).get(semana) ?? [], antes = leitura.referencia.flatMap((s) => linhasPorSemana(b, metrica).get(s) ?? []);
    // na queda os pedidos sumiram da semana, então a comparação é feita na referência
    const onde = nome === 'queda' ? antes : agora;
    const grupo = /** @param {import('../motor/onde.js').Filtro[]} f */ (f) => { const d = filtrar(b, f); return new Set(onde.filter(d)); };
    const certo = grupo(filtros);
    const acerta = /** @param {import('../motor/onde.js').Filtro[]} f */ (f) => (filtros.length ? f.length > 0 && coincide(grupo(f), certo) >= 0.7 : f.length === 0);
    Object.assign(caso, {
      causa: r.parecer.causa, causaEspalhada: r.parecer.causaEspalhada, varreduras: r.onde.varreduras.slice(0, 3).map((v) => ({ d: v.dimensao, c: v.conjunto, f: v.forca, e: v.explica, p: v.peso, k: v.resto.contagio, pw: v.resto.poder })), alcance: r.parecer.alcance, firmeza: r.parecer.firmeza, achado: r.onde.filtros,
      acertouOnde: espalhado ? r.parecer.alcance !== 'localizada' || r.parecer.causaEspalhada : acerta(r.onde.escopo === 'localizada' ? r.onde.filtros : []),
      acertouCausa: ficha.causa === 'venda' ? ['venda_por_loja', 'lojas', 'mais_de_uma'].includes(r.parecer.causa) : r.parecer.causa === ficha.causa,
      rivais: Object.fromEntries(Object.entries(rivais).map(([n, f]) => [n, acerta(f(b, metrica, lida))])),
    });
  }
}

const parte = /** @param {any[]} v @param {(c: any) => boolean} f */ (v, f) => (v.length ? v.filter(f).length / v.length : NaN);
const pct = /** @param {number} x */ (x) => (Number.isNaN(x) ? '  -' : `${(100 * x).toFixed(0)}%`.padStart(4));
const linha = /** @param {string} t @param {any[]} v */ (t, v) => {
  const vistos = v.filter((c) => c.viu), firmes = vistos.filter((c) => c.firmeza !== 'inconclusiva');
  const local = firmes.filter((c) => c.causa !== 'registro' && c.filtros.length), solto = firmes.filter((c) => c.espalhado);
  const tl = vistos.filter((c) => c.filtros.length && PROBLEMAS[/** @type {import('../motor/plantar.js').NomeProblema} */ (c.nome)].causa !== 'registro'), ts = vistos.filter((c) => c.espalhado);
  return `${t.padEnd(14)} n ${String(v.length).padStart(4)} viu ${pct(parte(v, (c) => c.viu))} | não sei ${pct(1 - firmes.length / (vistos.length || 1))} | causa ${pct(parte(firmes, (c) => c.acertouCausa))} | onde ${pct(parte(local, (c) => c.acertouOnde))} (contrib ${pct(parte(tl, (c) => c.rivais.maiorContribuicao))} variação ${pct(parte(tl, (c) => c.rivais.maiorVariacao))} adtrib ${pct(parte(tl, (c) => c.rivais.adtributor))}) | espalhado sem culpado ${pct(parte(solto, (c) => c.acertouOnde))} (adtrib ${pct(parte(ts, (c) => c.rivais.adtributor))}) n=${solto.length}`;
};
for (const nome of Object.keys(PROBLEMAS)) console.log(linha(nome, casos.filter((c) => c.nome === nome)));
console.log(linha('TODOS', casos));
console.log(`${casos.length} problemas em ${Math.round((performance.now() - inicio) / 1000)} s`);
if (process.argv[4]) writeFileSync(process.argv[4], JSON.stringify(casos));
