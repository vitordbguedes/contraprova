-- Resume o que ficou gravado depois de rodar as 59 semanas pelo n8n. Um objeto JSON, para avaliacao/resultados/n8n.json.
-- Uso: psql "$DATABASE_URL" -At -f avaliacao/n8n.sql
with textos as (
  select laudo_id, count(*) as tentativas, bool_or(aprovado) as aprovado
  from contraprova.conferencias group by laudo_id
), entrega as (
  select * from contraprova.vozes where tema in ('atrasou', 'nao_recebeu')
)
select json_build_object(
  'leituras', (select count(*) from contraprova.leituras),
  'casos', (select count(*) from contraprova.casos),
  'laudos', (select count(*) from contraprova.laudos),
  'falhas', (select count(*) from contraprova.falhas),
  'ia', json_build_object(
    'textos', (select count(*) from textos),
    'primeira', (select count(*) from textos where aprovado and tentativas = 1),
    'segunda', (select count(*) from textos where aprovado and tentativas > 1),
    'reserva', (select count(*) from textos where not aprovado),
    'msPorTexto', (select round(percentile_cont(0.5) within group (order by ms)) from contraprova.conferencias),
    'numeros', (select sum(numeros) from contraprova.conferencias),
    'comProva', (select sum(com_prova) from contraprova.conferencias)
  ),
  'voz', json_build_object(
    'total', (select count(*) from contraprova.vozes),
    'entrega', (select count(*) from entrega),
    'batem', (select count(*) from entrega where bate_com_o_fato)
  )
);
