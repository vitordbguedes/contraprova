// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { refazer } from '../motor/casos.js';
import { montarMaquete } from '../site/maquete-dados.js';
import { abrir } from './abrir.js';

const { base, dicionario } = abrir();
const historia = refazer(base, 26, 84);
const maquete = montarMaquete(base, dicionario, historia, 26, 84);

describe('maquete do topo', () => {
  it('tem os 10 estados com mais pedidos, de norte a sul, e uma taxa por semana', () => {
    assert.deepEqual(maquete.estados, ['BA', 'DF', 'GO', 'MG', 'ES', 'RJ', 'SP', 'PR', 'SC', 'RS']);
    for (const linha of maquete.taxa) {
      assert.equal(linha.length, 84 - 26 + 1);
      for (const v of linha) assert.ok(v === null || (v >= 0 && v <= 1));
    }
  });

  it('cada parada é um caso firme de atraso para cima, com os números do laudo', () => {
    assert.ok(maquete.paradas.length >= 1);
    for (const p of maquete.paradas) {
      const caso = historia.casos.find((c) => c.id === p.caso);
      assert.ok(caso);
      const laudo = caso.laudos.find((l) => l.leitura.semana === p.semana);
      assert.ok(laudo);
      assert.equal(laudo.metrica, 'atraso');
      assert.equal(laudo.parecer.firmeza, 'firme');
      assert.equal(laudo.leitura.sentido, 'acima');
      assert.ok(p.agora > p.antes);
      assert.deepEqual(p.fatores.map((f) => f.nome), laudo.como.fatores.map((f) => f.nome));
      p.fatores.forEach((f, k) => assert.ok(Math.abs(f.fracao - laudo.como.fatores[k].fracao) < 1e-4));
      for (const j of p.estados) assert.ok(j >= 0 && j < maquete.estados.length);
      for (const texto of [...Object.values(p.titulo), ...Object.values(p.onde ?? {})]) assert.ok(!texto.includes('\u2014'));
    }
  });

  it('o recorte localizado usa os números do próprio recorte', () => {
    const local = maquete.paradas.find((p) => p.onde);
    assert.ok(local);
    const caso = historia.casos.find((c) => c.id === local.caso);
    const laudo = caso?.laudos.find((l) => l.leitura.semana === local.semana);
    const so = laudo?.provas.find((x) => x.id === 'sem_ele')?.numeros.so;
    assert.ok(so);
    assert.ok(Math.abs(local.agora - so.valor) < 1e-4);
    assert.ok(Math.abs(local.antes - so.esperado) < 1e-4);
    assert.deepEqual(local.estados.map((j) => maquete.estados[j]), local.onde?.pt.split(' e '));
  });
});
