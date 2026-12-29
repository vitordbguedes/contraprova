# Contraprova

[English](README.en.md)

Quando um indicador do negócio sai da faixa, a Contraprova acha onde e por que ele mudou, tenta derrubar a própria explicação e só então pede uma decisão a uma pessoa. São sete fluxos no n8n, com um motor próprio em JavaScript e uma IA local que escreve o laudo.

[Ver o site](https://vitordbguedes.github.io/vitor-guedes-portfolio/p/contraprova/)

## Problema

Alarme de indicador diz que algo mudou. Quem recebe costuma olhar o maior grupo, culpar o suspeito de sempre e cobrar a área errada. Medi isso em 59 semanas de pedidos reais da Olist: nos 48 laudos em que dava para comparar, a leitura apressada acertaria lugar e causa em 4.

## O que faz

Em agosto de 2018, as entregas fora do prazo foram a 9,4%. O esperado era 1,8%. A leitura apressada diria "São Paulo, transporte". O laudo mostrou outra coisa: o prazo prometido tinha caído de 17,8 para 11,6 dias, e isso responde por 81% da mudança. O transporte responde por 2%. A ação sugerida foi voltar o prazo de SP e PR para 16 dias. Refeitas com esse prazo, as mesmas 1.070 entregas teriam 2,9% de atraso, e não 14,0%. É simulação: ninguém aplicou.

## Com os seus dados

No site, a seção "Traga a sua planilha" roda o mesmo motor sobre qualquer tabela com data e pelo menos 9 semanas (ou 9 meses). Aceita CSV, Excel e texto colado. A planilha não sai do navegador.

Em 1.500 funis simulados com um problema plantado na última semana, o motor percebeu 55%. Quando deu parecer, acertou o lugar em 90% e a causa em 98%. Em 500 funis sem problema, abriu caso em 11 (2,2%). Para repetir: `node avaliacao/livre.js 500`.

## Como decide

1. **Lê** seis indicadores por semana, cada um contra a própria faixa.
2. **Localiza** o grupo que saiu do próprio normal, descontando o tamanho dele.
3. **Decompõe** a mudança entre os fatores possíveis.
4. **Tenta derrubar** a explicação com oito contraprovas: registro, acaso, calendário, tamanho, sem o grupo, resto, régua e repetição.
5. **Escreve** o laudo com IA. Cada número é conferido com o sentido que tem na evidência.
6. **Espera** uma pessoa aprovar, ajustar ou recusar.
7. **Volta** nas semanas seguintes para ver se resolveu.

Detalhes em [docs/arquitetura.md](docs/arquitetura.md) e em [docs/decisoes](docs/decisoes).

## Evidência

Plantei 1.650 problemas conhecidos em semanas normais e comparei com o gabarito.

| Medida | Resultado |
|---|---|
| Problemas vistos | 65% |
| Causa certa, quando deu parecer | 98% |
| Lugar certo, quando deu parecer | 88% |
| Lugar certo por maior contribuição, maior variação e Adtributor | 72% cada |
| Problema do país todo sem culpado falso | 97% |

A comparação de lugar conta só os casos com parecer para a Contraprova e todos os casos vistos para os outros, que sempre apontam alguém. Em transporte mais lento e em preço errado, a maior contribuição ainda localiza melhor (78% contra 63%, e 96% contra 64%).

No n8n 2.49.9, com a IA rodando em processador comum, as 59 semanas foram refeitas sem falha e com os mesmos 22 casos e 58 laudos do motor. Uma semana com caso leva 53 s na mediana, quase tudo na escrita. Dos 41 textos da IA, 34 passaram na primeira conferência e 7 na segunda. Dos 81 comentários de clientes que a IA leu como problema de entrega, o banco confirmou 68.

Os resultados completos estão em [avaliacao/resultados](avaliacao/resultados).

## Como rodar

Precisa do Node 20 ou mais novo.

```sh
npm ci
npm run check        # lint, tipos, testes, fluxos em dia e site
npm run historia     # refaz as 59 semanas
npm run plantados    # planta problemas e compara os métodos
npx --yes serve dist # abre o site
```

Para os fluxos: um Postgres, um n8n e, se quiser a escrita por IA, qualquer endereço que fale o formato da OpenAI.

1. `DATABASE_URL=postgres://... ferramentas/carregar.sh` baixa os dados publicados, confere e carrega.
2. Importe os arquivos de `fluxos/` no n8n e aponte a credencial do Postgres.
3. Ajuste endereço da IA, canal e semana na tabela `contraprova.ajustes`.

`npm run fluxos` remonta os JSON quando o motor muda.

## Limites

- Causa aqui é o fator que explica a conta. O motor diz que o prazo encurtou, não quem encurtou.
- Problema fraco some na variação da semana: 35% dos plantados não foram vistos.
- A base vai de 2016 a 2018 e tem um ano só de histórico útil para datas que se repetem.
- Nenhuma ação foi aplicada na Olist, e o projeto não tem vínculo com a empresa.

## Autoria

Projeto de Vitor Guedes. Construído com agentes de IA; a regra de negócio, a decisão de produto e a validação são minhas.

Dados: Brazilian E-Commerce Public Dataset by Olist, [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), sem fim comercial. Fontes e bibliotecas em [licencas](licencas).

© 2026 Vitor Guedes. Todos os direitos reservados. Condições em [LICENSE](LICENSE).
