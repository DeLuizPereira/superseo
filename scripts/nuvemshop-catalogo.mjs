// Cria (escondido) ou altera os textos e o SEO de um produto ou de uma categoria da loja Nuvemshop do cliente activo.
// O que já está à vista na loja só se altera no nível gestor. Os preços e o stock de um produto que já existe mudam-se
// com nuvemshop-precos.mjs. Guarda sempre uma cópia antes.
// uso: node scripts/nuvemshop-catalogo.mjs clientes/<cliente>/produtos/<ficheiro>.mjs
//      node scripts/nuvemshop-catalogo.mjs --repor clientes/<cliente>/copias/nuvemshop-<produto|categoria>-....json
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { exigirLoja, LER, criarNoCatalogo, alterarNoCatalogo, juntarImagem, porAlt, porIdioma, aVista, texto, lingua, registo, guardarCopia, lerCopia, ficheiroDoCliente, loja, pasta } from './nuvemshop.mjs';
import { exigirGestor } from './nivel.mjs';
import { html } from './shopify-html.mjs';

exigirLoja();
const [a1, a2] = process.argv.slice(2);
const USO = '\n  uso: node scripts/nuvemshop-catalogo.mjs clientes/<cliente>/produtos/<ficheiro>.mjs\n       node scripts/nuvemshop-catalogo.mjs --repor clientes/<cliente>/copias/<cópia>.json\n';
if (!a1 || (a1 === '--repor' && !a2)) { console.error(USO); process.exit(1); }
const l = await lingua();
const TEXTOS = ['name', 'description', 'handle', 'seo_title', 'seo_description'];

if (a1 === '--repor') {
  const { tipo, dados } = lerCopia(a2, ['produto', 'categoria']);
  const agora = await LER[tipo](dados.id);
  if (aVista(tipo, agora)) exigirGestor(`repor ${tipo} visível na loja real`);
  const copia = guardarCopia(tipo, agora);
  // Um idioma que não existia na cópia volta a vazio, para ficar como estava.
  const campos = Object.fromEntries(TEXTOS.map((c) => [c, { ...Object.fromEntries(Object.keys(porIdioma(agora[c], l)).map((k) => [k, ''])), ...porIdioma(dados[c], l) }]));
  if (tipo === 'produto') Object.assign(campos, { tags: dados.tags || '', brand: dados.brand ?? null, categories: (dados.categories || []).map((c) => c.id ?? c) });
  await alterarNoCatalogo(tipo, dados.id, campos, { repor: true });
  console.log(`\n  Reposto: ${tipo} ${dados.id} · ${texto(dados.name, l)}\n  O que estava antes de repor: ${copia}\n  (as imagens e os textos alternativos não se repõem)\n`);
  process.exit(0);
}

const f = ficheiroDoCliente(a1);
const x = (await import(`${pathToFileURL(f).href}?v=${Date.now()}`)).default || {};
const tipo = x.tipo || 'produto';
if (!['produto', 'categoria'].includes(tipo)) throw new Error("tipo tem de ser 'produto' ou 'categoria'.");
const reg = registo(f);
const n = x.id || reg.id;
const actual = n ? await LER[tipo](n) : null;
if (!actual && !x.nome) throw new Error('Para criar falta o nome. Para alterar um que já existe, pôr o id (node scripts/nuvemshop-listar.mjs).');
if (x.seo?.titulo?.length > 70) throw new Error(`O título para o Google tem ${x.seo.titulo.length} caracteres; a Nuvemshop aceita 70.`);
if (x.seo?.descricao?.length > 320) throw new Error(`A descrição para o Google tem ${x.seo.descricao.length} caracteres; a Nuvemshop aceita 320.`);

const avisos = [];
const campos = {};
const por = (campo, valor) => { if (valor !== undefined) campos[campo] = { [l]: String(valor) }; };
por('name', x.nome);
por('seo_title', x.seo?.titulo);
por('seo_description', x.seo?.descricao);
if (x.blocos) {
  por('description', await html(x.blocos, x.perguntas, { imagem: (v) => {
    if (v?.alt && /^https:\/\//.test(v.url || '') && !/^https:\/\/([^/]*\.)?pixabay\.com/i.test(v.url)) return v.url;
    throw new Error('Dentro da descrição, só imagens com url https (que não seja da Pixabay) e alt. As fotografias do produto vão em imagens: [...].');
  } }));
}
// Mudar o endereço do que já está à vista parte as ligações e perde posições no Google.
if (x.handle && actual && aVista(tipo, actual) && x.handle !== texto(actual.handle, l)) {
  avisos.push(`o endereço não mudou (continua ${texto(actual.handle, l)}): já está à vista, e mudá-lo partia as ligações. Se for mesmo para mudar, faz-se no painel, com redireccionamento`);
} else por('handle', x.handle);
if (tipo === 'produto') {
  if (x.etiquetas) campos.tags = x.etiquetas.join(', ');
  if (x.marca !== undefined) campos.brand = x.marca;
  if (x.categorias) campos.categories = x.categorias.map(Number);
  if (x.variantes && actual) avisos.push('as variantes do ficheiro ficaram de fora: num produto que já existe, os preços e o stock mudam-se com nuvemshop-precos.mjs');
  else if (x.variantes) {
    if (x.atributos) campos.attributes = x.atributos.map((t) => ({ [l]: t }));
    campos.variants = x.variantes.map((v) => {
      if (typeof v.preco !== 'number' || !(v.preco > 0)) throw new Error('Cada variante precisa de preco, em número (129.9), confirmado pelo cliente.');
      if (v.promocional !== undefined && !(v.promocional > 0 && v.promocional < v.preco)) throw new Error('O preço promocional tem de ser menor do que o preço.');
      if ((v.valores?.length || 0) !== (x.atributos?.length || 0)) throw new Error('Cada variante tem de ter um valor por atributo (atributos: [\'Tamanho\'] e valores: [\'M\']).');
      return {
        price: v.preco.toFixed(2),
        ...(v.promocional ? { promotional_price: v.promocional.toFixed(2) } : {}),
        ...(v.sku ? { sku: v.sku } : {}),
        ...(v.stock !== undefined ? { stock: v.stock } : {}),
        ...(v.peso ? { weight: String(v.peso) } : {}),
        ...(v.valores ? { values: v.valores.map((t) => ({ [l]: t })) } : {}),
      };
    });
  } else if (!actual) avisos.push('o produto ficou sem preço: pôr variantes: [{ preco }] antes de criar, ou o preço no painel');
}
if (tipo === 'categoria' && x.mae !== undefined) campos.parent = x.mae;
for (const i of x.imagens || []) if (!i.ficheiro || !i.alt) throw new Error('Cada imagem precisa de ficheiro (na pasta do cliente) e de alt.');

if (actual) {
  if (aVista(tipo, actual)) exigirGestor(`alterar ${tipo} visível na loja real`);
  console.log(`\n  Estado anterior guardado em ${guardarCopia(tipo, actual)}`);
}
let r = actual;
if (!actual) r = await criarNoCatalogo(tipo, campos);
else if (Object.keys(campos).length) r = await alterarNoCatalogo(tipo, n, campos);
// Grava-se já o número: se uma imagem falhar a seguir, repetir o comando não cria outro produto.
reg.guardar({ id: r.id });
if (tipo === 'produto') {
  const subidas = { ...reg.imagens };
  for (const i of x.imagens || []) {
    if (subidas[i.ficheiro]) continue;
    subidas[i.ficheiro] = (await juntarImagem(r.id, join(pasta, i.ficheiro), i.alt, l)).id;
    reg.guardar({ imagens: subidas });
  }
  for (const [img, alt] of Object.entries(x.alts || {})) {
    if (!(await porAlt(r, img, alt, l))) avisos.push(`a imagem ${img} já tem texto alternativo; a API não o deixa mudar (faz-se no painel)`);
  }
  r = await LER.produto(r.id);
}
console.log(`
  ${tipo.padEnd(15)} ${r.id} · ${texto(r.name, l)}
  feito           ${actual ? 'alterado' : 'criado'}
  estado          ${aVista(tipo, r) ? 'VISÍVEL na loja' : 'escondido (só se vê no painel)'}
  endereço        ${texto(r.handle, l)}
  Google          ${texto(r.seo_title, l) || '(sem título)'} · ${texto(r.seo_description, l) || '(sem descrição)'}
  loja            Nuvemshop ${loja}
${avisos.map((a) => `\n  Aviso: ${a}.`).join('')}`);
