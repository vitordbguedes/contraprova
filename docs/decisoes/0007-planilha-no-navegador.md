# 7. A planilha de quem visita é lida no navegador

**Contexto.** O site mostrava o motor só com os pedidos da Olist. Quem quer saber se ele serve para o próprio negócio precisa testar com os próprios números, e número de negócio não deve ser enviado a um site desconhecido.

**Decisão.** Leitura, cálculo e texto rodam no navegador, sem servidor e sem IA. `motor/planilha.js` descobre separador, decimal, data e tipo de coluna. `motor/livre.js` leva a tabela às mesmas cartas e à mesma busca usadas na Olist.

**Consequências.**

- Nada é enviado nem guardado, e fechar a página apaga tudo.
- O parecer só fala das colunas que vieram. Sem coluna de grupo, não há lugar para apontar.
- Provas que os dados não permitem aparecem como "não se aplica".
- Com menos de 9 períodos, volume baixo ou valor negativo, o motor diz o que falta e não dá parecer.
- O limite é de 300 mil linhas e 40 MB.
