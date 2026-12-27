-- 01 · Tabelas brutas: espelham os CSVs publicados pela Olist, sem correção nenhuma.
-- Quem corrige ou recusa um dado é o fluxo, à vista de todos, e não a carga.
create schema if not exists bruto;

drop table if exists bruto.pedidos, bruto.itens, bruto.pagamentos, bruto.avaliacoes,
                     bruto.clientes, bruto.produtos, bruto.lojas cascade;

create table bruto.pedidos (
  order_id text primary key,
  customer_id text not null,
  order_status text not null,
  order_purchase_timestamp timestamp not null,
  order_approved_at timestamp,
  order_delivered_carrier_date timestamp,
  order_delivered_customer_date timestamp,
  order_estimated_delivery_date timestamp not null
);

create table bruto.itens (
  order_id text not null,
  order_item_id int not null,
  product_id text not null,
  seller_id text not null,
  shipping_limit_date timestamp,
  price numeric(10,2) not null,
  freight_value numeric(10,2) not null,
  primary key (order_id, order_item_id)
);

create table bruto.pagamentos (
  order_id text not null,
  payment_sequential int not null,
  payment_type text not null,
  payment_installments int,
  payment_value numeric(10,2) not null
);

create table bruto.avaliacoes (
  review_id text not null,
  order_id text not null,
  review_score int not null,
  review_comment_title text,
  review_comment_message text,
  review_creation_date timestamp not null,
  review_answer_timestamp timestamp not null
);

create table bruto.clientes (
  customer_id text primary key,
  customer_unique_id text not null,
  customer_zip_code_prefix text,
  customer_city text,
  customer_state char(2) not null
);

create table bruto.produtos (
  product_id text primary key,
  product_category_name text,
  product_name_lenght int,
  product_description_lenght int,
  product_photos_qty int,
  product_weight_g int,
  product_length_cm int,
  product_height_cm int,
  product_width_cm int
);

create table bruto.lojas (
  seller_id text primary key,
  seller_zip_code_prefix text,
  seller_city text,
  seller_state char(2) not null
);
