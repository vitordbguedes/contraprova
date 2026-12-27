// Exporta negocio.pedidos para um arquivo compacto, uma coluna por vez.
// O motor (no n8n, nos testes e no navegador) lê esse mesmo formato.
// Uso: DATABASE_URL=postgres://... node ferramentas/exportar.mjs
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { COLUNAS, NULO } from '../motor/base.js';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('defina DATABASE_URL');
const consulta = (sql) =>
  execFileSync('psql', [url, '-At', '-F', '\t', '-v', 'ON_ERROR_STOP=1', '-c', sql], {
    maxBuffer: 1 << 30, encoding: 'utf8',
  }).trimEnd().split('\n').map((l) => l.split('\t'));

const lista = (dimensao) => consulta(
  `select nome from negocio.dicionario where dimensao = '${dimensao}' order by codigo`).map((r) => r[0]);
const dicionario = {
  uf: lista('uf'), ufLoja: lista('ufLoja'), categoria: lista('categoria'),
  loja: lista('loja'), pagamento: lista('pagamento'),
};
const indice = Object.fromEntries(
  Object.entries(dicionario).map(([k, v]) => [k, new Map(v.map((x, i) => [x, i]))]));

const campos = {
  uf: 'uf', ufLoja: 'uf_loja', categoria: 'categoria', loja: 'loja', pagamento: 'pagamento',
  valor: '(valor*100)::int', pago: '(pago*100)::int', itens: 'itens',
  diaCompra: 'dia_compra', diaAprovacao: 'dia_aprovacao', diaPostagem: 'dia_postagem',
  diaEntrega: 'dia_entrega', diaPrometido: 'dia_prometido',
  hAprovacao: 'h_aprovacao', hPostagem: 'h_postagem', hEntrega: 'h_entrega',
  nota: 'nota', diaNotaEnviada: 'dia_nota_enviada', diaNota: 'dia_nota',
};
const nomes = COLUNAS.map((c) => c.nome);
const linhas = consulta(`select ${nomes.map((n) => campos[n]).join(', ')} from negocio.pedidos order by id`);

const partes = [];
for (const [j, { nome, tipo }] of COLUNAS.entries()) {
  const col = new tipo(linhas.length);
  for (let i = 0; i < linhas.length; i++) {
    const v = linhas[i][j];
    col[i] = v === '' ? NULO[tipo.name] : indice[nome] ? indice[nome].get(v) : Number(v);
  }
  partes.push(Buffer.from(col.buffer));
}
// a loja vira um código curto: o identificador original já é anônimo
dicionario.loja = dicionario.loja.map((l) => (l === 'sem_loja' ? l : l.slice(0, 6)));
mkdirSync('dados', { recursive: true });
const bruto = Buffer.concat(partes);
writeFileSync('dados/pedidos.bin.gz', gzipSync(bruto, { level: 9 }));
writeFileSync('dados/dicionario.json', JSON.stringify({ linhas: linhas.length, ...dicionario }));
console.log(`${linhas.length} pedidos, ${(bruto.length / 1e6).toFixed(1)} MB, compactado em ${(gzipSync(bruto, { level: 9 }).length / 1e6).toFixed(2)} MB`);
