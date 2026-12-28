// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AREAS, CATEGORIAS, EVENTOS, FATORES, METRICAS_NOMES, PAGAMENTOS, nome } from '../motor/nomes.js';
import { dataCurta, juntar, numero } from '../motor/texto.js';

const TABELAS = { CATEGORIAS, PAGAMENTOS, FATORES, EVENTOS, AREAS, METRICAS_NOMES };

describe('língua', () => {
  it('cada nome tem português, inglês e espanhol', () => {
    for (const [tabela, mapa] of Object.entries(TABELAS)) {
      for (const [chave, trio] of Object.entries(mapa)) {
        assert.equal(trio.length, 3, `${tabela}.${chave}`);
        for (const texto of trio) assert.ok(texto && texto.trim(), `${tabela}.${chave}`);
      }
    }
  });

  it('escolhe o índice do idioma', () => {
    assert.equal(nome(METRICAS_NOMES.pedidos, 'pt'), 'Pedidos');
    assert.equal(nome(METRICAS_NOMES.pedidos, 'en'), 'Orders');
    assert.equal(nome(METRICAS_NOMES.receita, 'es'), 'Ingresos');
  });

  it('formata número, data e lista nos três idiomas', () => {
    assert.equal(numero(1234.5, 'pt', 1), '1.234,5');
    assert.equal(numero(1234.5, 'en', 1), '1,234.5');
    assert.equal(numero(1234.5, 'es', 1), '1234,5');
    assert.equal(dataCurta(0, 'pt'), '02/01/2017');
    assert.equal(dataCurta(0, 'en'), 'Jan 2, 2017');
    assert.equal(dataCurta(0, 'es'), '2 ene 2017');
    assert.equal(juntar(['SP', 'RJ'], 'pt'), 'SP e RJ');
    assert.equal(juntar(['SP', 'RJ'], 'en'), 'SP and RJ');
    assert.equal(juntar(['SP', 'RJ'], 'es'), 'SP y RJ');
    assert.equal(juntar(['Bahia', 'Irecê'], 'es'), 'Bahia e Irecê');
  });
});
