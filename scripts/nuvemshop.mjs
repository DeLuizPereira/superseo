// Ligação à loja Nuvemshop (Tiendanube) do cliente activo, pela Admin API, com o token de um "aplicativo sob medida" que
// o dono da loja cria no painel dele. Documentação: https://nuvemshop.dev/api/getting-started (ver plataformas/nuvemshop.md).
// A tranca: só as operações deste ficheiro. No nível equipa grava-se só o que ninguém vê (artigos em rascunho, produtos e
// categorias escondidos). O que se vê na loja (páginas, produtos visíveis, preços, publicar) é do nível gestor.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import https from 'node:https';
import { basename } from 'node:path';
import { activo, pastaDe } from './clientes.mjs';
import { exigirGestor } from './nivel.mjs';
import { ficheiroDoCliente } from './shopify.mjs';

export { ficheiroDoCliente };
// A versão estável que a documentação dos aplicativos sob medida indica. A 2026-11 ainda traz os produtos como experimentais.
export const VERSAO_API = '2025-03';
const HOST = 'https://api.nuvemshop.com.br';
export const cliente = activo();
export const pasta = cliente ? pastaDe(cliente) : '';

// A ligação vem só do .env do cliente activo, nunca de variáveis no comando (como no shopify.mjs).
const env = {};
let envRepetido = '';
if (pasta && existsSync(`${pasta}/.env`)) {
  for (const linha of readFileSync(`${pasta}/.env`, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const m = linha.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    if (Object.hasOwn(env, m[1])) envRepetido = m[1];
    env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
export const loja = String(env.NUVEMSHOP_LOJA || '');
const ligada = () => /^\d+$/.test(loja) && env.NUVEMSHOP_TOKEN && env.NUVEMSHOP_CONTACTO && !envRepetido;

export function exigirLoja() {
  const parar = (t) => { console.error(`\n  ${t}\n`); process.exit(1); };
  if (!cliente) parar('Nenhum cliente activo. Usar /cliente para escolher ou criar um.');
  if (!loja) parar(`O cliente ${cliente} não está ligado a uma loja Nuvemshop. Usar /nuvemshop-ligar.`);
  if (!ligada()) parar(`A ligação de ${cliente} à Nuvemshop está incompleta. Voltar a correr node scripts/ligacao.mjs --plataforma nuvemshop num terminal à parte (/nuvemshop-ligar).`);
}

const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
const detalhe = (d) => {
  if (!d || typeof d !== 'object') return '';
  const campos = Object.entries(d).filter(([k, v]) => !['code', 'message', 'description', 'error'].includes(k) && Array.isArray(v)).map(([k, v]) => `${k}: ${v.join(', ')}`);
  return [d.description || d.error || d.message, ...campos].filter(Boolean).join('; ');
};

// Pelo node:https e não pelo fetch: no Windows, o Node rebenta ao sair logo a seguir a um fetch, e o código de saída
// ficava errado. O https também não segue redireccionamentos, por isso o token nunca vai para outro endereço.
function enviar(url, method, headers, corpo) {
  return new Promise((ok, falha) => {
    const q = https.request(url, { method, headers, agent: false, timeout: 60000 }, (r) => {
      const partes = [];
      r.on('data', (d) => partes.push(d));
      r.on('error', falha);
      r.on('end', () => ok({ status: r.statusCode, ok: r.statusCode >= 200 && r.statusCode < 300, cabecalho: (n) => r.headers[n], texto: Buffer.concat(partes).toString('utf8') }));
    });
    q.on('timeout', () => q.destroy(new Error('sem resposta em 60 segundos')));
    q.on('error', falha);
    q.end(corpo);
  });
}
async function pedir(metodo, caminho, { query = {}, json, form, vazioSe404 = false } = {}) {
  if (!ligada()) throw new Error('Ligação à Nuvemshop inválida. Voltar a ligar com /nuvemshop-ligar.');
  const url = new URL(`${HOST}/${VERSAO_API}/${loja}${caminho}`);
  for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== '') url.searchParams.set(k, String(v));
  // Num formulário, o Response escreve o corpo e o Content-Type, com o separador.
  const f = form && new Response(form);
  const corpo = f ? Buffer.from(await f.arrayBuffer()) : json !== undefined ? Buffer.from(JSON.stringify(json)) : undefined;
  const cabecalhos = {
    Authorization: `Bearer ${env.NUVEMSHOP_TOKEN}`,
    'User-Agent': `Kit SuperSEO (${env.NUVEMSHOP_CONTACTO})`,
    Accept: 'application/json',
    ...(corpo ? { 'Content-Type': f ? f.headers.get('content-type') : 'application/json; charset=utf-8', 'Content-Length': corpo.length } : {}),
  };
  for (let tentativa = 1; ; tentativa++) {
    let r;
    try {
      r = await enviar(url, metodo, cabecalhos, corpo);
    } catch (e) {
      const incerto = metodo === 'GET' ? '' : ' Não se sabe se a gravação entrou: ver na loja (node scripts/nuvemshop-listar.mjs) antes de repetir.';
      throw new Error(`Não consegui chegar à Nuvemshop (${e.code || e.message}).${incerto}`);
    }
    // 429: o pedido foi recusado e não entrou, por isso pode repetir-se. O cabeçalho diz quantos milissegundos esperar.
    if (r.status === 429 && tentativa < 6) {
      await esperar(Math.min(Number(r.cabecalho('x-rate-limit-reset')) || 1000 * tentativa, 20000));
      continue;
    }
    if (r.status === 404 && vazioSe404) return { dados: null, total: 0 };
    const { texto } = r;
    let d = null;
    try { d = texto ? JSON.parse(texto) : null; } catch {}
    if (r.ok) {
      if (texto && d === null) throw new Error(`A Nuvemshop respondeu sem dados (${r.status}). Tentar outra vez daqui a pouco.`);
      return { dados: d, total: Number(r.cabecalho('x-total-count')) || 0 };
    }
    const porque = detalhe(d);
    if (r.status >= 300 && r.status < 400) throw new Error('A Nuvemshop respondeu com um redireccionamento. Nada foi enviado para outro endereço.');
    if (r.status === 401) throw new Error('A Nuvemshop recusou o token (401). O aplicativo pode estar desactivado, ou foi gerado um token novo. O dono da loja confirma em Aplicativos → Aplicativos sob medida, e volta-se a ligar (/nuvemshop-ligar).');
    if (r.status === 403) throw new Error(`O aplicativo não tem permissão para isto (403${porque ? `: ${porque}` : ''}). O dono da loja ajusta os perfis de acesso em Aplicativos → Aplicativos sob medida.`);
    if (r.status === 402) throw new Error('O plano da loja não permite mais produtos (402). Falar com o dono da loja.');
    if (r.status === 404) throw new Error(`Não encontrei isso na loja (404${porque ? `: ${porque}` : ''}).`);
    if (r.status === 429) throw new Error('A Nuvemshop está a limitar os pedidos. Esperar um minuto e repetir.');
    throw new Error(`A Nuvemshop recusou (${r.status})${porque ? `: ${porque}` : ''}.`);
  }
}

// ---------- idiomas ----------
// Os textos vêm sempre por idioma ({ pt: '...', es: '...' }). Uma lista vazia ([]) quer dizer "sem textos".
export const porIdioma = (v, lingua = 'pt') => (v && typeof v === 'object' ? (Array.isArray(v) ? {} : v) : v ? { [lingua]: String(v) } : {});
export const texto = (v, lingua = 'pt') => {
  const o = porIdioma(v, lingua);
  return String(o[lingua] ?? Object.values(o).find(Boolean) ?? '');
};
let dadosLoja;
export const daLoja = async () => (dadosLoja ??= (await pedir('GET', '/store')).dados);
export const lingua = async () => (await daLoja()).main_language || 'pt';
// As páginas gravam-se com o idioma e o país (pt_BR, es_AR), mas lêem-se só com o idioma.
const local = (l, pais) => (/_/.test(l) ? l : { pt: 'pt_BR', en: 'en_US' }[l] || `${l}_${pais || 'AR'}`);

// ---------- leituras ----------
async function todas(caminho, query = {}, max = Infinity) {
  const lista = [];
  for (let page = 1; lista.length < max; page++) {
    // Depois da última página, a API responde 404: é o fim da lista, não um erro. Na primeira, é uma loja sem nada.
    const { dados } = await pedir('GET', caminho, { query: { ...query, page, per_page: 200 }, vazioSe404: true });
    if (!Array.isArray(dados) || !dados.length) break;
    lista.push(...dados);
    if (dados.length < 200) break;
  }
  return lista.slice(0, max);
}
const id = (n) => { if (!/^\d+$/.test(String(n ?? ''))) throw new Error(`Número inválido: ${n}.`); return String(n); };
const uuid = (n) => { if (!/^[0-9a-f-]{36}$/i.test(String(n ?? ''))) throw new Error(`Número de artigo inválido: ${n}.`); return String(n); };

export const produtos = (query = {}) => todas('/products', query);
export const produto = async (n) => (await pedir('GET', `/products/${id(n)}`)).dados;
export const categorias = () => todas('/categories');
export const categoria = async (n) => (await pedir('GET', `/categories/${id(n)}`)).dados;
export const pagina = async (n) => (await pedir('GET', `/pages/${id(n)}`)).dados;
export async function paginas() {
  const lista = [];
  for (let page = 1; ; page++) {
    const p = (await pedir('GET', '/pages', { query: { page }, vazioSe404: true })).dados?.pages;
    lista.push(...(p?.results || []));
    if (!p?.results?.length || page >= (p.lastPage || 1)) return lista;
  }
}
// Só o que serve para contar vendas: nunca se pedem nomes, emails nem moradas de clientes.
export const vendas = (desde, ate) => todas('/orders', { created_at_min: desde, created_at_max: ate, fields: 'id,status,payment_status,total,currency,created_at,products' });

let idBlogue;
async function blogue() {
  if (!idBlogue) {
    const { dados } = await pedir('GET', '/blogs', { vazioSe404: true });
    if (!dados?.blog_id) throw new Error('A loja não tem blogue. O dono da loja activa-o no painel antes de se gravarem artigos.');
    idBlogue = uuid(dados.blog_id);
  }
  return idBlogue;
}
export async function artigos() {
  const lista = [];
  const b = await blogue();
  for (let page = 1; page;) {
    const p = (await pedir('GET', `/blogs/${b}/posts`, { query: { page }, vazioSe404: true })).dados?.posts;
    lista.push(...(p?.data || []));
    page = p?.meta?.nextPage > page ? p.meta.nextPage : 0;
  }
  return lista;
}
export const artigo = async (n) => (await pedir('GET', `/blogs/${await blogue()}/posts/${uuid(n)}`)).dados;

// ---------- visibilidade ----------
// "unlisted" não aparece na loja, mas abre e vende-se pelo endereço: conta como público.
export const aVista = (tipo, x) => (tipo === 'artigo' ? Boolean(x.published_at)
  : tipo === 'categoria' ? x.visibility === 'visible' || x.visibility === undefined
    : tipo === 'produto' && x.visibility ? x.visibility !== 'hidden' : x.published !== false);

// ---------- artigos: só em rascunho ----------
export async function gravarArtigo(n, { metadata, content, thumbnail }) {
  const b = await blogue();
  if (n) {
    const actual = await artigo(n);
    if (aVista('artigo', actual)) throw new Error('Bloqueado: o artigo está publicado. Para o mudar: esconder com /nuvemshop-publicar, gravar outra vez e voltar a publicar.');
  }
  const form = new FormData();
  form.set('metadata', JSON.stringify(metadata));
  form.set('content', content);
  form.set('published', 'false');
  if (thumbnail) form.set('thumbnail', thumbnail);
  const r = await pedir(n ? 'PUT' : 'POST', `/blogs/${b}/posts${n ? `/${uuid(n)}` : ''}`, { form });
  const final = n || r.dados?.post_id;
  const gravado = await artigo(final);
  if (aVista('artigo', gravado)) {
    await pedir('PATCH', `/blogs/${b}/posts/${uuid(final)}/unpublish`);
    throw new Error(`ATENÇÃO: o artigo ${final} ficou publicado e o kit despublicou-o logo. Confirmar no painel da loja e avisar a SuperSEO.`);
  }
  return gravado;
}

const TIPOS = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif' };
export function lerImagem(caminho) {
  const f = ficheiroDoCliente(caminho);
  const tipo = TIPOS[(f.toLowerCase().match(/\.[a-z]+$/) || [])[0]];
  if (!tipo) throw new Error(`${basename(f)}: só se enviam imagens jpg, png, webp ou gif.`);
  const conteudo = readFileSync(f);
  if (conteudo.length >= 10 * 1024 * 1024) throw new Error(`${basename(f)}: tem 10 MB ou mais, e a Nuvemshop recusa. Reduzir a imagem.`);
  return { nome: basename(f), tipo, conteudo };
}
// Uma imagem para dentro do texto (media) ou para a capa (thumbnail). Devolve o endereço com que ficou.
export async function imagemDoBlogue(caminho, capa = false) {
  const i = lerImagem(caminho);
  const form = new FormData();
  form.set(capa ? 'image' : 'media', new Blob([i.conteudo], { type: i.tipo }), i.nome);
  const { dados } = await pedir('POST', `/blogs/${await blogue()}/posts/${capa ? 'thumbnail' : 'media'}`, { form });
  const url = dados?.[capa ? 'thumbnail_url' : 'media_url'];
  if (!url) throw new Error(`A Nuvemshop não devolveu o endereço da imagem ${i.nome}.`);
  return url;
}

// ---------- produtos e categorias ----------
const I18N = ['name', 'description', 'handle', 'seo_title', 'seo_description'];
const CATALOGO = {
  produto: { caminho: '/products', ler: produto, alterar: [...I18N, 'tags', 'brand', 'categories', 'video_url'], criar: ['variants', 'attributes', 'requires_shipping', 'free_shipping'], escondido: { published: false }, visivel: { published: true } },
  categoria: { caminho: '/categories', ler: categoria, alterar: [...I18N, 'parent', 'google_shopping_category'], criar: [], escondido: { visibility: 'hidden' }, visivel: { visibility: 'visible' } },
};
const soCampos = (x, campos) => {
  const fora = Object.keys(x).filter((k) => !campos.includes(k));
  if (fora.length) throw new Error(`Bloqueado: o kit não grava ${fora.join(', ')} por aqui.`);
};
// Num PUT, a API apaga os textos que não forem no pedido (nome, descrição, endereço, SEO), em todos os idiomas. Por isso
// vão sempre todos: os que já lá estavam, com os novos por cima.
function comTextos(actual, novo = {}) {
  const corpo = { ...novo };
  for (const c of I18N) corpo[c] = { ...porIdioma(actual[c]), ...porIdioma(novo[c]) };
  return corpo;
}
export async function criarNoCatalogo(tipo, x) {
  const t = CATALOGO[tipo];
  soCampos(x, [...t.alterar, ...t.criar]);
  const { dados } = await pedir('POST', t.caminho, { json: { ...x, ...t.escondido } });
  if (aVista(tipo, await t.ler(dados.id))) {
    await pedir('PUT', `${t.caminho}/${id(dados.id)}`, { json: comTextos(dados, t.escondido) });
    throw new Error(`ATENÇÃO: ${tipo} ${dados.id} ficou visível e o kit escondeu-o logo. Confirmar no painel da loja e avisar a SuperSEO.`);
  }
  return t.ler(dados.id);
}
// Ao repor uma cópia, um texto que não existia volta a ficar vazio de propósito: aí não se avisa.
export async function alterarNoCatalogo(tipo, n, x, { repor = false } = {}) {
  const t = CATALOGO[tipo];
  soCampos(x, t.alterar);
  const actual = await t.ler(n);
  if (aVista(tipo, actual)) exigirGestor(`alterar ${tipo === 'produto' ? 'um produto visível' : 'uma categoria visível'} na loja real`);
  await pedir('PUT', `${t.caminho}/${id(n)}`, { json: comTextos(actual, x) });
  const final = await t.ler(n);
  // Confirma que nenhum texto se perdeu: o que lá estava e não se quis mudar tem de continuar lá.
  const perdidos = repor ? [] : I18N.filter((c) => Object.entries(porIdioma(actual[c])).some(([l, v]) => v && !porIdioma(final[c])[l]));
  if (perdidos.length) throw new Error(`ATENÇÃO: depois de gravar, faltam textos em ${tipo} ${n} (${perdidos.join(', ')}). O estado anterior está em copias/: repor com --repor.`);
  return final;
}
export async function juntarImagem(n, caminho, alt, l) {
  if (aVista('produto', await produto(n))) exigirGestor('juntar imagens a um produto visível');
  const i = lerImagem(caminho);
  return (await pedir('POST', `/products/${id(n)}/images`, { json: { filename: i.nome, attachment: i.conteudo.toString('base64'), seo: { [l]: { alt } } } })).dados;
}
// A API dá erro 500 quando a imagem já tem texto alternativo nesse idioma: só se grava onde falta.
export async function porAlt(p, idImagem, alt, l) {
  if (aVista('produto', p)) exigirGestor('mudar o texto alternativo num produto visível');
  const img = (p.images || []).find((x) => String(x.id) === String(idImagem));
  if (!img) throw new Error(`O produto ${p.id} não tem a imagem ${idImagem}.`);
  if (texto(img.alt, l)) return false;
  await pedir('PUT', `/products/${id(p.id)}/images/${id(idImagem)}`, { json: { seo: { [l]: { alt } } } });
  return true;
}

// ---------- só gestor: páginas, preços, publicar ----------
// A documentação tem um campo "publish", mas também diz que as páginas ficam sempre publicadas. Por isso uma página
// conta como pública assim que se grava, mesmo a pedir que não.
export async function gravarPagina(n, novo, publicar = false) {
  exigirGestor('gravar páginas na Nuvemshop, que podem ficar logo visíveis');
  const [l, s] = [await lingua(), await daLoja()];
  const i18n = {};
  if (n) {
    const a = await pagina(n);
    for (const k of new Set(['name', 'content', 'handle', 'seo_title', 'seo_description'].flatMap((c) => Object.keys(porIdioma(a[c], l))))) {
      i18n[local(k, s.country)] = { title: a.name?.[k] || '', content: a.content?.[k] || '', seo_handle: a.handle?.[k] || '', seo_title: a.seo_title?.[k] || '', seo_description: a.seo_description?.[k] || '' };
    }
  }
  const k = local(l, s.country);
  i18n[k] = { ...i18n[k], ...novo };
  const { dados } = await pedir(n ? 'PUT' : 'POST', `/pages${n ? `/${id(n)}` : ''}`, { json: { page: { publish: publicar, i18n } } });
  return pagina(n || dados.id);
}
export async function mudarPrecos(idProduto, variantes) {
  exigirGestor('mudar preços na loja real');
  for (const v of variantes) soCampos(v, ['id', 'price', 'promotional_price']);
  await pedir('PATCH', `/products/${id(idProduto)}/variants`, { json: variantes });
}
export async function mudarStock(lista) {
  exigirGestor('mudar stock na loja real');
  const { dados } = await pedir('PATCH', '/products/stock-price', { json: lista });
  const falhas = (Array.isArray(dados) ? dados : []).flatMap((p) => p.variants || []).filter((v) => v.success === false);
  if (falhas.length) throw new Error(`A Nuvemshop não mudou o stock das variantes ${falhas.map((v) => v.id).join(', ')}.`);
}
export async function mudarEstado(tipo, n, accao) {
  exigirGestor(`${accao} na loja Nuvemshop real`);
  if (tipo === 'artigo') {
    const c = `/blogs/${await blogue()}/posts/${uuid(n)}`;
    if (accao === 'apagar') await pedir('DELETE', c);
    else await pedir('PATCH', `${c}/${accao === 'publicar' ? 'publish' : 'unpublish'}`);
    return accao === 'apagar' ? null : artigo(n);
  }
  if (tipo === 'pagina') {
    if (accao !== 'apagar') return gravarPagina(n, {}, accao === 'publicar');
    await pedir('DELETE', `/pages/${id(n)}`);
    return null;
  }
  // Apagar um produto ou uma categoria não volta atrás (e uma categoria leva as subcategorias): só se escondem.
  if (accao === 'apagar') throw new Error('O kit não apaga produtos nem categorias. Usar "esconder"; apagar faz-se à mão, no painel da loja.');
  const t = CATALOGO[tipo];
  await pedir('PUT', `${t.caminho}/${id(n)}`, { json: comTextos(await t.ler(n), accao === 'publicar' ? t.visivel : t.escondido) });
  return t.ler(n);
}
export const LER = { artigo, pagina, produto, categoria };

// ---------- ficheiros do cliente ----------
// Ao lado de cada ficheiro (<ficheiro>.nuvemshop.json) fica o número com que ficou em cada loja: voltar a gravar actualiza.
export function registo(ficheiro) {
  const f = `${ficheiro.replace(/\.mjs$/, '')}.nuvemshop.json`;
  let r = {};
  try { r = JSON.parse(readFileSync(f, 'utf8')); } catch {}
  const meu = r[loja] || {};
  return { ...meu, guardar(dados) { Object.assign(meu, dados); r[loja] = meu; writeFileSync(f, `${JSON.stringify(r, null, 2)}\n`); } };
}
export function guardarCopia(tipo, x) {
  mkdirSync(`${pasta}/copias`, { recursive: true });
  const f = `${pasta}/copias/nuvemshop-${tipo}-${x.id || x.post_id || 'varios'}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  writeFileSync(f, JSON.stringify({ tipo, loja, dados: x }, null, 2));
  return f.replace(/^.*(?=clientes\/)/, '');
}
export function lerCopia(caminho, tipos) {
  const c = JSON.parse(readFileSync(ficheiroDoCliente(caminho), 'utf8'));
  if (c.loja !== loja) throw new Error(`Essa cópia é de outra loja (${c.loja}).`);
  if (!tipos.includes(c.tipo)) throw new Error(`Essa cópia é de ${c.tipo}; aqui repõe-se ${tipos.join(' ou ')}.`);
  return c;
}
// 1 234,56: o formato português, também no Windows, onde o toLocaleString pode não separar os milhares de quatro algarismos.
export const dinheiro = (n, moeda = '') => {
  const [i, d] = Math.abs(Number(n)).toFixed(2).split('.');
  return `${Number(n) < 0 ? '-' : ''}${i.replace(/\B(?=(\d{3})+$)/g, ' ')},${d}${moeda ? ` ${moeda}` : ''}`;
};
