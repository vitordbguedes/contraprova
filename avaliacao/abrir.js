// @ts-check
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { lerBase } from '../motor/base.js';

/** Abre a base compacta que está no repositório. */
export function abrir() {
  const pasta = new URL('../dados/', import.meta.url);
  /** @type {import('../motor/base.js').Dicionario} */
  const dicionario = JSON.parse(readFileSync(new URL('dicionario.json', pasta), 'utf8'));
  const b = gunzipSync(readFileSync(new URL('pedidos.bin.gz', pasta)));
  return { base: lerBase(/** @type {ArrayBuffer} */ (b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), dicionario.linhas), dicionario };
}
