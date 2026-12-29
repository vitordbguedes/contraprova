// @ts-check
// Planta problemas em funis simulados e confere o motor que lê planilha. Uso: node avaliacao/livre.js [quantos] [saída.json]
import { writeFileSync } from 'node:fs';
import { APARELHOS, CANAIS, simularFunil } from '../motor/funil.js';
import { investigar, preparar } from '../motor/livre.js';
import { tabelar } from '../motor/planilha.js';
import { sorteador } from '../motor/sorteio.js';

const QUANTOS = Number(process.argv[2] ?? 200), r = sorteador(20261229);
const escolher = /** @param {number} n */ (n) => Math.floor(r() * n);
/** @type {Record<string, { n: number, viu: number, afirmou: number, lugar: number, causa: number }>} */
const placar = {};
let alarmes = 0;
for (const nome of /** @type {const} */ (['sessoes', 'conversao', 'ticket', 'nada'])) {
  const m = (placar[nome] = { n: 0, viu: 0, afirmou: 0, lugar: 0, causa: 0 });
  for (let k = 0; k < QUANTOS; k++) {
    const canal = escolher(CANAIS.length), aparelho = r() < 0.4 ? escolher(APARELHOS.length) : null, forca = 0.35 + 0.35 * r();
    const t = tabelar(simularFunil({ semente: 1000 + escolher(1e6), defeito: nome === 'nada' ? null : { nome, canal, aparelho, forca } }));
    const p = preparar(t, { tipo: 'soma', data: 0, valor: 5, divisor: -1, dims: [1, 2], etapas: [3, 4], melhor: 'sobe', brasil: false });
    const { achado } = investigar(p, p.periodos - 1);
    m.n++;
    if (!achado) continue;
    if (nome === 'nada') { alarmes++; continue; }
    m.viu++;
    if (achado.firmeza === 'inconclusiva') continue;
    m.afirmou++;
    const f = achado.onde.filtros, no = /** @param {string} d */ (d) => f.find((x) => x.dimensao === d);
    if (no('d1')?.valores.length === 1 && p.valores.d1[no('d1')?.valores[0] ?? 0] === CANAIS[canal] && (aparelho === null ? !no('d2') : !!no('d2') && p.valores.d2[no('d2')?.valores[0] ?? 0] === APARELHOS[aparelho])) m.lugar++;
    if (achado.dono?.de === { sessoes: 3, conversao: 4, ticket: 5 }[nome]) m.causa++;
  }
}
console.table(placar); console.log(`alarmes sem problema: ${alarmes} de ${QUANTOS}`);
if (process.argv[3]) writeFileSync(process.argv[3], `${JSON.stringify({ porTipo: placar, alarmes, semProblema: QUANTOS }, null, 1)}\n`);
