// Grava uma página de texto na loja Nuvemshop do cliente activo. SÓ NO NÍVEL GESTOR: a Nuvemshop não garante páginas
// escondidas, por isso a página pode ficar logo visível. Pede-se à API que não a publique e diz-se como ficou.
// uso: node scripts/nuvemshop-pagina.mjs clientes/<cliente>/paginas/<pagina>.mjs [--publicar] [--confirmo]
// Sem --confirmo só mostra o que vai fazer. As imagens da página têm de já ter um endereço https (a API não as recebe).
import { pathToFileURL } from 'node:url';
import { exigirLoja, gravarPagina, pagina, texto, lingua, aVista, registo, guardarCopia, ficheiroDoCliente, loja, cliente } from './nuvemshop.mjs';
import { exigirGestor } from './nivel.mjs';
import { html } from './shopify-html.mjs';

exigirLoja();
const args = process.argv.slice(2);
const caminho = args.find((x) => !x.startsWith('--'));
if (!caminho) {
  console.error('\n  uso: node scripts/nuvemshop-pagina.mjs clientes/<cliente>/paginas/<pagina>.mjs [--publicar] [--confirmo]\n');
  process.exit(1);
}
const f = ficheiroDoCliente(caminho);
const p = (await import(`${pathToFileURL(f).href}?v=${Date.now()}`)).default;
if (!p?.titulo || !p?.handle || !p?.blocos) throw new Error('O ficheiro tem de fazer export default { titulo, handle, seo, blocos, perguntas }.');
const corpo = await html(p.blocos, p.perguntas, { imagem: (v) => {
  if (!v?.alt) throw new Error('Uma imagem precisa de texto alternativo (alt).');
  if (/^https:\/\//.test(v.url || '') && !/^https:\/\/([^/]*\.)?pixabay\.com/i.test(v.url)) return v.url;
  throw new Error('Nas páginas da Nuvemshop, as imagens têm de já estar na loja: a pessoa sobe-as no painel e usa-se o url https.');
} });
const reg = registo(f);
const n = p.id || reg.id;
const actual = n ? await pagina(n) : null;
const publicar = args.includes('--publicar') || Boolean(actual && aVista('pagina', actual));
if (!args.includes('--confirmo')) {
  console.log(`\n  Vai ${actual ? `ALTERAR a página "${texto(actual.name, await lingua())}" (${n})` : `CRIAR a página "${p.titulo}"`} na loja Nuvemshop ${loja}.\n  A página pode ficar logo visível para quem visita a loja.\n\n  Nada foi gravado. Para gravar (nível gestor), repetir com --confirmo.\n`);
  process.exit(0);
}
exigirGestor('gravar páginas na Nuvemshop, que podem ficar logo visíveis');
if (actual) console.log(`\n  Estado anterior guardado em ${guardarCopia('pagina', actual)}`);
const r = await gravarPagina(n, { title: p.titulo, content: corpo, seo_handle: p.handle, seo_title: p.seo?.titulo || p.titulo, seo_description: p.seo?.descricao || '' }, publicar);
reg.guardar({ id: r.id });
let documento;
try {
  const { documentoDeHtml } = await import('./validacao.mjs');
  documento = documentoDeHtml({ titulo: p.titulo, seo: p.seo, html: corpo, cliente, slug: p.handle, id: r.id }).relativo;
} catch (e) { documento = `não se fez (${e.message})`; }
console.log(`
  página          ${r.id} · ${p.titulo}
  estado          ${aVista('pagina', r) ? 'VISÍVEL na loja' : 'escondida, segundo a Nuvemshop (confirmar no browser, sem sessão)'}
  loja            Nuvemshop ${loja}
  documento       ${documento}
`);
