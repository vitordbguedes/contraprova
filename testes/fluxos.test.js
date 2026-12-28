// @ts-check
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const pasta = new URL('../fluxos/', import.meta.url);
const fluxos = readdirSync(pasta).filter((f) => f.endsWith('.json')).map((f) => ({ arquivo: f, texto: readFileSync(new URL(f, pasta), 'utf8') })).map((x) => ({ ...x, json: JSON.parse(x.texto) }));

test('os fluxos estão em dia com o motor', () => {
  execFileSync(process.execPath, [new URL('montar.mjs', pasta).pathname, '--conferir']);
});

test('são sete, e os seis de trabalho avisam o fluxo de falhas', () => {
  assert.equal(fluxos.length, 7);
  const falhas = fluxos.find((f) => f.arquivo.includes('falhas'))?.json.id;
  for (const { arquivo, json } of fluxos) if (!arquivo.includes('falhas')) assert.equal(json.settings.errorWorkflow, falhas, arquivo);
});

test('toda ligação aponta para um nó que existe, e todo nó recebe ligação', () => {
  for (const { arquivo, json } of fluxos) {
    const nomes = new Set(json.nodes.map((/** @type {any} */ n) => n.name)), recebem = new Set();
    for (const [de, { main }] of Object.entries(/** @type {Record<string, any>} */ (json.connections))) {
      assert.ok(nomes.has(de), `${arquivo}: ${de}`);
      for (const { node } of main.flat()) { assert.ok(nomes.has(node), `${arquivo}: ${node}`); recebem.add(node); }
    }
    for (const n of json.nodes) if (!/Trigger|webhook|stickyNote/i.test(n.type)) assert.ok(recebem.has(n.name), `${arquivo}: ${n.name} está solto`);
  }
});

test('o código de cada nó Code compila', () => {
  for (const { json } of fluxos) for (const n of json.nodes) if (n.parameters.jsCode) assert.doesNotThrow(() => new Function(n.parameters.jsCode), n.name);
});

test('nenhum fluxo carrega chave, só o nome da credencial', () => {
  for (const { arquivo, json, texto } of fluxos) {
    assert.doesNotMatch(texto, /sk-[a-z0-9]|Bearer [A-Za-z0-9]|AKIA|ghp_|password|xox[bp]-/i, arquivo);
    for (const n of json.nodes) for (const c of Object.values(n.credentials ?? {})) assert.deepEqual(Object.keys(/** @type {object} */ (c)).sort(), ['id', 'name']);
  }
});
