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

-- Comentários de quem deu nota 1 ou 2 no recorte do caso, e o que o banco sabia do pedido
-- no dia da avaliação. O texto do cliente não sai do banco de quem roda o fluxo.
create or replace function contraprova.comentarios(semana int, filtros jsonb, maximo int)
returns table (pedido_id int, comentario text, recebeu boolean, atrasou boolean, ia_url text, ia_modelo text) language sql stable as $$
  select p.id, p.comentario, coalesce(p.dia_entrega <= p.dia_nota, false), coalesce(p.dia_entrega > p.dia_prometido, false),
         (select valor from contraprova.ajustes where chave = 'ia_url'), (select valor from contraprova.ajustes where chave = 'ia_modelo')
  from negocio.pedidos p
  where p.dia_nota between semana * 7 and semana * 7 + 6 and p.nota <= 2 and p.comentario is not null
    and not exists (
      select 1 from jsonb_array_elements(filtros) f
      where jsonb_array_length(f->'valores') > 0
        and not (f->'valores' @> to_jsonb(case f->>'dimensao'
          when 'rota' then (p.uf <> p.uf_loja)::int
          else (select d.codigo from negocio.dicionario d where d.dimensao = f->>'dimensao' and d.nome = case f->>'dimensao'
                 when 'uf' then p.uf when 'ufLoja' then p.uf_loja when 'categoria' then p.categoria when 'loja' then p.loja else p.pagamento end) end)))
  -- ordem fixa e sem relação com o conteúdo, para a amostra ser sempre a mesma
  order by md5(p.id::text) limit maximo $$;

create or replace function contraprova.laudo_para_escrever(qual int)
returns table (laudo_id int, laudo jsonb, dicionario json, vozes json, ia_url text, ia_modelo text, pedir_decisao text) language sql stable as $$
  select l.id, l.laudo,
         (select json_object_agg(dimensao, nomes) from (
            select dimensao, json_agg(case when dimensao = 'loja' then left(nome, 6) else nome end order by codigo) as nomes from negocio.dicionario group by 1) d),
         coalesce((select json_agg(v) from (select tema, count(*)::int as clientes, count(*) filter (where bate_com_o_fato)::int as batem
                    from contraprova.vozes where vozes.laudo_id = l.id group by 1) v), '[]'),
         (select valor from contraprova.ajustes where chave = 'ia_url'), (select valor from contraprova.ajustes where chave = 'ia_modelo'),
         (select valor from contraprova.ajustes where chave = 'pedir_decisao')
  from contraprova.laudos l where l.id = qual $$;

-- Duas semanas seguidas na faixa resolvem a ação. Quatro sem voltar dizem que ela não teve efeito.
create or replace function contraprova.guardar_retorno(qual int, s int, r jsonb)
returns table (acao_id int, semana int, voltou boolean, estado text) language plpgsql as $$
begin
  -- semana sem volume para ler não conta a favor nem contra
  if r is null or jsonb_typeof(r) = 'null' then return; end if;
  insert into contraprova.retornos values (qual, s, (r->>'valor')::float8, (r->>'esperado')::float8, (r->>'inferior')::float8, (r->>'superior')::float8, (r->>'voltou')::boolean)
  on conflict on constraint retornos_pkey do update set valor = excluded.valor, voltou = excluded.voltou;
  update contraprova.acoes a set estado = case
      when (select count(*) = 2 and bool_and(x.voltou) from (select t.voltou from contraprova.retornos t where t.acao_id = qual order by t.semana desc limit 2) x) then 'resolvida'
      when (select count(*) = 4 and not bool_or(x.voltou) from (select t.voltou from contraprova.retornos t where t.acao_id = qual order by t.semana desc limit 4) x) then 'sem_efeito'
      else a.estado end
  where a.id = qual;
  return query select t.acao_id, t.semana, t.voltou, a.estado from contraprova.retornos t join contraprova.acoes a on a.id = t.acao_id where t.acao_id = qual and t.semana = s;
end $$;
