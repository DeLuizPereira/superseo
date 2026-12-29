// Grava um artigo EM RASCUNHO no blogue da loja Nuvemshop do cliente activo, a partir de clientes/<cliente>/artigos/.
// Voltar a gravar o mesmo ficheiro actualiza o artigo, enquanto continuar em rascunho.
// uso: node scripts/nuvemshop-artigo.mjs clientes/<cliente>/artigos/<artigo>.mjs
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { exigirLoja, gravarArtigo, artigo, artigos, imagemDoBlogue, lingua, registo, guardarCopia, ficheiroDoCliente, loja, pasta, cliente } from './nuvemshop.mjs';
import { html } from './shopify-html.mjs';

exigirLoja();
if (!process.argv[2]) {
  console.error('\n  uso: node scripts/nuvemshop-artigo.mjs clientes/<cliente>/artigos/<artigo>.mjs\n');
  process.exit(1);
}
const f = ficheiroDoCliente(process.argv[2]);
const a = (await import(`${pathToFileURL(f).href}?v=${Date.now()}`)).default;
if (!a?.titulo || !a?.handle || !a?.resumo) throw new Error('O ficheiro tem de fazer export default { titulo, handle, resumo, seo, imagem, blocos, perguntas }. O titulo, o handle e o resumo são obrigatórios.');

const reg = registo(f);
// Se o artigo gravado antes não se conseguir ler, pára: criar outro por engano deixava dois iguais no blogue.
const actual = reg.id ? await artigo(reg.id).catch((e) => {
  throw new Error(/\(404/.test(e.message) ? `O artigo ${reg.id} já não existe na loja. Para o criar de novo, apagar o ficheiro .nuvemshop.json que está ao lado do artigo.` : e.message);
}) : null;
if (actual?.published_at) throw new Error('O artigo já está publicado e o kit não lhe toca enquanto estiver visível. Esconder com /nuvemshop-publicar, gravar outra vez e voltar a publicar.');

const subidas = { ...reg.imagens };
const subir = async (caminho, capa) => (subidas[`${capa ? 'capa:' : ''}${caminho}`] ??= await imagemDoBlogue(join(pasta, caminho), capa));
const naLoja = async (v, capa = false) => {
  if (!v?.alt) throw new Error(`A imagem ${v?.ficheiro || v?.url || ''} precisa de texto alternativo (alt).`);
  if (v.ficheiro) return subir(v.ficheiro, capa);
  if (/^https:\/\//.test(v.url || '') && !/^https:\/\/([^/]*\.)?pixabay\.com/i.test(v.url)) return v.url;
  throw new Error('Uma imagem precisa de ficheiro (na pasta do cliente) ou de um url https que não seja da Pixabay.');
};
const corpo = await html(a.blocos, a.perguntas, { imagem: (v) => naLoja(v) });
const capa = a.imagem ? await naLoja(a.imagem, true) : '';
// O código do idioma escreve-se como a loja já o usa nos artigos dela; num blogue vazio, o idioma principal.
const idioma = a.idioma || actual?.data?.[0]?.language || (await artigos())[0]?.data?.[0]?.language || await lingua();
if (actual) console.log(`\n  Estado anterior guardado em ${guardarCopia('artigo', { id: reg.id, ...actual })}`);
const r = await gravarArtigo(reg.id, {
  metadata: { language: idioma, title: a.titulo, handle: a.handle, summary: a.resumo, seo_title: a.seo?.titulo || a.titulo, seo_description: a.seo?.descricao || a.resumo },
  content: corpo,
  thumbnail: capa,
});
reg.guardar({ id: r.post_id, imagens: subidas });
let documento;
try {
  const { documentoDeHtml } = await import('./validacao.mjs');
  documento = documentoDeHtml({ titulo: a.titulo, seo: a.seo, html: corpo, cliente, artigo: true, resumo: a.resumo, slug: a.handle, id: r.post_id }).relativo;
} catch (e) { documento = `não se fez (${e.message})`; }
console.log(`
  artigo          ${r.post_id} · ${a.titulo}
  estado          rascunho (só se vê no painel da loja)
  loja            Nuvemshop ${loja}
  documento       ${documento}
`);
