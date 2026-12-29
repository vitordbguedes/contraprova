// @ts-check
import { data } from './base.js';
import { eventosEntre } from './calendario.js';
import { JANELA, LARGURA, lerTodas, reler } from './carta.js';
import { linhasPorSemana, serieSemanal } from './catalogo.js';
import { vigiar, voltou } from './contraprovas.js';
import { mediana } from './estatistica.js';
import { FORCA_MINIMA, acharOnde, celulasDe, chaveDe, filtrar, medirRecorte } from './onde.js';

/**
 * O mesmo motor sobre a planilha de qualquer pessoa. A carta, a busca do lugar e as contraprovas
 * são as dos fluxos. O que muda é a montagem: aqui o indicador é uma conta entre colunas, e
 * o "por quê" só pode falar das colunas que a pessoa trouxe.
 *
 * @typedef {{
 *   tipo: 'contagem'|'soma'|'razao'|'media', data: number, valor: number, divisor: number,
 *   dims: number[], etapas: number[], melhor: 'sobe'|'desce', brasil: boolean
 * }} Escolha
 * @typedef {'semData'|'poucoPeriodo'|'poucoVolume'|'negativo'|'vazio'} Motivo
 * @typedef {{
 *   base: import('./base.js').Base, metrica: import('./catalogo.js').Metrica, escolha: Escolha, passo: 'semana'|'mes',
 *   origem: number, periodos: number, leituras: ReturnType<typeof lerTodas>, unidade: number, percentual: boolean,
 *   somada: boolean, diaria: boolean, diasNormais: number, nomes: Record<string, string>, valores: Record<string, string[]>,
 *   avisos: { id: 'incompleto'|'semData'|'cortado', n: number }[]
 * }} Pronto
 */

export class Recusa extends Error {
  /** @param {Motivo} motivo @param {Record<string, number>} [numeros] */
  constructor(motivo, numeros = {}) { super(motivo); this.motivo = motivo; this.numeros = numeros; }
}

/** Mês corrido desde janeiro de 2017. @param {number} dia */
const mesDe = (dia) => { const d = data(dia); return (Number(d.slice(0, 4)) - 2017) * 12 + Number(d.slice(5, 7)) - 1; };
const moda = /** @param {number[]} v */ (v) => { const m = new Map(); for (const x of v) m.set(x, (m.get(x) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? 0; };

/**
 * @param {import('./planilha.js').Tabela} tabela
 * @param {Escolha} escolha
 * @returns {Pronto}
 */
export function preparar(tabela, escolha) {
  const { colunas } = tabela, dias = colunas[escolha.data]?.valores;
  if (!dias || colunas[escolha.data].tipo !== 'data') throw new Recusa('semData');
  const usa = [...(escolha.tipo === 'contagem' ? [] : [escolha.valor]), ...(escolha.tipo === 'razao' ? [escolha.divisor] : [])];
  if (usa.some((k) => colunas[k]?.negativo)) throw new Recusa('negativo');
  const linhas = [];
  for (let i = 0; i < tabela.linhas; i++) if (dias[i] !== null && (escolha.tipo !== 'media' || colunas[escolha.valor].valores[i] !== null)) linhas.push(i);
  if (!linhas.length) throw new Recusa('vazio');

  /** @type {Pronto['avisos']} */
  const avisos = [];
  const semData = dias.filter((/** @type {any} */ d) => d === null).length;
  if (semData) avisos.push({ id: 'semData', n: semData });

  // semana ou mês? Planilha com uma data por mês só pode ser lida por mês
  const distintos = [...new Set(linhas.map((i) => dias[i]))].sort((a, b) => a - b);
  const passo = distintos.length > 1 && mediana(distintos.slice(1).map((d, k) => d - distintos[k])) >= 25 ? 'mes' : 'semana';
  const periodoDe = passo === 'mes' ? mesDe : /** @param {number} d */ (d) => Math.floor(d / 7);
  const origem = periodoDe(distintos[0]);
  let ultimo = periodoDe(distintos[distintos.length - 1]) - origem, primeiro = 0;

  const diasDo = /** @type {Map<number, number[]>} */ (new Map());
  for (const d of distintos) { const p = periodoDe(d) - origem; diasDo.set(p, [...(diasDo.get(p) ?? []), d]); }
  const diasNormais = passo === 'mes' ? 1 : moda([...diasDo.values()].map((x) => x.length)), diaria = diasNormais >= 3;
  if (diaria) {
    // semana pela metade não é queda: sai a última que não fechou e a primeira que não começou
    const dow = /** @param {number} d */ (d) => ((d % 7) + 7) % 7, fim = moda([...diasDo.values()].map((x) => dow(x[x.length - 1]))), comeco = moda([...diasDo.values()].map((x) => dow(x[0])));
    if (dow(distintos[distintos.length - 1]) < fim) { ultimo--; avisos.push({ id: 'incompleto', n: 1 }); }
    if (dow(distintos[0]) > comeco) primeiro = 1;
  }
  const periodos = ultimo - primeiro + 1;
  if (periodos < JANELA + 1) throw new Recusa('poucoPeriodo', { tem: Math.max(0, periodos), precisa: JANELA + 1, mes: passo === 'mes' ? 1 : 0 });

  const ficam = linhas.filter((i) => { const p = periodoDe(dias[i]) - origem; return p >= primeiro && p <= ultimo; }), n = ficam.length;
  /** @type {import('./base.js').Base} */
  const base = { n, dimensoes: escolha.dims.map((k) => `d${k}`) };
  base.real = Int32Array.from(ficam, (i) => dias[i]);
  // o motor conta semanas de 7 dias a partir de zero: um mês entra como se fosse uma
  base.dia = Int32Array.from(ficam, (i) => (periodoDe(dias[i]) - origem - primeiro) * 7 + (passo === 'mes' ? 0 : ((dias[i] % 7) + 7) % 7));
  /** @type {Record<string, string>} */
  const nomes = {};
  /** @type {Record<string, string[]>} */
  const valores = {};
  for (const k of escolha.dims) {
    const lista = /** @type {string[]} */ ([]), indice = new Map();
    base[`d${k}`] = Int32Array.from(ficam, (i) => {
      const x = String(colunas[k].valores[i] ?? '');
      if (!indice.has(x)) { indice.set(x, lista.length); lista.push(x); }
      return indice.get(x);
    });
    nomes[`d${k}`] = colunas[k].nome; valores[`d${k}`] = lista;
  }
  const coluna = /** @param {number} k */ (k) => Float64Array.from(ficam, (i) => colunas[k].valores[i] ?? 0);
  base.a = escolha.tipo === 'contagem' ? new Float64Array(n).fill(1) : coluna(escolha.valor);
  base.b = escolha.tipo === 'razao' ? coluna(escolha.divisor) : new Float64Array(n).fill(1);
  escolha.etapas.forEach((k, j) => { base[`e${j}`] = coluna(k); });
  base.repetida = marcarRepetidas(tabela, ficam);

  let totalA = 0, totalB = 0, parte = true;
  for (let i = 0; i < n; i++) { totalA += base.a[i]; totalB += base.b[i]; if (base.a[i] > base.b[i]) parte = false; }
  if (!totalA || !totalB) throw new Recusa('vazio');
  const porPeriodo = totalA / periodos;
  // muitas linhas por período é registro por registro; poucas é planilha já somada
  const somada = escolha.tipo === 'razao' || (escolha.tipo === 'soma' && n / periodos < 200);
  const inteiros = escolha.tipo === 'contagem' || (escolha.valor >= 0 && colunas[escolha.valor].inteiro);
  const unidade = escolha.tipo === 'soma' && somada && !(inteiros && porPeriodo >= 30) ? porPeriodo / 10000 : 1;
  const taxa = escolha.tipo === 'razao' && parte, media = totalA / totalB;

  /** @type {any} */
  let metrica;
  if (escolha.tipo === 'contagem') metrica = { nome: 'pedidos', tipo: 'soma', piso: 0.1, parcela: () => 1 };
  else if (escolha.tipo === 'soma') {
    metrica = somada
      ? { nome: 'pedidos', tipo: 'soma', piso: 0.1, parcela: (/** @type {any} */ b, /** @type {number} */ i) => b.a[i] / unidade, peso: (/** @type {any} */ b, /** @type {number} */ i) => b.a[i] / unidade, quadrado: (/** @type {any} */ b, /** @type {number} */ i) => b.a[i] / unidade }
      : { nome: 'receita', tipo: 'soma', piso: 0.1, parcela: (/** @type {any} */ b, /** @type {number} */ i) => b.a[i] };
  } else {
    metrica = { nome: 'livre', tipo: taxa ? 'taxa' : 'media', piso: 0.1 * media, parcela: (/** @type {any} */ b, /** @type {number} */ i) => b.a[i], peso: (/** @type {any} */ b, /** @type {number} */ i) => b.b[i] };
    // custo por pedido ou retorno: sem as linhas originais, supõe espalhamento do tamanho da média
    if (escolha.tipo === 'razao' && !taxa) metrica.proporcional = true;
    if (metrica.proporcional) metrica.quadrado = (/** @type {any} */ b, /** @type {number} */ i) => 2 * media * media * b.b[i];
  }
  metrica = { ...metrica, frente: 'vendas', dia: 'dia', melhor: escolha.melhor, recortes: escolha.dims.length > 0 };

  const leituras = lerTodas(metrica, serieSemanal(base, metrica, periodos - 1), JANELA, periodos - 1);
  if (!leituras.length) throw new Recusa('poucoVolume');
  return { base, metrica, escolha, passo, origem: origem + primeiro, periodos, leituras, unidade, percentual: taxa, somada, diaria, diasNormais, nomes, valores, avisos };
}

/** A série de um grupo, na régua dele. @param {Pronto} p @param {import('./onde.js').Filtro[]} filtros */
export function leiturasDo({ base, metrica, periodos }, filtros) {
  return lerTodas(metrica, serieSemanal(base, metrica, periodos - 1, filtrar(base, filtros)), JANELA, periodos - 1);
}

/** Linhas iguais em todas as colunas, depois da primeira. @param {import('./planilha.js').Tabela} tabela @param {number[]} linhas */
function marcarRepetidas({ colunas }, linhas) {
  const vistas = new Set();
  return Uint8Array.from(linhas, (i) => { const k = colunas.map((c) => c.valores[i]).join('\u0001'); if (vistas.has(k)) return 1; vistas.add(k); return 0; });
}

/** Primeiro dia de um período, em ISO. @param {Pronto} p @param {number} s */
export function inicioDo({ passo, origem }, s) {
  const k = origem + s;
  return passo === 'mes' ? `${2017 + Math.floor(k / 12)}-${String((((k % 12) + 12) % 12) + 1).padStart(2, '0')}-01` : data(k * 7);
}

/** O dado do período está inteiro? @param {Pronto} p @param {import('./catalogo.js').Metrica} metrica @param {import('./carta.js').Leitura} leitura @param {(i: number) => boolean} dentro */
function provarDado({ base, diaria, diasNormais, escolha }, metrica, leitura, dentro) {
  const por = linhasPorSemana(base, metrica), agora = por.get(leitura.semana) ?? [];
  const repetidas = agora.filter((i) => base.repetida[i]).length;
  const antes = leitura.referencia.map((s) => { const l = por.get(s) ?? []; return l.filter((i) => base.repetida[i]).length / Math.max(1, l.length); });
  const estranho = repetidas / Math.max(1, agora.length) > Math.max(0.01, 3 * mediana(antes));
  const semRepetidas = estranho ? reler(metrica, serieSemanal(base, metrica, leitura.semana, (i) => dentro(i) && !base.repetida[i]), leitura) : null;
  const dias = new Set(agora.map((i) => base.dia[i])).size, faltam = diaria ? Math.max(0, diasNormais - dias) : 0;
  let semFalta = null;
  if (faltam && metrica.tipo === 'soma') {
    // o que o período teria se os dias que faltam fossem iguais aos que vieram
    const serie = serieSemanal(base, metrica, leitura.semana, dentro), x = serie[leitura.semana], f = diasNormais / dias;
    serie[leitura.semana] = { ...x, numerador: x.numerador * f, quadrados: x.quadrados * f, denominador: x.denominador * f };
    semFalta = reler(metrica, serie, leitura);
  }
  return { repetidas: estranho ? repetidas : 0, faltam, explica: voltou(semRepetidas, leitura) || (leitura.sentido === 'abaixo' && voltou(semFalta, leitura)), contagem: escolha.tipo === 'contagem' };
}

/** @param {Pronto} p @param {import('./catalogo.js').Metrica} metrica @param {import('./carta.js').Leitura} leitura @param {(i: number) => boolean} dentro */
function provarCalendario({ base, passo, origem, escolha, diaria }, metrica, leitura, dentro) {
  const nada = { cabe: false, eventos: /** @type {string[]} */ ([]), medido: true, explica: false };
  if (!escolha.brasil || passo === 'mes') return nada;
  const de = (origem + leitura.semana) * 7;
  const vale = eventosEntre(de, de + 6).filter((e) => (metrica.tipo !== 'soma' ? e.tipo === 'feriado' : leitura.sentido === 'acima' ? e.tipo === 'comercial' : e.tipo !== 'comercial'));
  if (!vale.length) return { ...nada, cabe: true };
  const eventos = [...new Set(vale.map((e) => e.id))], dias = new Set();
  for (const e of vale) for (let d = Math.max(de, e.dia - e.antes); d <= Math.min(de + 6, e.dia + e.depois); d++) dias.add(((d % 7) + 7) % 7);
  if (!diaria || dias.size > 4) return { cabe: true, eventos, medido: false, explica: false };
  const sem = reler(metrica, serieSemanal(base, metrica, leitura.semana, (i) => dentro(i) && !dias.has(base.dia[i] % 7)), leitura);
  return { cabe: true, eventos, medido: !!sem, explica: voltou(sem, leitura) };
}

/**
 * De qual pedaço da conta veio a mudança? Divide o indicador em fatores que se multiplicam
 * (sessões × pedidos por sessão × valor por pedido) e mede quanto cada um andou, em logaritmo,
 * para a soma das partes fechar em 100%.
 * @typedef {{ de: number | null, por: number | null, linhas?: boolean, inverso?: boolean, antes: number, agora: number, parte: number }} Fator
 * de: coluna medida. por: coluna que divide. null em "por" é o volume puro.
 * @param {Pronto} p @param {import('./carta.js').Leitura} leitura @param {(i: number) => boolean} dentro
 * @returns {Fator[]}
 */
function dividir({ base, metrica, escolha, somada }, leitura, dentro) {
  const por = linhasPorSemana(base, metrica);
  const somar = /** @param {string | null} col @param {number[]} semanas */ (col, semanas) => semanas.reduce((s, w) => s + (por.get(w) ?? []).reduce((x, i) => x + (dentro(i) ? (col ? base[col][i] : 1) : 0), 0), 0) / semanas.length;
  /** @type {{ col: string | null, id: number | null }[]} */
  let elos;
  if (escolha.tipo === 'razao') elos = [{ col: 'b', id: escolha.divisor }, { col: 'a', id: escolha.valor }];
  else if (escolha.tipo === 'soma' || escolha.tipo === 'contagem') {
    elos = [...(escolha.etapas.length || somada || escolha.tipo === 'contagem' ? [] : [{ col: null, id: null }]), ...escolha.etapas.map((k, j) => ({ col: `e${j}`, id: k })), { col: 'a', id: escolha.valor }];
  } else return [];
  if (elos.length < 2) return [];
  const x = elos.map(({ col, id }) => ({ id, antes: somar(col, leitura.referencia), agora: somar(col, [leitura.semana]) }));
  if (x.some((e) => e.antes <= 0 || e.agora <= 0)) return [];
  if (escolha.tipo === 'razao') {
    const todo = Math.log(x[1].agora / x[1].antes) - Math.log(x[0].agora / x[0].antes);
    return todo ? [{ de: x[1].id, por: null, antes: x[1].antes, agora: x[1].agora, parte: Math.log(x[1].agora / x[1].antes) / todo }, { de: x[0].id, por: null, inverso: true, antes: x[0].antes, agora: x[0].agora, parte: -Math.log(x[0].agora / x[0].antes) / todo }] : [];
  }
  const fim = x[x.length - 1], todo = Math.log(fim.agora / fim.antes);
  return todo ? x.map((e, j) => {
    const a = j ? e.antes / x[j - 1].antes : e.antes, b = j ? e.agora / x[j - 1].agora : e.agora;
    return { de: e.id, por: j ? x[j - 1].id : null, linhas: e.id === null || (j > 0 && x[j - 1].id === null), antes: a, agora: b, parte: Math.log(b / a) / todo };
  }) : [];
}
/** Um fator responde sozinho quando leva pelo menos 60% da mudança. */
const DONO = 0.6;
const maiorFator = /** @param {Fator[]} f */ (f) => { const m = [...f].sort((a, b) => b.parte - a.parte)[0]; return m && m.parte >= DONO ? m : null; };

/** Refaz a busca em duas metades. @param {Pronto} p @param {import('./carta.js').Leitura} total @param {import('./onde.js').Onde} onde @param {Fator | null} dono */
function repetir(p, total, onde, dono) {
  const { base, metrica, somada, diaria } = p;
  if (somada && !diaria) return null;
  // registro por registro divide por sorteio; planilha somada divide por dia
  const lado = somada ? /** @param {number} i */ (i) => (base.dia[i] % 7) & 1 : /** @param {number} i */ (i) => (Math.imul(i + 1, 2654435761) >>> 16) & 1;
  const serie = [0, 1].map((m) => serieSemanal(base, metrica, total.semana, (i) => lado(i) === m));
  let vezes = 0;
  for (const m of [0, 1]) {
    const aqui = /** @param {number} i */ (i) => lado(i) === m, la = /** @param {number} i */ (i) => lado(i) !== m;
    const fatia = metrica.tipo === 'soma' ? total.referencia.reduce((s, w) => s + serie[m][w].numerador, 0) / total.referencia.reduce((s, w) => s + serie[0][w].numerador + serie[1][w].numerador, 0) : 1;
    const meia = { ...total, valor: metrica.tipo === 'soma' ? serie[m][total.semana].numerador : total.valor, esperado: total.esperado * fatia };
    const achado = acharOnde(base, metrica, meia, { so: aqui, minimo: FORCA_MINIMA / 2 });
    const f = filtrar(base, onde.filtros.filter((x) => x.valores.length));
    const mesmoFator = !dono || maiorFator(dividir(p, total, (i) => aqui(i) && f(i)))?.de === dono.de;
    if (onde.escopo !== 'localizada') { if (achado.escopo === onde.escopo && mesmoFator) vezes++; continue; }
    const filtros = achado.escopo === 'localizada' ? achado.filtros.slice(0, 1) : [];
    const r = filtros.length ? medirRecorte(base, metrica, total, filtros, la) : null;
    if (r && (!total.fora || r.explica >= 0.5) && r.passo * (total.sentido === 'acima' ? 1 : -1) > 0 && r.contagio <= 0.5 && mesmoFator) vezes++;
  }
  return vezes;
}

/** @type {WeakMap<Pronto, { base: any, x: string, y: string, n: number }[]>} */
const PARES = new WeakMap();
/** Cada par de colunas vira uma coluna só, para enxergar "busca paga no celular". @param {Pronto} p */
function paresDe(p) {
  const ja = PARES.get(p);
  if (ja) return ja;
  const { base, valores } = p, d = /** @type {string[]} */ (base.dimensoes), pares = [];
  for (let i = 0; i < d.length; i++) for (let j = i + 1; j < d.length; j++) {
    const n = valores[d[j]].length;
    if (valores[d[i]].length * n > 400) continue;
    pares.push({ base: { ...base, dimensoes: ['par'], par: Int32Array.from(base[d[i]], (/** @type {number} */ v, /** @type {number} */ k) => v * n + base[d[j]][k]) }, x: d[i], y: d[j], n });
  }
  PARES.set(p, pares);
  return pares;
}
/** Procura o problema que mora no cruzamento de duas colunas e que nenhuma das duas mostra sozinha. @param {Pronto} p @param {import('./carta.js').Leitura} total */
function vigiarPares(p, total) {
  const pares = paresDe(p);
  let melhor = null;
  for (const { base, x, y, n } of pares) {
    const v = vigiar(base, p.metrica, total);
    if (v?.onde.escopo !== 'localizada') continue;
    const forca = v.onde.varreduras[0].forca - Math.log(pares.length), c = v.onde.filtros[0].valores;
    const vx = [...new Set(c.map((k) => Math.floor(k / n)))], vy = [...new Set(c.map((k) => k % n))];
    if (vx.length * vy.length !== c.length || (melhor && melhor.forca >= forca)) continue;
    const filtros = [{ dimensao: x, valores: vx }, { dimensao: y, valores: vy }].sort((a, b) => a.valores.length - b.valores.length);
    melhor = { forca, base, bruto: v.onde, achado: { ...v, onde: /** @type {import('./onde.js').Onde} */ (/** @type {any} */ ({ ...v.onde, filtros })) } };
  }
  return melhor;
}

/**
 * Investiga um período. Devolve null no achado quando não há o que explicar.
 * @param {Pronto} p @param {number} semana
 */
export function investigar(p, semana) {
  const { base, metrica } = p, total = p.leituras.find((l) => l.semana === semana);
  if (!total) throw new Recusa('poucoVolume');
  let achado = vigiar(base, metrica, total);
  const par = !achado || achado.onde.escopo === 'geral' ? vigiarPares(p, total) : null;
  if (par) achado = par.achado;
  if (!achado) return { total, achado: null };
  const { onde, leitura, nivel } = achado, localizada = onde.escopo === 'localizada';
  const grupo = filtrar(base, onde.filtros.filter((f) => f.valores.length)), alvo = nivel === 'recorte' ? grupo : () => true;
  const dado = provarDado(p, metrica, leitura, alvo), calendario = provarCalendario(p, metrica, leitura, alvo);
  const fatores = dividir(p, leitura, localizada ? grupo : () => true), dono = maiorFator(fatores);
  const sem = localizada ? reler(metrica, serieSemanal(base, metrica, semana, (i) => !grupo(i)), leitura) : null;
  const soEle = localizada && (nivel === 'recorte' ? !sem?.fora : voltou(sem, leitura));
  const repete = repetir(par ? { ...p, base: par.base } : p, { ...total, sentido: leitura.sentido }, par ? par.bruto : onde, dono);
  const obvia = base.dimensoes.length ? leituraApressada(p, { ...total, sentido: leitura.sentido }, onde) : null;
  const mesmoLugar = !!obvia && localizada && onde.filtros[0].valores.length === 1 && onde.filtros[0].valores[0] === obvia.valor;

  /** @type {{ id: import('./contraprovas.js').IdProva, resultado: import('./contraprovas.js').Resultado }[]} */
  const provas = [
    { id: 'dado', resultado: dado.explica ? 'derrubou' : dado.repetidas || dado.faltam ? 'ressalva' : 'passou' },
    { id: 'acaso', resultado: 'passou' },
    { id: 'calendario', resultado: !calendario.cabe ? 'fora' : calendario.explica ? 'derrubou' : calendario.medido ? 'passou' : 'ressalva' },
    { id: 'tamanho', resultado: !obvia ? 'fora' : mesmoLugar ? 'passou' : 'derrubou' },
    { id: 'sem_ele', resultado: !localizada ? 'fora' : soEle ? 'passou' : 'ressalva' },
    { id: 'resto', resultado: !base.dimensoes.length ? 'fora' : localizada ? 'passou' : 'derrubou' },
    { id: 'regua', resultado: onde.escopo === 'mistura' ? 'derrubou' : 'passou' },
    { id: 'repete', resultado: repete === null ? 'fora' : repete === 2 ? 'passou' : 'ressalva' },
  ];
  const causa = dado.explica ? 'registro' : calendario.explica ? 'calendario' : onde.escopo === 'mistura' ? 'mistura' : localizada ? 'lugar' : dono ? 'fator' : 'nada';
  const firmeza = dado.explica || calendario.explica ? 'firme'
    : repete === 0 || causa === 'nada' ? 'inconclusiva'
      : repete !== 2 || (localizada && !soEle) || dado.faltam || dado.repetidas || (calendario.cabe && !calendario.medido) ? 'ressalva' : 'firme';
  return { total, achado: { nivel, leitura, onde, dado, calendario, fatores, dono, sem, repete, obvia, provas, causa, firmeza } };
}

/** O maior pedaço da mudança, que é onde quem tem pressa para. @param {Pronto} p @param {import('./carta.js').Leitura} leitura @param {import('./onde.js').Onde} onde */
function leituraApressada({ base, metrica }, leitura, onde) {
  const dimensao = onde.filtros[0]?.dimensao ?? base.dimensoes[0], por = linhasPorSemana(base, metrica), chave = chaveDe(base, dimensao);
  const r = celulasDe(base, metrica, (i) => chave(base, i), por.get(leitura.semana) ?? [], leitura.referencia.map((s) => por.get(s) ?? []), leitura.esperado);
  const sinal = leitura.sentido === 'acima' ? 1 : -1, topo = [...(r?.celulas ?? [])].sort((a, b) => sinal * (b.observado - b.esperado - (a.observado - a.esperado)))[0];
  return topo ? { dimensao, valor: topo.valor } : null;
}
export { LARGURA };
