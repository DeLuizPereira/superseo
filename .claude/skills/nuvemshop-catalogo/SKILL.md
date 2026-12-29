---
name: nuvemshop-catalogo
description: >
  O dia-a-dia da loja Nuvemshop do cliente activo: o que falta no SEO dos produtos e categorias,
  criar produtos escondidos, melhorar descrições, SEO e textos alternativos, mudar preços e stock
  em lote por folha CSV, e resumo de vendas. Gatilhos: "produtos da Nuvemshop", "SEO dos produtos",
  "muda os preços", "actualiza o stock", "vendas da loja", "/nuvemshop-catalogo".
---

# Produtos, categorias, preços e vendas na Nuvemshop

`node scripts/estado.mjs` tem de mostrar `loja Nuvemshop`. Se não, `/nuvemshop-ligar` e parar.

| Tarefa | Comando | Nível |
|---|---|---|
| Ver o que há | `node scripts/nuvemshop-listar.mjs [produtos\|categorias\|paginas\|artigos]` | todos |
| O que falta no SEO | `node scripts/nuvemshop-listar.mjs seo` | todos |
| Ver um, com textos e imagens | `node scripts/nuvemshop-listar.mjs produto <número>` | todos |
| Criar escondido, ou alterar o que está escondido | `node scripts/nuvemshop-catalogo.mjs <ficheiro>` | todos |
| Alterar o que está à vista | o mesmo comando | gestor |
| Exportar preços e stock | `node scripts/nuvemshop-precos.mjs --exportar` | todos |
| Mudar preços e stock | `node scripts/nuvemshop-precos.mjs <folha.csv> --confirmo` | gestor |
| Vendas dos últimos dias | `node scripts/nuvemshop-vendas.mjs [dias]` | todos |

## Produto ou categoria

Criar `clientes/<cliente>/produtos/<nome>.mjs` só com o que se quer gravar; o que não estiver no ficheiro fica como está na loja:

```js
export default {
  tipo: 'produto',                 // ou 'categoria'
  id: 123456,                      // só para alterar um que já existe na loja
  nome: '...', handle: '...',
  seo: { titulo: 'até 70 caracteres', descricao: 'até 320; o ideal é 140 a 155' },
  blocos: [['p', '...'], ['h2', '...'], ['lista', ['...']]],      // a descrição
  perguntas: [{ pergunta: '...', resposta: '...' }],
  // só produto:
  etiquetas: ['...'], marca: '...', categorias: [77],             // substituem as que lá estão
  imagens: [{ ficheiro: 'imagens/x.jpg', alt: '...' }],
  alts: { 501: 'texto alternativo da imagem 501' },               // só nas que não têm
  atributos: ['Tamanho'], variantes: [{ preco: 129.9, valores: ['M'], sku: '...', stock: 5 }],   // só ao criar
};
```

- **Preços, características, materiais e medidas vêm do cliente, por escrito.** O que faltar fica `[por confirmar]` e não se grava num produto à vista.
- Antes de escrever um texto alternativo, ver a imagem.
- O endereço (`handle`) do que já está à vista não muda.
- Cada alteração guarda uma cópia. Voltar atrás: `node scripts/nuvemshop-catalogo.mjs --repor clientes/<cliente>/copias/<cópia>.json` (não repõe imagens nem textos alternativos).

## Preços e stock

1. `--exportar` faz uma folha em `clientes/<cliente>/precos/`, que abre no Excel. A pessoa, ou o Claude com os valores que o cliente deu, muda só as células dos preços e do stock. Vazio não mexe; `-` no promocional tira a promoção.
2. Correr com `--confirmo` (gestor). O script pára se um preço mudar mais de 50%, se o promocional não for menor do que o preço ou se um valor for ambíguo (`1.234`). `--grandes` só com a confirmação da pessoa para esses valores.
3. No fim, o script lê a loja outra vez, confirma, e dá o comando `--repor`. Passá-lo à pessoa.

**O Claude nunca decide um preço.** "Baixa 10% nesta categoria" é um pedido claro; "põe preços melhores" não é: perguntar.

## Vendas

Só totais e produtos mais vendidos, sem dados de compradores. São números lidos da loja: ao usá-los num relatório, dizer o período e a data. A API não dá visitas nem taxa de conversão.

## Entregar

O que mudou, em que produtos, onde ficou a cópia e o que ficou por confirmar. Publicar ou esconder: `/nuvemshop-publicar`. Apagar produtos e categorias faz-se à mão, no painel.
