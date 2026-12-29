// Resumo das vendas da loja Nuvemshop do cliente activo. Só leitura, e sem dados de clientes: só totais e produtos.
// uso: node scripts/nuvemshop-vendas.mjs [dias, 30 por defeito]
import { exigirLoja, vendas, dinheiro, loja } from './nuvemshop.mjs';

exigirLoja();
const dias = Number(process.argv[2] || 30);
if (!Number.isInteger(dias) || dias < 1 || dias > 366) {
  console.error('\n  uso: node scripts/nuvemshop-vendas.mjs [dias, de 1 a 366]\n');
  process.exit(1);
}
const agora = Date.now();
const lista = await vendas(new Date(agora - dias * 864e5).toISOString(), new Date(agora).toISOString());
const canceladas = lista.filter((o) => o.status === 'cancelled');
const pagas = lista.filter((o) => o.payment_status === 'paid' && o.status !== 'cancelled');
console.log(`\n  Loja Nuvemshop ${loja} · últimos ${dias} dias\n
  Encomendas       ${lista.length}
  Pagas            ${pagas.length}
  Canceladas       ${canceladas.length}
  Por pagar/outras ${lista.length - pagas.length - canceladas.length}`);
for (const moeda of new Set(pagas.map((o) => o.currency || ''))) {
  const os = pagas.filter((o) => (o.currency || '') === moeda);
  const total = os.reduce((s, o) => s + Number(o.total || 0), 0);
  console.log(`  Facturado        ${dinheiro(total, moeda)} (só pagas, com portes)\n  Valor médio      ${dinheiro(total / os.length, moeda)}`);
}
const porProduto = new Map();
for (const p of pagas.flatMap((o) => o.products || [])) {
  const k = String(p.product_id ?? p.name);
  const a = porProduto.get(k) || { nome: p.name_without_variants || p.name, n: 0 };
  a.n += Number(p.quantity || 0);
  porProduto.set(k, a);
}
const top = [...porProduto.values()].sort((a, b) => b.n - a.n).slice(0, 10);
if (top.length) console.log(`\n  Mais vendidos (unidades)\n${top.map((p) => `  ${String(p.n).padStart(6)}  ${p.nome}`).join('\n')}`);
console.log('\n  São números da loja à hora em que se correu. Não são visitas nem taxa de conversão: a API não as dá.\n');
