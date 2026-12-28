// @ts-check
// A regra que decide se o texto da IA pode chegar a uma pessoa.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conferirTexto } from '../motor/conferencia.js';
import { conferirTemas } from '../motor/voz.js';

const PROVAS = [
  { id: 'E1', texto: 'Na semana de 13/08/2018, 9,4% das entregas chegaram depois do prazo. O esperado era 1,8%, com faixa de 0,0% a 6,2%.' },
  { id: 'E2', texto: 'Prazo prometido: de 17,8 para 11,6 dias, o que responde por 81% da mudança.' },
  { id: 'E3', texto: 'Ação proposta: Voltar o prazo de SP e PR para 16 dias. São 1.070 entregas.' },
];
/** @param {Partial<import('../motor/conferencia.js').TextoDaIA>} partes @param {object} [opcoes] */
const conferir = (partes, opcoes) => conferirTexto({
  o_que_mudou: { texto: '9,4% das entregas chegaram depois do prazo, e o esperado era 1,8%.', fatos: ['E1'] },
  por_que: { texto: 'O prazo caiu de 17,8 para 11,6 dias e responde por 81% da mudança.', fatos: ['E2'] },
  o_que_fazer: { texto: 'Volte o prazo de SP e PR para 16 dias.', fatos: ['E3'] }, ...partes,
}, PROVAS, opcoes);
/** @param {ReturnType<typeof conferir>} c */
const motivos = (c) => c.semProva.map((e) => e.motivo);

test('texto fiel às evidências passa', () => {
  const c = conferir({});
  assert.deepEqual(c, { aprovado: true, numeros: 6, comProva: 6, semProva: [] });
});

test('número que não está na evidência citada cai, mesmo que exista em outra', () => {
  assert.deepEqual(motivos(conferir({ o_que_fazer: { texto: 'Volte o prazo para 14 dias.', fatos: ['E3'] } })), ['numero']);
  assert.deepEqual(motivos(conferir({ o_que_fazer: { texto: 'O atraso foi de 9,4% em 1.070 entregas.', fatos: ['E3'] } })), ['numero']);
});

test('número certo com sentido errado cai', () => {
  // foi assim que a IA errou na primeira execução real
  assert.deepEqual(motivos(conferir({ por_que: { texto: 'O prazo prometido encurtou 81%.', fatos: ['E2'] } })), ['sentido']);
  assert.deepEqual(motivos(conferir({ por_que: { texto: 'O prazo subiu 81% da mudança.', fatos: ['E2'] } })), ['sentido']);
  assert.deepEqual(motivos(conferir({ por_que: { texto: 'O prazo subiu de 11,6 para 17,8 dias.', fatos: ['E2'] } })), ['sentido', 'sentido']);
  assert.deepEqual(motivos(conferir({ o_que_mudou: { texto: '1,8% das entregas chegaram atrasadas.', fatos: ['E1'] } })), ['sentido']);
});

test('arredondar pode, aproximar não', () => {
  assert.ok(conferir({ o_que_mudou: { texto: '9% das entregas atrasaram.', fatos: ['E1'] } }).aprovado);
  assert.deepEqual(motivos(conferir({ o_que_mudou: { texto: '10% das entregas atrasaram.', fatos: ['E1'] } })), ['numero']);
});

test('estado que ninguém citou e certeza em caso inconclusivo caem', () => {
  assert.deepEqual(motivos(conferir({ o_que_fazer: { texto: 'Volte o prazo de RJ.', fatos: ['E3'] } })), ['nome']);
  assert.deepEqual(motivos(conferir({ por_que: { texto: 'A causa está comprovada.', fatos: ['E2'] } }, { inconclusivo: true })), ['certeza']);
});

test('resposta vazia ou quebrada é recusada', () => {
  assert.equal(conferirTexto(null, PROVAS).aprovado, false);
});

test('o tema lido pela IA é comparado com o que o banco sabe do pedido', () => {
  const lote = [{ pedido_id: 1, recebeu: false, atrasou: true }, { pedido_id: 2, recebeu: true, atrasou: false }, { pedido_id: 3, recebeu: true, atrasou: false }];
  const resposta = { choices: [{ message: { content: JSON.stringify({ temas: ['nao_recebeu', 'nao_recebeu', 'produto_ruim'] }) } }] };
  assert.deepEqual(conferirTemas(resposta, lote).map((x) => x.bate), [true, false, null]);
  assert.deepEqual(conferirTemas({ error: 'fora do ar' }, lote), []);
});
