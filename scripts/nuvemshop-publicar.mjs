// Publica, esconde ou apaga na loja Nuvemshop do cliente activo. Só no nível gestor.
// Sem --confirmo só mostra o que vai fazer. Guarda sempre uma cópia antes. Produtos e categorias não se apagam: escondem-se.
// uso: node scripts/nuvemshop-publicar.mjs <publicar|esconder|apagar> <artigo|pagina|produto|categoria> <número> [--confirmo]
//      node scripts/nuvemshop-publicar.mjs <publicar|esconder|apagar> <artigo|pagina|produto|categoria> clientes/<cliente>/.../<ficheiro>.mjs [--confirmo]
import { exigirLoja, LER, mudarEstado, aVista, texto, lingua, registo, guardarCopia, ficheiroDoCliente, loja } from './nuvemshop.mjs';
import { exigirGestor } from './nivel.mjs';

exigirLoja();
const [accao, tipo, alvo] = process.argv.slice(2).filter((a) => a !== '--confirmo');
if (!['publicar', 'esconder', 'apagar'].includes(accao) || !Object.hasOwn(LER, tipo || '') || !alvo) {
  console.error('\n  uso: node scripts/nuvemshop-publicar.mjs <publicar|esconder|apagar> <artigo|pagina|produto|categoria> <número ou ficheiro> [--confirmo]\n');
  process.exit(1);
}
if (accao === 'apagar' && ['produto', 'categoria'].includes(tipo)) throw new Error('O kit não apaga produtos nem categorias. Usar "esconder"; apagar faz-se à mão, no painel da loja.');
const n = /\.mjs$/.test(alvo) ? registo(ficheiroDoCliente(alvo)).id : alvo;
if (!n) throw new Error(`${alvo} ainda não foi gravado nesta loja (${loja}).`);
const x = await LER[tipo](n);
const nome = tipo === 'artigo' ? x.data?.[0]?.title : texto(x.name, await lingua());
const visivel = aVista(tipo, x);
if ((accao === 'publicar' && visivel && x.visibility !== 'unlisted') || (accao === 'esconder' && !visivel)) {
  console.log(`\n  ${tipo} "${nome}" já está ${visivel ? 'à vista' : 'escondido'}. Nada a fazer.\n`);
  process.exit(0);
}
if (!process.argv.includes('--confirmo')) {
  console.log(`\n  Vai ${accao.toUpperCase()} ${tipo} "${nome}" (${n}) na loja Nuvemshop ${loja}${accao === 'apagar' ? '. Não volta atrás: fica só uma cópia em copias/' : ''}.\n  Nada foi feito. Para avançar (nível gestor), repetir com --confirmo.\n`);
  process.exit(0);
}
exigirGestor(`${accao} na loja Nuvemshop real`);
const copia = guardarCopia(tipo, { id: n, ...x });
const r = await mudarEstado(tipo, n, accao);
const ficou = r ? aVista(tipo, r) : null;
console.log(`
  ${tipo.padEnd(15)} ${n} · ${nome}
  estado          ${r ? (ficou ? 'À VISTA na loja' : 'escondido (só se vê no painel)') : 'apagado da loja'}
  loja            Nuvemshop ${loja}
  cópia           ${copia}
`);
if (accao !== 'apagar' && ficou !== (accao === 'publicar')) {
  console.error(tipo === 'pagina'
    ? '  A Nuvemshop não mudou o estado da página: há lojas em que as páginas ficam sempre publicadas. Esconder no painel ou, se for mesmo para sair, apagar.\n'
    : '  ATENÇÃO: a loja não ficou como se pediu. Ver no painel.\n');
  process.exit(1);
}
