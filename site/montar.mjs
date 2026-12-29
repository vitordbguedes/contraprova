// @ts-check
// Monta o site em dist/: roda o motor sobre os pedidos, junta os resultados medidos e empacota as páginas.
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';
import { abrir } from '../avaliacao/abrir.js';
import { data } from '../motor/base.js';
import { refazer } from '../motor/casos.js';
import { COPIA } from './copia.js';
import { contas, dadosDaCena, fluxosDoSite, historiaDoSite, laboratorio, medido, resumoDoCaso, porArea } from './dados.mjs';
import { preencher, valores } from './numeros.js';

const raiz = new URL('..', import.meta.url), dist = new URL('dist/', raiz);
const ler = /** @param {string} p */ (p) => readFileSync(new URL(p, raiz), 'utf8');
rmSync(dist, { recursive: true, force: true });
for (const pasta of ['dados', 'fluxos', 'fontes']) mkdirSync(new URL(pasta, dist), { recursive: true });

const { base, dicionario } = abrir();
const historia = refazer(base, 26, 84);
const site = historiaDoSite(historia, dicionario);
const testes = readdirSync(new URL('testes/', raiz)).filter((f) => f.endsWith('.test.js')).reduce((s, f) => s + (ler(`testes/${f}`).match(/^\s*(?:test|it)\(/gm) ?? []).length, 0);
const dados = {
  cena: dadosDaCena(base, dicionario, historia), contas: contas(historia), areas: porArea(historia), metricas: site.metricas, ...resumoDoCaso(historia, dicionario),
  fluxos: fluxosDoSite(new URL('fluxos/', raiz)), n8n: medido('n8n'), prova: medido('plantados'), laboratorio: laboratorio(base, dicionario, data), testes,
};

const icone = /** @param {string} f */ (f) => ler(`site/selo/${f}.svg`).replace(/<\?xml[^>]*>\s*/, '').replace(/<title>.*?<\/title>/s, '').replace('<svg', '<svg aria-hidden="true" focusable="false"').trim();
const frase = /** @param {string} k */ (k) => COPIA[/** @type {import('./copia.js').Chave} */ (k)];
const v = valores(dados, 'pt');
const passos = Array.from({ length: 7 }, (_, k) => `
      <section class="passo"><div class="passo-texto"><p class="passo-no"><span data-t="p${k + 1}no"></span><small data-t="passoDe" data-x="${k + 1}"></small></p><h2 data-t="p${k + 1}t"></h2><p data-t="p${k + 1}"></p></div></section>`).join('');
const { repo_publico: aberto } = JSON.parse(ler('project.json'));
const html = ler('site/index.html')
  // com o repositório fechado, o site não oferece um link que daria erro
  .replace(/<!--repo-->([\s\S]*?)<!--\/repo-->/g, (_tudo, dentro) => (aberto ? dentro : ''))
  .replaceAll('<!--simbolo-->', icone('simbolo')).replace('<!--selo-->', icone('selo')).replace('<!--passos-->', `${passos}\n      `)
  // o português já vai escrito na página: quem lê sem JavaScript, e quem busca, encontra o texto inteiro
  .replace(/data-t="(\w+)"((?: data-x="(\w+)")?)></g, (_tudo, k, resto, x) => { if (!frase(k)) throw new Error(`texto sem cópia: ${k}`); return `data-t="${k}"${resto}>${preencher(frase(k)[0], { ...v, x: x ?? '' })}<`; })
  .replace(/data-aria="(\w+)"/g, (tudo, k) => `${tudo} aria-label="${frase(k)[0]}"`)
  .replace('id="dados"><', () => `id="dados">${JSON.stringify(dados).replace(/</g, '\\u003c')}<`);
if (/\{\w+\}/.test(html.replace(/<script[\s\S]*?<\/script>/g, ''))) throw new Error('sobrou número sem preencher na página');
writeFileSync(new URL('index.html', dist), html);
writeFileSync(new URL('dados/historia.json', dist), JSON.stringify(site));

buildSync({
  entryPoints: [fileURLToPath(new URL('site/app.js', raiz))], outdir: fileURLToPath(dist), bundle: true, splitting: true, format: 'esm', minify: true, target: 'es2022', charset: 'utf8',
  chunkNames: 'partes/[name]-[hash]', legalComments: 'linked',
});
buildSync({ entryPoints: [fileURLToPath(new URL('site/estilo.css', raiz))], outfile: fileURLToPath(new URL('estilo.css', dist)), minify: true, external: ['*.woff2'], bundle: true });
for (const f of ['funnel-display.woff2', 'funnel-sans.woff2', 'OFL.txt']) cpSync(new URL(`site/fontes/${f}`, raiz), new URL(`fontes/${f}`, dist));
cpSync(new URL('site/selo/icone.svg', raiz), new URL('icone.svg', dist));
for (const f of ['dicionario.json', 'pedidos.bin.gz']) cpSync(new URL(`dados/${f}`, raiz), new URL(`dados/${f}`, dist));
for (const f of dados.fluxos) cpSync(new URL(`fluxos/${f.arquivo}`, raiz), new URL(`fluxos/${f.arquivo}`, dist));
writeFileSync(new URL('.nojekyll', dist), '');
console.log('site em dist/');
