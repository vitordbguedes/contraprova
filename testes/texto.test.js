// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ateODia, primeiroDia, ultimoDia } from '../motor/base.js';
import { METRICAS } from '../motor/catalogo.js';
import { laudar, lerCartas, memoriaVazia } from '../motor/casos.js';
import { conferirTexto } from '../motor/conferencia.js';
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

  it('o texto de reserva em português passa na conferência quando cita as evidências', () => {
    const e = evidencias(laudo, dicionario, 'pt');
    const conferencia = conferirTexto({
      frases: [
        { texto: e[0].texto, fatos: ['E1'] },
        { texto: e[1].texto, fatos: ['E2'] },
        { texto: e[e.length - 1].texto, fatos: [e[e.length - 1].id] },
      ],
    }, e);
    assert.equal(conferencia.aprovado, true);
  });

  it('recusa número que não está na evidência citada', () => {
    const e = evidencias(laudo, dicionario, 'pt');
    const conferencia = conferirTexto({
      frases: [{ texto: 'O indicador foi 999999.', fatos: ['E1'] }],
    }, e);
    assert.equal(conferencia.aprovado, false);
    assert.ok(conferencia.semProva.some((x) => x.motivo === 'numero'));
  });

  it('prepararEscrita aceita os três idiomas e o fluxo continua em português por padrão', () => {
    const padrao = prepararEscrita(laudo, dicionario, [], 'modelo');
    assert.equal(padrao.contexto.idioma, 'pt');
    assert.equal(padrao.contexto.titulo, titulo(laudo, dicionario, 'pt'));
    for (const idioma of /** @type {const} */ (['en', 'es'])) {
      const p = prepararEscrita(laudo, dicionario, [], 'modelo', idioma);
      assert.equal(p.contexto.idioma, idioma);
      assert.equal(p.reserva, resumir(laudo, dicionario, idioma));
    }
  });
});

describe('métricas do catálogo', () => {
  it('as seis métricas do motor continuam as mesmas', () => {
    assert.deepEqual(Object.keys(METRICAS), ['pedidos', 'receita', 'aprovacao', 'tempo', 'atraso', 'detracao']);
  });
});
