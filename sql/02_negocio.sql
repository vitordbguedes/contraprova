-- 02 · Camada de negócio: uma linha por pedido, com a definição de cada campo em um lugar só.
-- Toda métrica do projeto sai daqui. Se a definição mudar, muda para todo mundo.
create schema if not exists negocio;

-- O dia zero é a segunda-feira 02/01/2017. Semana = dia / 7, sempre de segunda a domingo.
create or replace function negocio.dia(t timestamp) returns int
language sql immutable parallel safe as $$ select (t::date - date '2017-01-02') $$;

drop materialized view if exists negocio.pedidos cascade;
create materialized view negocio.pedidos as
with principal as (
  -- 1,3% dos pedidos têm mais de uma loja: o pedido fica com a loja do item mais caro
  select distinct on (i.order_id) i.order_id, i.seller_id, p.product_category_name as categoria
  from bruto.itens i left join bruto.produtos p using (product_id)
  order by i.order_id, i.price desc, i.order_item_id
), itens as (
  select order_id, sum(price + freight_value) as valor, count(*) as itens
  from bruto.itens group by order_id
), pagamento as (
  select distinct on (order_id) order_id, payment_type as pagamento,
         sum(payment_value) over (partition by order_id) as pago
  from bruto.pagamentos order by order_id, payment_value desc, payment_sequential
), nota as (
  -- 547 pedidos têm mais de uma avaliação: vale a última respondida
  select distinct on (order_id) order_id, review_score as nota,
         review_creation_date as nota_enviada, review_answer_timestamp as nota_respondida,
         nullif(btrim(review_comment_message), '') as comentario
  from bruto.avaliacoes order by order_id, review_answer_timestamp desc, review_id
)
select
  row_number() over (order by o.order_purchase_timestamp, o.order_id)::int as id,
  o.order_id,
  o.order_status                                   as situacao,
  c.customer_state                                 as uf,
  coalesce(l.seller_state, '??')                   as uf_loja,
  coalesce(pr.categoria, 'sem_categoria')          as categoria,
  coalesce(pr.seller_id, 'sem_loja')               as loja,
  coalesce(pg.pagamento, 'sem_pagamento')          as pagamento,
  coalesce(it.valor, 0)::numeric(10,2)             as valor,
  coalesce(pg.pago, 0)::numeric(10,2)              as pago,
  coalesce(it.itens, 0)::int                       as itens,
  negocio.dia(o.order_purchase_timestamp)          as dia_compra,
  negocio.dia(o.order_approved_at)                 as dia_aprovacao,
  negocio.dia(o.order_delivered_carrier_date)      as dia_postagem,
  negocio.dia(o.order_delivered_customer_date)     as dia_entrega,
  negocio.dia(o.order_estimated_delivery_date)     as dia_prometido,
  round(extract(epoch from o.order_approved_at - o.order_purchase_timestamp) / 3600)::int             as h_aprovacao,
  round(extract(epoch from o.order_delivered_carrier_date - o.order_purchase_timestamp) / 3600)::int  as h_postagem,
  round(extract(epoch from o.order_delivered_customer_date - o.order_purchase_timestamp) / 3600)::int as h_entrega,
  n.nota,
  negocio.dia(n.nota_enviada)                      as dia_nota_enviada,
  negocio.dia(n.nota_respondida)                   as dia_nota,
  n.comentario
from bruto.pedidos o
join bruto.clientes c using (customer_id)
left join principal pr using (order_id)
left join bruto.lojas l on l.seller_id = pr.seller_id
left join itens it using (order_id)
left join pagamento pg using (order_id)
left join nota n using (order_id);

create unique index on negocio.pedidos (id);
create index on negocio.pedidos (dia_compra);
create index on negocio.pedidos (dia_entrega);
create index on negocio.pedidos (dia_aprovacao);
create index on negocio.pedidos (dia_nota);

-- O que se sabia no fim de um dia. É o que impede o replay de olhar o futuro:
-- um pedido entregue depois de "ate" aparece como ainda não entregue.
create or replace function negocio.ate(ate int, desde int default -10000)
returns table (
  id int, uf text, uf_loja text, categoria text, loja text, pagamento text,
  valor numeric, pago numeric, itens int,
  dia_compra int, dia_aprovacao int, dia_postagem int, dia_entrega int, dia_prometido int,
  h_aprovacao int, h_postagem int, h_entrega int,
  nota int, dia_nota_enviada int, dia_nota int
) language sql stable parallel safe as $$
  select id, uf::text, uf_loja::text, categoria, loja, pagamento, valor, pago, itens,
         dia_compra,
         case when dia_aprovacao <= ate then dia_aprovacao end,
         case when dia_postagem  <= ate then dia_postagem end,
         case when dia_entrega   <= ate then dia_entrega end,
         dia_prometido,
         case when dia_aprovacao <= ate then h_aprovacao end,
         case when dia_postagem  <= ate then h_postagem end,
         case when dia_entrega   <= ate then h_entrega end,
         case when dia_nota <= ate then nota end,
         case when dia_nota <= ate then dia_nota_enviada end,
         case when dia_nota <= ate then dia_nota end
  from negocio.pedidos
  where dia_compra <= ate
    and greatest(dia_compra, dia_aprovacao, dia_entrega, dia_nota) >= desde
$$;

-- As seis métricas vigiadas, semana a semana. numerador / denominador = valor.
create or replace view negocio.metricas_semana as
select 'pedidos' as metrica, dia_compra / 7 as semana, count(*)::numeric as numerador, 1::numeric as denominador
  from negocio.pedidos where dia_compra >= 0 group by 2
union all
select 'receita', dia_compra / 7, sum(valor), 1
  from negocio.pedidos where dia_compra >= 0 group by 2
union all
select 'aprovacao', dia_aprovacao / 7, count(*) filter (where h_aprovacao > 24), count(*)
  from negocio.pedidos where dia_aprovacao >= 0 group by 2
union all
select 'tempo', dia_entrega / 7, sum(h_entrega) / 24.0, count(*)
  from negocio.pedidos where dia_entrega >= 0 group by 2
union all
select 'atraso', dia_entrega / 7, count(*) filter (where dia_entrega > dia_prometido), count(*)
  from negocio.pedidos where dia_entrega >= 0 group by 2
union all
select 'detracao', dia_nota / 7, count(*) filter (where nota <= 2), count(*)
  from negocio.pedidos where dia_nota >= 0 group by 2;

-- Código curto de cada valor, do mais comum ao mais raro. É o mesmo do arquivo compacto.
drop materialized view if exists negocio.dicionario;
create materialized view negocio.dicionario as
with valores as (
  select 'uf' as dimensao, uf::text as nome, count(*) as n from negocio.pedidos group by uf
  union all select 'ufLoja', uf_loja::text, count(*) from negocio.pedidos group by uf_loja
  union all select 'categoria', categoria, count(*) from negocio.pedidos group by categoria
  union all select 'loja', loja, count(*) from negocio.pedidos group by loja
  union all select 'pagamento', pagamento, count(*) from negocio.pedidos group by pagamento
)
select dimensao, nome, (row_number() over (partition by dimensao order by n desc, nome) - 1)::int as codigo from valores;
create unique index on negocio.dicionario (dimensao, nome);

-- Os pedidos em colunas, em um JSON só: o formato que o motor lê. Uma linha por coluna sai
-- muito mais leve que um item do n8n por pedido.
create or replace function negocio.colunas(ate int, desde int) returns json
language sql stable as $$
  select json_build_object(
    'n', count(*),
    'valor', json_agg((p.valor * 100)::int order by p.id), 'pago', json_agg((p.pago * 100)::int order by p.id),
    'diaCompra', json_agg(p.dia_compra order by p.id), 'diaAprovacao', json_agg(p.dia_aprovacao order by p.id),
    'diaPostagem', json_agg(p.dia_postagem order by p.id), 'diaEntrega', json_agg(p.dia_entrega order by p.id),
    'diaPrometido', json_agg(p.dia_prometido order by p.id),
    'hAprovacao', json_agg(p.h_aprovacao order by p.id), 'hPostagem', json_agg(p.h_postagem order by p.id),
    'hEntrega', json_agg(p.h_entrega order by p.id),
    'diaNotaEnviada', json_agg(p.dia_nota_enviada order by p.id), 'diaNota', json_agg(p.dia_nota order by p.id),
    'loja', json_agg(l.codigo order by p.id), 'uf', json_agg(u.codigo order by p.id),
    'ufLoja', json_agg(ul.codigo order by p.id), 'categoria', json_agg(c.codigo order by p.id),
    'pagamento', json_agg(g.codigo order by p.id), 'itens', json_agg(p.itens order by p.id),
    'nota', json_agg(p.nota order by p.id))
  from negocio.ate(ate, desde) p
  join negocio.dicionario l  on l.dimensao = 'loja' and l.nome = p.loja
  join negocio.dicionario u  on u.dimensao = 'uf' and u.nome = p.uf
  join negocio.dicionario ul on ul.dimensao = 'ufLoja' and ul.nome = p.uf_loja
  join negocio.dicionario c  on c.dimensao = 'categoria' and c.nome = p.categoria
  join negocio.dicionario g  on g.dimensao = 'pagamento' and g.nome = p.pagamento
$$;
