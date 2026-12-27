// @ts-check
/** Nomes que uma pessoa lê, em português e inglês. */

/** @typedef {'pt'|'en'} Idioma */

/** @type {Record<string, [string, string]>} categoria da base: [português, inglês] */
export const CATEGORIAS = {
  cama_mesa_banho: ['cama, mesa e banho', 'bed, bath and table'], beleza_saude: ['beleza e saúde', 'health and beauty'],
  esporte_lazer: ['esporte e lazer', 'sports and leisure'], informatica_acessorios: ['acessórios de informática', 'computer accessories'],
  moveis_decoracao: ['móveis e decoração', 'furniture and decor'], utilidades_domesticas: ['utilidades domésticas', 'housewares'],
  relogios_presentes: ['relógios e presentes', 'watches and gifts'], telefonia: ['telefonia', 'telephony'], automotivo: ['automotivo', 'automotive'],
  brinquedos: ['brinquedos', 'toys'], cool_stuff: ['novidades', 'cool stuff'], ferramentas_jardim: ['ferramentas e jardim', 'garden tools'],
  perfumaria: ['perfumaria', 'perfumery'], bebes: ['bebês', 'baby'], eletronicos: ['eletrônicos', 'electronics'], papelaria: ['papelaria', 'stationery'],
  sem_categoria: ['sem categoria', 'no category'], fashion_bolsas_e_acessorios: ['bolsas e acessórios', 'bags and accessories'], pet_shop: ['pet shop', 'pet shop'],
  moveis_escritorio: ['móveis de escritório', 'office furniture'], consoles_games: ['consoles e games', 'consoles and games'], malas_acessorios: ['malas e acessórios', 'luggage'],
  eletrodomesticos: ['eletrodomésticos', 'home appliances'], construcao_ferramentas_construcao: ['ferramentas de construção', 'construction tools'],
  eletroportateis: ['eletroportáteis', 'small appliances'], instrumentos_musicais: ['instrumentos musicais', 'musical instruments'],
  livros_interesse_geral: ['livros de interesse geral', 'general interest books'], casa_construcao: ['casa e construção', 'home construction'],
  alimentos: ['alimentos', 'food'], moveis_sala: ['móveis de sala', 'living room furniture'], casa_conforto: ['casa e conforto', 'home comfort'], audio: ['áudio', 'audio'],
  bebidas: ['bebidas', 'drinks'], market_place: ['marketplace', 'marketplace'], livros_tecnicos: ['livros técnicos', 'technical books'], climatizacao: ['climatização', 'air conditioning'],
  moveis_cozinha_area_de_servico_jantar_e_jardim: ['móveis de cozinha e jardim', 'kitchen and garden furniture'], fashion_calcados: ['calçados', 'shoes'],
  eletrodomesticos_2: ['eletrodomésticos (2)', 'home appliances (2)'], industria_comercio_e_negocios: ['indústria e negócios', 'industry and business'],
  construcao_ferramentas_iluminacao: ['iluminação', 'lighting tools'], alimentos_bebidas: ['alimentos e bebidas', 'food and drinks'], telefonia_fixa: ['telefonia fixa', 'landline phones'],
  artes: ['artes', 'art'], construcao_ferramentas_jardim: ['ferramentas de jardim', 'garden construction tools'], agro_industria_e_comercio: ['agro e indústria', 'agro and industry'],
  pcs: ['computadores', 'computers'], construcao_ferramentas_seguranca: ['ferramentas de segurança', 'safety tools'], sinalizacao_e_seguranca: ['sinalização e segurança', 'signs and safety'],
  artigos_de_natal: ['artigos de Natal', 'Christmas items'], fashion_underwear_e_moda_praia: ['moda praia e íntima', 'underwear and beachwear'],
  fashion_roupa_masculina: ['roupa masculina', "men's clothing"], construcao_ferramentas_ferramentas: ['ferramentas', 'tools'], moveis_quarto: ['móveis de quarto', 'bedroom furniture'],
  tablets_impressao_imagem: ['tablets e impressão', 'tablets and printing'], portateis_casa_forno_e_cafe: ['portáteis de cozinha', 'ovens and coffee makers'], cine_foto: ['cine e foto', 'film and photo'],
  dvds_blu_ray: ['DVDs e Blu-ray', 'DVDs and Blu-ray'], livros_importados: ['livros importados', 'imported books'], artigos_de_festas: ['artigos de festa', 'party supplies'],
  fashion_roupa_feminina: ['roupa feminina', "women's clothing"], moveis_colchao_e_estofado: ['colchões e estofados', 'mattresses and upholstery'], musica: ['música', 'music'], flores: ['flores', 'flowers'],
  fraldas_higiene: ['fraldas e higiene', 'diapers and hygiene'], fashion_esporte: ['moda esportiva', 'sportswear'], artes_e_artesanato: ['artesanato', 'arts and crafts'],
  casa_conforto_2: ['casa e conforto (2)', 'home comfort (2)'], portateis_cozinha_e_preparadores_de_alimentos: ['preparadores de alimentos', 'food processors'], la_cuisine: ['cozinha', 'la cuisine'],
  cds_dvds_musicais: ['CDs e DVDs musicais', 'music CDs and DVDs'], fashion_roupa_infanto_juvenil: ['roupa infantojuvenil', "children's clothing"], pc_gamer: ['PC gamer', 'gaming PCs'],
  seguros_e_servicos: ['seguros e serviços', 'insurance and services'],
};
/** @type {Record<string, [string, string]>} */
export const PAGAMENTOS = {
  credit_card: ['cartão de crédito', 'credit card'], boleto: ['boleto', 'boleto (bank slip)'], voucher: ['voucher', 'voucher'],
  debit_card: ['cartão de débito', 'debit card'], not_defined: ['pagamento não definido', 'undefined payment'], sem_pagamento: ['sem pagamento', 'no payment'],
};
/** @type {Record<string, [string, string]>} */
export const FATORES = {
  preparo: ['tempo até a loja postar', 'time for the store to ship'], transito: ['tempo de transporte', 'transport time'], promessa: ['prazo prometido', 'promised delivery time'],
  entrega: ['situação da entrega', 'delivery status'], experiencia: ['nota na mesma situação de entrega', 'score at the same delivery status'],
  lentidao: ['demora no mesmo meio de pagamento', 'delay within the same payment method'], meio: ['troca de meio de pagamento', 'shift between payment methods'],
  pedidos: ['número de pedidos', 'number of orders'], ticket: ['valor médio do pedido', 'average order value'], lojas: ['lojas com venda', 'stores with sales'], venda_por_loja: ['pedidos por loja', 'orders per store'],
};
/** @type {Record<string, [string, string]>} */
export const EVENTOS = {
  black_friday: ['Black Friday', 'Black Friday'], natal: ['Natal', 'Christmas'], dia_das_maes: ['Dia das Mães', "Mother's Day"], dia_dos_pais: ['Dia dos Pais', "Father's Day"],
  dia_dos_namorados: ['Dia dos Namorados', "Brazilian Valentine's Day"], dia_das_criancas: ['Dia das Crianças', "Children's Day"], confraternizacao: ['Ano Novo', 'New Year'],
  carnaval: ['Carnaval', 'Carnival'], cinzas: ['Quarta-feira de Cinzas', 'Ash Wednesday'], sexta_santa: ['Sexta-feira Santa', 'Good Friday'], tiradentes: ['Tiradentes', 'Tiradentes Day'],
  trabalho: ['Dia do Trabalho', 'Labor Day'], corpus_christi: ['Corpus Christi', 'Corpus Christi'], independencia: ['Independência', 'Independence Day'], aparecida: ['Nossa Senhora Aparecida', 'Our Lady of Aparecida'],
  finados: ['Finados', "All Souls' Day"], republica: ['Proclamação da República', 'Republic Day'],
};
/** @type {Record<string, [string, string]>} */
export const AREAS = {
  checkout: ['Produto e checkout', 'Product and checkout'], logistica: ['Logística', 'Logistics'], lojas: ['Operação de lojas', 'Seller operations'], pagamentos: ['Pagamentos', 'Payments'],
  dados: ['Dados', 'Data'], catalogo: ['Catálogo e qualidade', 'Catalog and quality'], atendimento: ['Atendimento', 'Customer service'], comercial: ['Comercial', 'Commercial'],
  precos: ['Preços', 'Pricing'], planejamento: ['Planejamento', 'Planning'],
};
/** @type {Record<string, [string, string]>} */
export const METRICAS_NOMES = {
  pedidos: ['Pedidos', 'Orders'], receita: ['Receita', 'Revenue'], aprovacao: ['Pagamento aprovado depois de 24 horas', 'Payments approved after 24 hours'],
  tempo: ['Tempo até a entrega', 'Time to delivery'], atraso: ['Entrega fora do prazo', 'Late deliveries'], detracao: ['Notas 1 e 2', '1 and 2 star reviews'],
};
