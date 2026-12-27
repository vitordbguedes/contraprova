#!/usr/bin/env bash
# Baixa os CSVs publicados pela Olist, confere o conteúdo e carrega no Postgres.
# Uso: DATABASE_URL=postgres://... ferramentas/carregar.sh [pasta_dos_csvs]
set -euo pipefail
raiz="$(cd "$(dirname "$0")/.." && pwd)"
pasta="${1:-$raiz/dados/brutos}"
origem="https://raw.githubusercontent.com/olist/work-at-olist-data/master/datasets"
: "${DATABASE_URL:?defina DATABASE_URL}"
mkdir -p "$pasta"

while read -r soma arquivo; do
  if [ ! -f "$pasta/$arquivo" ]; then
    echo "baixando $arquivo"
    curl -fsSL --retry 3 -o "$pasta/$arquivo" "$origem/$arquivo"
  fi
  echo "$soma  $pasta/$arquivo" | sha256sum --check --quiet
done < "$raiz/dados/brutos.sha256"
echo "arquivos conferidos"

sql() { psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q "$@"; }
sql -f "$raiz/sql/01_bruto.sql"
copia() { sql -c "\\copy bruto.$1 from '$pasta/$2' with (format csv, header true)"; }
copia clientes   olist_customers_dataset.csv
copia pedidos    olist_orders_dataset.csv
copia itens      olist_order_items_dataset.csv
copia pagamentos olist_order_payments_dataset.csv
copia avaliacoes olist_order_reviews_dataset.csv
copia produtos   olist_products_dataset.csv
copia lojas      olist_sellers_dataset.csv
sql -f "$raiz/sql/02_negocio.sql"
sql -At -c "select count(*) || ' pedidos carregados' from negocio.pedidos"
