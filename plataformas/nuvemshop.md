# Nuvemshop (Tiendanube)

Estudado em 29/12/2026 · documentação: [começar](https://nuvemshop.dev/api/getting-started) · [aplicativos sob medida](https://nuvemshop.dev/custom-apps/getting-started) · [páginas](https://nuvemshop.dev/api/resources/2025-03/page) · [blogue](https://nuvemshop.dev/api/resources/2026-11/blog) · [produtos](https://nuvemshop.dev/api/resources/2025-03/product) · [MCP](https://nuvemshop.dev/ai-agents/admin-mcp)

**Testado só com uma loja simulada.** Falta confirmar numa loja de teste real, sobretudo os pontos marcados com «por confirmar».

## API

REST, `https://api.nuvemshop.com.br/2025-03/<ID da loja>`. O kit usa a versão 2025-03, a estável: na 2026-11, a documentação dos produtos ainda diz que é experimental.

| | Ler | Gravar | Rascunho |
|---|---|---|---|
| Artigos do blogue | sim | sim | sim |
| Páginas | sim | sim | **não garantido** (por confirmar) |
| Produtos e categorias | sim | sim | sim (escondidos) |
| Imagens | sim | no blogue e nos produtos; não nas páginas | |
| Encomendas | sim | o kit não grava | |
| Tema, página inicial | não | não | |

## Autenticação e permissões mínimas

Aplicativo sob medida, criado pelo dono da loja: Conteúdo «Gerenciar»; Produtos «Gerenciar» e Pedidos «Ler» só se o trabalho precisar. O token não expira e só aparece uma vez. Não precisa do programa de parceiros, e a lista obrigatória de IPs dos aplicativos de parceiro não se lhe aplica.

## Forma de trabalhar no kit

Conector: `scripts/nuvemshop.mjs`. Skills: `/nuvemshop-ligar`, `/nuvemshop-artigo`, `/nuvemshop-catalogo`, `/nuvemshop-publicar`. O MCP oficial (`https://admin-mcp.nuvemshop.com.br/mcp`, ou `https://admin-mcp.tiendanube.com/mcp` fora do Brasil) é um complemento para cupões, promoções e consultas: não tem páginas nem blogue. Regras em `/nuvemshop-ligar`. A ligação ao Claude Code por esse endereço está por confirmar.

## Cuidados

- **Um PUT a uma categoria apaga os textos que não forem no pedido**, em todos os idiomas (a documentação di-lo para as categorias; nos produtos não diz como é). O conector envia sempre todos e confirma no fim.
- Nas variantes, um PUT à lista apaga as que faltarem. O kit usa só PATCH.
- Uma imagem que já tem texto alternativo dá erro 500 ao mudá-lo: muda-se no painel.
- `unlisted` não aparece na loja, mas abre e vende-se pelo endereço: o kit trata-o como público.
- Limite: 2 pedidos por segundo, com folga de 40. O conector espera e repete.
- Todos os pedidos levam um `User-Agent` com contacto; sem ele, a API recusa.
- Com stock em vários locais, o kit não muda o stock: faz-se no painel.
