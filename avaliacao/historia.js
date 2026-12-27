// @ts-check
import { writeFileSync } from 'node:fs';
import { data } from '../motor/base.js';
import { refazer } from '../motor/casos.js';
import { abrir } from './abrir.js';

/** Refaz as 59 semanas da base e mostra os casos. uso: node avaliacao/historia.js [arquivo.json] */
const { base, dicionario } = abrir();
/** @param {import('../motor/onde.js').Filtro} f */
const lugar = (f) => f.valores.map((v) => (f.dimensao === 'rota' ? ['dentro do estado', 'entre estados'][v] : /** @type {any} */ (dicionario)[f.dimensao][v])).join(', ');
const t = performance.now();
const { semanas, casos } = refazer(base, 26, 84);
for (const c of casos) {
  const l = c.laudos[c.laudos.length - 1];
  console.log(`${c.id.padEnd(13)} abriu ${data(c.abriu * 7)} ${c.laudos[0].nivel.padEnd(7)} ${c.semanas.length} sem. ${c.estado}${c.fechou ? ` em ${data(c.fechou * 7)}` : ''}`);
  for (const x of c.laudos) console.log(`     ${data(x.leitura.semana * 7)} ${x.nivel} ${x.leitura.valor.toFixed(3)} (esperado ${x.leitura.esperado.toFixed(3)}) ${x.parecer.alcance}${x.parecer.causaEspalhada ? '*' : ''} [${x.onde.filtros.map(lugar).join(' + ')}] ${x.parecer.causa} ${x.parecer.firmeza} -> ${x.acao.area}/${x.acao.acao} ${JSON.stringify(x.acao.numeros).slice(0, 210)}`);
  if (!l) continue;
}
console.log(`${semanas.length} semanas, ${semanas.reduce((s, x) => s + x.metricas.length, 0)} leituras, ${casos.length} casos, ${Math.round(performance.now() - t)} ms`);
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify({ semanas, casos }));
