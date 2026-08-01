// Verifica se uma API publicada está de pé e configurada certo.
//
//   node scripts/checarProducao.mjs https://auravision-api.onrender.com
//
// Roda de fora, contra a URL real: é o que prova que CORS, banco, feed e
// rotas protegidas estão como deveriam depois de um deploy.

const base = (process.argv[2] ?? '').replace(/\/+$/, '');

if (!base) {
  console.error('Uso: node scripts/checarProducao.mjs https://sua-api.onrender.com');
  process.exit(1);
}

const API = `${base}/api/v1`;
const ORIGEM_DO_PAINEL = 'https://nansinyx26.github.io';

let falhas = 0;

async function checar(nome, executar) {
  const inicio = Date.now();
  try {
    const detalhe = await executar();
    console.log(`  OK   ${nome.padEnd(42)} ${String(Date.now() - inicio).padStart(5)}ms  ${detalhe ?? ''}`);
  } catch (erro) {
    falhas += 1;
    console.log(`  FALHA ${nome.padEnd(41)} ${String(Date.now() - inicio).padStart(5)}ms  ${erro.message}`);
  }
}

const pedir = async (caminho, opcoes) => {
  const r = await fetch(`${API}${caminho}`, opcoes);
  const texto = await r.text();
  let corpo = null;
  try {
    corpo = JSON.parse(texto);
  } catch {
    corpo = texto;
  }
  return { status: r.status, corpo, headers: r.headers };
};

console.log(`\nChecando ${API}\n`);

// O free tier do Render dorme: a primeira chamada pode levar ~50s.
console.log('[1] Disponibilidade');
await checar('/ping responde', async () => {
  const r = await pedir('/ping');
  if (r.status !== 200) throw new Error(`status ${r.status}`);
  return 'pong';
});

await checar('/health com banco conectado', async () => {
  const r = await pedir('/health');
  if (r.status !== 200) throw new Error(`status ${r.status}`);
  if (r.corpo?.dados?.db !== 'up') throw new Error(`banco: ${r.corpo?.dados?.db}`);
  if (r.corpo?.dados?.ambiente !== 'production') {
    throw new Error(`NODE_ENV=${r.corpo?.dados?.ambiente} — deveria ser production`);
  }
  return `v${r.corpo.dados.versao}, uptime ${r.corpo.dados.uptime}s`;
});

console.log('\n[2] CORS');
await checar('libera a origem do painel', async () => {
  const r = await pedir('/health', { headers: { Origin: ORIGEM_DO_PAINEL } });
  const liberada = r.headers.get('access-control-allow-origin');
  if (liberada !== ORIGEM_DO_PAINEL) throw new Error(`devolveu "${liberada}"`);
  if (r.headers.get('access-control-allow-credentials') !== 'true') {
    throw new Error('sem allow-credentials — o cookie de refresh não vai funcionar');
  }
  return liberada;
});

await checar('bloqueia origem desconhecida', async () => {
  const r = await pedir('/health', { headers: { Origin: 'https://invasor.example' } });
  if (r.status !== 403) throw new Error(`status ${r.status}, esperado 403`);
  return '403';
});

console.log('\n[3] Feed público');
await checar('feed responde com temas', async () => {
  const r = await pedir('/feed?limite=3');
  if (r.status !== 200) throw new Error(`status ${r.status}`);
  if (!Array.isArray(r.corpo?.dados)) throw new Error('resposta sem lista');
  if (r.corpo.dados.length === 0) throw new Error('feed vazio — rodou o seed?');
  return `${r.corpo.dados.length} itens`;
});

await checar('feed manda ETag e Cache-Control', async () => {
  const r = await pedir('/feed?limite=3');
  if (!r.headers.get('etag')) throw new Error('sem ETag');
  if (!r.headers.get('cache-control')?.includes('max-age=30')) throw new Error('sem Cache-Control');
  return r.headers.get('etag').slice(0, 24);
});

console.log('\n[4] Rotas protegidas');
await checar('/auth/me exige token', async () => {
  const r = await pedir('/auth/me');
  if (r.status !== 401) throw new Error(`status ${r.status}, esperado 401`);
  return '401';
});

await checar('/admin/metricas exige moderação', async () => {
  const r = await pedir('/admin/metricas');
  if (r.status !== 401) throw new Error(`status ${r.status}, esperado 401`);
  return '401';
});

await checar('/jobs/recalc-hot exige CRON_SECRET', async () => {
  const r = await pedir('/jobs/recalc-hot', { method: 'POST' });
  if (r.status !== 403) throw new Error(`status ${r.status}, esperado 403`);
  return '403';
});

console.log('\n[5] Higiene');
await checar('não vaza stack em erro', async () => {
  const r = await pedir('/rota-que-nao-existe');
  const texto = JSON.stringify(r.corpo);
  if (texto.includes('at ') || texto.includes('.js:')) throw new Error('stack na resposta!');
  if (r.corpo?.erro?.codigo !== 'ROTA_NAO_ENCONTRADA') throw new Error('envelope de erro errado');
  return 'envelope limpo';
});

await checar('não anuncia o Express', async () => {
  const r = await pedir('/ping');
  if (r.headers.get('x-powered-by')) throw new Error('x-powered-by exposto');
  return 'sem x-powered-by';
});

console.log(
  falhas === 0
    ? '\n✔ API de produção saudável.\n'
    : `\n✘ ${falhas} verificação(ões) falhando.\n`
);
process.exit(falhas === 0 ? 0 : 1);
