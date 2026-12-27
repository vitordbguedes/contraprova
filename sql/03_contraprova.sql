-- 03 · O que o fluxo lembra, decide e mede. Só o n8n escreve aqui.
create schema if not exists contraprova;

-- Ajustes que mudam sem abrir o fluxo. Nenhuma chave mora aqui: chave é credencial do n8n.
create table if not exists contraprova.ajustes (chave text primary key, valor text, para_que text not null);
insert into contraprova.ajustes values
  ('semana_do_replay', null, 'Semana que o fluxo deve tratar como a última fechada. Vazio usa o relógio.'),
  ('ia_url', 'http://127.0.0.1:8091/v1', 'Endereço de qualquer serviço que fale o formato da OpenAI.'),
  ('ia_modelo', 'qwen3.5-4b', 'Nome do modelo nesse endereço.'),
  ('canal_url', null, 'Webhook do Slack, Teams ou outro canal. Vazio não avisa ninguém.'),
  ('pedir_decisao', 'sim', 'Se "nao", o laudo é guardado sem esperar uma pessoa. Serve para o replay.')
on conflict (chave) do nothing;

create table if not exists contraprova.leituras (
  semana int, metrica text, valor float8, esperado float8, inferior float8, superior float8,
  desvios float8, fora boolean, nivel text, primary key (semana, metrica));

-- Semanas fora da faixa que não podem virar referência.
create table if not exists contraprova.foras (metrica text, semana int, primary key (metrica, semana));

create table if not exists contraprova.casos (
  id text primary key, metrica text not null, sentido text not null, nivel text not null,
  abriu int not null, fechou int, estado text not null check (estado in ('aberto', 'voltou', 'novo_patamar')),
  semanas int[] not null, dentro int not null default 0, filtros jsonb not null default '[]');

create table if not exists contraprova.laudos (
  id int generated always as identity primary key,
  metrica text not null, semana int not null, laudo jsonb not null,
  causa text not null, alcance text not null, firmeza text not null,
  texto text, escrito_por text, criado_em timestamptz not null default now(),
  unique (metrica, semana));

-- Cada afirmação do texto da IA, com a evidência que a sustenta ou o motivo de ter caído.
create table if not exists contraprova.conferencias (
  id int generated always as identity primary key, laudo_id int references contraprova.laudos on delete cascade,
  tentativa int not null, texto text, numeros int, com_prova int, sem_prova jsonb not null default '[]',
  aprovado boolean not null, tokens_entrada int, tokens_saida int, ms int);

create table if not exists contraprova.vozes (
  laudo_id int references contraprova.laudos on delete cascade, pedido_id int, tema text,
  bate_com_o_fato boolean, primary key (laudo_id, pedido_id));

create table if not exists contraprova.decisoes (
  id int generated always as identity primary key, laudo_id int references contraprova.laudos on delete cascade,
  decisao text not null check (decisao in ('aprovar', 'ajustar', 'recusar')), motivo text, criado_em timestamptz not null default now());

create table if not exists contraprova.acoes (
  id int generated always as identity primary key, laudo_id int unique references contraprova.laudos on delete cascade,
  area text not null, acao text not null, prazo_semana int not null, numeros jsonb not null,
  estado text not null default 'aberta' check (estado in ('aberta', 'resolvida', 'sem_efeito')), criado_em timestamptz not null default now());

create table if not exists contraprova.retornos (
  acao_id int references contraprova.acoes on delete cascade, semana int, valor float8, esperado float8,
  inferior float8, superior float8, voltou boolean, primary key (acao_id, semana));

create table if not exists contraprova.falhas (
  id int generated always as identity primary key, fluxo text, no text, mensagem text, execucao text, criado_em timestamptz not null default now());

-- A última semana fechada: a do replay, se houver, ou a que terminou no domingo passado.
create or replace function contraprova.semana_atual() returns int language sql stable as $$
  select coalesce(nullif((select valor from contraprova.ajustes where chave = 'semana_do_replay'), '')::int,
                  negocio.dia(now()::timestamp) / 7 - 1) $$;

create or replace function contraprova.memoria() returns json language sql stable as $$
  select json_build_object(
    'foras', (select json_object_agg(m, coalesce((select json_agg(semana order by semana) from contraprova.foras f where f.metrica = m), '[]'))
              from unnest(array['pedidos', 'receita', 'aprovacao', 'tempo', 'atraso', 'detracao']) m),
    'casos', coalesce((select json_agg(json_build_object('id', id, 'metrica', metrica, 'sentido', sentido, 'nivel', nivel, 'abriu', abriu,
              'fechou', fechou, 'estado', estado, 'semanas', semanas, 'dentro', dentro, 'filtros', filtros, 'laudos', '[]'::json))
              from contraprova.casos where estado = 'aberto'), '[]')) $$;

-- Guarda a memória inteira de uma vez: ou tudo muda, ou nada muda.
create or replace function contraprova.guardar_memoria(m jsonb) returns int language plpgsql as $$
begin
  delete from contraprova.foras;
  insert into contraprova.foras select k, v::int from jsonb_each(m->'foras') f(k, l), jsonb_array_elements_text(l) v on conflict do nothing;
  insert into contraprova.casos (id, metrica, sentido, nivel, abriu, fechou, estado, semanas, dentro, filtros)
  select c->>'id', c->>'metrica', c->>'sentido', c->>'nivel', (c->>'abriu')::int, (c->>'fechou')::int, c->>'estado',
         array(select jsonb_array_elements_text(c->'semanas')::int), (c->>'dentro')::int, c->'filtros'
  from jsonb_array_elements(m->'casos') c
  on conflict (id) do update set fechou = excluded.fechou, estado = excluded.estado, nivel = excluded.nivel,
    semanas = excluded.semanas, dentro = excluded.dentro, filtros = excluded.filtros;
  return (select count(*) from contraprova.casos where estado = 'aberto');
end $$;
