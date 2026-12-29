// Preços e stock da loja Nuvemshop do cliente activo, em lote, por uma folha CSV. Gravar é só do nível gestor.
// uso: node scripts/nuvemshop-precos.mjs --exportar                     faz a folha com os preços de agora (só lê)
//      node scripts/nuvemshop-precos.mjs clientes/<cliente>/precos/<folha>.csv              mostra o que muda (não grava)
//      node scripts/nuvemshop-precos.mjs clientes/<cliente>/precos/<folha>.csv --confirmo   grava, com cópia antes
//      node scripts/nuvemshop-precos.mjs --repor clientes/<cliente>/copias/nuvemshop-precos-....json [--confirmo]
// Na folha: uma célula vazia não muda nada; "-" no preço promocional tira a promoção. Um preço que mude mais de 50%
// só entra com --grandes, para um erro de vírgula não chegar à loja.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { exigirLoja, produtos, mudarPrecos, mudarStock, texto, lingua, guardarCopia, lerCopia, ficheiroDoCliente, dinheiro, loja, pasta, cliente } from './nuvemshop.mjs';
import { exigirGestor } from './nivel.mjs';

exigirLoja();
const args = process.argv.slice(2);
const confirmado = args.includes('--confirmo');
const COLUNAS = ['produto', 'variante', 'nome', 'preco', 'promocional', 'stock'];
const VALORES = ['preco', 'promocional', 'stock'];
const uso = () => {
  console.error('\n  uso: node scripts/nuvemshop-precos.mjs --exportar\n       node scripts/nuvemshop-precos.mjs clientes/<cliente>/precos/<folha>.csv [--confirmo] [--grandes]\n       node scripts/nuvemshop-precos.mjs --repor clientes/<cliente>/copias/<cópia>.json [--confirmo]\n');
  process.exit(1);
};
const folha = args.find((x) => !x.startsWith('--'));
if (args[0] !== '--exportar' && !folha) uso();
const l = await lingua();
const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
const agrupar = (lista, chave) => {
  const m = new Map();
  for (const x of lista) m.set(chave(x), [...(m.get(chave(x)) || []), x]);
  return m;
};

const actuais = new Map();
for (const p of await produtos({ fields: 'id,name,variants' })) {
  for (const v of p.variants || []) {
    actuais.set(String(v.id), {
      produto: p.id, variante: v.id, nome: [texto(p.name, l), ...(v.values || []).map((x) => texto(x, l))].join(' · '),
      preco: num(v.price), promocional: num(v.promotional_price), stock: num(v.stock), locais: v.inventory_levels?.length || 1,
    });
  }
}

if (args[0] === '--exportar') {
  const cel = (v) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const n = (v) => (v === null ? '' : v.toFixed(2).replace('.', ','));
  const nome = `precos-${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '')}.csv`;
  mkdirSync(`${pasta}/precos`, { recursive: true });
  // O BOM faz o Excel ler os acentos; o ponto e vírgula é o separador do Excel em português.
  writeFileSync(`${pasta}/precos/${nome}`, `\uFEFF${COLUNAS.join(';')}\r\n${[...actuais.values()].map((v) => [v.produto, v.variante, cel(v.nome), n(v.preco), n(v.promocional), v.stock ?? ''].join(';')).join('\r\n')}\r\n`);
  console.log(`\n  ${actuais.size} variantes em clientes/${cliente}/precos/${nome}\n  Mudar só as células dos preços e do stock, guardar em CSV e correr:\n  node scripts/nuvemshop-precos.mjs clientes/${cliente}/precos/${nome}\n`);
  process.exit(0);
}

function preco(t, linha) {
  const s = t.replace(/[\s\u00a0]/g, '');
  // 1.234 tanto pode ser mil duzentos e trinta e quatro como um e vinte e três: não se adivinha.
  if (/^\d{1,3}[.,]\d{3}$/.test(s)) throw new Error(`Linha ${linha}: "${t}" é ambíguo. Escrever com as casas decimais (1234,00).`);
  const v = /^\d{1,3}(\.\d{3})*,\d{1,2}$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s.replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(v) || Number(v) <= 0) throw new Error(`Linha ${linha}: "${t}" não é um preço.`);
  return Number(v);
}
const partir = (linha) => [...linha.matchAll(/(?:^|;)(?:"((?:[^"]|"")*)"|([^;]*))/g)].map((m) => (m[1] !== undefined ? m[1].replace(/""/g, '"') : m[2] || '').trim());

const pedidos = [];
if (args[0] === '--repor') {
  for (const v of lerCopia(folha, ['precos']).dados.variantes) pedidos.push(v);
} else {
  const linhas = readFileSync(ficheiroDoCliente(folha), 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).filter((x) => x.replace(/[;\s]/g, ''));
  const cab = partir(linhas.shift() || '').map((c) => c.toLowerCase());
  if (!['variante', 'preco'].every((c) => cab.includes(c))) throw new Error(`A folha tem de ter as colunas ${COLUNAS.join(';')}, separadas por ponto e vírgula. Fazê-la com --exportar.`);
  linhas.forEach((t, i) => {
    const valores = partir(t);
    const c = Object.fromEntries(cab.map((k, j) => [k, valores[j] || '']));
    const p = { variante: c.variante };
    if (pedidos.some((o) => o.variante === c.variante)) throw new Error(`Linha ${i + 2}: a variante ${c.variante} está repetida.`);
    if (c.preco) p.preco = preco(c.preco, i + 2);
    if (c.promocional) p.promocional = c.promocional === '-' ? null : preco(c.promocional, i + 2);
    if (c.stock) {
      if (!/^\d+$/.test(c.stock)) throw new Error(`Linha ${i + 2}: "${c.stock}" não é um stock.`);
      p.stock = Number(c.stock);
    }
    pedidos.push(p);
  });
}

const mudancas = [];
const grandes = [];
for (const p of pedidos) {
  const a = actuais.get(String(p.variante));
  if (!a) throw new Error(`A variante ${p.variante} não existe nesta loja.`);
  const m = { a };
  for (const c of VALORES) if (p[c] !== undefined && p[c] !== a[c]) m[c] = p[c];
  if (Object.keys(m).length === 1) continue;
  const base = 'preco' in m ? m.preco : a.preco;
  const promo = 'promocional' in m ? m.promocional : a.promocional;
  if (promo !== null && base !== null && promo >= base) throw new Error(`${a.nome}: o preço promocional (${dinheiro(promo)}) tem de ser menor do que o preço (${dinheiro(base)}).`);
  if ('stock' in m && a.locais > 1) throw new Error(`${a.nome}: a loja tem stock em vários locais, e o kit não sabe em qual mexer. Mudar o stock no painel.`);
  if ('preco' in m && a.preco && Math.abs(m.preco / a.preco - 1) > 0.5) grandes.push(a.nome);
  if ('promocional' in m && m.promocional !== null && base && m.promocional / base < 0.5) grandes.push(`${a.nome} (promoção)`);
  mudancas.push(m);
}
if (!mudancas.length) { console.log('\n  Nada a mudar: a folha é igual à loja.\n'); process.exit(0); }
const mostrar = (c, x) => (c === 'stock' ? (x === null ? 'ilimitado' : String(x)) : x === null ? 'sem' : dinheiro(x));
console.log(`\n  ${mudancas.length} ${mudancas.length === 1 ? 'variante' : 'variantes'} a mudar na loja Nuvemshop ${loja}:\n`);
for (const m of mudancas) console.log(`  ${m.a.nome}\n      ${VALORES.filter((c) => c in m).map((c) => `${c} ${mostrar(c, m.a[c])} → ${mostrar(c, m[c])}`).join(' · ')}`);
if (grandes.length && !args.includes('--grandes')) {
  console.log(`\n  PAROU: há preços que mudam mais de 50% (${grandes.slice(0, 5).join(', ')}${grandes.length > 5 ? '...' : ''}).\n  Nada foi gravado. Confirmar os valores com a pessoa e, se estiverem certos, juntar --grandes.\n`);
  process.exit(confirmado ? 1 : 0);
}
if (!confirmado) { console.log('\n  Nada foi gravado. Para gravar (nível gestor), repetir com --confirmo.\n'); process.exit(0); }
exigirGestor('mudar preços e stock na loja real');
const copia = guardarCopia('precos', { variantes: mudancas.map((m) => ({ variante: m.a.variante, ...Object.fromEntries(VALORES.filter((c) => c in m).map((c) => [c, m.a[c]])) })) });
console.log(`\n  Valores anteriores guardados em ${copia}`);

const emLotes = function* (lista) { for (let i = 0; i < lista.length; i += 50) yield lista.slice(i, i + 50); };
try {
  for (const [produto, ms] of agrupar(mudancas.filter((m) => 'preco' in m || 'promocional' in m), (m) => m.a.produto)) {
    for (const lote of emLotes(ms)) {
      await mudarPrecos(produto, lote.map((m) => ({
        id: m.a.variante,
        ...('preco' in m ? { price: m.preco.toFixed(2) } : {}),
        ...('promocional' in m ? { promotional_price: m.promocional === null ? null : m.promocional.toFixed(2) } : {}),
      })));
    }
  }
  // Um stock vazio quer dizer ilimitado.
  for (const lote of emLotes(mudancas.filter((m) => 'stock' in m))) {
    await mudarStock([...agrupar(lote, (m) => m.a.produto)].map(([p, ms]) => ({ id: p, variants: ms.map((m) => ({ id: m.a.variante, inventory_levels: [{ stock: m.stock ?? '' }] })) })));
  }
} catch (e) {
  throw new Error(`${e.message}\n  Pode ter ficado a meio. Ver com o mesmo comando sem --confirmo, ou voltar atrás com:\n  node scripts/nuvemshop-precos.mjs --repor ${copia} --confirmo`);
}
// Lê outra vez e confirma que ficou o que se pediu.
const depois = new Map((await produtos({ fields: 'id,variants' })).flatMap((p) => p.variants || []).map((x) => [String(x.id), { preco: num(x.price), promocional: num(x.promotional_price), stock: num(x.stock) }]));
const mal = mudancas.filter((m) => VALORES.some((c) => c in m && depois.get(String(m.a.variante))?.[c] !== m[c]));
console.log(mal.length
  ? `\n  ATENÇÃO: não ficaram com o valor pedido: ${mal.map((m) => m.a.nome).join(', ')}. Ver no painel.`
  : '\n  Feito e confirmado na loja.');
console.log(`  Para voltar atrás: node scripts/nuvemshop-precos.mjs --repor ${copia} --confirmo\n`);
process.exitCode = mal.length ? 1 : 0;
