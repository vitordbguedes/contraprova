# Arquitetura

O motor é uma pasta de JavaScript sem dependências (`motor/`). Os nós do n8n, os testes, a avaliação e o site usam os mesmos arquivos. Assim o que foi testado é o que roda.

```mermaid
flowchart LR
  subgraph dados [Dados]
    csv[CSVs da Olist] --> bruto[(bruto)]
    bruto --> negocio[(negocio)]
  end
  subgraph n8n [Fluxos no n8n]
    vigia[1 Vigia] --> inv[2 Investigação]
    inv --> voz[3 Voz do cliente]
    inv --> laudo[4 Laudo escrito]
    voz --> laudo
    laudo --> dec[5 Decisão e ação]
    ret[6 Retorno]
    falhas[9 Falhas]
  end
  negocio --> vigia
  negocio --> inv
  dec --> memoria[(contraprova)]
  memoria --> ret
  ia[Modelo de linguagem local] <--> voz
  ia <--> laudo
  pessoa((Responsável)) <--> dec
  motor[motor/] -. empacotado em cada nó .-> n8n
  motor -. mesmo código .-> site[Site e laboratório]
  motor -. mesmo código .-> testes[Testes e avaliação]
```

## Camadas

| Camada | Onde | O que faz |
|---|---|---|
| Bruto | `sql/01_bruto.sql` | Espelha os CSVs publicados, sem corrigir nada |
| Negócio | `sql/02_negocio.sql` | Uma linha por pedido, com os tempos e a função que devolve só o que se sabia na data |
| Memória | `sql/03_contraprova.sql` | Leituras, casos, laudos, conferências da IA, decisões, ações, retornos e falhas |
| Motor | `motor/` | Carta de controle, busca do lugar, decomposição, contraprovas, ação e texto |
| Fluxos | `fluxos/` | `montar.mjs` gera os sete JSON a partir do motor |
| Avaliação | `avaliacao/` | História refeita, problemas plantados e métodos rivais |
| Site | `site/` | Página estática em três línguas, com cena 3D e o motor no navegador |

## Os fluxos

1. **Vigia.** Toda segunda lê seis indicadores e compara cada um com a própria faixa. Só chama a investigação se algo saiu.
2. **Investigação.** Cada nó é uma pergunta: o dado está inteiro, é data do calendário, o que diria a pressa, como mudou, o que sobra sem o grupo.
3. **Voz do cliente.** Quando a queixa é de cliente, a IA classifica os comentários e o banco confere se o fato bate.
4. **Laudo escrito.** A IA escreve com as evidências na mão. Uma regra confere cada número e o sentido dele. Reprovou duas vezes, vai o texto do motor.
5. **Decisão e ação.** O fluxo para e espera uma pessoa aprovar, ajustar ou recusar.
6. **Retorno.** Nas semanas seguintes, mede se o indicador voltou para a faixa.
9. **Falhas.** Qualquer erro dos outros fluxos fica guardado aqui.

## Do pedido ao laudo

O n8n recebe do Postgres as colunas do período, já cortadas na data em que a leitura acontece. Nenhuma semana vê o futuro, e um teste cobra isso (`testes/passado.test.js`). O resto acontece em memória, dentro dos nós.
