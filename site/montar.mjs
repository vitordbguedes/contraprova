// Monta o site estático em dist/: HTML, motor, a base compacta e os dados da maquete do topo.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { abrir } from '../avaliacao/abrir.js';
import { refazer } from '../motor/casos.js';
import { montarMaquete } from './maquete-dados.js';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(raiz, 'dist');
rmSync(dist, { recursive: true, force: true });
mkdirSync(join(dist, 'dados'), { recursive: true });
mkdirSync(join(dist, 'motor'), { recursive: true });
mkdirSync(join(dist, 'site'), { recursive: true });

// A maquete vai dentro do HTML para o topo aparecer sem esperar a base nem o motor.
const { base, dicionario } = abrir();
const maquete = montarMaquete(base, dicionario, refazer(base, 26, 84), 26, 84);
if (!maquete.paradas.length) throw new Error('a maquete ficou sem casos para mostrar');
const vaga = '<script type="application/json" id="maquete-dados"></script>';
const html = readFileSync(join(raiz, 'site/index.html'), 'utf8');
if (!html.includes(vaga)) throw new Error('index.html sem o lugar dos dados da maquete');
const json = JSON.stringify(maquete).replace(/</g, '\\u003c');
writeFileSync(join(dist, 'index.html'), html.replace(vaga, vaga.replace('></', `>${json}</`)));

cpSync(join(raiz, 'site/estilo.css'), join(dist, 'estilo.css'));
cpSync(join(raiz, 'site/favicon.svg'), join(dist, 'favicon.svg'));
cpSync(join(raiz, 'site/fontes'), join(dist, 'fontes'), { recursive: true });
for (const arquivo of ['app.js', 'copia.js', 'maquete.js', 'historia.js']) cpSync(join(raiz, 'site', arquivo), join(dist, 'site', arquivo));
cpSync(join(raiz, 'motor'), join(dist, 'motor'), { recursive: true });
cpSync(join(raiz, 'dados/dicionario.json'), join(dist, 'dados/dicionario.json'));
cpSync(join(raiz, 'dados/pedidos.bin.gz'), join(dist, 'dados/pedidos.bin.gz'));
writeFileSync(join(dist, '.nojekyll'), '');
console.log('site em dist/');
