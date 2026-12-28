# Contraprova

Quando um indicador do negócio sai da faixa, a Contraprova procura onde mudou, testa a explicação e abre a ação. O motor é JavaScript. Os fluxos n8n só empacotam o mesmo código.

[Abrir o site](https://vitordbguedes.github.io/contraprova/)

## O que o site mostra

O site roda o motor no navegador, em português, inglês e espanhol. Os botões PT, EN e ES ficam no topo. O idioma também entra por `?lang=` e pelo `localStorage` `vg-lang`, o mesmo do portfólio.

A base compacta em `dados/` vem dos CSVs públicos da Olist. Não é o painel de uma empresa em operação. A primeira aba refaz as 59 semanas dessa base, sem olhar o futuro. A segunda planta um problema conhecido numa semana que estava na faixa e mostra o laudo.

O texto do laudo no site é o do motor, sem IA. Nos fluxos, a IA só escreve depois das evidências, e cada número é conferido.

## Como decide

1. Seis cartas de controle leem a semana: pedidos, receita, aprovação depois de 24 horas, tempo até a entrega, atraso e notas 1 e 2.
2. Se a semana saiu da faixa, o motor procura o recorte, decompõe a mudança e passa oito contraprovas.
3. A ação sai da causa, com o número calculado nos pedidos do caso.
4. Semanas seguintes medem se o indicador voltou.

`avaliacao/historia.js` refaz a história. `avaliacao/plantados.js` planta problemas com gabarito e compara com três métodos rivais.

## Como rodar

Precisa do Node 20 ou mais novo.

```sh
npm install
npm test
npm run lint
npm run tipos
npm run build
npm run historia
npm run plantados
```

`npm run build` escreve o site em `dist/`. Para ver no navegador: `npx --yes serve dist`.

Os fluxos n8n estão em `fluxos/`. `npm run fluxos` remonta os JSON a partir do motor.

A carga no Postgres está em `ferramentas/carregar.sh` e nos arquivos `sql/`.

## Autoria

Projeto de Vitor Guedes. O motor, a avaliação e o site são dele. Licença MIT.

A assinatura do site usa a fonte Instrument Serif, sob a SIL Open Font License 1.1 (`site/fontes/OFL.txt`).
