# Um motor só para fluxo, teste e site

## Contexto

Código escrito dentro de um nó do n8n é difícil de testar, e uma cópia para o site envelhece sem ninguém notar.

## Opções

- Escrever a lógica nos nós.
- Um serviço à parte, chamado pelo n8n.
- Um motor em arquivos, empacotado em cada nó.

## Decisão

Motor em arquivos. `fluxos/montar.mjs` empacota só o que cada nó usa, e a verificação falha se os JSON estiverem velhos.

## Consequência

Os fluxos importam sem instalar nada. Em troca, ninguém edita a regra direto no n8n: muda em `motor/` e remonta.
