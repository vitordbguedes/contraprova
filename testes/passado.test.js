// @ts-check
// O replay só vale se o motor nunca enxergar o que ainda não tinha acontecido.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NULO, lerColunas, COLUNAS, recortar, ultimoDia } from '../motor/base.js';
import { refazer } from '../motor/casos.js';
import { base, historia, naSemana } from './apoio.js';

test('pedido entregue depois da data aparece como ainda não entregue', () => {
  const s = 60, sabido = naSemana(s), limite = ultimoDia(s);
  for (const dia of ['diaCompra', 'diaAprovacao', 'diaPostagem', 'diaEntrega', 'diaNota']) for (const d of sabido[dia]) assert.ok(d <= limite, `${dia} depois do corte`);
  for (let i = 0; i < sabido.n; i++) if (sabido.diaNota[i] === NULO.Int16Array) assert.equal(sabido.nota[i], NULO.Uint8Array, 'nota sem data de resposta');
});

test('apagar o futuro da base não muda nenhum laudo do passado', () => {
  const ate = 60, linhas = [];
  for (let i = 0; i < base.n; i++) if (base.diaCompra[i] <= ultimoDia(ate)) linhas.push(i);
  const semFuturo = refazer(recortar(base, linhas), 50, ate), comFuturo = refazer(base, 50, ate);
  assert.deepEqual(semFuturo, comFuturo);
});

test('o banco devolve em JSON o mesmo que o arquivo compacto', () => {
  const s = naSemana(70);
  const json = Object.fromEntries(COLUNAS.map(({ nome, tipo }) => [nome, [...s[nome]].map((v) => (v === NULO[/** @type {'Int16Array'} */ (tipo.name)] ? null : v))]));
  assert.deepEqual(lerColunas({ n: s.n, ...json }), s);
});

test('a história inteira tem 59 semanas e seis leituras em cada uma', () => {
  const { semanas } = historia();
  assert.equal(semanas.length, 59);
  assert.ok(semanas.every((s) => s.metricas.length === 6));
});
