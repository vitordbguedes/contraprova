// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ateODia, data, primeiroDia, ultimoDia } from '../motor/base.js';
import { lerSemana, reler } from '../motor/carta.js';
import { METRICAS, NOMES, linhasPorSemana, serieSemanal } from '../motor/catalogo.js';
import { laudar, lerCartas, memoriaVazia, refazer } from '../motor/casos.js';
import { investigar, vigiar } from '../motor/contraprovas.js';
import { filtrar } from '../motor/onde.js';
import { plantar } from '../motor/plantar.js';
import { abrir } from './abrir.js';

const { base, dicionario } = abrir();

describe('base de avaliação', () => {
  it('abre o arquivo compacto com as linhas do dicionário', () => {
    assert.equal(dicionario.linhas, 99441);
    assert.equal(base.n, 99441);
    assert.equal(data(0), '2017-01-02');
    assert.equal(dicionario.uf[0], 'SP');
  });

  it('esconde o futuro: no fim da semana o pedido ainda não entregue depois disso some da entrega', () => {
    const semana = 40;
    const sabido = ateODia(base, ultimoDia(semana), primeiroDia(semana - 30));
    assert.ok(sabido.n > 0);
    assert.ok(sabido.n <= base.n);
    for (let i = 0; i < sabido.n; i++) assert.ok(sabido.diaCompra[i] <= ultimoDia(semana));
  });
});

describe('cartas e história', () => {
  it('lê as seis métricas de uma semana com histórico', () => {
    const semana = 40;
    const sabido = ateODia(base, ultimoDia(semana), primeiroDia(semana - 30));
    const lidas = lerCartas(sabido, semana, memoriaVazia().foras);
    assert.equal(lidas.length, 6);
    assert.deepEqual(lidas.map((l) => l.metrica), NOMES);
    for (const lida of lidas) {
      assert.equal(typeof lida.leitura.valor, 'number');
      assert.equal(typeof lida.leitura.esperado, 'number');
    }
  });

  it('refaz as 59 semanas da avaliação e encontra casos', () => {
    const { semanas, casos } = refazer(base, 26, 84);
    assert.equal(semanas.length, 59);
    assert.equal(semanas.reduce((s, x) => s + x.metricas.length, 0), 354);
    assert.equal(casos.length, 21);
    assert.ok(casos.every((c) => c.laudos.length >= 1));
  });
});

describe('problema plantado', () => {
  it('planta atraso de transporte numa semana normal e o motor investiga', () => {
    const metrica = METRICAS.atraso;
    const serie = serieSemanal(base, metrica, 84);
    let leitura0 = null;
    for (let semana = 40; semana <= 70; semana++) {
      const leitura = lerSemana(metrica, serie, semana, new Set());
      if (leitura && !leitura.fora && Math.abs(leitura.desvios) < 2) { leitura0 = leitura; break; }
    }
    assert.ok(leitura0);
    const semana = leitura0.semana;
    const sabido = ateODia(base, ultimoDia(semana), primeiroDia(Math.max(0, semana - 30)));
    const linhas = linhasPorSemana(sabido, metrica).get(semana) ?? [];
    const uf = dicionario.uf.indexOf('SP');
    const filtros = [{ dimensao: /** @type {const} */ ('uf'), valores: [uf] }];
    const { base: plantada, afetados } = plantar(sabido, { nome: 'transito', semana, filtros, forca: 12, semente: 7 });
    assert.ok(afetados.length > 0);
    const leitura = reler(metrica, serieSemanal(plantada, metrica, semana), leitura0);
    assert.ok(leitura);
    const aberto = vigiar(plantada, metrica, leitura);
    assert.ok(aberto);
    const r = investigar(plantada, metrica, leitura, aberto);
    assert.ok(r.parecer.causa);
    assert.ok(r.provas.length >= 6);
    const laudo = laudar(plantada, { metrica: 'atraso', leitura, achado: aberto });
    assert.ok(laudo);
    assert.ok(laudo.acao.acao);
    const noEstado = filtrar(plantada, filtros);
    assert.ok(linhas.some(noEstado));
  });
});
