// Monta os fluxos do n8n a partir do motor. O código que roda dentro do n8n é o mesmo dos
// testes e do site: aqui ele só é empacotado para caber em nós Code.
// uso: node fluxos/montar.mjs           escreve fluxos/*.json
//      node fluxos/montar.mjs --conferir  falha se os arquivos não estiverem em dia
import { readFileSync, writeFileSync } from 'node:fs';
import { buildSync } from 'esbuild';

const raiz = new URL('..', import.meta.url).pathname;

/**
 * Empacota só o que o nó usa do motor, com as linhas do nó no fim.
 * Sem formato de exportação: a caixa isolada do n8n 2 ignora Object.defineProperty, e é com ele
 * que os formatos iife e cjs expõem as funções.
 */
function codigo(nomes, corpo) {
  const importa = Object.entries(nomes).map(([arquivo, lista]) => `import { ${lista.join(', ')} } from './motor/${arquivo}.js';`).join('\n');
  const { outputFiles } = buildSync({
    stdin: { contents: `${importa}\nfunction esteNo() {\n${corpo.trim()}\n}\nexport { esteNo };`, resolveDir: raiz }, bundle: true, write: false,
    format: 'esm', target: 'es2022', legalComments: 'none', charset: 'utf8',
  });
  const pronto = outputFiles[0].text.replace(/\/\*\*[\s\S]*?\*\/\n?/g, '').replace(/^\/\/ .*\n/gm, '').replace(/export \{\s*esteNo\s*\};\s*$/, '');
  return `// Gerado de motor/ por fluxos/montar.mjs. O que este nó faz está na última função.\n${pronto}return esteNo();\n`;
}

const no = (name, type, typeVersion, parameters, mais = {}) => ({ name, type: `n8n-nodes-base.${type}`, typeVersion, parameters, ...mais });
const banco = (name, query, valores, mais = {}) => no(name, 'postgres', 2.6, {
  operation: 'executeQuery', query: query.trim(), options: valores ? { queryReplacement: `={{ [${valores}] }}` } : {},
}, { credentials: { postgres: { id: 'contraprovaPg', name: 'Postgres da Contraprova' } }, ...mais });
const codar = (name, nomes, corpo) => no(name, 'code', 2, { jsCode: Object.keys(nomes).length ? codigo(nomes, corpo) : `${corpo.trim()}\n` });
const se = (name, expressao) => no(name, 'if', 2.2, {
  conditions: {
    options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 }, combinator: 'and',
    conditions: [{ id: 'c1', leftValue: `={{ ${expressao} }}`, rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } }],
  },
});
const recebe = (name, campos) => no(name, 'executeWorkflowTrigger', 1.1, { inputSource: 'workflowInputs', workflowInputs: { values: Object.entries(campos).map(([n, type]) => ({ name: n, type })) } });
const chama = (name, fluxo, campos, { espera = true, ...mais } = {}) => no(name, 'executeWorkflow', 1.2, {
  source: 'database', workflowId: { __rl: true, mode: 'list', value: FLUXO[fluxo].id, cachedResultName: FLUXO[fluxo].nome },
  workflowInputs: {
    mappingMode: 'defineBelow', matchingColumns: [], attemptToConvertTypes: false, convertFieldsToString: false,
    value: Object.fromEntries(Object.entries(campos).map(([k, v]) => [k, `={{ ${v[1]} }}`])),
    schema: Object.entries(campos).map(([id, [type]]) => ({ id, displayName: id, type, required: false, defaultMatch: false, display: true, canBeUsedToMatch: true })),
  },
  mode: 'each', options: { waitForSubWorkflow: espera },
}, mais);
const ia = (name) => no(name, 'httpRequest', 4.2, {
  method: 'POST', url: '={{ $json.ia_url }}/chat/completions', authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
  sendBody: true, specifyBody: 'json', jsonBody: '={{ JSON.stringify($json.pedido) }}', options: { timeout: 300000 },
}, {
  credentials: { httpHeaderAuth: { id: 'contraprovaIa', name: 'Chave do serviço de IA' } },
  // IA fora do ar não para o fluxo: o laudo segue com o texto de reserva
  retryOnFail: true, maxTries: 2, waitBetweenTries: 2000, onError: 'continueRegularOutput',
});

const FLUXO = {
  vigia: { id: 'contraprova1Vigia', nome: '1 · Vigia' },
  investigacao: { id: 'contraprova2Invest', nome: '2 · Investigação' },
  voz: { id: 'contraprova3VozCli', nome: '3 · Voz do cliente' },
  laudo: { id: 'contraprova4LaudoE', nome: '4 · Laudo escrito' },
  decisao: { id: 'contraprova5Decisa', nome: '5 · Decisão e ação' },
  retorno: { id: 'contraprova6Retorn', nome: '6 · Retorno' },
  falhas: { id: 'contraprova9Falhas', nome: '9 · Falhas' },
};
const PEDIDOS = 'select negocio.colunas($1::int * 7 + 6, greatest(0, $1::int - 30) * 7) as base';
const base = { base: ['lerColunas'] };
const pega = `const { base: colunas } = $('Pedidos como se conhecia').first().json;\nconst base = lerColunas(colunas);`;
const lido = `const { semana, metrica, leitura, achado } = $('Recebe o desvio').first().json;`;

/** Cada fluxo é uma lista de nós com posição e as ligações entre eles. */
const FLUXOS = {
  vigia: {
    nota: 'Toda segunda-feira lê seis indicadores do negócio. O que saiu da faixa vai para a investigação. O webhook roda qualquer semana do passado, sem olhar o futuro.',
    nos: [
      [no('Toda segunda, 7h', 'scheduleTrigger', 1.2, { rule: { interval: [{ field: 'weeks', triggerAtDay: [1], triggerAtHour: 7 }] } }), 0, 0],
      [no('Rodar uma semana', 'webhook', 2, { httpMethod: 'POST', path: 'contraprova/rodar', responseMode: 'lastNode', options: {} }, { webhookId: 'contraprova-rodar' }), 0, 1],
      [banco('Qual semana?', 'select coalesce($1::int, contraprova.semana_atual()) as semana', '$json.body?.semana ?? null'), 1, 0.5],
      [banco('Pedidos como se conhecia', `${PEDIDOS}, contraprova.memoria() as memoria, $1::int as semana`, '$json.semana'), 2, 0.5],
      [codar('Ler as seis cartas', { base: ['lerColunas'], casos: ['lerCartas'] }, `
const { base: colunas, memoria, semana } = $input.first().json;
const lidas = lerCartas(lerColunas(colunas), semana, memoria.foras);
return lidas.map((l) => ({ json: { semana, ...l, abre: l.achado !== null } }));`), 3, 0.5],
      [banco('Guardar a leitura', `
insert into contraprova.leituras
select $1::int, $2, (l->>'valor')::float8, (l->>'esperado')::float8, (l->>'inferior')::float8, (l->>'superior')::float8,
       (l->>'desvios')::float8, (l->>'fora')::boolean, $4
from (select $3::jsonb as l) x
on conflict (semana, metrica) do update set valor = excluded.valor, esperado = excluded.esperado, inferior = excluded.inferior,
  superior = excluded.superior, desvios = excluded.desvios, fora = excluded.fora, nivel = excluded.nivel`,
      '$json.semana, $json.metrica, JSON.stringify($json.leitura), $json.achado?.nivel ?? null'), 4, -0.5],
      [se('Saiu da faixa?', '$json.abre'), 4, 0.5],
      [chama('Investigar', 'investigacao', { semana: ['number', '$json.semana'], metrica: ['string', '$json.metrica'], leitura: ['object', '$json.leitura'], achado: ['object', '$json.achado'] }), 5, 0.2],
      [no('Juntar as seis', 'merge', 3, { mode: 'append' }), 6, 0.6],
      [codar('Atualizar os casos', { casos: ['atualizar'] }, `
const { memoria, semana } = $('Pedidos como se conhecia').first().json;
const lidas = $('Ler as seis cartas').all().map((i) => i.json);
const casos = atualizar(memoria, semana, lidas, lidas.map(() => null));
return [{ json: { semana, memoria, resumo: lidas.map((l, k) => ({ metrica: l.metrica, fora: l.leitura.fora, nivel: l.achado?.nivel ?? null, caso: casos[k]?.id ?? null, estado: casos[k]?.estado ?? null })) } }];`), 7, 0.6],
      [banco('Guardar os casos', 'select $2::int as semana, contraprova.guardar_memoria($1::jsonb) as casos_abertos', 'JSON.stringify($json.memoria), $json.semana'), 8, 0.6],
    ],
    liga: [
      ['Toda segunda, 7h', 'Qual semana?'], ['Rodar uma semana', 'Qual semana?'], ['Qual semana?', 'Pedidos como se conhecia'], ['Pedidos como se conhecia', 'Ler as seis cartas'],
      ['Ler as seis cartas', 'Guardar a leitura'], ['Ler as seis cartas', 'Saiu da faixa?'], ['Saiu da faixa?', 'Investigar', 0], ['Saiu da faixa?', 'Juntar as seis', 1, 1],
      ['Investigar', 'Juntar as seis'], ['Juntar as seis', 'Atualizar os casos'], ['Atualizar os casos', 'Guardar os casos'],
    ],
  },

  investigacao: {
    nota: 'Cada nó é uma pergunta feita para derrubar a explicação. O laudo só sai depois de todas.',
    nos: [
      [recebe('Recebe o desvio', { semana: 'number', metrica: 'string', leitura: 'object', achado: 'object' }), 0, 0],
      [banco('Pedidos como se conhecia', PEDIDOS, '$json.semana'), 1, 0],
      [codar('O dado está inteiro?', { ...base, catalogo: ['METRICAS'], contraprovas: ['provarDado'] }, `
${pega}
${lido}
return [{ json: { dado: provarDado(base, METRICAS[metrica], achado) } }];`), 2, 0],
      [codar('É data do calendário?', { ...base, catalogo: ['METRICAS'], contraprovas: ['provarCalendario'] }, `
${pega}
${lido}
return [{ json: { ...$json, calendario: provarCalendario(base, METRICAS[metrica], achado) } }];`), 3, 0],
      [codar('O que diria a pressa?', { ...base, catalogo: ['METRICAS'], contraprovas: ['leituraObvia'] }, `
${pega}
${lido}
return [{ json: { ...$json, obvia: leituraObvia(base, METRICAS[metrica], { ...leitura, sentido: achado.leitura.sentido }) } }];`), 4, 0],
      [codar('Como mudou, aqui e fora daqui?', { ...base, catalogo: ['METRICAS'], contraprovas: ['provarMecanismo'] }, `
${pega}
${lido}
return [{ json: { ...$json, ...provarMecanismo(base, METRICAS[metrica], achado) } }];`), 5, 0],
      [codar('Sem ele, e em duas metades?', { ...base, catalogo: ['METRICAS'], contraprovas: ['concluir'] }, `
${pega}
${lido}
return [{ json: concluir(base, METRICAS[metrica], leitura, { ...achado, ...$json }) }];`), 6, 0],
      [codar('Quem age, e até quando?', { ...base, catalogo: ['METRICAS'], acao: ['propor'] }, `
${pega}
${lido}
const laudo = $json;
return [{ json: { semana, metrica, laudo: { ...laudo, acao: propor(base, METRICAS[metrica], laudo) } } }];`), 7, 0],
      [banco('Guardar o laudo', `
insert into contraprova.laudos (metrica, semana, laudo, causa, alcance, firmeza)
select $1, $2::int, l, l->'parecer'->>'causa', l->'parecer'->>'alcance', l->'parecer'->>'firmeza' from (select $3::jsonb as l) x
on conflict (metrica, semana) do update set laudo = excluded.laudo, causa = excluded.causa, alcance = excluded.alcance, firmeza = excluded.firmeza, texto = null, escrito_por = null
returning id as laudo_id, metrica, semana, causa, laudo->'onde'->'filtros' as filtros, laudo->'acao'->>'acao' not in ('entender_o_ganho', 'guardar_para_o_proximo_ano') as pede_acao`,
      '$json.metrica, $json.semana, JSON.stringify($json.laudo)'), 8, 0],
      [se('A queixa é do cliente?', "$json.pede_acao && ['entrega', 'experiencia'].includes($json.causa)"), 9, 0],
      [chama('Ouvir os clientes', 'voz', { laudo_id: ['number', '$json.laudo_id'], semana: ['number', '$json.semana'], filtros: ['array', '$json.filtros'] }), 10, -0.5],
      [chama('Escrever o laudo', 'laudo', { laudo_id: ['number', "$('Guardar o laudo').first().json.laudo_id"] }, { executeOnce: true }), 11, 0],
    ],
    liga: [
      ['Recebe o desvio', 'Pedidos como se conhecia'], ['Pedidos como se conhecia', 'O dado está inteiro?'], ['O dado está inteiro?', 'É data do calendário?'], ['É data do calendário?', 'O que diria a pressa?'],
      ['O que diria a pressa?', 'Como mudou, aqui e fora daqui?'], ['Como mudou, aqui e fora daqui?', 'Sem ele, e em duas metades?'], ['Sem ele, e em duas metades?', 'Quem age, e até quando?'],
      ['Quem age, e até quando?', 'Guardar o laudo'], ['Guardar o laudo', 'A queixa é do cliente?'], ['A queixa é do cliente?', 'Ouvir os clientes', 0], ['A queixa é do cliente?', 'Escrever o laudo', 1], ['Ouvir os clientes', 'Escrever o laudo'],
    ],
  },

  voz: {
    nota: 'A IA lê o que o cliente escreveu e diz o tema. Quando o tema é entrega, o banco confirma ou desmente.',
    nos: [
      [recebe('Recebe o grupo', { laudo_id: 'number', semana: 'number', filtros: 'array' }), 0, 0],
      [banco('Comentários do grupo', 'select *, $1::int as laudo_id from contraprova.comentarios($2::int, $3::jsonb, 24)', '$json.laudo_id, $json.semana, JSON.stringify($json.filtros)', { alwaysOutputData: true }), 1, 0],
      [se('Alguém comentou?', '!!$json.pedido_id'), 2, 0],
      [no('De 8 em 8', 'splitInBatches', 3, { batchSize: 8, options: {} }), 3, -0.2],
      [codar('Montar o pedido', { voz: ['pedirTemas'] }, `
const { ia_url, ia_modelo } = $input.first().json;
return [{ json: { ia_url, pedido: { model: ia_modelo, temperature: 0, ...pedirTemas($input.all().map((i) => i.json.comentario)) } } }];`), 4, 0.6],
      [ia('Dizer o tema'), 5, 0.6],
      [codar('Conferir com o fato', { voz: ['conferirTemas'] }, `
const lote = $('De 8 em 8').all().map((i) => i.json);
return conferirTemas($json, lote).map((json) => ({ json: { laudo_id: lote[0].laudo_id, ...json } }));`), 6, 0.6],
      [banco('Guardar os temas', `
insert into contraprova.vozes values ($1::int, $2::int, $3, $4::boolean)
on conflict (laudo_id, pedido_id) do update set tema = excluded.tema, bate_com_o_fato = excluded.bate_com_o_fato`, '$json.laudo_id, $json.pedido_id, $json.tema, $json.bate'), 7, 0.6],
      [banco('Contar os temas', `
select coalesce(json_agg(t), '[]') as temas
from (select tema, count(*)::int as clientes, count(*) filter (where bate_com_o_fato)::int as batem
      from contraprova.vozes where laudo_id = $1::int group by 1 order by 2 desc) t`, "$('Recebe o grupo').first().json.laudo_id", { executeOnce: true }), 4, -0.6],
    ],
    liga: [
      ['Recebe o grupo', 'Comentários do grupo'], ['Comentários do grupo', 'Alguém comentou?'], ['Alguém comentou?', 'De 8 em 8', 0], ['Alguém comentou?', 'Contar os temas', 1], ['De 8 em 8', 'Contar os temas', 0], ['De 8 em 8', 'Montar o pedido', 1], ['Montar o pedido', 'Dizer o tema'],
      ['Dizer o tema', 'Conferir com o fato'], ['Conferir com o fato', 'Guardar os temas'], ['Guardar os temas', 'De 8 em 8'],
    ],
  },

  laudo: {
    nota: 'A IA escreve três frases só com as evidências. Todo número é conferido. Se não passar em duas tentativas, vai o texto de reserva, montado sem IA.',
    nos: [
      [recebe('Recebe o laudo', { laudo_id: 'number' }), 0, 0],
      [banco('Buscar o laudo', 'select * from contraprova.laudo_para_escrever($1::int)', '$json.laudo_id'), 1, 0],
      [codar('Separar as evidências', { escrita: ['prepararEscrita'] }, `
const { laudo_id, laudo, dicionario, vozes, ia_url, ia_modelo, pedir_decisao } = $input.first().json;
return [{ json: { laudo_id, ia_url, pedir_decisao, ...prepararEscrita(laudo, dicionario, vozes, ia_modelo) } }];`), 2, 0],
      [se('Pede ação?', '$json.pede_acao'), 3, 0],
      [ia('Escrever o resumo'), 4, -0.4],
      [codar('Conferir cada número', { escrita: ['conferirEscrita'] }, `
const inicial = $('Separar as evidências').first().json;
return [{ json: { ...inicial, ...conferirEscrita(inicial, $json, $runIndex + 1) } }];`), 5, -0.4],
      [banco('Registrar a conferência', `
insert into contraprova.conferencias (laudo_id, tentativa, texto, numeros, com_prova, sem_prova, aprovado, tokens_entrada, tokens_saida, ms)
values ($1::int, $2::int, $3, $4::int, $5::int, $6::jsonb, $7::boolean, $8::int, $9::int, $10::int)`,
      '$json.laudo_id, $json.tentativa, $json.texto, $json.conferencia.numeros, $json.conferencia.comProva, JSON.stringify($json.conferencia.semProva), $json.conferencia.aprovado, $json.uso.entrada, $json.uso.saida, $json.uso.ms'), 6, -1.2],
      [se('Todo número tem prova?', '$json.conferencia.aprovado'), 6, -0.4],
      [se('Ainda dá para tentar?', '$json.tentativa < 2'), 7, 0.2],
      [codar('Usar o texto de reserva', {}, `
const { laudo_id, reserva, pedir_decisao, pede_acao } = $json;
return [{ json: { laudo_id, pedir_decisao, pede_acao, texto: reserva, escrito_por: 'reserva' } }];`), 8, 0.6],
      [banco('Guardar o texto', `
update contraprova.laudos set texto = $2, escrito_por = $3 where id = $1::int
returning id as laudo_id, $4::boolean as pede_decisao`, "$json.laudo_id, $json.texto, $json.escrito_por ?? 'ia', $json.pede_acao && $json.pedir_decisao === 'sim'"), 9, 0],
      [se('Precisa de uma pessoa?', '$json.pede_decisao'), 10, 0],
      [chama('Pedir a decisão', 'decisao', { laudo_id: ['number', '$json.laudo_id'] }, { espera: false }), 11, -0.4],
    ],
    liga: [
      ['Recebe o laudo', 'Buscar o laudo'], ['Buscar o laudo', 'Separar as evidências'], ['Separar as evidências', 'Pede ação?'], ['Pede ação?', 'Escrever o resumo', 0], ['Pede ação?', 'Usar o texto de reserva', 1],
      ['Escrever o resumo', 'Conferir cada número'], ['Conferir cada número', 'Registrar a conferência'], ['Conferir cada número', 'Todo número tem prova?'], ['Todo número tem prova?', 'Guardar o texto', 0],
      ['Todo número tem prova?', 'Ainda dá para tentar?', 1], ['Ainda dá para tentar?', 'Escrever o resumo', 0], ['Ainda dá para tentar?', 'Usar o texto de reserva', 1], ['Usar o texto de reserva', 'Guardar o texto'],
      ['Guardar o texto', 'Precisa de uma pessoa?'], ['Precisa de uma pessoa?', 'Pedir a decisão', 0],
    ],
  },

  decisao: {
    nota: 'Nada muda na operação sem uma pessoa. O fluxo para aqui até alguém aprovar, ajustar ou recusar, e o motivo fica guardado.',
    nos: [
      [recebe('Recebe o laudo', { laudo_id: 'number' }), 0, 0],
      [banco('Buscar o texto', "select l.id as laudo_id, l.texto, l.metrica, l.semana, l.laudo->'acao' as acao, nullif((select valor from contraprova.ajustes where chave = 'canal_url'), '') as canal_url from contraprova.laudos l where l.id = $1::int", '$json.laudo_id'), 1, 0],
      [se('Tem canal ligado?', '!!$json.canal_url'), 2, -0.8],
      [no('Avisar no canal', 'httpRequest', 4.2, { method: 'POST', url: '={{ $json.canal_url }}', sendBody: true, specifyBody: 'json', jsonBody: '={{ JSON.stringify({ text: $json.texto + "\\n\\nDecidir: " + $execution.resumeFormUrl }) }}', options: { timeout: 15000 } }, { onError: 'continueRegularOutput' }), 3, -0.9],
      [no('Esperar a decisão', 'wait', 1.1, {
        resume: 'form', formTitle: 'Contraprova: decidir a ação', formDescription: '={{ $json.texto }}',
        formFields: { values: [
          { fieldLabel: 'Decisão', fieldType: 'dropdown', fieldOptions: { values: [{ option: 'aprovar' }, { option: 'ajustar' }, { option: 'recusar' }] }, requiredField: true },
          { fieldLabel: 'Motivo', fieldType: 'textarea', placeholder: 'O que você viu que o fluxo não viu?' },
        ] }, options: {},
      }, { webhookId: 'contraprova-decidir' }), 3, 0.2],
      [banco('Guardar a decisão', 'insert into contraprova.decisoes (laudo_id, decisao, motivo) values ($1::int, $2, $3) returning laudo_id, decisao', "$('Buscar o texto').first().json.laudo_id, $json['Decisão'], $json['Motivo'] || null"), 4, 0.2],
      [se('Vai agir?', "$json.decisao !== 'recusar'"), 5, 0.2],
      [banco('Abrir a ação', `
insert into contraprova.acoes (laudo_id, area, acao, prazo_semana, numeros)
select id, laudo->'acao'->>'area', laudo->'acao'->>'acao', semana + 1 + ceil((laudo->'acao'->>'prazoDias')::int / 7.0)::int, laudo->'acao'->'numeros' from contraprova.laudos where id = $1::int
on conflict (laudo_id) do nothing returning id, area, acao, prazo_semana`, '$json.laudo_id'), 6, 0],
    ],
    liga: [
      ['Recebe o laudo', 'Buscar o texto'], ['Buscar o texto', 'Tem canal ligado?'], ['Tem canal ligado?', 'Avisar no canal', 0], ['Buscar o texto', 'Esperar a decisão'], ['Esperar a decisão', 'Guardar a decisão'],
      ['Guardar a decisão', 'Vai agir?'], ['Vai agir?', 'Abrir a ação', 0],
    ],
  },

  retorno: {
    nota: 'Uma hora depois do vigia, mede se a ação resolveu. A régua é a de antes do problema, então piorar não vira normal.',
    nos: [
      [no('Toda segunda, 8h', 'scheduleTrigger', 1.2, { rule: { interval: [{ field: 'weeks', triggerAtDay: [1], triggerAtHour: 8 }] } }), 0, 0],
      [no('Medir uma semana', 'webhook', 2, { httpMethod: 'POST', path: 'contraprova/medir', responseMode: 'lastNode', options: {} }, { webhookId: 'contraprova-medir' }), 0, 1],
      [banco('Ações abertas', `
select coalesce($1::int, contraprova.semana_atual()) as semana, a.id as acao_id, l.metrica, l.laudo->'onde'->'filtros' as filtros, l.laudo->'leitura' as leitura
from contraprova.acoes a join contraprova.laudos l on l.id = a.laudo_id
where a.estado = 'aberta' and l.semana < coalesce($1::int, contraprova.semana_atual())`, '$json.body?.semana ?? null', { alwaysOutputData: true }), 1, 0.5],
      [se('Há o que medir?', '!!$json.acao_id'), 2, 0.5],
      [banco('Pedidos como se conhecia', PEDIDOS, '$json.semana', { executeOnce: true }), 3, 0.4],
      [codar('Voltou para a faixa?', { ...base, casos: ['medirRetorno'] }, `
${pega}
return $('Ações abertas').all().map(({ json: a }) => {
  const r = medirRetorno(base, { metrica: a.metrica, filtros: a.filtros.filter((f) => f.valores.length), sentido: a.leitura.sentido, leitura: a.leitura }, a.semana);
  return { json: { acao_id: a.acao_id, semana: a.semana, retorno: r } };
});`), 4, 0.4],
      [banco('Guardar o retorno', 'select * from contraprova.guardar_retorno($1::int, $2::int, $3::jsonb)', '$json.acao_id, $json.semana, JSON.stringify($json.retorno)', { alwaysOutputData: true }), 5, 0.4],
      [banco('Como ficaram as ações', `
select count(*) filter (where estado = 'aberta')::int as abertas, count(*) filter (where estado = 'resolvida')::int as resolvidas,
       count(*) filter (where estado = 'sem_efeito')::int as sem_efeito
from contraprova.acoes`, null, { executeOnce: true }), 6, 0.6],
    ],
    liga: [
      ['Toda segunda, 8h', 'Ações abertas'], ['Medir uma semana', 'Ações abertas'], ['Ações abertas', 'Há o que medir?'], ['Há o que medir?', 'Pedidos como se conhecia', 0], ['Pedidos como se conhecia', 'Voltou para a faixa?'], ['Voltou para a faixa?', 'Guardar o retorno'],
      ['Guardar o retorno', 'Como ficaram as ações'], ['Há o que medir?', 'Como ficaram as ações', 1],
    ],
  },

  falhas: {
    nota: 'Se qualquer fluxo quebrar, fica registrado onde e por quê.',
    nos: [
      [no('Algum fluxo falhou', 'errorTrigger', 1, {}), 0, 0],
      [banco('Registrar a falha', 'insert into contraprova.falhas (fluxo, no, mensagem, execucao) values ($1, $2, $3, $4)', "$json.workflow?.name ?? null, $json.execution?.lastNodeExecuted ?? null, ($json.execution?.error?.message ?? $json.trigger?.error?.message ?? '').slice(0, 500), String($json.execution?.id ?? '')"), 1, 0],
    ],
    liga: [['Algum fluxo falhou', 'Registrar a falha']],
  },
};

function montar(chave) {
  const { nos, liga, nota } = FLUXOS[chave], { id, nome } = FLUXO[chave];
  const connections = {};
  for (const [de, para, saida = 0, entrada = 0] of liga) {
    const c = ((connections[de] ??= { main: [] }).main);
    while (c.length <= saida) c.push([]);
    c[saida].push({ node: para, type: 'main', index: entrada });
  }
  const topo = Math.min(...nos.map(([, , y]) => y));
  return {
    id, name: `Contraprova ${nome}`, active: false,
    nodes: [
      { id: `${id}-nota`, name: 'Nota', type: 'n8n-nodes-base.stickyNote', typeVersion: 1, position: [0, Math.round(topo * 200) - 190], parameters: { content: `## ${nome}\n${nota}`, width: 520, height: 140, color: 7 } },
      ...nos.map(([n, x, y], k) => ({ id: `${id}-${k + 1}`, ...n, position: [Math.round(x * 230), Math.round(y * 200)] })),
    ],
    connections,
    settings: {
      executionOrder: 'v1', timezone: 'America/Sao_Paulo', callerPolicy: 'workflowsFromSameOwner',
      // cada execução carrega meses de pedidos: guardar só as que falham mantém o banco do n8n leve.
      // a decisão é a exceção: a tela de quem aprovou consulta a execução para dizer que deu certo
      saveDataSuccessExecution: chave === 'decisao' ? 'all' : 'none', saveDataErrorExecution: 'all', saveManualExecutions: true,
      ...(chave === 'falhas' ? {} : { errorWorkflow: FLUXO.falhas.id }),
    },
    pinData: {}, meta: { templateCredsSetupCompleted: true }, tags: [],
  };
}

const conferir = process.argv.includes('--conferir');
let velhos = 0;
for (const chave of Object.keys(FLUXOS)) {
  const arquivo = new URL(`${FLUXO[chave].nome[0]}-${chave}.json`, import.meta.url);
  const texto = `${JSON.stringify(montar(chave), null, 2)}\n`;
  if (!conferir) writeFileSync(arquivo, texto);
  else if (readFileSync(arquivo, 'utf8') !== texto) { velhos++; console.error(`${arquivo.pathname} está desatualizado. Rode npm run fluxos.`); }
}
if (velhos) process.exit(1);
console.log(conferir ? 'fluxos em dia com o motor' : `${Object.keys(FLUXOS).length} fluxos montados`);
