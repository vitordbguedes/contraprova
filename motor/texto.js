// @ts-check
import { data } from './base.js';
import { AREAS, CATEGORIAS, EVENTOS, FATORES, PAGAMENTOS } from './nomes.js';

/**
 * Transforma o laudo em frases com número. Estas frases são as evidências: é só com elas que
 * a IA escreve, e é contra elas que o texto da IA é conferido.
 *
 * @typedef {import('./nomes.js').Idioma} Idioma
 * @typedef {{ id: string, texto: string }} Evidencia
 */

/** @param {[string, string]} par @param {Idioma} i */
const n = (par, i) => par[i === 'pt' ? 0 : 1];
/** @param {number} x @param {Idioma} i @param {number} [casas] */
export const numero = (x, i, casas = 0) => x.toLocaleString(i === 'pt' ? 'pt-BR' : 'en-US', { minimumFractionDigits: casas, maximumFractionDigits: casas });
/** @param {number} x @param {Idioma} i @param {number} [casas] */
const pct = (x, i, casas = 1) => `${numero(100 * x, i, casas)}%`;
/** @param {number} dia @param {Idioma} i */
export const dataCurta = (dia, i) => {
  const [a, m, d] = data(dia).split('-');
  return i === 'pt' ? `${d}/${m}/${a}` : `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(m) - 1]} ${Number(d)}, ${a}`;
};
/** @param {string[]} v @param {Idioma} i */
export const juntar = (v, i) => (v.length < 2 ? v.join('') : `${v.slice(0, -1).join(', ')} ${i === 'pt' ? 'e' : 'and'} ${v[v.length - 1]}`);

/** Valor de uma métrica na unidade dela. @param {string} metrica @param {number} v @param {Idioma} i */
export function valor(metrica, v, i) {
  if (metrica === 'pedidos') return numero(v, i);
  if (metrica === 'receita') return `R$ ${numero(v, i)}`;
  if (metrica === 'tempo') return `${numero(v, i, 1)} ${i === 'pt' ? 'dias' : 'days'}`;
  return pct(v, i);
}

/**
 * Nome de um recorte.
 * @param {import('./onde.js').Filtro[]} filtros
 * @param {import('./base.js').Dicionario} dic
 * @param {Idioma} i
 */
export function lugar(filtros, dic, i) {
  const pt = i === 'pt';
  return filtros.filter((f) => f.valores.length).map(({ dimensao, valores }) => {
    if (dimensao === 'rota') return valores.length > 1 ? (pt ? 'todas as rotas' : 'all routes') : valores[0] ? (pt ? 'entregas entre estados' : 'deliveries between states') : pt ? 'entregas dentro do estado' : 'deliveries within the state';
    const nomes = valores.map((v) => dic[dimensao][v]);
    if (dimensao === 'uf') return juntar(nomes, i);
    if (dimensao === 'ufLoja') return pt ? `lojas de ${juntar(nomes, i)}` : `stores in ${juntar(nomes, i)}`;
    if (dimensao === 'loja') return `${pt ? (nomes.length > 1 ? 'lojas' : 'loja') : nomes.length > 1 ? 'stores' : 'store'} ${juntar(nomes, i)}`;
    const tabela = dimensao === 'categoria' ? CATEGORIAS : PAGAMENTOS;
    return juntar(nomes.map((x) => n(tabela[x] ?? [x, x], i)), i);
  }).join(', ');
}

const FRASE_VALOR = /** @type {Record<string, [(v: string) => string, (v: string) => string]>} */ ({
  pedidos: [(v) => `foram ${v} pedidos`, (v) => `there were ${v} orders`],
  receita: [(v) => `a receita foi de ${v}`, (v) => `revenue was ${v}`],
  aprovacao: [(v) => `${v} dos pagamentos levaram mais de 24 horas para aprovar`, (v) => `${v} of payments took more than 24 hours to approve`],
  tempo: [(v) => `a entrega levou ${v} em média`, (v) => `delivery took ${v} on average`],
  atraso: [(v) => `${v} das entregas chegaram depois do prazo`, (v) => `${v} of deliveries arrived after the promised date`],
  detracao: [(v) => `${v} das avaliações foram nota 1 ou 2`, (v) => `${v} of reviews gave 1 or 2 stars`],
});
const DO_QUE = /** @type {Record<string, [string, string]>} */ ({
  pedidos: ['dos pedidos', 'of orders'], receita: ['da receita', 'of revenue'], aprovacao: ['dos pagamentos', 'of payments'],
  tempo: ['das entregas', 'of deliveries'], atraso: ['das entregas', 'of deliveries'], detracao: ['das avaliações', 'of reviews'],
});

/** @param {string} nome @param {number} v @param {Idioma} i */
function medida(nome, v, i) {
  if (['preparo', 'transito', 'promessa'].includes(nome)) return `${numero(v, i, 1)} ${i === 'pt' ? 'dias' : 'days'}`;
  if (nome === 'ticket') return `R$ ${numero(v, i)}`;
  if (nome === 'pedidos' || nome === 'lojas') return numero(v, i);
  if (nome === 'venda_por_loja') return numero(v, i, 1);
  return pct(v, i);
}

/**
 * As evidências do laudo, em frases curtas.
 * @param {import('./casos.js').Laudo} l
 * @param {import('./base.js').Dicionario} dic
 * @param {Idioma} i
 * @returns {Evidencia[]}
 */
export function evidencias(l, dic, i) {
  const pt = i === 'pt', m = l.metrica, onde = lugar(l.onde.filtros, dic, i);
  const v = /** @param {number} x */ (x) => valor(m, x, i);
  const semana = dataCurta(l.leitura.semana * 7, i);
  const prova = Object.fromEntries(l.provas.map((p) => [p.id, p]));
  /** @type {string[]} */
  const f = [];
  const diz = /** @param {string} a @param {string} b */ (a, b) => f.push(pt ? a : b);
  const em = l.nivel === 'recorte' ? (pt ? `, em ${onde}` : `, for ${onde}`) : '';
  diz(`Na semana de ${semana}${em}, ${FRASE_VALOR[m][0](v(l.leitura.valor))}. O esperado era ${v(l.leitura.esperado)}, com faixa de ${v(l.leitura.inferior)} a ${v(l.leitura.superior)}.`,
    `In the week of ${semana}${em}, ${FRASE_VALOR[m][1](v(l.leitura.valor))}. The expected value was ${v(l.leitura.esperado)}, with a range of ${v(l.leitura.inferior)} to ${v(l.leitura.superior)}.`);
  if (l.nivel === 'recorte') diz(`O total do país ficou na faixa: ${v(l.total.valor)}, para ${v(l.total.esperado)} esperado.`, `The national total stayed in range: ${v(l.total.valor)}, against ${v(l.total.esperado)} expected.`);

  if (l.onde.escopo === 'localizada') {
    const sem = prova.sem_ele.numeros.sem;
    if (l.nivel === 'total') diz(`O grupo ${onde} concentra ${pct(Math.min(1, l.onde.explica), i, 0)} do desvio, com ${pct(l.onde.peso, i, 0)} ${n(DO_QUE[m], i)}.`, `The group ${onde} holds ${pct(Math.min(1, l.onde.explica), i, 0)} of the deviation, with ${pct(l.onde.peso, i, 0)} ${n(DO_QUE[m], i)}.`);
    if (sem) diz(`Sem esse grupo, o indicador fica em ${v(sem.valor)}, com faixa de ${v(sem.inferior)} a ${v(sem.superior)}.`, `Without that group, the indicator is ${v(sem.valor)}, with a range of ${v(sem.inferior)} to ${v(sem.superior)}.`);
  } else if (l.onde.escopo === 'geral') {
    const a = prova.resto.numeros.amplitude;
    diz(`A mudança aparece em ${a.uf.mesmoLado} de ${a.uf.total} estados e em ${a.categoria.mesmoLado} de ${a.categoria.total} categorias com volume, então não há um lugar só para apontar.`,
      `The change shows up in ${a.uf.mesmoLado} of ${a.uf.total} states and ${a.categoria.mesmoLado} of ${a.categoria.total} categories with volume, so there is no single place to point at.`);
  } else diz('Nenhum grupo mudou por conta própria: o que mudou foi o peso de cada grupo no total.', 'No group changed on its own: what changed was the weight of each group in the total.');

  if (l.onde.escopo !== 'mistura') for (const x of l.como.fatores.slice(0, 3)) {
    const nome = n(FATORES[x.nome], i), de = medida(x.nome, x.antes, i), para = medida(x.nome, x.agora, i), quanto = pct(x.fracao, i, 0);
    if (x.fracao <= -0.02) diz(`${nome[0].toUpperCase()}${nome.slice(1)}: de ${de} para ${para}, o que puxou ${pct(-x.fracao, i, 0)} para o lado contrário.`, `${nome[0].toUpperCase()}${nome.slice(1)}: from ${de} to ${para}, which pulled ${pct(-x.fracao, i, 0)} the other way.`);
    else if (x.fracao >= 0.02) diz(`${nome[0].toUpperCase()}${nome.slice(1)}: de ${de} para ${para}, o que responde por ${quanto} da mudança.`, `${nome[0].toUpperCase()}${nome.slice(1)}: from ${de} to ${para}, which accounts for ${quanto} of the change.`);
    else diz(`${nome[0].toUpperCase()}${nome.slice(1)}: de ${de} para ${para}, quase sem efeito.`, `${nome[0].toUpperCase()}${nome.slice(1)}: from ${de} to ${para}, with almost no effect.`);
  }
  const causa = prova.resto.numeros.causa;
  if (causa?.tambem) {
    const nome = n(FATORES[causa.fator], i);
    diz(`Fora desse grupo o ${nome} também mudou, de ${medida(causa.fator, causa.resto.antes, i)} para ${medida(causa.fator, causa.resto.agora, i)}. O efeito apareceu primeiro em ${onde}, mas a causa está em todos.`,
      `Outside that group the ${nome} also changed, from ${medida(causa.fator, causa.resto.antes, i)} to ${medida(causa.fator, causa.resto.agora, i)}. The effect showed up first in ${onde}, but the cause is everywhere.`);
  }

  for (const x of l.dado.falhas) {
    if (x.tipo === 'buraco') {
      const dias = juntar((x.dias ?? []).map((d) => dataCurta(d.dia, i)), i);
      diz(`Quase não houve registro em ${dias}: ${numero(x.observado, i)} eventos, para ${numero(x.esperado, i)} esperados.`, `There was almost no record on ${dias}: ${numero(x.observado, i)} events, against ${numero(x.esperado, i)} expected.`);
    } else if (x.tipo === 'cronologia') diz(`${numero(x.pedidos ?? 0, i)} pedidos têm datas impossíveis, com a postagem antes da aprovação do pagamento: ${pct(x.observado, i)} da semana, para ${pct(x.esperado, i)} no normal.`, `${numero(x.pedidos ?? 0, i)} orders have impossible dates, shipped before the payment was approved: ${pct(x.observado, i)} of the week, against ${pct(x.esperado, i)} normally.`);
    else if (x.tipo === 'repetidos') diz(`${numero(x.pedidos ?? 0, i)} pedidos estão gravados em dobro: ${pct(x.observado, i)} da semana.`, `${numero(x.pedidos ?? 0, i)} orders are recorded twice: ${pct(x.observado, i)} of the week.`);
    else diz(`Em ${pct(x.observado, i)} dos pedidos o valor pago não bate com o valor vendido, para ${pct(x.esperado, i)} no normal.`, `In ${pct(x.observado, i)} of orders the amount paid does not match the amount sold, against ${pct(x.esperado, i)} normally.`);
  }
  if (l.dado.passo?.medido) diz(`Na etapa seguinte, ${pct(l.dado.passo.observado, i)} dos pedidos foram postados em até 3 dias, para ${pct(l.dado.passo.esperado, i)} esperado: a operação ${l.dado.passo.mudou ? 'sentiu' : 'não sentiu'}.`, `In the next step, ${pct(l.dado.passo.observado, i)} of orders shipped within 3 days, against ${pct(l.dado.passo.esperado, i)} expected: the operation ${l.dado.passo.mudou ? 'felt it' : 'did not feel it'}.`);
  if (!l.dado.falhas.length) diz('O registro da semana está inteiro: nenhum dia vazio e nenhuma data impossível.', 'The records for the week are complete: no empty day and no impossible date.');

  const eventos = juntar(l.calendario.eventos.map((e) => n(EVENTOS[e], i)), i);
  if (l.calendario.explica) diz(`A semana tem ${eventos}. Sem os dias da data, o indicador volta para a faixa.`, `The week has ${eventos}. Without those days, the indicator returns to the range.`);
  else if (eventos) diz(l.calendario.medido ? `A semana tem ${eventos}, mas sem os dias da data o desvio continua.` : `A semana está perto de ${eventos}. Sem um ano anterior para comparar, não dá para medir quanto a data pesa.`, l.calendario.medido ? `The week has ${eventos}, but without those days the deviation remains.` : `The week is close to ${eventos}. Without a previous year to compare, its weight cannot be measured.`);

  const a = l.acao.numeros;
  if (l.acao.acao === 'rever_prazo') {
    diz(`Com prazo de ${a.prazoSugerido} dias no lugar de ${numero(a.prazoAgora, i)}, ${pct(a.atrasoComSugerido, i)} dessas mesmas entregas atrasariam, e não ${pct(a.atrasoAgora, i)}.`, `With a promise of ${a.prazoSugerido} days instead of ${numero(a.prazoAgora, i)}, ${pct(a.atrasoComSugerido, i)} of these same deliveries would be late, not ${pct(a.atrasoAgora, i)}.`);
    if (a.proximos?.length) diz(`Já não cabem no prazo atual: ${juntar(a.proximos.slice(0, 4).map((/** @type {any} */ x) => dic.uf[x.uf]), i)}.`, `Already too tight for the current promise: ${juntar(a.proximos.slice(0, 4).map((/** @type {any} */ x) => dic.uf[x.uf]), i)}.`);
  } else if (l.acao.acao === 'cobrar_transporte') diz(`Há ${numero(a.naRua, i)} pedidos na rua: ${numero(a.vencidos, i)} já passaram do prazo e ${numero(a.vencendo, i)} vencem em até 3 dias.`, `There are ${numero(a.naRua, i)} orders in transit: ${numero(a.vencidos, i)} are already late and ${numero(a.vencendo, i)} are due within 3 days.`);
  else if (l.acao.acao === 'destravar_postagem') diz(`Há ${numero(a.parados, i)} pedidos pagos há 4 dias ou mais sem postagem.`, `There are ${numero(a.parados, i)} orders paid for 4 days or more and not shipped.`);
  else if (l.acao.acao === 'procurar_quem_nao_recebeu') diz(`Dos ${numero(a.detratores, i)} clientes que deram nota 1 ou 2, ${numero(a.semReceber, i)} ainda não tinham recebido o pedido.`, `Of the ${numero(a.detratores, i)} customers who gave 1 or 2 stars, ${numero(a.semReceber, i)} had not received the order yet.`);
  else if (l.acao.acao === 'falar_com_lojas' && a.pararam) diz(`${numero(a.pararam, i)} lojas que vendiam toda semana não venderam nada. Juntas faziam ${numero(a.vendiam, i)} pedidos por semana.`, `${numero(a.pararam, i)} stores that sold every week sold nothing. Together they made ${numero(a.vendiam, i)} orders a week.`);

  const vezes = prova.repete.numeros.vezes;
  diz(['A explicação não se repetiu quando os pedidos foram divididos em duas metades.', 'A explicação se repetiu em só uma das duas metades dos pedidos.', 'A mesma explicação apareceu nas duas metades dos pedidos, separadas ao meio.'][vezes],
    ['The explanation did not repeat when the orders were split in two halves.', 'The explanation repeated in only one of the two halves of the orders.', 'The same explanation showed up in both halves of the orders.'][vezes]);
  return f.map((texto, k) => ({ id: `E${k + 1}`, texto }));
}

/** O parecer em uma linha. @param {import('./casos.js').Laudo} l @param {import('./base.js').Dicionario} dic @param {Idioma} i */
export function titulo(l, dic, i) {
  const pt = i === 'pt', onde = lugar(l.onde.filtros, dic, i), local = l.onde.escopo === 'localizada', subiu = l.leitura.sentido === 'acima';
  const varios = l.onde.filtros.length === 1 && l.onde.filtros[0].valores.length > 1;
  const em = local ? (pt ? ` em ${onde}` : ` in ${onde}`) : pt ? ' no país todo' : ' nationwide';
  if (l.parecer.firmeza === 'inconclusiva') return pt ? 'Ainda não dá para afirmar a causa' : 'The cause cannot be stated yet';
  const t = /** @type {Record<string, [string, string]>} */ ({
    registro: ['O registro falhou, o negócio não mudou', 'The records failed, the business did not change'],
    calendario: [`Pico de ${juntar(l.calendario.eventos.map((e) => EVENTOS[e][0]), i)}, já esperado`, `${juntar(l.calendario.eventos.map((e) => EVENTOS[e][1]), i)} peak, as expected`],
    promessa: l.parecer.causaEspalhada ? [`O prazo prometido encurtou no país todo e ${onde} ${varios ? 'sentiram' : 'sentiu'} primeiro`, `The promised time got shorter nationwide and ${onde} felt it first`] : [`O prazo prometido encurtou${em}`, `The promised time got shorter${em}`],
    transito: subiu ? [`O transporte ficou mais lento${em}`, `Transport got slower${em}`] : [`O transporte ficou mais rápido${em}`, `Transport got faster${em}`],
    preparo: subiu ? [`As lojas demoraram mais para postar${local ? `: ${onde}` : ''}`, `Stores took longer to ship${local ? `: ${onde}` : ''}`] : ['As lojas postaram mais rápido', 'Stores shipped faster'],
    entrega: subiu ? [`A nota caiu porque o pedido não chegou${local ? ` (${onde})` : ''}`, `Scores fell because orders did not arrive${local ? ` (${onde})` : ''}`] : ['A nota subiu porque o pedido chegou', 'Scores rose because orders arrived'],
    experiencia: subiu ? [`A nota caiu sem culpa da entrega${em}`, `Scores fell and delivery is not to blame${em}`] : ['A nota subiu com a mesma entrega', 'Scores rose with the same delivery'],
    lentidao: subiu ? [`A aprovação do pagamento ficou mais lenta: ${onde || 'todos os meios'}`, `Payment approval got slower: ${onde || 'all methods'}`] : ['A aprovação do pagamento ficou mais rápida', 'Payment approval got faster'],
    meio: ['Mudou o meio de pagamento, não a aprovação', 'The payment mix changed, not the approval'],
    mistura: ['Mudou o peso de cada grupo, não o desempenho', 'The mix changed, not the performance'],
    ticket: subiu ? [`O valor médio do pedido subiu${em}`, `Average order value went up${em}`] : [`O valor médio do pedido caiu${em}`, `Average order value fell${em}`],
    pedidos: subiu ? [local ? `Venda nova: ${onde}` : 'Vieram mais pedidos no país todo', local ? `New sales: ${onde}` : 'More orders nationwide'] : [`Vieram menos pedidos${em}`, `Fewer orders${em}`],
    lojas: subiu ? [`Mais lojas venderam${em}`, `More stores made sales${em}`] : [`Menos lojas venderam${em}`, `Fewer stores made sales${em}`],
    venda_por_loja: subiu ? [`Cada loja vendeu mais${em}`, `Each store sold more${em}`] : [`Cada loja vendeu menos${em}`, `Each store sold less${em}`],
    mais_de_uma: ['Mais de uma causa ao mesmo tempo', 'More than one cause at once'],
  });
  return n(t[l.parecer.causa] ?? t.mais_de_uma, i);
}

/** O que fazer, em uma frase. @param {import('./casos.js').Laudo} l @param {import('./base.js').Dicionario} dic @param {Idioma} i */
export function fazer(l, dic, i) {
  const a = l.acao.numeros, onde = lugar(l.onde.filtros, dic, i);
  const x = /** @param {number} v */ (v) => numero(v ?? 0, i);
  const t = /** @type {Record<string, [string, string]>} */ ({
    rever_prazo: [`Voltar o prazo de ${onde} para ${a.prazoSugerido} dias e parar de encurtar nos outros estados.`, `Set the promise for ${onde} back to ${a.prazoSugerido} days and stop shortening it in the other states.`],
    cobrar_transporte: [`Avisar os ${x(a.vencidos + a.vencendo)} clientes fora ou perto do prazo e abrir ocorrência com a transportadora.`, `Warn the ${x(a.vencidos + a.vencendo)} customers past or near the promised date and open a case with the carrier.`],
    destravar_postagem: [`Cobrar a postagem dos ${x(a.parados)} pedidos parados, começando pelas lojas com mais fila.`, `Chase the ${x(a.parados)} orders waiting to ship, starting with the stores with the longest queue.`],
    abrir_chamado_pagamento: ['Abrir chamado com a operadora de pagamento, com os horários da demora.', 'Open a ticket with the payment provider, with the times of the delay.'],
    acompanhar_meio: ['Acompanhar a troca de meio de pagamento por mais uma semana.', 'Follow the payment mix for one more week.'],
    reprocessar_registro: ['Não mexer na operação. Corrigir o registro e refazer o indicador.', 'Leave the operation alone. Fix the records and recompute the indicator.'],
    procurar_quem_nao_recebeu: [`Procurar os ${x(a.semReceber)} clientes que avaliaram mal e ainda esperam o pedido.`, `Contact the ${x(a.semReceber)} customers who scored low and are still waiting.`],
    revisar_produto: [`Revisar anúncio e qualidade: ${onde || 'categorias com mais notas baixas'}.`, `Review listing and quality: ${onde || 'categories with the most low scores'}.`],
    conferir_preco: [`Conferir o preço cadastrado: ${onde || 'todas as categorias'}.`, `Check the listed price: ${onde || 'all categories'}.`],
    falar_com_lojas: [a.pararam ? `Falar com as ${x(a.pararam)} lojas que pararam de vender e procurar uma causa de fora.` : 'Falar com as maiores lojas e procurar uma causa de fora.', a.pararam ? `Talk to the ${x(a.pararam)} stores that stopped selling and look for an outside cause.` : 'Talk to the largest stores and look for an outside cause.'],
    guardar_para_o_proximo_ano: ['Nada a corrigir. Guardar a curva para planejar a próxima data.', 'Nothing to fix. Keep the curve to plan the next date.'],
    acompanhar_mistura: ['Acompanhar o peso de cada grupo por mais uma semana.', 'Follow the weight of each group for one more week.'],
    investigar_a_mao: ['Investigar à mão, a partir do que já foi descartado.', 'Investigate by hand, starting from what has been ruled out.'],
    entender_o_ganho: ['Nada a corrigir. Registrar o que melhorou e ver se dá para manter.', 'Nothing to fix. Record what improved and see if it can be kept.'],
  });
  return n(t[l.acao.acao], i);
}

/** Resumo pronto, sem IA. É o que vai para a pessoa quando o texto da IA não passa na conferência. @param {import('./casos.js').Laudo} l @param {import('./base.js').Dicionario} dic @param {Idioma} i */
export function resumir(l, dic, i) {
  const e = evidencias(l, dic, i);
  return `${titulo(l, dic, i)}. ${e[0].texto} ${fazer(l, dic, i)} ${i === 'pt' ? 'Responsável' : 'Owner'}: ${n(AREAS[l.acao.area], i)}, ${i === 'pt' ? 'prazo de' : 'due in'} ${l.acao.prazoDias} ${i === 'pt' ? (l.acao.prazoDias > 1 ? 'dias' : 'dia') : l.acao.prazoDias > 1 ? 'days' : 'day'}.`;
}
