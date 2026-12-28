// @ts-check
// Um problema posto de propósito em um lugar conhecido: o motor tem de voltar com o lugar e a causa.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lerSemana } from '../motor/carta.js';
import { METRICAS, serieSemanal } from '../motor/catalogo.js';
import { investigar, vigiar } from '../motor/contraprovas.js';
import { plantar } from '../motor/plantar.js';
import { base, dicionario, naSemana } from './apoio.js';

/** @param {'atraso'|'detracao'|'aprovacao'|'pedidos'} metrica @param {number} semana @param {Parameters<typeof plantar>[1]} problema */
function investigarPlantado(metrica, semana, problema) {
  const sabido = naSemana(semana, plantar(base, problema).base), m = METRICAS[metrica];
  const leitura = lerSemana(m, serieSemanal(sabido, m, semana), semana);
  assert.ok(leitura);
  const achado = vigiar(sabido, m, leitura);
  assert.ok(achado, 'o vigia não viu');
  return investigar(sabido, m, leitura, achado);
}
const MG = dicionario.uf.indexOf('MG');

test('transporte lento plantado em MG volta como transporte, em MG', () => {
  const l = investigarPlantado('atraso', 62, { nome: 'transito', semana: 62, filtros: [{ dimensao: 'uf', valores: [MG] }], forca: 12, semente: 3 });
  assert.equal(l.parecer.causa, 'transito');
  assert.deepEqual(l.onde.filtros.find((f) => f.dimensao === 'uf')?.valores, [MG]);
});

test('problema plantado no país todo não ganha um culpado', () => {
  const l = investigarPlantado('atraso', 65, { nome: 'transito', semana: 65, filtros: [], forca: 8, semente: 3 });
  assert.equal(l.parecer.causa, 'transito');
  assert.equal(l.parecer.alcance, 'geral');
});

test('pagamento lento de verdade e carimbo atrasado não se confundem', () => {
  const cartao = [{ dimensao: /** @type {const} */ ('pagamento'), valores: [dicionario.pagamento.indexOf('credit_card')] }];
  // a semana 54 já tem um dia real sem aprovação registrada: ele não pode virar a causa
  for (const semana of [54, 60, 70]) {
    assert.equal(investigarPlantado('aprovacao', semana, { nome: 'pagamento', semana, filtros: cartao, forca: 0.4, semente: 5 }).parecer.causa, 'lentidao');
    assert.equal(investigarPlantado('aprovacao', semana, { nome: 'carimbo', semana, filtros: cartao, forca: 0.4, semente: 5 }).parecer.causa, 'registro');
  }
});

test('estado que parou de comprar é apontado mesmo com zero pedidos na semana', () => {
  const RJ = dicionario.uf.indexOf('RJ');
  const l = investigarPlantado('pedidos', 60, { nome: 'queda', semana: 60, filtros: [{ dimensao: 'uf', valores: [RJ] }], forca: 1, semente: 3 });
  assert.deepEqual(l.onde.filtros.find((f) => f.dimensao === 'uf')?.valores, [RJ]);
});

test('plantar não mexe na base original', () => {
  const antes = base.diaEntrega.slice();
  plantar(base, { nome: 'transito', semana: 77, filtros: [], forca: 8, semente: 3 });
  assert.deepEqual(base.diaEntrega, antes);
});
