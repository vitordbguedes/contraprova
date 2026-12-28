// @ts-check
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { data, diaDe } from '../motor/base.js';
import { ehFeriado, eventosDoAno } from '../motor/calendario.js';
import { laudoDe } from './apoio.js';

test('datas móveis caem no dia certo', () => {
  const quando = (/** @type {number} */ ano, /** @type {string} */ id) => eventosDoAno(ano).filter((e) => e.id === id).map((e) => data(e.dia));
  assert.ok(quando(2017, 'black_friday').includes('2017-11-24'));
  assert.ok(quando(2018, 'dia_das_maes').includes('2018-05-13'));
  assert.ok(quando(2018, 'dia_dos_pais').includes('2018-08-12'));
  assert.ok(quando(2018, 'corpus_christi').includes('2018-05-31'));
  assert.ok(quando(2018, 'carnaval').includes('2018-02-13'));
});

test('feriado nacional é feriado, dia de compra não é', () => {
  assert.ok(ehFeriado(diaDe('2018-09-07')));
  assert.ok(!ehFeriado(diaDe('2017-11-24')));
});

test('dia zero é uma segunda-feira', () => {
  assert.equal(data(0), '2017-01-02');
  assert.equal(new Date(`${data(0)}T00:00:00Z`).getUTCDay(), 1);
});

test('a semana entre o Natal e o Ano Novo é recesso, e a queda da receita nela não vira culpa das lojas', () => {
  const l = laudoDe('receita', 51);
  assert.equal(l.parecer.causa, 'calendario');
  // sem ano anterior na base não dá para medir o peso da data, e o laudo precisa dizer isso
  assert.equal(l.parecer.firmeza, 'ressalva');
  assert.ok(l.parecer.faltou.includes('calendario'));
});
