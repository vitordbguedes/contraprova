// @ts-check
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { abrir } from '../avaliacao/abrir.js';
import { data } from '../motor/base.js';
import { refazer } from '../motor/casos.js';
import { ancoras, MOMENTOS } from '../site/cena/palco.js';
import { COPIA } from '../site/copia.js';
import { contas, dadosDaCena, laboratorio, medido, porArea, resumoDoCaso } from '../site/dados.mjs';
import { preencher, valores } from '../site/numeros.js';

const { base, dicionario } = abrir(), historia = refazer(base, 26, 84), cena = dadosDaCena(base, dicionario, historia);
const dados = { cena, contas: contas(historia), n8n: medido('n8n'), prova: medido('plantados'), testes: 1, ...resumoDoCaso(historia, dicionario) };

describe('site', () => {
  it('todo texto existe nas três línguas e todo número citado tem de onde vir', () => {
    for (const [k, trio] of Object.entries(COPIA)) {
      assert.equal(trio.length, 3, k);
      trio.forEach((t, i) => {
        assert.ok(t.trim(), `${k} vazio`);
        const pronto = preencher(t, { ...valores(dados, /** @type {const} */ (['pt', 'en', 'es'])[i]), ...Object.fromEntries([...'xyviu'].map((k) => [k, 'x'])) });
        assert.doesNotMatch(pronto, /\{\w+\}|NaN|undefined|null/, `${k}: ${pronto}`);
        assert.doesNotMatch(t, /[—→✦]/, k);
      });
    }
  });

  it('todo texto pedido pela página existe', () => {
    for (const [, k] of readFileSync(new URL('../site/index.html', import.meta.url), 'utf8').matchAll(/data-(?:t|aria)="(\w+)"/g)) assert.ok(k in COPIA, k);
  });

  it('a cena soma o que os dados dizem', () => {
    assert.equal(cena.entregas.length, 1070);
    assert.ok(Math.abs(cena.fatores.reduce((/** @type {number} */ s, /** @type {any} */ f) => s + f.parte, 0) - 1) < 0.02);
    for (const m of MOMENTOS) for (const a of ancoras(cena)[m]) assert.ok(a.em.every(Number.isFinite), `${m} ${a.id}`);
  });

  it('as áreas somam os laudos', () => {
    assert.equal(Object.values(porArea(historia)).reduce((s, a) => s + a.n, 0), historia.casos.flatMap((c) => c.laudos).length);
  });

  it('o laboratório só oferece semanas que estavam normais', () => {
    for (const [nome, l] of Object.entries(laboratorio(base, dicionario, data))) assert.ok(l.leitura && !l.leitura.fora, nome);
  });
});
