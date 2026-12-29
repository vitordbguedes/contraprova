// @ts-check
/**
 * Lê a planilha de qualquer pessoa: separador, vírgula decimal, formato de data e tipo de cada
 * coluna são descobertos pelos valores, sem perguntar.
 *
 * @typedef {'data'|'numero'|'texto'} TipoDeColuna
 * @typedef {{ nome: string, tipo: TipoDeColuna, valores: any[], distintos: number, vazios: number, inteiro: boolean, negativo: boolean }} Coluna
 * data: dias desde 02/01/2017. numero: number ou null. texto: string, vazio vira ''.
 * @typedef {{ colunas: Coluna[], linhas: number, ordemDaData: 'dma'|'mda'|'amd'|null, dataDuvidosa: boolean }} Tabela
 */

export const MAX_LINHAS = 300000;
const ORIGEM = Date.UTC(2017, 0, 2);

/** Quebra o texto em células, com aspas e quebra de linha dentro delas. @param {string} texto @returns {string[][]} */
export function separar(texto) {
  const t = texto.replace(/^\uFEFF/, '').replace(/^sep=(.)\r?\n/i, '');
  // a primeira linha pode ser só o título do relatório: vale o separador que mais linhas usam
  const amostra = foraDasAspas(t.slice(0, 20000)).split(/\r?\n/).filter((l) => l.trim()).slice(0, 30);
  const sep = ['\t', ';', '|', ','].map((s) => { const n = amostra.map((l) => l.split(s).length - 1); return { s, linhas: n.filter(Boolean).length, n: Math.max(0, ...n) }; }).sort((a, b) => b.linhas - a.linhas || b.n - a.n)[0].s;
  const linhas = [];
  /** @type {string[]} */
  let linha = [];
  let celula = '', aspas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) {
      if (c !== '"') celula += c;
      else if (t[i + 1] === '"') { celula += '"'; i++; } else aspas = false;
    } else if (c === '"' && !celula.trim()) { aspas = true; celula = ''; }
    else if (c === sep) { linha.push(celula); celula = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      linha.push(celula); celula = '';
      if (linha.some((x) => x.trim())) linhas.push(linha);
      linha = [];
    } else celula += c;
  }
  linha.push(celula);
  if (linha.some((x) => x.trim())) linhas.push(linha);
  return linhas;
}
const foraDasAspas = /** @param {string} t */ (t) => t.replace(/"[^"]*"/g, '');

/** O decimal é vírgula ou ponto? Olha a coluna inteira, porque "1.234" sozinho não responde. @param {string[]} v */
function decimalDe(v) {
  let virgula = 0, ponto = 0;
  for (const x of v) {
    const c = x.lastIndexOf(','), p = x.lastIndexOf('.');
    if (c >= 0 && p >= 0) { if (c > p) virgula += 5; else ponto += 5; }
    else if (c >= 0) { if (/,\d{3}$/.test(x) && !/^0,/.test(x.replace(/[^\d,]/g, ''))) ponto += 0.1; else virgula++; if ((x.match(/,/g) ?? []).length > 1) ponto += 5; }
    else if (p >= 0) { if (/\.\d{3}$/.test(x) && !/^0\./.test(x.replace(/[^\d.]/g, ''))) virgula += 0.1; else ponto++; if ((x.match(/\./g) ?? []).length > 1) virgula += 5; }
  }
  return virgula > ponto ? ',' : '.';
}
/** @param {string} x @param {string} decimal */
function numeroDe(x, decimal) {
  let s = x.replace(/[\s\u00A0\u202F]|R\$|US\$|[$€£]/g, '');
  const pct = s.endsWith('%'), menos = /^\(.*\)$/.test(s);
  if (pct) s = s.slice(0, -1);
  if (menos) s = `-${s.slice(1, -1)}`;
  s = decimal === ',' ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return null;
  return Number(s) / (pct ? 100 : 1);
}

const MESES = /** @type {Record<string, number>} */ ({ jan: 1, fev: 2, feb: 2, mar: 3, abr: 4, apr: 4, mai: 5, may: 5, jun: 6, jul: 7, ago: 8, aug: 8, set: 9, sep: 9, out: 10, oct: 10, nov: 11, dez: 12, dec: 12, dic: 12, ene: 1 });
/** Pedaços de uma data escrita: [a, b, c] numéricos, ou null. @param {string} x @returns {{ p: number[], fixa: 'amd'|'dma'|null } | null} */
function pedacos(x) {
  const s = x.trim();
  let m = /^(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?(?:[T\s].*)?$/.exec(s) ?? /^(20\d{2}|19\d{2})(\d{2})(\d{2})$/.exec(s);
  if (m) return { p: [Number(m[1]), Number(m[2]), Number(m[3] ?? 1)], fixa: 'amd' };
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?:[T\s,].*)?$/.exec(s);
  if (m) return { p: [Number(m[1]), Number(m[2]), Number(m[3].length === 2 ? `20${m[3]}` : m[3])], fixa: null };
  m = /^(\d{1,2})[/-](\d{4})$/.exec(s);
  if (m) return { p: [1, Number(m[1]), Number(m[2])], fixa: 'dma' };
  const palavras = s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  m = /^(?:(\d{1,2})[\s/-]+(?:de\s+)?)?([a-z]{3,})\.?(?:\s+de)?[\s/,-]+(\d{4}|\d{2})(?:\s.*)?$/.exec(palavras);
  if (m && MESES[m[2].slice(0, 3)]) return { p: [Number(m[1] ?? 1), MESES[m[2].slice(0, 3)], Number(m[3].length === 2 ? `20${m[3]}` : m[3])], fixa: 'dma' };
  m = /^([a-z]{3,})\.?\s+(\d{1,2}),?\s+(\d{4})(?:\s.*)?$/.exec(palavras);
  if (m && MESES[m[1].slice(0, 3)]) return { p: [Number(m[2]), MESES[m[1].slice(0, 3)], Number(m[3])], fixa: 'dma' };
  return null;
}
/** @param {number} a @param {number} m @param {number} d */
function diaDaData(a, m, d) {
  const u = Date.UTC(a, m - 1, d), x = new Date(u);
  return a >= 1990 && a <= 2100 && x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? Math.round((u - ORIGEM) / 864e5) : null;
}

/** @param {any[]} v células de texto ou número @param {string} nome */
function lerDatas(v, nome) {
  // planilha do Excel guarda a data como número de dias desde 1899
  const pareceData = /(^|[^a-z])(data|date|fecha|dia|day|semana|week|mes|month|m[eê]s|per[ií]odo)/i.test(nome);
  const cheios = v.filter((x) => x !== '' && x !== null);
  if (!cheios.length) return null;
  if (pareceData && cheios.every((x) => /^\d{5}(\.\d+)?$/.test(String(x)) && Number(x) > 32000 && Number(x) < 62000))
    return { dias: v.map((x) => (x === '' || x === null ? null : Math.floor(Number(x)) - 42737)), ordem: /** @type {const} */ ('amd'), duvida: false };
  const p = v.map((x) => (x === '' || x === null ? null : pedacos(String(x))));
  if (p.filter(Boolean).length < cheios.length * 0.9) return null;
  const soltas = p.filter((x) => x && !x.fixa);
  const mes = soltas.some((x) => x && x.p[1] > 12), dia = soltas.some((x) => x && x.p[0] > 12);
  const ordem = !soltas.length ? 'amd' : mes && !dia ? 'mda' : 'dma';
  const dias = p.map((x) => {
    if (!x) return null;
    const [a, b, c] = x.p;
    return x.fixa === 'amd' ? diaDaData(a, b, c) : x.fixa === 'dma' || ordem === 'dma' ? diaDaData(c, b, a) : diaDaData(c, a, b);
  });
  return dias.filter((x) => x !== null).length >= cheios.length * 0.9 ? { dias, ordem: /** @type {'amd'|'dma'|'mda'} */ (ordem), duvida: soltas.length > 0 && !mes && !dia } : null;
}

/** Célula vazia nos jeitos em que ela aparece por aí. */
const VAZIA = /^(|-|n\/?a|null|nan|#n\/a|\(not set\))$/i;

/** Monta a tabela com o tipo de cada coluna. @param {any[][]} celulas primeira linha é o cabeçalho @returns {Tabela} */
export function tabelar(celulas) {
  // relatório exportado costuma ter título em cima: o cabeçalho é a primeira linha com a largura da maioria
  const larguras = celulas.slice(0, 200).map((l) => l.filter((x) => String(x ?? '').trim()).length);
  const tipica = [...larguras].sort((a, b) => a - b)[larguras.length >> 1] ?? 0;
  const topo = Math.max(0, larguras.findIndex((n) => n >= Math.max(2, tipica * 0.8)));
  const cabeca = celulas[topo] ?? [], corpo = celulas.slice(topo + 1, topo + 1 + MAX_LINHAS);
  /** @type {Tabela['ordemDaData']} */
  let ordemDaData = null;
  let dataDuvidosa = false;
  const usados = new Map();
  const colunas = cabeca.map((h, c) => {
    let nome = String(h ?? '').trim() || `Coluna ${c + 1}`;
    const n = (usados.get(nome) ?? 0) + 1; usados.set(nome, n); if (n > 1) nome = `${nome} (${n})`;
    const v = corpo.map((l) => { const x = l[c]; return typeof x === 'number' ? x : VAZIA.test(String(x ?? '').trim()) ? '' : String(x).trim(); });
    const cheios = v.filter((x) => x !== '');
    const base = { nome, distintos: new Set(cheios).size, vazios: v.length - cheios.length, inteiro: false, negativo: false };
    const datas = lerDatas(v, nome);
    if (datas) { ordemDaData ??= datas.ordem; dataDuvidosa ||= datas.duvida; return { ...base, tipo: /** @type {const} */ ('data'), valores: datas.dias }; }
    const decimal = decimalDe(cheios.filter((x) => typeof x === 'string').slice(0, 5000));
    const numeros = v.map((x) => (typeof x === 'number' ? x : x === '' ? null : numeroDe(x, decimal)));
    const bons = numeros.filter((x) => x !== null);
    // código com zero à esquerda, como CEP, é nome e não quantidade
    const codigo = cheios.length > 0 && cheios.some((x) => /^0\d+$/.test(String(x)));
    if (cheios.length && bons.length >= cheios.length * 0.95 && !codigo)
      return { ...base, tipo: /** @type {const} */ ('numero'), valores: numeros, inteiro: bons.every((x) => Number.isInteger(x)), negativo: bons.some((x) => x < 0) };
    return { ...base, tipo: /** @type {const} */ ('texto'), valores: v.map(String) };
  }).filter((c) => c.vazios < corpo.length);
  return { colunas, linhas: corpo.length, ordemDaData, dataDuvidosa };
}

/** @param {string} texto */
export const lerTexto = (texto) => tabelar(separar(texto));

/** O que a pessoa provavelmente quer olhar, para a tela já abrir preenchida. @param {Tabela} t */
export function sugerir({ colunas, linhas }) {
  const ache = /** @param {RegExp} r @param {(c: Coluna) => boolean} f */ (r, f) => colunas.findIndex((c) => f(c) && r.test(c.nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '')));
  const ehNumero = /** @param {Coluna} c */ (c) => c.tipo === 'numero' && !c.negativo && !IDENTIDADE.test(c.nome);
  const data = colunas.findIndex((c) => c.tipo === 'data');
  const dims = colunas.map((c, k) => ({ c, k })).filter(({ c }) => c.tipo === 'texto' && c.distintos >= 2 && c.distintos <= Math.min(300, linhas / 4)).sort((a, b) => a.c.distintos - b.c.distintos).slice(0, 6).map((x) => x.k).sort((a, b) => a - b);
  const valor = [/receita|revenue|faturamento|ingreso|venda|sales|gmv/i, /pedido|order|compra|conver|lead|transac/i, /valor|value|total|amount|quant|qtd/i, /./].map((r) => ache(r, ehNumero)).find((k) => k >= 0) ?? -1;
  return { data, valor, dims, etapas: etapasDe({ colunas, linhas }, valor) };
}
const IDENTIDADE = /(^|[^a-z])(id|cod|codigo|código|cep|zip|cpf|cnpj|ano|year)([^a-z]|$)|_id$/i;
const FUNIL = [/impress/i, /clique|click|clic/i, /visita|visit|sess|acesso|traffic|trafego/i, /carrinho|cart|carrito/i, /lead|cadastro|signup/i, /checkout/i, /pedido|order|compra|purchase|conver|transac/i];

/** Etapas de funil que vêm antes do valor escolhido, na ordem. @param {Pick<Tabela, 'colunas'|'linhas'>} t @param {number} valor */
export function etapasDe({ colunas }, valor) {
  if (valor < 0) return [];
  const ordem = /** @param {string} n */ (n) => FUNIL.findIndex((r) => r.test(n.normalize('NFD').replace(/[\u0300-\u036f]/g, '')));
  const minha = ordem(colunas[valor].nome), limite = minha < 0 ? 99 : minha;
  return colunas.map((c, k) => ({ k, o: ordem(c.nome), c })).filter(({ k, o, c }) => k !== valor && c.tipo === 'numero' && !c.negativo && o >= 0 && o < limite).sort((a, b) => a.o - b.o).slice(0, 4).map((x) => x.k);
}
