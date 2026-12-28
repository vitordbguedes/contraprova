// @ts-check
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lerSemana, reler } from '../motor/carta.js';
import { METRICAS } from '../motor/catalogo.js';
import { sorteador } from '../motor/sorteio.js';

/** Uma série de taxa com ruído de sorteio. @param {(s: number) => number} taxa */
function serie(taxa, n = 40, volume = 1500, semente = 7) {
  const sorteio = sorteador(semente);
  return Array.from({ length: n }, (_, semana) => {
    let casos = 0;
    for (let i = 0; i < volume; i++) if (sorteio() < taxa(semana)) casos++;
    return { semana, numerador: casos, denominador: volume, quadrados: casos };
  });
}

test('taxa estável fica dentro da faixa em quase todas as semanas', () => {
  let fora = 0, lidas = 0;
  for (let semente = 1; semente <= 20; semente++) {
    const s = serie(() => 0.05, 40, 1500, semente);
    for (let w = 20; w < 40; w++) { lidas++; if (lerSemana(METRICAS.atraso, s, w)?.fora) fora++; }
  }
  assert.ok(fora / lidas < 0.02, `${fora} alarmes falsos em ${lidas} semanas`);
});

test('salto grande sai da faixa, com o sentido certo', () => {
  const l = lerSemana(METRICAS.atraso, serie((s) => (s === 39 ? 0.12 : 0.05)), 39);
  assert.ok(l?.fora);
  assert.equal(l.sentido, 'acima');
  assert.equal(l.ruim, true);
});

test('semana marcada como fora não vira referência das próximas', () => {
  const s = serie((w) => (w === 37 || w === 38 ? 0.3 : 0.05));
  const sujo = lerSemana(METRICAS.atraso, s, 39), limpo = lerSemana(METRICAS.atraso, s, 39, new Set([37, 38]));
  assert.ok(sujo && limpo);
  assert.ok(!limpo.referencia.includes(37) && !limpo.referencia.includes(38));
  assert.ok(limpo.superior < sujo.superior);
});

test('reler usa as mesmas semanas de referência em outra série', () => {
  const l = lerSemana(METRICAS.atraso, serie(() => 0.05), 39);
  assert.ok(l);
  const outra = reler(METRICAS.atraso, serie(() => 0.08, 40, 1500, 11), l);
  assert.deepEqual(outra?.referencia, l.referencia);
});

test('poucas semanas de história não produzem leitura', () => {
  assert.equal(lerSemana(METRICAS.atraso, serie(() => 0.05, 4), 3), null);
});
