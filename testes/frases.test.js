// @ts-check
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evidencias, fazer, resumir, titulo } from '../motor/texto.js';
import { dicionario, historia, laudoDe } from './apoio.js';

test('nenhuma frase sai com buraco, nos três idiomas', () => {
  for (const l of historia().casos.flatMap((c) => c.laudos)) for (const i of /** @type {const} */ (['pt', 'en', 'es'])) {
    const tudo = [titulo(l, dicionario, i), fazer(l, dicionario, i), resumir(l, dicionario, i), ...evidencias(l, dicionario, i).map((e) => e.texto)];
    for (const t of tudo) assert.doesNotMatch(t, /undefined|NaN|null|Infinity|\[object|: ?\.| {2}/, `${l.metrica} ${l.leitura.semana} ${i}: ${t}`);
  }
});

test('o laudo de São Paulo e Paraná diz a causa e a ação em frases simples', () => {
  const l = laudoDe('atraso', 84);
  assert.equal(titulo(l, dicionario, 'pt'), 'O prazo prometido encurtou no país todo e SP e PR sentiram primeiro');
  assert.equal(fazer(l, dicionario, 'pt'), 'Voltar o prazo de SP e PR para 16 dias e parar de encurtar nos outros estados.');
});
