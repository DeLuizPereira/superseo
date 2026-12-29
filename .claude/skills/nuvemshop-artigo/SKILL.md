---
name: nuvemshop-artigo
description: >
  Escreve um artigo para o blogue da loja Nuvemshop do cliente activo e grava-o em RASCUNHO, com
  resumo, capa, perguntas frequentes e título e descrição para o Google. No nível gestor, grava
  também páginas de texto. Gatilhos: "artigo na Nuvemshop", "post para o blogue da loja", "página
  na Nuvemshop", "/nuvemshop-artigo".
---

# Artigo ou página na Nuvemshop

## Antes de escrever

1. `node scripts/estado.mjs` tem de mostrar `loja Nuvemshop`. Se não, `/nuvemshop-ligar` e parar.
2. Ler `clientes/<cliente>/CLAUDE.md` e `marca.json`. **Nunca inventar números, preços, prazos ou resultados.** O que não estiver escrito fica `[por confirmar]`.
3. Perguntar só o que faltar, no máximo três perguntas: o tema exacto, para quem é, que acção se quer no fim.
4. Seguir `/seo` e a checklist do tipo. A língua do texto é a da loja do cliente: numa loja brasileira, confirmar com a pessoa se se escreve em português do Brasil.

Para ligações internas, `node scripts/nuvemshop-listar.mjs` mostra produtos, categorias, páginas e artigos.

## Artigo

Estrutura: a do `/wp-artigo`. O título é o h1; no texto só h2 e h3. Criar `clientes/<cliente>/artigos/<handle>.mjs`:

```js
export default {
  titulo: 'Como escolher ...',
  handle: 'como-escolher',
  resumo: '140 a 155 caracteres',     // aparece na lista do blogue e é a descrição para o Google
  imagem: { ficheiro: 'imagens/capa.jpg', alt: 'Descrição para quem não vê' },
  seo: { titulo: '50 a 60 caracteres', descricao: '140 a 155 caracteres', chave: 'palavra-chave' },
  blocos: [['h2', '...'], ['p', '...'], ['lista', ['...']], ['imagem', { ficheiro: 'imagens/x.jpg', alt: '...' }], ['botao', { texto: '...', url: '/produtos/...' }]],
  perguntas: [{ pergunta: '...', resposta: '...' }],
};
```

```
node scripts/nuvemshop-artigo.mjs clientes/<cliente>/artigos/<handle>.mjs
```

Fica em rascunho, só visível no painel. Repetir o comando actualiza o mesmo artigo, enquanto for rascunho. As imagens sobem para a loja uma vez só (o ideal é até 500 KB) e ficam com endereço público.

## Página (só nível gestor)

**A Nuvemshop não garante páginas escondidas:** uma página pode ficar visível assim que se grava. Por isso:

- Nível equipa: escrever o ficheiro e entregá-lo à pessoa; o script recusa gravar.
- Nível gestor: rever o texto **antes** de gravar, e no fim dizer se a página ficou visível (o script lê-o da loja).

O ficheiro é igual, em `clientes/<cliente>/paginas/<handle>.mjs`, sem `resumo` nem `imagem`. Para mudar uma página que já existe na loja, juntar `id: <número>`. As imagens têm de já estar na loja (`url: 'https://...'`): a API não as recebe para páginas.

```
node scripts/nuvemshop-pagina.mjs clientes/<cliente>/paginas/<handle>.mjs --confirmo
```

Só páginas de texto: o desenho da loja (tema, página inicial) não se muda por aqui.

## Entregar

O que ficou gravado e em que estado, o documento para o cliente validar (`clientes/<cliente>/validacao/`), o título e a descrição para o Google, as ligações internas propostas e o que ficou `[por confirmar]`. A marcação das perguntas frequentes para o Google não vai no texto: depende do tema, e diz-se à pessoa. Para publicar: `/nuvemshop-publicar`.
