// Reconhecimento da loja Nuvemshop do cliente activo, só leitura: nome, plano, idiomas, e o que o aplicativo consegue ler.
// uso: node scripts/nuvemshop-ligar.mjs
import { writeFileSync } from 'node:fs';
import { exigirLoja, daLoja, produtos, categorias, paginas, artigos, vendas, texto, aVista, loja, pasta, cliente } from './nuvemshop.mjs';

exigirLoja();
const s = await daLoja();
const l = s.main_language || 'pt';
const alertas = [];
const tentar = async (nome, f, falta) => {
  try { return await f(); } catch (e) {
    alertas.push(/\(403/.test(e.message) ? `Sem acesso a ${nome}: ${falta}` : `${nome}: ${e.message}`);
    return null;
  }
};
const amanha = new Date(Date.now() + 864e5).toISOString();
const ps = await tentar('produtos', () => produtos({ fields: 'id,published,visibility' }), 'para trabalhar produtos, o dono da loja liga Produtos → Gerenciar.');
const cs = await tentar('categorias', categorias, 'vem com o perfil Produtos.');
const pg = await tentar('páginas', paginas, 'o dono da loja liga Conteúdo → Gerenciar.');
const ar = await tentar('blogue', artigos, 'o dono da loja liga Conteúdo → Gerenciar.');
// Um período no futuro: confirma a permissão sem trazer nenhuma venda.
const vd = await tentar('vendas', () => vendas(amanha, amanha), 'só é preciso para o resumo de vendas (Pedidos → Ler).');
const quantos = (lista, tipo) => (lista ? `${lista.length}${tipo ? ` (${lista.filter((x) => aVista(tipo, x)).length} à vista)` : ''}` : 'sem acesso');
const linhas = [
  ['Loja', `${texto(s.name, l)} (${loja})`],
  ['Endereço', s.url_with_protocol || s.original_domain || '—'],
  ['País e moeda', `${s.country || '—'} · ${s.main_currency || '—'}`],
  ['Idioma principal', l],
  ['Plano', s.plan_name || '—'],
  ['Produtos', quantos(ps, 'produto')],
  ['Categorias', quantos(cs, 'categoria')],
  ['Páginas', quantos(pg)],
  ['Artigos', quantos(ar, 'artigo')],
  ['Vendas', vd ? 'com acesso' : 'sem acesso'],
];
console.log(`\n  cliente ${cliente} · loja Nuvemshop ${loja}\n`);
for (const [k, v] of linhas) console.log(`  ${k.padEnd(18)} ${v}`);
console.log(alertas.length ? `\n  Alertas:\n${alertas.map((a) => `  - ${a}`).join('\n')}\n` : '\n  Sem alertas. A leitura não diz se o aplicativo pode gravar: isso só se vê no primeiro rascunho.\n');
writeFileSync(`${pasta}/levantamento.md`, `# Levantamento da loja Nuvemshop\n\n${new Date().toLocaleDateString('pt-PT')} · só leitura\n\n| | |\n|---|---|\n${linhas.map(([k, v]) => `| ${k} | ${v} |`).join('\n')}\n${alertas.length ? `\n## Alertas\n\n${alertas.map((a) => `- ${a}`).join('\n')}\n` : ''}`);
