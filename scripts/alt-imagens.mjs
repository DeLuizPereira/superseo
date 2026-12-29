// Texto alternativo das imagens que já estão na Biblioteca de Media do cliente activo (só no nível gestor).
// O Elementor e o WordPress vão buscar o alt à Biblioteca, por isso corrigir lá corrige todas as páginas que usam a imagem.
// Só muda o texto alternativo: nunca o ficheiro, o título, a legenda, nem apaga. Antes de gravar, guarda o texto
// anterior em clientes/<cliente>/copias/media-alt-<data>.json, e com --repor volta-se atrás.
//
// uso: node scripts/alt-imagens.mjs --listar <id|endereço|site>     imagens sem alt ou com alt fraco (nome de ficheiro, uma palavra)
//      node scripts/alt-imagens.mjs <id> "texto" [<id> "texto"] ...  mostra o que muda
//      node scripts/alt-imagens.mjs --ficheiro clientes/<cliente>/notas/<lista>.md   tabela | ID | Ficheiro | Texto | (ou JSON {id: texto})
//      ... --confirmo                                                grava
//      node scripts/alt-imagens.mjs --repor clientes/<cliente>/copias/media-alt-<data>.json [--confirmo]
// As imagens decorativas (alt="" com aria-hidden, ou dentro de um ícone) não se listam: estão certas assim.
// Depois do primeiro pedido ao site, sai-se sem process.exit (no Windows, com ligações abertas, o Node rebenta).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { wp, exigirLigacao, ficheiroDoCliente, site, pasta } from './wp.mjs';
import { eGestor } from './nivel.mjs';

const args = process.argv.slice(2);
const confirmo = args.includes('--confirmo');
const resto = args.filter((a) => a !== '--confirmo');
const PARAR = Symbol('parar');
let rede = false;
const sair = (m) => { console.error(`\n  ${m}\n`); if (!rede) process.exit(1); process.exitCode = 1; throw PARAR; };

// Um alt fraco: vazio, nome de ficheiro, código, medidas, ou uma só palavra (um logótipo com o nome da marca está bem).
export const fraco = (a = '') => {
  const t = String(a).trim();
  if (!t) return 'vazio';
  if (/\.(jpe?g|png|webp|gif|svg|avif)$/i.test(t) || /\b\d{2,4}x\d{2,4}\b/.test(t)) return 'nome de ficheiro';
  if (/^(DSC|IMG|Img|WhatsApp|Background|Screenshot)[\s_-]?\d*/i.test(t) || /[0-9a-f]{16,}/i.test(t) || /#/.test(t)) return 'nome de ficheiro';
  if (t.split(/\s+/).length < 2) return 'uma só palavra';
  return '';
};

// Regras do texto novo (CLAUDE.md, regra 6: para quem não vê a imagem).
const problemaTexto = (t) => {
  if (!t || !t.trim()) return 'vazio';
  if (t.length > 150) return `longo de mais (${t.length} caracteres, o ideal é até 125)`;
  if (fraco(t) === 'nome de ficheiro') return 'parece um nome de ficheiro';
  if (/^(imagem|foto|fotografia) (de|da|do)\b/i.test(t)) return 'não começar por «imagem de»: descrever o que se vê';
  if (/ — | – /.test(t)) return 'travessão a ligar orações (português de Portugal: vírgula ou dois pontos)';
  return '';
};

const get = async (u) => {
  for (let i = 0; i < 3; i++) {
    try { const r = await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0 (kit SuperSEO)' } }); return r.ok ? await r.text() : ''; }
    catch { await new Promise((r) => setTimeout(r, 1500)); }
  }
  return '';
};

// O ficheiro original de um endereço de imagem: sem -768x1152, sem as miniaturas do Elementor.
const base = (src) => decodeURIComponent(src.split('?')[0].split('/').pop())
  .replace(/-rn2[0-9a-z]{20,}|-r8[0-9a-z]{20,}/i, '').replace(/-\d+x\d+(?=\.\w+$)/, '').replace(/\.\w+$/, '');

async function mediaDe(src, idClasse) {
  if (idClasse) { try { return await wp(`wp/v2/media/${idClasse}?context=edit&_fields=id,alt_text,source_url`); } catch {} }
  const nome = base(src);
  const r = await wp(`wp/v2/media?search=${encodeURIComponent(nome.replace(/-scaled.*$/, '').replace(/-e\d{10,}$/, ''))}&per_page=20&_fields=id,alt_text,source_url`);
  return r.find((m) => base(m.source_url) === nome) || r.find((m) => base(m.source_url).startsWith(nome.replace(/-scaled.*$/, ''))) || null;
}

async function endereços(alvo) {
  if (alvo === 'site') {
    const locs = (x) => [...x.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    const idx = await get(`${site}/sitemap_index.xml`);
    const todos = [];
    for (const s of locs(idx)) todos.push(...locs(await get(s)).filter((u) => !/\.(jpe?g|png|webp)$/i.test(u)));
    return [...new Set(todos)];
  }
  if (/^\d+$/.test(alvo)) {
    for (const tipo of ['pages', 'posts']) {
      try { const p = await wp(`wp/v2/${tipo}/${alvo}?_fields=link`); if (p?.link) return [p.link]; } catch {}
    }
    sair(`Não encontrei a página ou o artigo ${alvo}.`);
  }
  return [alvo];
}

async function listar(alvo) {
  const urls = await endereços(alvo);
  const vistas = new Map();
  for (const u of urls) {
    const h = await get(u);
    for (const m of h.matchAll(/<img\b[^>]*>/gi)) {
      const t = m[0];
      if (/aria-hidden="true"|role="presentation"/i.test(t)) continue;
      const src = (t.match(/\bdata-src="(https?:[^"]+)"/i) || t.match(/\bsrc="(https?:[^"]+)"/i) || [])[1];
      if (!src || !src.includes('/wp-content/uploads/')) continue;
      const alt = (t.match(/\balt="([^"]*)"/i) || [, ''])[1];
      const motivo = fraco(alt);
      if (!motivo) continue;
      const chave = base(src);
      if (!vistas.has(chave)) vistas.set(chave, { src, alt, motivo, idClasse: (t.match(/wp-image-(\d+)/) || [])[1], paginas: new Set() });
      vistas.get(chave).paginas.add(u.replace(site, '') || '/');
    }
  }
  if (!vistas.size) { console.log(`\n  Nenhuma imagem com alt fraco em ${urls.length} página(s).\n`); return; }
  console.log(`\n  Imagens com alt fraco (${vistas.size}) em ${urls.length} página(s):\n`);
  console.log('  | ID | Ficheiro | Alt actual | Motivo | Páginas |\n  |---|---|---|---|---|');
  const outras = [];
  for (const v of vistas.values()) {
    const m = await mediaDe(v.src, v.idClasse);
    const pags = [...v.paginas];
    const onde = `${pags.slice(0, 3).join(' ')}${pags.length > 3 ? ` (+${pags.length - 3})` : ''}`;
    // Na Biblioteca já está bem: ou a página ainda está em cache, ou o widget tem um alt próprio (corrige-se no Elementor).
    if (m && !fraco(m.alt_text)) { outras.push(`  ${m.id}  na página «${v.alt}», na Biblioteca «${m.alt_text}» · ${onde}`); continue; }
    console.log(`  | ${m?.id ?? '?'} | ${(m?.source_url || v.src).split('/uploads/')[1]} | ${m ? m.alt_text || '(vazio)' : v.alt} | ${m ? fraco(m.alt_text) : v.motivo} | ${onde} |`);
  }
  if (outras.length) {
    console.log(`\n  Já certas na Biblioteca, mas a página mostra outro texto (${outras.length}): cache por renovar, ou alt próprio no widget do Elementor:`);
    outras.forEach((l) => console.log(l));
  }
  console.log('\n  Para corrigir: escrever o texto novo de cada ID (vendo a imagem) e correr');
  console.log('  node scripts/alt-imagens.mjs <id> "texto" ...  ou  --ficheiro <lista.md>, com --confirmo.\n');
}

function lerLista(caminho) {
  const f = ficheiroDoCliente(caminho);
  const txt = readFileSync(f, 'utf8').replace(/^﻿/, '');
  if (/\.json$/i.test(f)) {
    const o = JSON.parse(txt);
    return Object.entries(o).map(([id, v]) => [id, typeof v === 'string' ? v : v.alt_text ?? v.alt]);
  }
  // Tabela Markdown: a primeira coluna é o ID e a última o texto.
  return txt.split(/\r?\n/).filter((l) => /^\|\s*\d+\s*\|/.test(l))
    .map((l) => l.split('|').slice(1, -1).map((c) => c.trim())).map((c) => [c[0], c[c.length - 1]]);
}

async function aplicar(pares, { repor = false } = {}) {
  if (!eGestor()) sair('Mudar o texto alternativo de imagens que já estão no site é do nível gestor (node scripts/nivel.mjs).');
  if (!pares.length) sair('Nada para mudar.');
  const erros = [];
  for (const [id, t] of pares) {
    if (!/^\d+$/.test(String(id))) erros.push(`«${id}» não é um ID de imagem`);
    const p = !repor && problemaTexto(t);
    if (p) erros.push(`${id}: ${p} («${t}»)`);
  }
  if (erros.length) sair(`Corrigir antes de gravar:\n    ${erros.join('\n    ')}`);
  rede = true;
  const antes = {};
  const mudancas = [];
  for (const [id, t] of pares) {
    const m = await wp(`wp/v2/media/${id}?context=edit&_fields=id,alt_text,source_url`);
    antes[id] = { alt_text: m.alt_text, source_url: m.source_url };
    if (m.alt_text === t) { console.log(`  ${id}  já está assim`); continue; }
    mudancas.push([id, t]);
    console.log(`  ${id}  ${m.source_url.split('/uploads/')[1]}\n        «${m.alt_text || ''}» → «${t}»`);
  }
  if (!mudancas.length) { console.log('\n  Nada a mudar.\n'); return; }
  if (!confirmo) { console.log(`\n  ${mudancas.length} imagem(ns) a mudar em ${site}. Para gravar: o mesmo comando com --confirmo.\n`); return; }
  mkdirSync(`${pasta}/copias`, { recursive: true });
  const copia = `${pasta}/copias/media-alt-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  writeFileSync(copia, JSON.stringify(antes, null, 2));
  let feitas = 0;
  for (const [id, t] of mudancas) {
    const r = await wp(`wp/v2/media/${id}`, { method: 'POST', body: { alt_text: t } });
    if (r.alt_text === t) feitas++; else console.log(`  ${id}  o WordPress não confirmou o texto novo`);
  }
  const rel = copia.slice(copia.indexOf('clientes/'));
  console.log(`\n  Feito: ${feitas} de ${mudancas.length} imagem(ns) em ${site}.`);
  console.log(`  cópia de antes  ${rel}`);
  console.log(`  voltar atrás    node scripts/alt-imagens.mjs --repor "${rel}" --confirmo`);
  console.log('  As páginas em cache só mostram o texto novo quando a cache se renovar.\n');
}

try {
  exigirLigacao();
  if (!resto.length) sair('Uso: node scripts/alt-imagens.mjs --listar <id|endereço|site>  ·  <id> "texto" ...  ·  --ficheiro <lista>  ·  --repor <cópia>  [--confirmo]');
  if (resto[0] === '--listar') {
    rede = true;
    await listar(resto[1] || 'site');
  } else if (resto[0] === '--ficheiro') {
    await aplicar(lerLista(resto[1] || sair('Falta o ficheiro da lista.')));
  } else if (resto[0] === '--repor') {
    const c = JSON.parse(readFileSync(ficheiroDoCliente(resto[1] || sair('Falta a cópia.')), 'utf8'));
    await aplicar(Object.entries(c).map(([id, v]) => [id, v.alt_text ?? '']), { repor: true });
  } else {
    if (resto.length % 2) sair('Cada ID leva o seu texto: <id> "texto" [<id> "texto"] ...');
    const pares = [];
    for (let i = 0; i < resto.length; i += 2) pares.push([resto[i], resto[i + 1]]);
    await aplicar(pares);
  }
} catch (e) {
  if (e !== PARAR) { console.error(`\n  Erro: ${e.message}\n`); process.exitCode = 1; }
}
