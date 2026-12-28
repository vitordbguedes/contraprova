// @ts-check
// Prepara, na hora do build, o que o site mostra: a história pronta em três idiomas, os números da
// cena 3D e os fluxos do n8n. Nada aqui é digitado à mão: tudo sai do motor e dos arquivos do repositório.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { ateODia, data, primeiroDia, ultimoDia } from '../motor/base.js';
import { HISTORICO, laudoPrincipal } from '../motor/casos.js';
import { lerTodas } from '../motor/carta.js';
import { METRICAS, NOMES, linhasPorSemana, serieSemanal } from '../motor/catalogo.js';
import { CHAVE, filtrar } from '../motor/onde.js';
import { PROBLEMAS } from '../motor/plantar.js';
import { AREAS, METRICAS_NOMES } from '../motor/nomes.js';
import { evidencias, fazer, lugar, titulo } from '../motor/texto.js';

/** @typedef {import('../motor/casos.js').Laudo} Laudo */
/** @typedef {ReturnType<typeof import('../motor/casos.js').refazer>} Historia */

const IDIOMAS = /** @type {const} */ (['pt', 'en', 'es']);
/** Ações que não mexem na operação: o alarme não pedia correção. */
export const SEM_CORRECAO = ['entender_o_ganho', 'guardar_para_o_proximo_ano', 'reprocessar_registro'];
/** Volume mínimo para uma taxa por estado e semana querer dizer alguma coisa. */
const VOLUME = 8;
const CASO_COM_RETORNO = 'atraso-63';
const LAUDO_DE_ABERTURA = { metrica: 'atraso', semana: 84 };

/** @template T @param {(i: 'pt'|'en'|'es') => T} f */
const nosTres = (f) => Object.fromEntries(IDIOMAS.map((i) => [i, f(i)]));
/** @param {number} v @param {number} [casas] */
const curto = (v, casas = 4) => Number(v.toFixed(casas));

/** @param {Historia} historia @param {import('../motor/base.js').Dicionario} dic */
export function historiaDoSite({ semanas, casos }, dic) {
  const areas = Object.keys(AREAS), nomes = Object.keys(METRICAS_NOMES);
  /** @param {Laudo} l */
  const laudo = (l) => ({
    m: l.metrica, s: l.leitura.semana, dia: data(l.leitura.semana * 7), firmeza: l.parecer.firmeza, causa: l.parecer.causa,
    nivel: l.nivel, v: curto(l.leitura.valor), e: curto(l.leitura.esperado),
    titulo: nosTres((i) => titulo(l, dic, i)), provas: l.provas.map((p) => [p.id, p.resultado]),
    evidencias: nosTres((i) => evidencias(l, dic, i).map((e) => e.texto)),
    fazer: nosTres((i) => fazer(l, dic, i)), acao: l.acao.acao, area: l.acao.area, prazo: l.acao.prazoDias,
    expostos: l.acao.numeros.expostos, valor: l.acao.numeros.valorExposto,
  });
  return {
    areas: Object.fromEntries(areas.map((a) => [a, AREAS[a]])), metricas: Object.fromEntries(nomes.map((m) => [m, METRICAS_NOMES[m]])),
    semanas: semanas.map((x) => ({ s: x.semana, dia: data(x.semana * 7), m: x.metricas.map((k) => ({ v: curto(k.leitura.valor), e: curto(k.leitura.esperado), i: curto(k.leitura.inferior), u: curto(k.leitura.superior), z: curto(k.leitura.desvios, 2), fora: k.leitura.fora, caso: k.nivel ? k.caso : null })) })),
    casos: casos.map((c) => ({ id: c.id, m: c.metrica, abriu: c.abriu, fechou: c.fechou, estado: c.estado, principal: c.laudos.indexOf(laudoPrincipal(c)), laudos: c.laudos.map(laudo) })),
  };
}

/** Os números que abrem a página, contados na história. @param {Historia} historia */
export function contas({ semanas, casos }) {
  const laudos = casos.flatMap((c) => c.laudos), principais = casos.map(laudoPrincipal);
  const comParecer = laudos.filter((l) => l.parecer.firmeza !== 'inconclusiva');
  const mesmoLugar = /** @param {Laudo} l */ (l) => l.provas.find((p) => p.id === 'tamanho')?.resultado === 'passou';
  return {
    semanas: semanas.length, leituras: semanas.reduce((s, x) => s + x.metricas.length, 0), casos: casos.length, laudos: laudos.length,
    comParecer: comParecer.length, inconclusivos: laudos.length - comParecer.length,
    semCorrecao: principais.filter((l) => SEM_CORRECAO.includes(l.acao.acao)).length,
    registro: principais.filter((l) => l.parecer.causa === 'registro').length,
    calendario: principais.filter((l) => l.parecer.causa === 'calendario').length,
    ganho: principais.filter((l) => l.acao.acao === 'entender_o_ganho').length,
    pressaAcerta: comParecer.filter((l) => mesmoLugar(l) && l.obvia.como === l.parecer.causa).length,
  };
}

/**
 * Os números que viram volume na cena 3D.
 * @param {import('../motor/base.js').Base} base @param {import('../motor/base.js').Dicionario} dic @param {Historia} historia
 */
export function dadosDaCena(base, dic, { semanas, casos }) {
  const ufs = dic.uf.length, S = semanas.length, de = semanas[0].semana;
  const doCaso = casos.flatMap((c) => c.laudos).find((l) => l.metrica === LAUDO_DE_ABERTURA.metrica && l.leitura.semana === LAUDO_DE_ABERTURA.semana);
  if (!doCaso) throw new Error('o laudo de abertura não existe mais na história');
  // cada semana é lida como se sabia nela, igual ao fluxo
  const total = new Array(S * ufs).fill(0), atrasadas = new Array(S * ufs).fill(0);
  semanas.forEach(({ semana }, k) => {
    const b = ateODia(base, ultimoDia(semana), primeiroDia(Math.max(0, semana - HISTORICO)));
    for (const i of linhasPorSemana(b, METRICAS.atraso).get(semana) ?? []) {
      total[k * ufs + b.uf[i]]++;
      atrasadas[k * ufs + b.uf[i]] += METRICAS.atraso.parcela(b, i);
    }
  });
  const volume = Array.from({ length: ufs }, (_, u) => semanas.reduce((s, _x, k) => s + total[k * ufs + u], 0));
  const ordem = volume.map((v, u) => ({ v, u })).sort((a, b) => b.v - a.v).map((x) => x.u);
  const hoje = LAUDO_DE_ABERTURA.semana - de;
  const taxa = ordem.map((u) => semanas.map((_, k) => (total[k * ufs + u] >= VOLUME ? curto(atrasadas[k * ufs + u] / total[k * ufs + u], 3) : null)));
  const naSemana = ordem.map((u) => atrasadas[hoje * ufs + u]);

  // cada entrega do grupo apontado, com os dias que levou e se passou do prazo que o cliente viu
  const b = ateODia(base, ultimoDia(LAUDO_DE_ABERTURA.semana), primeiroDia(LAUDO_DE_ABERTURA.semana - HISTORICO));
  const dentro = filtrar(b, doCaso.onde.filtros);
  const entregas = (linhasPorSemana(b, METRICAS.atraso).get(LAUDO_DE_ABERTURA.semana) ?? []).filter(dentro)
    .map((i) => [b.diaEntrega[i] - b.diaCompra[i], METRICAS.atraso.parcela(b, i)]).sort((x, y) => x[0] - y[0]);

  // a parte de cada estado no atraso do país, semana a semana: somadas, dão o indicador
  const estratos = semanas.map((_, k) => {
    const n = ordem.reduce((s, u) => s + total[k * ufs + u], 0);
    return ordem.map((u) => curto(atrasadas[k * ufs + u] / n, 5));
  });
  const n = doCaso.acao.numeros;
  return {
    de, dias: semanas.map((x) => data(x.semana * 7)), uf: ordem.map((u) => dic.uf[u]), taxa, naSemana,
    apontados: doCaso.onde.filtros[0].valores.map((u) => ordem.indexOf(u)),
    cartas: NOMES.map((_, m) => semanas.map((x) => curto(x.metricas[m].leitura.desvios, 2))),
    fora: NOMES.map((_, m) => semanas.map((x) => (x.metricas[m].nivel ? 1 : 0))), metricas: NOMES,
    fatores: doCaso.como.fatores.map((f) => ({ nome: f.nome, parte: curto(f.fracao), antes: curto(f.antes, 1), agora: curto(f.agora, 1) })),
    provas: doCaso.provas.map((p) => [p.id, p.resultado]),
    entregas, prazo: { agora: n.prazoAgora, sugerido: n.prazoSugerido, atrasoAgora: curto(n.atrasoAgora), atrasoCom: curto(n.atrasoComSugerido) },
    estratos, regua: regua(casos),
  };
}

/** A régua com que o retorno foi medido: a de antes do problema, no primeiro laudo do caso. @param {Historia['casos']} casos */
function regua(casos) {
  const l = casos.find((c) => c.id === CASO_COM_RETORNO)?.laudos[0];
  if (!l) throw new Error(`o caso ${CASO_COM_RETORNO} não existe mais na história`);
  return { abriu: l.leitura.semana, superior: curto(l.leitura.superior), esperado: curto(l.leitura.esperado) };
}

/** Os fluxos como estão no repositório, só com o que o desenho usa. @param {URL} pasta */
export function fluxosDoSite(pasta) {
  return readdirSync(pasta).filter((f) => f.endsWith('.json')).sort().map((arquivo) => {
    const { name, nodes, connections } = JSON.parse(readFileSync(new URL(arquivo, pasta), 'utf8'));
    const nota = nodes.find((/** @type {any} */ n) => n.type.endsWith('stickyNote'));
    const nos = nodes.filter((/** @type {any} */ n) => n !== nota);
    /** @param {any} n */
    const dentro = (n) => {
      const p = n.parameters;
      if (p.jsCode) return { tipo: 'js', texto: ultimaFuncao(p.jsCode), linhas: p.jsCode.split('\n').length };
      if (p.query) return { tipo: 'sql', texto: p.query };
      if (n.type.endsWith('.if')) return { tipo: 'regra', texto: p.conditions.conditions[0].leftValue.replace(/^=\{\{ | \}\}$/g, '') };
      return null;
    };
    return {
      arquivo, nome: name.replace(/^Contraprova /, ''), nota: nota.parameters.content.split('\n').slice(1).join('\n'),
      nos: nos.map((/** @type {any} */ n) => ({ nome: n.name, tipo: n.type.split('.')[1], x: n.position[0], y: n.position[1], dentro: dentro(n) })),
      liga: Object.entries(connections).flatMap(([a, { main }]) => main.flatMap((/** @type {any[]} */ saida, /** @type {number} */ s) => saida.map((d) => [a, d.node, s]))),
    };
  });
}

/** O que o nó faz fica na função esteNo, a última do pacote. @param {string} js */
function ultimaFuncao(js) {
  const k = js.lastIndexOf('function esteNo()');
  if (k < 0) return js.trim();
  const corpo = js.slice(js.indexOf('{', k) + 1, js.lastIndexOf('}\nreturn esteNo()'));
  return corpo.split('\n').map((l) => l.replace(/^ {2}/, '')).join('\n').trim();
}

/** Resultado medido, guardado no repositório. @param {string} nome */
export function medido(nome) {
  const arquivo = new URL(`../avaliacao/resultados/${nome}.json`, import.meta.url);
  if (!existsSync(arquivo)) throw new Error(`falta avaliacao/resultados/${nome}.json`);
  return JSON.parse(readFileSync(arquivo, 'utf8'));
}

/** Quantos laudos chegam a cada área, sem contar os inconclusivos. @param {Historia} historia */
export function porArea({ casos }) {
  /** @type {Record<string, { nome: any, n: number }>} */
  const r = {};
  for (const l of casos.flatMap((c) => c.laudos)) (r[l.acao.area] ??= { nome: AREAS[l.acao.area], n: 0 }).n++;
  return r;
}

/** O laudo que conta a história da página. @param {Historia} historia @param {import('../motor/base.js').Dicionario} dic */
export function resumoDoCaso({ casos }, dic) {
  const l = casos.flatMap((c) => c.laudos).find((x) => x.metrica === LAUDO_DE_ABERTURA.metrica && x.leitura.semana === LAUDO_DE_ABERTURA.semana);
  if (!l) throw new Error('o laudo de abertura não existe mais na história');
  const prazo = evidencias(l, dic, 'pt').find((e) => e.texto.startsWith('Prazo prometido'));
  if (!prazo) throw new Error('o laudo de abertura não fala mais do prazo');
  return { caso: { valor: l.leitura.valor, esperado: l.leitura.esperado, explica: l.onde.explica, peso: l.onde.peso }, evidenciaDoPrazo: prazo.texto };
}

/** Do mais fraco ao mais forte, por tipo de problema. */
export const FORCAS = /** @type {Record<string, number[]>} */ ({
  transito: [4, 8, 12], promessa: [5, 9, 13], preparo: [4, 8, 12], pagamento: [0.2, 0.4, 0.7], carimbo: [0.2, 0.4, 0.7], produto: [0.3, 0.5, 0.8],
  nao_entregue: [0.1, 0.2, 0.4], queda: [0.5, 0.75, 1], preco: [0.6, 0.8, 1], sem_registro: [1, 2, 3], repetido: [0.25, 0.4, 0.6],
});

/**
 * O que o visitante pode plantar: a semana normal mais estável de cada indicador e os lugares com volume nela.
 * @param {import('../motor/base.js').Base} base @param {import('../motor/base.js').Dicionario} dic @param {(d: number) => string} data
 */
export function laboratorio(base, dic, data) {
  return Object.fromEntries(Object.entries(PROBLEMAS).map(([nome, ficha]) => {
    const m = METRICAS[ficha.metrica];
    const calmas = lerTodas(m, serieSemanal(base, m, 84), 26, 84).filter((l) => l.semana >= 45 && !l.fora && Math.abs(l.desvios) < 1);
    const largura = /** @param {import('../motor/carta.js').Leitura} l */ (l) => (l.superior - l.inferior) / (m.tipo === 'soma' ? l.esperado : 1);
    const leitura = calmas.sort((a, b) => largura(a) - largura(b))[0];
    const linhas = linhasPorSemana(base, m).get(leitura.semana) ?? [];
    /** @type {{ filtros: import('../motor/onde.js').Filtro[], nome: any }[]} */
    const lugares = [];
    if (ficha.metrica === 'aprovacao') {
      const valores = [dic.pagamento.indexOf('credit_card')];
      lugares.push({ filtros: [{ dimensao: 'pagamento', valores }], nome: nosTres((i) => lugar([{ dimensao: 'pagamento', valores }], dic, i)) });
    } else if (ficha.dimensoes.length) {
      const dimensao = ficha.dimensoes[0], conta = new Map();
      for (const i of linhas) conta.set(CHAVE[dimensao](base, i), (conta.get(CHAVE[dimensao](base, i)) ?? 0) + 1);
      [...conta].filter(([, n]) => n / linhas.length >= 0.04).sort((a, b) => b[1] - a[1]).slice(0, 8).forEach(([valor]) => {
        const filtros = [{ dimensao, valores: [valor] }];
        lugares.push({ filtros, nome: nosTres((i) => lugar(filtros, dic, i)) });
      });
      lugares.push({ filtros: [], nome: null });
    }
    return [nome, { metrica: ficha.metrica, dia: data(leitura.semana * 7), leitura, forcas: FORCAS[nome], lugares }];
  }));
}
