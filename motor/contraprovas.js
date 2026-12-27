// @ts-check
import { eventosEntre } from './calendario.js';
import { LARGURA, reler } from './carta.js';
import { linhasPorSemana, serieSemanal } from './catalogo.js';
import { acharComo } from './como.js';
import { conferirDado } from './dado.js';
import { CHAVE, DIMENSOES, acharOnde, celulasDe, filtrar, medirRecorte } from './onde.js';

/**
 * As contraprovas. Cada uma é uma pergunta feita para derrubar a explicação.
 *
 * passou: a explicação sobreviveu à pergunta.
 * derrubou: a leitura óbvia caiu aqui, e o parecer mudou por causa disso.
 * ressalva: não dá para responder com estes dados, ou a resposta ficou no meio do caminho.
 * fora: a pergunta não cabe neste caso.
 *
 * @typedef {'dado'|'acaso'|'calendario'|'tamanho'|'sem_ele'|'resto'|'regua'|'repete'} IdProva
 * @typedef {'passou'|'derrubou'|'ressalva'|'fora'} Resultado
 * @typedef {{ id: IdProva, resultado: Resultado, numeros: Record<string, any> }} Prova
 */

/** O que uma pessoa com pressa concluiria: o maior pedaço levou a culpa, pelo motivo de sempre. */
const MOTIVO_DE_SEMPRE = /** @type {Record<import('./catalogo.js').NomeMetrica, import('./como.js').NomeFator>} */ ({
  pedidos: 'venda_por_loja', receita: 'pedidos', aprovacao: 'lentidao', tempo: 'transito', atraso: 'transito', detracao: 'experiencia',
});

/**
 * @param {import('./base.js').Base} base
 * @param {import('./catalogo.js').Metrica} metrica
 * @param {import('./carta.js').Leitura} leitura
 */
export function leituraObvia(base, metrica, leitura) {
  const linhas = linhasPorSemana(base, metrica);
  const agora = linhas.get(leitura.semana) ?? [], antes = leitura.referencia.map((s) => linhas.get(s) ?? []);
  const dimensao = metrica.nome === 'aprovacao' ? 'pagamento' : 'uf';
  const r = celulasDe(base, metrica, (i) => CHAVE[dimensao](base, i), agora, antes, leitura.esperado);
  const sinal = leitura.sentido === 'acima' ? 1 : -1;
  const ordem = [...(r?.celulas ?? [])].sort((a, b) => sinal * (b.observado - b.esperado - (a.observado - a.esperado)));
  const total = ordem.reduce((s, c) => s + c.observado - c.esperado, 0);
  const topo = ordem[0];
  const volume = metrica.tipo === 'soma';
  return {
    onde: { dimensao, valores: topo ? [topo.valor] : [] },
    como: MOTIVO_DE_SEMPRE[metrica.nome],
    contribui: topo && total ? (topo.observado - topo.esperado) / total : 0,
    peso: topo ? (volume ? topo.esperado / (r?.celulas.reduce((s, c) => s + c.esperado, 0) || 1) : topo.n / agora.length) : 0,
  };
}

/**
 * O calendário explica? Tira da conta os dias sob influência da data, na semana e na
 * referência, e lê a carta de novo. Se o que sobra está na faixa, a data explica.
 * @param {import('./base.js').Base} base
 * @param {import('./catalogo.js').Metrica} metrica
 * @param {import('./carta.js').Leitura} leitura
 */
export function testarCalendario(base, metrica, leitura) {
  const de = leitura.semana * 7;
  const vale = /** @param {import('./calendario.js').Evento} e */ (e) => {
    if (metrica.tipo !== 'soma') return e.tipo === 'feriado';
    return e.tipo === (leitura.sentido === 'acima' ? 'comercial' : 'feriado');
  };
  const eventos = eventosEntre(de, de + 6).filter(vale);
  if (!eventos.length) return { eventos: [], medido: true, explica: false, semOsDias: null };
  const dias = new Set();
  for (const e of eventos) for (let d = Math.max(de, e.dia - e.antes); d <= Math.min(de + 6, e.dia + e.depois); d++) dias.add(d % 7);
  const ids = [...new Set(eventos.map((e) => e.id))];
  if (dias.size > 5) return { eventos: ids, medido: false, explica: false, semOsDias: null };
  const semOsDias = reler(metrica, serieSemanal(base, metrica, leitura.semana, (i) => !dias.has(base[metrica.dia][i] % 7)), leitura);
  return { eventos: ids, medido: !!semOsDias, explica: voltou(semOsDias, leitura), semOsDias };
}

/** @typedef {{ causa: string, alcance: 'localizada'|'geral'|'mistura', firmeza: 'firme'|'ressalva'|'inconclusiva', faltou: IdProva[] }} Parecer */

/**
 * Investiga uma semana fora da faixa, do dado ao parecer.
 *
 * @param {import('./base.js').Base} base o que se sabia no fim da semana, com 30 semanas de histórico
 * @param {import('./catalogo.js').Metrica} metrica
 * @param {import('./carta.js').Leitura} leitura
 */
export function investigar(base, metrica, leitura) {
  const obvia = leituraObvia(base, metrica, leitura);
  const dado = conferirDado(base, metrica, leitura);
  const calendario = testarCalendario(base, metrica, leitura);
  const onde = acharOnde(base, metrica, leitura);
  const como = acharComo(base, metrica, leitura, filtrar(base, onde.filtros.filter((f) => f.valores.length)));
  return concluir(base, metrica, leitura, { obvia, dado, calendario, onde, como });
}

/**
 * Aplica as contraprovas ao que foi achado e fecha o parecer.
 * @param {import('./base.js').Base} base
 * @param {import('./catalogo.js').Metrica} metrica
 * @param {import('./carta.js').Leitura} leitura
 * @param {{ obvia: ReturnType<typeof leituraObvia>, dado: import('./dado.js').Conferencia, calendario: ReturnType<typeof testarCalendario>, onde: import('./onde.js').Onde, como: import('./como.js').Como }} achado
 */
export function concluir(base, metrica, leitura, { obvia, dado, calendario, onde, como }) {
  const localizada = onde.escopo === 'localizada';
  const dentro = filtrar(base, onde.filtros.filter((f) => f.valores.length));
  const semEle = localizada ? reler(metrica, serieSemanal(base, metrica, leitura.semana, (i) => !dentro(i)), leitura) : null;
  const repete = repetir(base, metrica, leitura, onde, como);

  const mesmoLugar = localizada && onde.filtros[0].dimensao === obvia.onde.dimensao
    && onde.filtros[0].valores.length === 1 && onde.filtros[0].valores[0] === obvia.onde.valores[0];
  // "resto" é o grupo de controle: quem não está no recorte
  const seguiuIgual = localizada ? !!onde.resto?.parado : false;

  /** @type {Prova[]} */
  const provas = [
    { id: 'dado', resultado: dado.explica ? 'derrubou' : dado.falhas.length ? 'ressalva' : 'passou', numeros: { falhas: dado.falhas, passo: dado.passo, corrigido: resumo(dado.corrigido) } },
    { id: 'acaso', resultado: 'passou', numeros: { desvios: leitura.desvios, limite: LARGURA, valor: leitura.valor, inferior: leitura.inferior, superior: leitura.superior } },
    { id: 'calendario', resultado: calendario.explica ? 'derrubou' : calendario.medido ? 'passou' : 'ressalva', numeros: { eventos: calendario.eventos, semOsDias: resumo(calendario.semOsDias) } },
    { id: 'tamanho', resultado: mesmoLugar ? 'passou' : 'derrubou', numeros: { ...obvia } },
    { id: 'sem_ele', resultado: !localizada ? 'fora' : voltou(semEle, leitura) ? 'passou' : 'ressalva', numeros: { sem: resumo(semEle) } },
    { id: 'resto', resultado: localizada ? (seguiuIgual ? 'passou' : 'ressalva') : 'derrubou', numeros: { resto: onde.resto, amplitude: localizada ? null : amplitude(onde, leitura) } },
    { id: 'regua', resultado: como.principal === 'promessa' || onde.escopo === 'mistura' ? 'derrubou' : 'passou', numeros: { fatores: como.fatores } },
    { id: 'repete', resultado: repete.vezes === 2 ? 'passou' : 'ressalva', numeros: repete },
  ];
  return { metrica: metrica.nome, leitura, obvia, dado, calendario, onde, como, provas, parecer: fechar({ dado, calendario, onde, como, provas, repete }) };
}

/** @param {{ dado: import('./dado.js').Conferencia, calendario: ReturnType<typeof testarCalendario>, onde: import('./onde.js').Onde, como: import('./como.js').Como, provas: Prova[], repete: { vezes: number } }} a @returns {Parecer} */
function fechar({ dado, calendario, onde, como, provas, repete }) {
  const faltou = provas.filter((p) => p.resultado === 'ressalva').map((p) => p.id);
  if (dado.explica) return { causa: 'registro', alcance: onde.escopo, firmeza: 'firme', faltou: [] };
  if (calendario.explica) return { causa: 'calendario', alcance: 'geral', firmeza: 'firme', faltou: [] };
  const causa = onde.escopo === 'mistura' ? 'mistura' : como.principal ?? 'mais_de_uma';
  // sem repetir em nenhuma das metades, ou sem lugar e sem mecanismo, não há o que afirmar
  const sozinha = onde.escopo === 'geral' && !como.principal;
  const firmeza = repete.vezes === 0 || sozinha ? 'inconclusiva' : faltou.includes('repete') || faltou.includes('sem_ele') && onde.escopo === 'localizada' ? 'ressalva' : 'firme';
  return { causa, alcance: onde.escopo, firmeza, faltou };
}

/**
 * A conta se repete? Procura a explicação com metade dos pedidos e confirma na outra metade,
 * nos dois sentidos. Explicação que só existe em uma metade é sorte.
 * @param {import('./base.js').Base} base
 * @param {import('./catalogo.js').Metrica} metrica
 * @param {import('./carta.js').Leitura} leitura
 * @param {import('./onde.js').Onde} onde
 * @param {import('./como.js').Como} como
 */
function repetir(base, metrica, leitura, onde, como) {
  let vezes = 0;
  const explicado = [];
  for (const metade of [0, 1]) {
    const aqui = /** @param {number} i */ (i) => (i & 1) === metade, la = /** @param {number} i */ (i) => (i & 1) !== metade;
    const meia = metrica.tipo === 'soma' ? { ...leitura, valor: leitura.valor / 2, esperado: leitura.esperado / 2 } : leitura;
    const achado = acharOnde(base, metrica, meia, aqui);
    let igual;
    if (onde.escopo === 'localizada') {
      // o recorte achado aqui precisa explicar o desvio lá, com o resto parado
      const filtros = achado.escopo === 'localizada' ? achado.filtros.slice(0, 1) : [];
      const m = filtros.length ? medirRecorte(base, metrica, leitura, filtros, la) : null;
      igual = !!m && m.explica >= 0.5 && m.contagio <= 0.5 && filtros[0].dimensao === onde.filtros[0].dimensao;
      explicado.push(m?.explica ?? 0);
    } else {
      igual = achado.escopo === onde.escopo;
    }
    const f = filtrar(base, onde.filtros.filter((x) => x.valores.length));
    const c = acharComo(base, metrica, leitura, (i) => aqui(i) && f(i));
    if (igual && c.principal === como.principal) vezes++;
  }
  return { vezes, explicado };
}

/** Em quantos lugares o indicador andou para o mesmo lado, entre os que têm volume. @param {import('./onde.js').Onde} onde @param {import('./carta.js').Leitura} leitura */
function amplitude(onde, leitura) {
  const sobe = leitura.sentido === 'acima';
  return Object.fromEntries(DIMENSOES.filter((d) => d === 'uf' || d === 'categoria').map((d) => {
    const v = onde.varreduras.find((x) => x.dimensao === d);
    const c = (v?.celulas ?? []).filter((x) => x.n >= 10 || x.n0 >= 80);
    return [d, { total: c.length, mesmoLado: c.filter((x) => (sobe ? x.observado > x.esperado : x.observado < x.esperado)).length }];
  }));
}

/**
 * A releitura voltou ao normal: está na faixa e perdeu pelo menos metade do desvio.
 * @param {import('./carta.js').Leitura | null} nova
 * @param {import('./carta.js').Leitura} antiga
 */
export const voltou = (nova, antiga) => !!nova && !nova.fora && Math.abs(nova.desvios) <= Math.abs(antiga.desvios) / 2;

/** @param {import('./carta.js').Leitura | null} l */
const resumo = (l) => l && { valor: l.valor, esperado: l.esperado, inferior: l.inferior, superior: l.superior, desvios: l.desvios, fora: l.fora };
