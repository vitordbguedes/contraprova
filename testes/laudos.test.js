// @ts-check
// Casos reais da base. Cada um protege uma decisão do motor.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dicionario, estados, historia, laudoDe } from './apoio.js';

test('atraso de agosto de 2018: SP e PR sentiram, mas o prazo encurtou no país todo', () => {
  const l = laudoDe('atraso', 84);
  assert.deepEqual(estados(l).sort(), ['PR', 'SP']);
  assert.equal(l.parecer.causa, 'promessa');
  assert.equal(l.parecer.causaEspalhada, true);
  assert.equal(l.parecer.firmeza, 'firme');
  // a contraprova da ação: as mesmas entregas, com 16 dias de prazo
  assert.equal(l.acao.acao, 'rever_prazo');
  assert.equal(l.acao.numeros.prazoSugerido, 16);
  assert.ok(l.acao.numeros.atrasoComSugerido < 0.03 && l.acao.numeros.atrasoAgora > 0.13);
});

test('o caso de agosto abriu em um grupo uma semana antes de o total sair da faixa', () => {
  const caso = historia().casos.find((c) => c.metrica === 'atraso' && c.semanas.includes(84));
  assert.equal(caso?.abriu, 83);
  assert.equal(caso?.laudos[0].nivel, 'recorte');
  assert.equal(caso?.laudos[0].total.fora, false);
});

test('aprovação que dispara por falha de registro não vira chamado para a operadora', () => {
  for (const semana of [68, 78]) {
    const l = laudoDe('aprovacao', semana);
    assert.equal(l.parecer.causa, 'registro', `semana ${semana}`);
    assert.equal(l.acao.acao, 'reprocessar_registro');
    assert.ok(l.dado.falhas.some((f) => f.tipo === 'buraco'));
  }
});

test('a queda da nota em abril de 2018 é de quem não recebeu', () => {
  const l = laudoDe('detracao', 65);
  assert.equal(l.parecer.causa, 'entrega');
  assert.ok(l.acao.numeros.semReceber > 200);
});

test('a Black Friday é explicada pelo calendário, não por uma causa inventada', () => {
  const l = laudoDe('pedidos', 46);
  assert.equal(l.parecer.causa, 'calendario');
  assert.equal(l.acao.acao, 'guardar_para_o_proximo_ano');
});

test('a paralisação dos caminhoneiros aparece como geral, sem um culpado', () => {
  const l = laudoDe('pedidos', 72);
  assert.equal(l.parecer.alcance, 'geral');
  assert.deepEqual(l.onde.filtros.flatMap((f) => f.valores), []);
});

test('uma loja nova explica o salto da receita em agosto de 2017', () => {
  const l = laudoDe('receita', 34);
  const lojas = l.onde.filtros.filter((f) => f.dimensao === 'loja').flatMap((f) => f.valores.map((v) => dicionario.loja[v]));
  assert.equal(lojas.length, 1);
});

test('todo laudo sai com causa, dono, ação e prazo', () => {
  const laudos = historia().casos.flatMap((c) => c.laudos);
  assert.equal(laudos.length, 58);
  for (const l of laudos) {
    assert.ok(l.parecer.causa && l.parecer.firmeza);
    assert.ok(l.acao.area && l.acao.acao && l.acao.prazoDias >= 1);
    assert.equal(l.provas.length, 8);
  }
});

test('os fatores somam a mudança inteira', () => {
  for (const l of historia().casos.flatMap((c) => c.laudos)) {
    const { fatores, total } = l.como;
    if (!fatores.length) continue;
    const soma = fatores.reduce((s, f) => s + f.parcela, 0);
    assert.ok(Math.abs(soma - total) <= 1e-6 * Math.max(1, Math.abs(total)), `${l.metrica} ${l.leitura.semana}: ${soma} e ${total}`);
  }
});
