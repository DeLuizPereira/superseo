// Lista o que há na loja Nuvemshop do cliente activo. Só leitura.
// uso: node scripts/nuvemshop-listar.mjs [produtos|categorias|paginas|artigos]     sem nada, lista tudo
//      node scripts/nuvemshop-listar.mjs seo                                        o que falta no SEO dos produtos e categorias
//      node scripts/nuvemshop-listar.mjs <produto|categoria|pagina|artigo> <número>  um, com os textos
import { exigirLoja, produtos, categorias, paginas, artigos, texto, aVista, lingua, LER } from './nuvemshop.mjs';

exigirLoja();
const [que = 'tudo', n] = process.argv.slice(2);
const l = await lingua();
const limpo = (h) => String(h || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const linha = (id, estado, nome, extra = '') => console.log(`  ${String(id).padEnd(12)} ${estado.padEnd(10)} ${nome}${extra ? `  ${extra}` : ''}`);
const LISTAS = {
  produtos: async () => {
    const x = await produtos({ fields: 'id,name,handle,published,visibility' });
    console.log(`\n  Produtos (${x.length})`);
    for (const p of x) linha(p.id, aVista('produto', p) ? 'visível' : 'escondido', texto(p.name, l), texto(p.handle, l));
  },
  categorias: async () => {
    const x = await categorias();
    console.log(`\n  Categorias (${x.length})`);
    for (const c of x) linha(c.id, aVista('categoria', c) ? 'visível' : 'escondida', texto(c.name, l), texto(c.handle, l));
  },
  paginas: async () => {
    const x = await paginas();
    console.log(`\n  Páginas (${x.length})`);
    for (const p of x) linha(p.id, aVista('pagina', p) ? 'publicada' : 'escondida', texto(p.name, l), texto(p.handle, l));
  },
  artigos: async () => {
    const x = await artigos();
    console.log(`\n  Artigos (${x.length})`);
    for (const a of x) linha(a.post_id, aVista('artigo', a) ? 'publicado' : 'rascunho', a.data?.[0]?.title || '(sem título)', a.data?.[0]?.handle || '');
  },
};
if (LER[que] && n) {
  const x = await LER[que](n);
  const d = que === 'artigo' ? x.data?.[0] || {}
    : { title: texto(x.name, l), handle: texto(x.handle, l), seo_title: texto(x.seo_title, l), seo_description: texto(x.seo_description, l), content: texto(x.description ?? x.content, l) };
  console.log(`\n  ${que} ${n} · ${aVista(que, x) ? 'à vista na loja' : 'escondido'}\n  Nome             ${d.title}\n  Endereço         ${d.handle}\n  Título Google    ${d.seo_title || '(vazio)'}\n  Descrição Google ${d.seo_description || '(vazia)'}`);
  for (const i of x.images || []) console.log(`  Imagem ${i.id}  alt: ${texto(i.alt, l) || '(sem texto alternativo)'}  ${i.src}`);
  console.log(`\n${d.content || '(sem texto)'}\n`);
} else if (que === 'seo') {
  const faltas = [];
  const ver = (tipo, x) => {
    const f = [];
    if (!texto(x.seo_title, l)) f.push('título Google');
    if (!texto(x.seo_description, l)) f.push('descrição Google');
    const palavras = limpo(texto(x.description, l)).split(' ').filter(Boolean).length;
    if (palavras < (tipo === 'produto' ? 50 : 30)) f.push(`texto curto (${palavras} palavras)`);
    if (tipo === 'produto') {
      if (!x.images?.length) f.push('sem imagens');
      const semAlt = (x.images || []).filter((i) => !texto(i.alt, l)).length;
      if (semAlt) f.push(`${semAlt} de ${x.images.length} imagens sem texto alternativo`);
    }
    if (f.length) faltas.push([tipo, x, f]);
  };
  const ps = (await produtos()).filter((p) => aVista('produto', p));
  const cs = (await categorias()).filter((c) => aVista('categoria', c));
  ps.forEach((p) => ver('produto', p));
  cs.forEach((c) => ver('categoria', c));
  faltas.sort((a, b) => b[2].length - a[2].length);
  console.log(`\n  SEO do que está à vista: ${ps.length} produtos e ${cs.length} categorias. Com algo em falta: ${faltas.length}.\n`);
  for (const [t, x, f] of faltas) console.log(`  ${t.padEnd(9)} ${String(x.id).padEnd(11)} ${texto(x.name, l)}\n            ${f.join(' · ')}`);
  console.log('');
} else if (que === 'tudo' || LISTAS[que]) {
  for (const [k, f] of Object.entries(LISTAS)) {
    if (que !== 'tudo' && que !== k) continue;
    try { await f(); } catch (e) { if (que !== 'tudo') throw e; console.log(`\n  ${k}: ${e.message}`); }
  }
  console.log('');
} else {
  console.error('\n  uso: node scripts/nuvemshop-listar.mjs [produtos|categorias|paginas|artigos|seo]\n       node scripts/nuvemshop-listar.mjs <produto|categoria|pagina|artigo> <número>\n');
  process.exit(1);
}
