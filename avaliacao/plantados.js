// @ts-check
import { writeFileSync } from 'node:fs';
import { ateODia, primeiroDia, ultimoDia } from '../motor/base.js';
import { lerTodas, reler } from '../motor/carta.js';
import { METRICAS, NOMES, linhasPorSemana, serieSemanal } from '../motor/catalogo.js';
import { investigar, vigiar } from '../motor/contraprovas.js';
import { CHAVE } from '../motor/onde.js';
import { PROBLEMAS, gabarito, plantar } from '../motor/plantar.js';
import { sorteador } from '../motor/sorteio.js';
import { abrir } from './abrir.js';
import { adtributor, maiorContribuicao, maiorVariacao } from './rivais.js';

/**
 * Prova com gabarito: planta problemas conhecidos em semanas reais e normais, um por vez,
 * e confere se o motor vê, onde aponta, que causa dá e quando admite que não sabe.
 *
 * uso: node avaliacao/plantados.js [problemas por tipo] [semente] [arquivo do resumo]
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

const casos = /** @type {any[]} */ ([]);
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
    if (ficha.metrica === 'aprovacao') {
      if (k % 2) filtros.push(CARTAO);
      else filtros.splice(0, 1, CARTAO);
    }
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
    const certo = gabarito(b, { nome, filtros }, onde);
    Object.assign(caso, {
      causa: r.parecer.causa, alcance: r.parecer.alcance, firmeza: r.parecer.firmeza, achado: r.onde.filtros,
      acertouOnde: certo.onde(r.parecer, r.onde), acertouCausa: certo.causa(r.parecer),
      rivais: Object.fromEntries(Object.entries(rivais).map(([n, f]) => [n, certo.lugar(f(b, metrica, lida))])),
    });
  }
}

const parte = /** @param {any[]} v @param {(c: any) => boolean} f */ (v, f) => (v.length ? v.filter(f).length / v.length : null);
/** As medidas de um grupo de problemas. Causa e lugar contam só quando houve parecer. @param {any[]} v */
function medir(v) {
  const vistos = v.filter((c) => c.viu), comParecer = vistos.filter((c) => c.firmeza !== 'inconclusiva');
  const temLugar = /** @param {any} c */ (c) => c.filtros.length > 0 && PROBLEMAS[/** @type {import('../motor/plantar.js').NomeProblema} */ (c.nome)].causa !== 'registro';
  const local = comParecer.filter(temLugar), localTodos = vistos.filter(temLugar), solto = comParecer.filter((c) => c.espalhado);
  return {
    n: v.length, vistos: vistos.length, locais: localTodos.length, espalhados: solto.length,
    viu: parte(v, (c) => c.viu), naoAfirma: parte(vistos, (c) => c.firmeza === 'inconclusiva'), causa: parte(comParecer, (c) => c.acertouCausa), onde: parte(local, (c) => c.acertouOnde),
    semCulpado: parte(solto, (c) => c.acertouOnde), ...Object.fromEntries(Object.keys(rivais).map((r) => [r, parte(localTodos, (c) => c.rivais[r])])),
  };
}
const tipos = Object.fromEntries(Object.keys(PROBLEMAS).map((nome) => [nome, medir(casos.filter((c) => c.nome === nome))]));
const resumo = { semente: SEMENTE, porTipo: POR_TIPO, total: casos.length, geral: medir(casos), tipos };
const pct = /** @param {any} x */ (x) => (x === null ? '-' : `${Math.round(100 * x)}%`);
console.table(Object.fromEntries([...Object.entries(tipos), ['TODOS', resumo.geral]].map(([k, m]) => [k, Object.fromEntries(Object.entries(m).map(([c, x]) => [c, ['n', 'vistos', 'locais', 'espalhados'].includes(c) ? x : pct(x)]))])));
console.log(`${casos.length} problemas em ${Math.round((performance.now() - inicio) / 1000)} s`);
if (process.argv[4]) writeFileSync(process.argv[4], `${JSON.stringify(resumo, null, 1)}\n`);
