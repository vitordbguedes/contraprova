// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ateODia, primeiroDia, ultimoDia } from '../motor/base.js';
import { METRICAS } from '../motor/catalogo.js';
import { laudar, lerCartas, memoriaVazia } from '../motor/casos.js';
import { prepararEscrita } from '../motor/escrita.js';
import { evidencias, fazer, resumir, titulo } from '../motor/texto.js';
import { abrir } from './abrir.js';

const { base, dicionario } = abrir();

/** Primeiro laudo firme da história, para o texto ter causa e ação. */
function umLaudo() {
  const memoria = memoriaVazia();
  for (let semana = 26; semana <= 84; semana++) {
    const sabido = ateODia(base, ultimoDia(semana), primeiroDia(Math.max(0, semana - 30)));
    const lidas = lerCartas(sabido, semana, memoria.foras);
    for (const lida of lidas) {
      const laudo = laudar(sabido, lida);
      if (laudo && laudo.parecer.firmeza !== 'inconclusiva') return laudo;
    }
  }
  throw new Error('nenhum laudo firme na história');
}

const laudo = umLaudo();

describe('texto do laudo', () => {
  it('escreve título, evidências, ação e resumo em pt, en e es', () => {
    for (const idioma of /** @type {const} */ (['pt', 'en', 'es'])) {
      const t = titulo(laudo, dicionario, idioma);
      const e = evidencias(laudo, dicionario, idioma);
      const a = fazer(laudo, dicionario, idioma);
      const r = resumir(laudo, dicionario, idioma);
      assert.ok(t.length > 8, idioma);
      assert.ok(e.length >= 2, idioma);
      assert.ok(e.every((x) => x.id && x.texto), idioma);
      assert.ok(a.length > 8, idioma);
      assert.ok(r.includes(t), idioma);
      assert.ok(r.includes(a), idioma);
    }
    assert.notEqual(titulo(laudo, dicionario, 'pt'), titulo(laudo, dicionario, 'en'));
    assert.notEqual(titulo(laudo, dicionario, 'en'), titulo(laudo, dicionario, 'es'));
  });

  it('o fluxo manda para a IA só o que está nas evidências, em português', () => {
    const p = prepararEscrita(laudo, dicionario, [], 'modelo');
    assert.equal(p.contexto.titulo, titulo(laudo, dicionario, 'pt'));
    assert.equal(p.reserva, resumir(laudo, dicionario, 'pt'));
    const pedido = p.pedido.messages[1].content;
    for (const e of p.contexto.evidencias) assert.ok(pedido.includes(e.texto));
  });
});

describe('métricas do catálogo', () => {
  it('as seis métricas do motor continuam as mesmas', () => {
    assert.deepEqual(Object.keys(METRICAS), ['pedidos', 'receita', 'aprovacao', 'tempo', 'atraso', 'detracao']);
  });
});
