// Monta o site estático em dist/: HTML, motor e a base compacta.
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(raiz, 'dist');
rmSync(dist, { recursive: true, force: true });
mkdirSync(join(dist, 'dados'), { recursive: true });
mkdirSync(join(dist, 'motor'), { recursive: true });
mkdirSync(join(dist, 'site'), { recursive: true });
cpSync(join(raiz, 'site/index.html'), join(dist, 'index.html'));
cpSync(join(raiz, 'site/estilo.css'), join(dist, 'estilo.css'));
cpSync(join(raiz, 'site/favicon.svg'), join(dist, 'favicon.svg'));
cpSync(join(raiz, 'site/app.js'), join(dist, 'site/app.js'));
cpSync(join(raiz, 'site/copia.js'), join(dist, 'site/copia.js'));
cpSync(join(raiz, 'motor'), join(dist, 'motor'), { recursive: true });
cpSync(join(raiz, 'dados/dicionario.json'), join(dist, 'dados/dicionario.json'));
cpSync(join(raiz, 'dados/pedidos.bin.gz'), join(dist, 'dados/pedidos.bin.gz'));
writeFileSync(join(dist, '.nojekyll'), '');
console.log('site em dist/');
