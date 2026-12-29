---
name: nuvemshop-publicar
description: >
  Publica ou esconde artigos, páginas, produtos e categorias na loja Nuvemshop do cliente activo, e
  apaga artigos e páginas. Só no nível gestor, que o faz logo e diz no fim o que fez. Gatilhos:
  "publica na Nuvemshop", "esconde o produto", "apaga o artigo da loja", "/nuvemshop-publicar".
---

# Publicar, esconder ou apagar na Nuvemshop

É a loja real do cliente: o que se publica fica logo à vista e, num produto, à venda.

1. `node scripts/estado.mjs` tem de mostrar `loja Nuvemshop` e `GESTOR`. Sem `GESTOR`, dizer que é do nível gestor e parar (o script recusa).
2. Saber o quê: o ficheiro do kit ou o número que aparece em `node scripts/nuvemshop-listar.mjs`. Se não for claro qual é, perguntar; é a única pergunta.
3. Antes de publicar, reler o texto com `/seo` e as secções 3 e 4 do `CLAUDE.md`. Num produto, confirmar que tem preço, imagem e nada `[por confirmar]`.
4. Correr directamente:
   ```
   node scripts/nuvemshop-publicar.mjs <publicar|esconder|apagar> <artigo|pagina|produto|categoria> <número ou ficheiro> --confirmo
   ```
5. Dizer o que o script mostrou: o quê, em que loja, o estado final e onde ficou a cópia.

- **Produtos e categorias nunca se apagam pelo kit:** escondem-se.
- **Páginas:** a Nuvemshop pode não as deixar esconder. O script diz se a página continuou à vista; nesse caso, esconde-se no painel ou, se for para sair, apaga-se.
- Para mudar um artigo publicado: esconder, gravar com `/nuvemshop-artigo` e voltar a publicar.
