// @ts-check
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { simularFunil } from '../motor/funil.js';
import { Recusa, investigar, preparar } from '../motor/livre.js';
import { lerTexto, sugerir, tabelar } from '../motor/planilha.js';
import { escrever } from '../site/parecer-livre.js';

/** @typedef {import('../motor/livre.js').Escolha} Escolha */
/** @param {import('../motor/planilha.js').Tabela} t @param {Partial<Escolha>} [mais] @returns {Escolha} */
const escolha = (t, mais = {}) => { const s = sugerir(t); return { tipo: 'soma', data: s.data, valor: s.valor, divisor: -1, dims: s.dims, etapas: s.etapas, melhor: 'sobe', brasil: false, ...mais }; };
const funil = (/** @type {import('../motor/funil.js').Defeito | null} */ defeito, semente = 29) => tabelar(simularFunil({ semente, defeito }));
const DEFEITO = /** @type {const} */ ({ nome: 'conversao', canal: 0, aparelho: 0, forca: 0.45 });

describe('planilha de fora', () => {
  it('lê ponto e vírgula, vírgula decimal, dia/mês/ano, moeda e título em cima', () => {
    const t = lerTexto('Relatório de vendas\n\nData;Canal;Valor;CEP\n13/01/2026;"Busca; paga";R$ 1.234,50;01310\n14/01/2026;E-mail;987,00;04538\n');
    assert.deepEqual(t.colunas.map((c) => c.tipo), ['data', 'texto', 'numero', 'texto']);
    assert.deepEqual(t.colunas[2].valores, [1234.5, 987]);
    assert.equal(t.colunas[1].valores[0], 'Busca; paga');
    assert.equal(t.colunas[0].valores[1] - t.colunas[0].valores[0], 1);
  });

  it('lê vírgula, ponto decimal, mês/dia/ano, percentual e milhar americano', () => {
    const t = lerTexto('Date,Revenue,Rate\n03/14/2026,"1,234.56",12%\n03/15/2026,"2,000.00",8%\n');
    assert.equal(t.ordemDaData, 'mda');
    assert.deepEqual(t.colunas[1].valores, [1234.56, 2000]);
    assert.deepEqual(t.colunas[2].valores, [0.12, 0.08]);
  });

  it('entende o número de série do Excel e o nome do mês', () => {
    assert.equal(tabelar([['Data', 'v'], [42737, 1], [42738, 2]]).colunas[0].valores[0], 0);
    assert.equal(lerTexto('Mês\tv\njan/2026\t10\nfev/2026\t12').colunas[0].tipo, 'data');
  });

  it('acha o canal, o aparelho e o fator do problema plantado', () => {
    const t = funil(DEFEITO), p = preparar(t, escolha(t)), { achado } = investigar(p, p.periodos - 1);
    assert.ok(achado);
    assert.equal(achado.causa, 'lugar');
    assert.deepEqual(achado.onde.filtros.map((f) => f.valores.map((v) => p.valores[f.dimensao][v]).join()).sort(), ['Busca paga', 'Celular']);
    assert.equal(t.colunas[achado.dono?.de ?? -1].nome, 'pedidos');
  });

  it('não acusa nada quando nada mudou', () => {
    const t = funil(null), p = preparar(t, escolha(t));
    assert.equal(investigar(p, p.periodos - 1).achado, null);
  });

  it('funciona com taxa, custo por pedido e contagem', () => {
    const t = funil(DEFEITO), nomes = t.colunas.map((c) => c.nome), k = /** @param {string} n */ (n) => nomes.indexOf(n);
    const taxa = preparar(t, escolha(t, { tipo: 'razao', valor: k('pedidos'), divisor: k('sessoes'), etapas: [] }));
    assert.ok(taxa.percentual);
    assert.ok(investigar(taxa, taxa.periodos - 1).achado);
    const custo = preparar(t, escolha(t, { tipo: 'razao', valor: k('investimento'), divisor: k('pedidos'), etapas: [], melhor: 'desce' }));
    assert.equal(investigar(custo, custo.periodos - 1).achado?.causa, 'lugar');
    const linhas = preparar(t, escolha(t, { tipo: 'contagem', etapas: [] }));
    assert.equal(investigar(linhas, linhas.periodos - 1).achado, null);
  });

  it('culpa o registro quando faltam dias', () => {
    const l = simularFunil({ semente: 3 }), fim = new Set(l.slice(-30).map((x) => x[0]));
    // fica o domingo, para a semana continuar fechada
    const t = tabelar(l.filter((x) => !fim.has(x[0]) || x[0] === l[l.length - 1][0])), p = preparar(t, escolha(t));
    assert.equal(investigar(p, p.periodos - 1).achado?.causa, 'registro');
  });

  it('semana pela metade não vira queda', () => {
    const l = simularFunil({ semente: 3 }), t = tabelar(l.slice(0, -40)), p = preparar(t, escolha(t));
    assert.equal(p.avisos[0].id, 'incompleto');
    assert.equal(p.periodos, 23);
  });

  it('diz o que falta em vez de inventar', () => {
    const motivo = /** @param {string} m */ (m) => (/** @type {unknown} */ e) => e instanceof Recusa && e.motivo === m;
    const curta = tabelar(simularFunil({ semanas: 5 })), semData = lerTexto('a,b\nx,1\ny,2');
    assert.throws(() => preparar(curta, escolha(curta)), motivo('poucoPeriodo'));
    assert.throws(() => preparar(semData, escolha(semData)), motivo('semData'));
  });

  it('escreve o parecer nas três línguas sem buraco', () => {
    for (const defeito of [null, DEFEITO, { ...DEFEITO, canal: null, aparelho: null }]) {
      const t = funil(defeito), p = preparar(t, escolha(t, { brasil: true }));
      for (const i of /** @type {const} */ (['pt', 'en', 'es'])) for (const l of p.leituras) {
        const r = escrever(p, t, investigar(p, l.semana), i);
        assert.doesNotMatch([r.titulo, r.fazer, ...r.evidencias].join(' '), /undefined|NaN|null|Infinity|\{|—/);
      }
    }
  });
});
