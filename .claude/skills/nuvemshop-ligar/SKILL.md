---
name: nuvemshop-ligar
description: >
  Liga o cliente activo à loja Nuvemshop (Tiendanube) dele: o dono da loja cria um aplicativo sob
  medida com as permissões mínimas, a pessoa grava o token sem o passar pelo chat, e o Claude lê a
  loja sem mexer em nada. Explica também o MCP oficial. Gatilhos: "liga à Nuvemshop", "cliente
  Nuvemshop", "Tiendanube", "MCP da Nuvemshop", "/nuvemshop-ligar".
---

# Ligar o cliente à loja Nuvemshop

## Antes

Correr `node scripts/estado.mjs`. Se já mostrar `loja Nuvemshop`, o cliente já está ligado: correr só o passo 3.

Não há staging: o kit trabalha na loja real. No nível equipa grava só o que ninguém vê (artigos em rascunho, produtos e categorias escondidos). O que se vê na loja é do nível gestor.

## 1 · O aplicativo, feito pelo dono da loja

Não é preciso programa de parceiros nem aprovação da Nuvemshop. Passar à pessoa este texto para enviar ao cliente:

```
1. No painel da loja: Aplicativos → Aplicativos sob medida → Criar aplicativo sob medida.
   Nome: Kit SuperSEO.
2. Perfis de acesso (nunca "Acesso total"):
   - Conteúdo: Gerenciar      (páginas e blogue)
   - Produtos: Gerenciar      (só se formos trabalhar produtos, categorias ou preços)
   - Pedidos: Ler             (só se quiserem o resumo de vendas)
3. Salvar e Ativar.
4. Revelar token (só aparece uma vez) e copiar também o ID da loja.
5. Enviar os dois à SuperSEO por um canal seguro (a opção Compartilhar cria uma ligação
   que só abre uma vez). Nunca por email aberto.
```

## 2 · Gravar a ligação, num terminal à parte

```
1. Abrir um terminal novo na mesma pasta (no VS Code, o botão + do painel do terminal).
2. Nesse terminal, não na caixa do Claude:  node scripts/ligacao.mjs --plataforma nuvemshop
3. ID da loja (só números).
4. Email de contacto da agência: a Nuvemshop exige um em cada pedido, e recebe-o.
5. Token (não aparece enquanto se cola; é normal).
6. Voltar aqui com "feito".
```

**Nunca pedir que cole o token no chat.** Se o colar, o dono da loja carrega em "Gerar novo token" (o antigo deixa de valer) e volta-se a gravar.

## 3 · Reconhecimento, só leitura

Correr `node scripts/nuvemshop-ligar.mjs`. Não escreve nada na loja; grava o resumo em `clientes/<cliente>/levantamento.md`. Explicar cada alerta:

| Alerta | O que dizer |
|---|---|
| Token recusado (401) | O aplicativo está desactivado ou foi gerado outro token. Confirmar com o dono e voltar ao passo 2 |
| Sem acesso a produtos, páginas, blogue ou vendas | Só é um problema se o trabalho precisar disso. O dono muda os perfis de acesso no aplicativo |
| A loja não tem blogue | Os artigos só entram depois de o dono activar o blogue |

## 4 · A marca

Abrir a loja pública, ler cores e tipos de letra e propor os valores para `marca.json` e para a ficha do cliente (Plataforma: Nuvemshop). Gravar só depois de a pessoa confirmar.

## 5 · O MCP oficial (opcional)

O MCP da Nuvemshop dá ao Claude ferramentas para produtos, stock, categorias, pedidos, clientes, cupões, promoções e rascunhos de alguns temas. **Não tem páginas nem blogue**, e não faz cópias antes de gravar. Para o que os scripts fazem, usam-se os scripts; o MCP serve para o resto (cupões, promoções, consultas).

A pessoa liga-o, no terminal, com o nome do cliente (é assim que a guarda sabe de que loja se trata):

```
claude mcp add --transport http nuvemshop-<cliente> https://admin-mcp.nuvemshop.com.br/mcp
```

Numa loja Tiendanube (fora do Brasil), o endereço é `https://admin-mcp.tiendanube.com/mcp`. Depois, no Claude, `/mcp` → escolher a ligação → autorizar no browser com o login da loja **deste** cliente.

- Nível equipa: só ler. Nível gestor: também gravar, mas só na ligação `nuvemshop-<cliente activo>`.
- Apagar pelo MCP está bloqueado para todos: não volta atrás e não deixa cópia.
- O conector "Nuvemshop" do claude.ai também funciona, mas só para ler, porque o nome não diz de que cliente é.
- Não trazer para ficheiros nem para o chat dados pessoais de compradores que a tarefa não peça.
- Cupões e promoções são condições comerciais: os valores vêm do cliente, por escrito.

## Nunca

- Pedir "Acesso total", ou o login do dono da loja.
- Usar um MCP de terceiros para a Nuvemshop: só os dois endereços acima são oficiais.
