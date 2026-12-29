// @ts-check
/** Lê a primeira aba com dados de um .xlsx sem biblioteca: é um zip com XML dentro. */

/** @param {ArrayBuffer} arquivo @returns {Map<string, () => Promise<string>>} */
function abrirZip(arquivo) {
  const v = new DataView(arquivo), b = new Uint8Array(arquivo), texto = new TextDecoder();
  let fim = arquivo.byteLength - 22;
  while (fim >= 0 && v.getUint32(fim, true) !== 0x06054b50) fim--;
  if (fim < 0) throw new Error('não é um xlsx');
  const mapa = new Map();
  let p = v.getUint32(fim + 16, true);
  for (let k = v.getUint16(fim + 10, true); k > 0; k--) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const metodo = v.getUint16(p + 10, true), tam = v.getUint32(p + 20, true), n = v.getUint16(p + 28, true), extra = v.getUint16(p + 30, true), nota = v.getUint16(p + 32, true), em = v.getUint32(p + 42, true);
    const nome = texto.decode(b.subarray(p + 46, p + 46 + n));
    mapa.set(nome, async () => {
      const ini = em + 30 + v.getUint16(em + 26, true) + v.getUint16(em + 28, true), dados = b.slice(ini, ini + tam);
      return metodo === 0 ? texto.decode(dados) : new Response(new Blob([dados]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    });
    p += 46 + n + extra + nota;
  }
  return mapa;
}

/** @param {string} ref "AB12" vira 27 */
const colunaDe = (ref) => { let n = 0; for (const c of ref.replace(/\d+/g, '')) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
const xml = /** @param {string} t */ (t) => new DOMParser().parseFromString(t, 'application/xml');
const tags = /** @param {Document | Element} e @param {string} n */ (e, n) => [...e.getElementsByTagNameNS('*', n)];

/** @param {ArrayBuffer} arquivo @returns {Promise<any[][]>} */
export async function lerXlsx(arquivo) {
  const zip = abrirZip(arquivo), ler = async (/** @type {string} */ n) => { const f = zip.get(n); return f ? xml(await f()) : null; };
  const soltas = await ler('xl/sharedStrings.xml');
  const palavras = soltas ? tags(soltas, 'si').map((s) => tags(s, 't').filter((x) => x.parentElement?.localName !== 'rPh').map((x) => x.textContent ?? '').join('')) : [];
  // formato de data: os embutidos 14 a 22 e os personalizados que falam em ano, mês e dia
  const estilos = await ler('xl/styles.xml'), datas = new Set();
  if (estilos) {
    const proprios = new Set(tags(estilos, 'numFmt').filter((f) => /[dy]/i.test((f.getAttribute('formatCode') ?? '').replace(/"[^"]*"|\[[^\]]*\]|\\./g, ''))).map((f) => Number(f.getAttribute('numFmtId'))));
    const cx = tags(estilos, 'cellXfs')[0];
    if (cx) tags(cx, 'xf').forEach((x, k) => { const id = Number(x.getAttribute('numFmtId')); if ((id >= 14 && id <= 17) || id === 22 || proprios.has(id)) datas.add(k); });
  }
  const base1904 = tags((await ler('xl/workbook.xml')) ?? xml('<x/>'), 'workbookPr')[0]?.getAttribute('date1904') === '1';
  const abas = [...zip.keys()].filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort((a, b) => Number(a.match(/\d+/)?.[0]) - Number(b.match(/\d+/)?.[0]));
  for (const aba of abas) {
    const doc = await ler(aba);
    const linhas = tags(/** @type {Document} */ (doc), 'row').map((r) => {
      /** @type {any[]} */
      const l = [];
      tags(r, 'c').forEach((c, k) => {
        const ref = c.getAttribute('r'), tipo = c.getAttribute('t'), v = tags(c, 'v')[0]?.textContent ?? '';
        let x = /** @type {any} */ ('');
        if (tipo === 's') x = palavras[Number(v)] ?? '';
        else if (tipo === 'inlineStr') x = tags(c, 't').map((y) => y.textContent ?? '').join('');
        else if (tipo === 'str' || tipo === 'b' || tipo === 'e') x = tipo === 'e' ? '' : v;
        else if (v !== '') x = datas.has(Number(c.getAttribute('s') ?? -1)) ? new Date(Date.UTC(1899, 11, 30) + (Math.floor(Number(v)) + (base1904 ? 1462 : 0)) * 864e5).toISOString().slice(0, 10) : Number(v);
        l[ref ? colunaDe(ref) : k] = x;
      });
      return Array.from(l, (x) => x ?? '');
    }).filter((l) => l.some((x) => String(x).trim()));
    if (linhas.length > 1) return linhas;
  }
  throw new Error('planilha vazia');
}
