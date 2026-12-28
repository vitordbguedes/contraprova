// @ts-check
import { writeFileSync } from 'node:fs';
import { refazer } from '../motor/casos.js';
import { conferirEscrita, prepararEscrita } from '../motor/escrita.js';
import { abrir } from './abrir.js';

/**
 * Mede o texto da IA nos laudos que pedem ação: quantos passam na conferência, em que tentativa,
 * e por que os outros caem. Serve para comparar modelos com a mesma régua.
 * uso: node avaliacao/escrita.js URL MODELO saida.json [a cada quantos laudos]
 */
const [url = 'http://127.0.0.1:8091/v1', modelo = 'qwen3.5-4b', saida = 'escrita.json', passo = '1'] = process.argv.slice(2);
const { base, dicionario } = abrir();
const laudos = refazer(base, 26, 84).casos.flatMap((c) => c.laudos).map((l) => ({ l, p: prepararEscrita(l, dicionario, [], modelo) }))
  .filter(({ p }) => p.pede_acao).filter((_, k) => k % Number(passo) === 0);

/** @param {object} corpo */
async function pedir(corpo) {
  const r = await fetch(`${url}/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.CHAVE_IA ?? 'local'}` }, body: JSON.stringify(corpo) });
  return r.json();
}

/** @type {any[]} */
const linhas = [];
for (const { l, p } of laudos) {
  let pedido = p.pedido;
  for (let tentativa = 1; tentativa <= 2; tentativa++) {
    const t0 = performance.now();
    const c = conferirEscrita(p, await pedir(pedido), tentativa);
    linhas.push({ metrica: l.metrica, semana: l.leitura.semana, tentativa, texto: c.texto, partes: c.partes, ...c.conferencia, ...c.uso, espera: Math.round(performance.now() - t0) });
    console.log(`${l.metrica} ${l.leitura.semana} t${tentativa} ${c.conferencia.aprovado ? 'passou' : 'caiu: ' + c.conferencia.semProva.map((e) => `${e.motivo} ${e.trecho}`).join(', ')}`);
    if (c.conferencia.aprovado) break;
    pedido = c.pedido;
  }
  writeFileSync(saida, JSON.stringify({ modelo, linhas }, null, 1));
}
const primeira = linhas.filter((x) => x.tentativa === 1 && x.aprovado).length, segunda = linhas.filter((x) => x.tentativa === 2 && x.aprovado).length;
const soma = (/** @type {'numeros'|'comProva'|'saida'|'ms'} */ k) => linhas.reduce((s, x) => s + (x[k] ?? 0), 0);
console.log(`${modelo}: ${laudos.length} laudos, ${primeira} passaram de primeira, ${segunda} na segunda, ${laudos.length - primeira - segunda} foram para o texto de reserva`);
console.log(`números: ${soma('numeros')} escritos, ${soma('comProva')} com prova. ${Math.round(soma('ms') / linhas.length / 1000)} s por texto`);
