// @ts-check
/** O parecer sobre a planilha da pessoa, em palavras. Só fala das colunas que ela trouxe. */
import { inicioDo } from '../motor/livre.js';
import { EVENTOS, nome } from '../motor/nomes.js';
import { dia, num, pct } from './numeros.js';

/** @typedef {import('./copia.js').Idioma} Idioma */
/** @typedef {import('../motor/livre.js').Pronto} Pronto */
/** @typedef {ReturnType<typeof import('../motor/livre.js').investigar>} Exame */

/** @param {Pronto} p @param {import('../motor/planilha.js').Tabela} tabela @param {Exame} exame @param {Idioma} i */
export function escrever(p, tabela, { total, achado }, i) {
  const t = /** @param {string} pt @param {string} en @param {string} es */ (pt, en, es) => ({ pt, en, es })[i];
  const { escolha } = p, col = /** @param {number} k */ (k) => tabela.colunas[k]?.nome ?? '';
  const e = t('e', 'and', 'y'), mes = p.passo === 'mes';
  const listar = /** @param {string[]} l */ (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} ${e} ${l[l.length - 1]}`);
  const indicador = primeira(escolha.tipo === 'contagem' ? t('Quantidade de linhas', 'Number of rows', 'Cantidad de filas')
    : escolha.tipo === 'soma' ? col(escolha.valor) : escolha.tipo === 'media' ? t(`Média de ${col(escolha.valor)}`, `Average ${col(escolha.valor)}`, `Promedio de ${col(escolha.valor)}`)
      : t(`${col(escolha.valor)} por ${col(escolha.divisor)}`, `${col(escolha.valor)} per ${col(escolha.divisor)}`, `${col(escolha.valor)} por ${col(escolha.divisor)}`));
  const valor = /** @param {number} v */ (v) => (p.percentual ? pct(v, i, v < 0.1 ? 2 : 1) : numero(v * p.unidade));
  const numero = /** @param {number} v */ (v) => num(v, i, Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : Math.abs(v) >= 1 ? 2 : 4);
  const quando = dia(inicioDo(p, total.semana), i), periodo = mes ? t(`No mês de ${quando.slice(3)}`, `In the month starting ${quando}`, `En el mes de ${quando.slice(3)}`) : t(`Na semana de ${quando}`, `In the week of ${quando}`, `En la semana del ${quando}`);
  const provas = /** @type {{ id: string, resultado: string }[]} */ (achado?.provas ?? []);

  if (!achado) {
    return { titulo: t(`${indicador}: dentro do normal`, `${indicador}: within normal range`, `${indicador}: dentro de lo normal`), firmeza: 'normal', provas, lugar: '',
      fazer: t('Não mexer. A diferença cabe na variação de sempre.', 'Leave it alone. The difference fits the usual variation.', 'No tocar. La diferencia cabe en la variación de siempre.'),
      evidencias: [t(`${periodo}, ficou em ${valor(total.valor)}. O esperado era ${valor(total.esperado)}, com faixa de ${valor(total.inferior)} a ${valor(total.superior)}.`, `${periodo}, it was ${valor(total.valor)}. The expected level was ${valor(total.esperado)}, with a range from ${valor(total.inferior)} to ${valor(total.superior)}.`, `${periodo}, quedó en ${valor(total.valor)}. Lo esperado era ${valor(total.esperado)}, con un rango de ${valor(total.inferior)} a ${valor(total.superior)}.`),
        ...(p.base.dimensoes.length ? [t('Nenhum grupo saiu do próprio normal com força para abrir um caso.', 'No group left its own normal strongly enough to open a case.', 'Ningún grupo salió de su propio normal con fuerza para abrir un caso.')] : [])] };
  }

  const { leitura, onde, dado, calendario, dono, fatores, sem, repete, obvia, causa, firmeza, nivel } = achado, subiu = leitura.sentido === 'acima';
  const andou = subiu ? t('subiu', 'rose', 'subió') : t('caiu', 'fell', 'cayó');
  const rotulo = /** @param {string} d @param {number} v */ (d, v) => p.valores[d][v] || t(`(${p.nomes[d]} vazio)`, `(blank ${p.nomes[d]})`, `(${p.nomes[d]} vacío)`);
  const lugar = listar(onde.filtros.filter((f) => f.valores.length).map((f) => listar(f.valores.map((v) => rotulo(f.dimensao, v)))).map((x, k) => (k ? `(${x})` : x))).replace(` ${e} (`, ' (');
  const fator = /** @param {import('../motor/livre.js').Fator} f */ (f) => (f.linhas ? (f.de === null ? t('quantidade de linhas', 'number of rows', 'cantidad de filas') : t(`${col(f.de)} por linha`, `${col(f.de)} per row`, `${col(f.de)} por fila`))
    : f.por === null ? col(/** @type {number} */ (f.de)) : t(`${col(/** @type {number} */ (f.de))} por ${col(f.por)}`, `${col(/** @type {number} */ (f.de))} per ${col(f.por)}`, `${col(/** @type {number} */ (f.de))} por ${col(f.por)}`));
  const doFator = /** @param {import('../motor/livre.js').Fator} f */ (f) => { const r = f.agora / f.antes - 1, q = pct(Math.abs(r), i); return Math.abs(r) < 0.005 ? t('ficou igual', 'stayed the same', 'quedó igual') : r > 0 ? t(`subiu ${q}`, `rose ${q}`, `subió ${q}`) : t(`caiu ${q}`, `fell ${q}`, `cayó ${q}`); };
  const eventos = listar(calendario.eventos.map((x) => nome(/** @type {any} */ (EVENTOS)[x], i)));

  // numa taxa, o numerador é a própria mudança: repetir não ajuda
  const motivo = dono && !(p.percentual && dono.de === escolha.valor) ? `: ${fator(dono)} ${doFator(dono)}` : '';

  let titulo, fazer;
  if (causa === 'registro') {
    titulo = t('O registro falhou, o negócio pode não ter mudado', 'The records failed; the business may not have changed', 'El registro falló, el negocio puede no haber cambiado');
    fazer = t('Corrigir a planilha e ler de novo antes de cobrar qualquer área.', 'Fix the data and read it again before chasing any team.', 'Corregir la planilla y leer de nuevo antes de exigir a cualquier área.');
  } else if (causa === 'calendario') {
    titulo = t(`A data explica: ${eventos}`, `The date explains it: ${eventos}`, `La fecha lo explica: ${eventos}`);
    fazer = t('Não corrigir a operação. Anotar a data para a próxima comparação.', 'Do not fix operations. Note the date for the next comparison.', 'No corregir la operación. Anotar la fecha para la próxima comparación.');
  } else if (causa === 'mistura') {
    const d = p.nomes[onde.filtros[0].dimensao];
    titulo = t(`${indicador} ${andou} porque a mistura de ${d} mudou`, `${indicador} ${andou} because the ${d} mix changed`, `${indicador} ${andou} porque cambió la mezcla de ${d}`);
    fazer = t(`Olhar por que o peso de cada ${d} mudou. Dentro de cada grupo, o desempenho é o de antes.`, `Look at why the weight of each ${d} changed. Within each group, performance is the same as before.`, `Ver por qué cambió el peso de cada ${d}. Dentro de cada grupo, el desempeño es el de antes.`);
  } else if (causa === 'lugar') {
    titulo = t(`${indicador} ${andou} em ${lugar}${motivo}`, `${indicador} ${andou} in ${lugar}${motivo}`, `${indicador} ${andou} en ${lugar}${motivo}`);
    fazer = dono ? t(`Começar por ${lugar} e ver o que mudou em ${fator(dono)}. O resto ficou parado, então não mexer nele.`, `Start with ${lugar} and check what changed in ${fator(dono)}. The rest did not move, so leave it alone.`, `Empezar por ${lugar} y ver qué cambió en ${fator(dono)}. El resto quedó quieto, así que no tocarlo.`)
      : t(`Começar por ${lugar} e ver o que mudou ali nessa data. O resto ficou parado, então não mexer nele.`, `Start with ${lugar} and check what changed there on that date. The rest did not move, so leave it alone.`, `Empezar por ${lugar} y ver qué cambió ahí en esa fecha. El resto quedó quieto, así que no tocarlo.`);
  } else if (causa === 'fator' && dono) {
    titulo = p.base.dimensoes.length ? t(`${indicador} ${andou} em todo lugar${motivo}`, `${indicador} ${andou} everywhere${motivo}`, `${indicador} ${andou} en todas partes${motivo}`) : `${indicador} ${andou}${motivo}`;
    fazer = t(`Procurar uma causa geral em ${fator(dono)}: algo que valha para todos os grupos ao mesmo tempo.`, `Look for a general cause in ${fator(dono)}: something that affects every group at once.`, `Buscar una causa general en ${fator(dono)}: algo que valga para todos los grupos a la vez.`);
  }
  if (firmeza === 'inconclusiva' || !titulo || !fazer) {
    titulo = t(`${indicador} ${andou}, mas os dados não dizem por quê`, `${indicador} ${andou}, but the data does not say why`, `${indicador} ${andou}, pero los datos no dicen por qué`);
    fazer = t('Não culpar ninguém ainda. Trazer mais uma coluna de grupo ou as etapas do funil e ler de novo.', 'Do not blame anyone yet. Bring one more grouping column or the funnel steps and read again.', 'No culpar a nadie todavía. Traer otra columna de grupo o las etapas del embudo y leer de nuevo.');
  }

  const evidencias = [
    nivel === 'recorte'
      ? t(`${periodo}, o total ficou na faixa, mas ${lugar} saiu da própria: ${valor(leitura.valor)}, com esperado de ${valor(leitura.esperado)}.`, `${periodo}, the total stayed in range, but ${lugar} left its own: ${valor(leitura.valor)}, against an expected ${valor(leitura.esperado)}.`, `${periodo}, el total quedó en el rango, pero ${lugar} salió del suyo: ${valor(leitura.valor)}, con ${valor(leitura.esperado)} esperado.`)
      : t(`${periodo}, ficou em ${valor(leitura.valor)}. O esperado era ${valor(leitura.esperado)}, com faixa de ${valor(leitura.inferior)} a ${valor(leitura.superior)}.`, `${periodo}, it was ${valor(leitura.valor)}. The expected level was ${valor(leitura.esperado)}, with a range from ${valor(leitura.inferior)} to ${valor(leitura.superior)}.`, `${periodo}, quedó en ${valor(leitura.valor)}. Lo esperado era ${valor(leitura.esperado)}, con un rango de ${valor(leitura.inferior)} a ${valor(leitura.superior)}.`),
  ];
  const diferenca = numero(Math.abs(leitura.valor - leitura.esperado) * p.unidade);
  if (p.metrica.tipo === 'soma') evidencias.push(subiu ? t(`São ${diferenca} a mais que o esperado.`, `That is ${diferenca} above expected.`, `Son ${diferenca} más de lo esperado.`) : t(`São ${diferenca} a menos que o esperado.`, `That is ${diferenca} below expected.`, `Son ${diferenca} menos de lo esperado.`));
  if (dado.repetidas) evidencias.push(t(`Há ${num(dado.repetidas, i)} linhas repetidas nesse período, mais que o costume.`, `There are ${num(dado.repetidas, i)} duplicate rows in this period, more than usual.`, `Hay ${num(dado.repetidas, i)} filas repetidas en ese período, más de lo habitual.`));
  if (dado.faltam) evidencias.push(t(`Dias sem nenhuma linha nesse período: ${dado.faltam}.`, `Days with no rows in this period: ${dado.faltam}.`, `Días sin ninguna fila en ese período: ${dado.faltam}.`));
  if (eventos && causa !== 'calendario') evidencias.push(calendario.medido ? t(`O período tem ${eventos}, mas sem esses dias o desvio continua.`, `The period includes ${eventos}, but the deviation remains without those days.`, `El período tiene ${eventos}, pero sin esos días el desvío sigue.`) : t(`O período tem ${eventos}, e estes dados não deixam medir quanto a data pesa.`, `The period includes ${eventos}, and this data cannot measure how much the date weighs.`, `El período tiene ${eventos}, y estos datos no permiten medir cuánto pesa la fecha.`));
  if (causa === 'lugar') {
    const x = nivel === 'recorte' ? '' : onde.explica >= 0.95 ? t('responde por todo o desvio', 'accounts for the whole deviation', 'responde por todo el desvío') : t(`responde por ${pct(onde.explica, i)} do desvio`, `accounts for ${pct(onde.explica, i)} of the deviation`, `responde por ${pct(onde.explica, i)} del desvío`);
    if (x) evidencias.push(t(`${lugar} ${x}, com ${pct(onde.peso, i)} do tamanho normal.`, `${lugar} ${x}, with ${pct(onde.peso, i)} of normal size.`, `${lugar} ${x}, con ${pct(onde.peso, i)} del tamaño normal.`));
    if (sem) evidencias.push(sem.fora ? t(`Sem esse grupo, o indicador ainda fica fora da faixa: ${valor(sem.valor)}.`, `Without that group, the metric is still out of range: ${valor(sem.valor)}.`, `Sin ese grupo, el indicador sigue fuera del rango: ${valor(sem.valor)}.`) : t(`Sem esse grupo, o indicador fica na faixa: ${valor(sem.valor)}, com esperado de ${valor(sem.esperado)}.`, `Without that group, the metric is in range: ${valor(sem.valor)}, against an expected ${valor(sem.esperado)}.`, `Sin ese grupo, el indicador queda en el rango: ${valor(sem.valor)}, con ${valor(sem.esperado)} esperado.`));
  }
  if (causa !== 'registro' && causa !== 'calendario') {
    for (const f of fatores) evidencias.push(t(`${primeira(fator(f))} ${doFator(f)}${f === dono ? ' e é o que mais explica a mudança' : ''}: de ${numero(f.antes)} para ${numero(f.agora)}.`, `${primeira(fator(f))} ${doFator(f)}${f === dono ? ' and explains most of the change' : ''}: from ${numero(f.antes)} to ${numero(f.agora)}.`, `${primeira(fator(f))} ${doFator(f)}${f === dono ? ' y es lo que más explica el cambio' : ''}: de ${numero(f.antes)} a ${numero(f.agora)}.`));
    if (obvia && provas.find((x) => x.id === 'tamanho')?.resultado === 'derrubou') { const x = rotulo(obvia.dimensao, obvia.valor); evidencias.push(t(`Quem olhasse só o maior pedaço culparia ${x}.`, `Looking only at the biggest piece, you would blame ${x}.`, `Quien mirara solo el pedazo mayor culparía a ${x}.`)); }
    if (repete !== null) evidencias.push(repete === 2 ? t('A mesma explicação apareceu nas duas metades dos dados.', 'The same explanation showed up in both halves of the data.', 'La misma explicación apareció en las dos mitades de los datos.') : repete === 1 ? t('A explicação só apareceu em uma das metades dos dados.', 'The explanation showed up in only one half of the data.', 'La explicación solo apareció en una de las mitades de los datos.') : t('A explicação não se repetiu em nenhuma das metades dos dados.', 'The explanation did not repeat in either half of the data.', 'La explicación no se repitió en ninguna de las mitades de los datos.'));
  }
  return { titulo, fazer, firmeza, evidencias, provas, lugar: causa === 'lugar' ? lugar : '' };
}
const primeira = /** @param {string} s */ (s) => s.charAt(0).toUpperCase() + s.slice(1);
