// Checklist 12.3 da spec, verificado por código em vez de por memória.
//
//   npm run portabilidade
//
// Cada item aqui é uma regra que, se quebrada, só apareceria na migração para
// o Vercel — quando já seria caro descobrir. Roda no CI junto dos testes.

import { readdir, readFile } from 'node:fs/promises';
import { resolve, join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = resolve(fileURLToPath(import.meta.url), '../..');
const FONTES = join(RAIZ, 'src');

let falhas = 0;

function verificar(nome, ok, detalhe) {
  if (ok) {
    console.log(`  OK   ${nome}`);
  } else {
    falhas += 1;
    console.log(`  FALHA ${nome}\n         ${detalhe}`);
  }
}

async function arquivos(dir) {
  const encontrados = [];
  for (const entrada of await readdir(dir, { withFileTypes: true })) {
    const caminho = join(dir, entrada.name);
    if (entrada.isDirectory()) encontrados.push(...(await arquivos(caminho)));
    else if (extname(entrada.name) === '.js') encontrados.push(caminho);
  }
  return encontrados;
}

const todos = await arquivos(FONTES);
const conteudos = new Map();
for (const caminho of todos) conteudos.set(caminho, await readFile(caminho, 'utf8'));

const relativo = (caminho) => caminho.slice(RAIZ.length + 1).replaceAll('\\', '/');

// Procura um padrão em todos os fontes, com exceções declaradas.
function ocorrencias(padrao, { exceto = [] } = {}) {
  const achados = [];
  for (const [caminho, texto] of conteudos) {
    const rel = relativo(caminho);
    if (exceto.some((e) => rel.includes(e))) continue;
    for (const linha of texto.split('\n')) {
      // Comentário não é código.
      const semComentario = linha.replace(/\/\/.*$/, '');
      if (padrao.test(semComentario)) achados.push(`${rel}: ${linha.trim().slice(0, 80)}`);
    }
  }
  return achados;
}

console.log('\nChecklist de portabilidade (seção 12.3)\n');

// 1 — app.js exporta o Express e nunca chama listen
{
  const app = conteudos.get(join(FONTES, 'app.js')) ?? '';
  const server = conteudos.get(join(FONTES, 'server.js')) ?? '';
  verificar(
    'app.js exporta o Express e não chama listen',
    /export\s+(default\s+app|const app)/.test(app) && !/\.listen\s*\(/.test(app),
    'app.js precisa exportar o app sem escutar porta — quem escuta é o server.js.'
  );
  verificar('server.js é quem chama listen', /\.listen\s*\(/.test(server), 'server.js não chama listen.');
}

// 2 — zero acesso a disco fora do adapter de storage
{
  const achados = ocorrencias(/require\(['"]fs['"]\)|from\s+['"]node:fs/, {
    exceto: ['services/storage/local.js']
  });
  verificar(
    'nenhum acesso a disco fora do adapter de storage',
    achados.length === 0,
    `disco usado em:\n         ${achados.join('\n         ')}`
  );
}

// 3 — zero timer de longa duração
{
  const achados = ocorrencias(/setInterval\s*\(|node-cron|\.schedule\s*\(/);
  verificar(
    'nenhum setInterval nem cron em processo',
    achados.length === 0,
    `timer encontrado em:\n         ${achados.join('\n         ')}`
  );
}

// 4 — as três rotas de job existem e estão protegidas
{
  const rotas = conteudos.get(join(FONTES, 'routes', 'jobs.routes.js')) ?? '';
  const necessarias = ['/jobs/flush', '/jobs/recalc-hot', '/jobs/reconcile'];
  verificar(
    'os três jobs são rotas, não timers',
    necessarias.every((r) => rotas.includes(r)),
    `faltando: ${necessarias.filter((r) => !rotas.includes(r)).join(', ')}`
  );
  verificar(
    'as rotas de job exigem CRON_SECRET',
    rotas.includes('requireCronSecret'),
    'jobs.routes.js sem requireCronSecret.'
  );
  const cron = conteudos.get(join(FONTES, 'middleware', 'cron.js')) ?? '';
  verificar(
    'CRON_SECRET comparado em tempo constante',
    cron.includes('timingSafeEqual'),
    'middleware/cron.js deveria usar timingSafeEqual.'
  );
}

// 5 — zero WebSocket persistente
{
  const achados = ocorrencias(/socket\.io|new WebSocket|ws:\/\//);
  verificar('nenhum WebSocket persistente', achados.length === 0, achados.join('\n         '));
}

// 6 — conexão do Mongo em cache global
{
  const db = conteudos.get(join(FONTES, 'config', 'db.js')) ?? '';
  verificar(
    'conexão do Mongo em cache global',
    db.includes('globalThis.') && /maxPoolSize/.test(db),
    'config/db.js precisa cachear a promessa de conexão em globalThis.'
  );
  verificar(
    'autoIndex desligado (índices por script)',
    /autoIndex:\s*false/.test(db),
    'autoIndex ligado queima o teto de operações do M0 a cada boot.'
  );
}

// 7 — nada acima de 4 MB entrando pela API
{
  const app = conteudos.get(join(FONTES, 'app.js')) ?? '';
  const limite = /limit:\s*['"](\d+)mb['"]/i.exec(app);
  verificar(
    'corpo JSON limitado abaixo do teto do Vercel',
    limite && Number(limite[1]) <= 4,
    `limite atual: ${limite?.[1] ?? '?'}mb — o Vercel corta em 4,5 MB.`
  );

  const media = conteudos.get(join(FONTES, 'services', 'mediaService.js')) ?? '';
  verificar(
    'upload direto ao storage é o caminho principal',
    media.includes('assinarUpload') && media.includes('confirmarERegistrar'),
    'mediaService precisa assinar o upload e confirmar no provedor.'
  );
}

// 8 — configuração só por env, sem if de host espalhado
{
  const achados = ocorrencias(/===\s*['"]render['"]|===\s*['"]vercel['"]|process\.env\.VERCEL\b/);
  verificar(
    'nenhum if de host no código',
    achados.length === 0,
    `host codificado em:\n         ${achados.join('\n         ')}`
  );
}

// 9 — store de rate limit plugável
{
  const rl = conteudos.get(join(FONTES, 'middleware', 'rateLimit.js')) ?? '';
  verificar(
    'store de rate limit trocável por env',
    rl.includes('RATE_LIMIT_STORE') && rl.includes('MongoRateLimitStore'),
    'com várias instâncias, contador em memória fura o limite.'
  );
}

// 10 — entrypoint serverless pronto
{
  const api = await readFile(join(RAIZ, 'api', 'index.js'), 'utf8').catch(() => '');
  const vercel = await readFile(join(RAIZ, 'vercel.json'), 'utf8').catch(() => '');
  verificar('api/index.js exporta o app', /export default app/.test(api), 'entrypoint do Vercel ausente.');
  verificar(
    'vercel.json com rewrite e os três crons',
    vercel.includes('/api/index') &&
      ['flush', 'recalc-hot', 'reconcile'].every((j) => vercel.includes(j)),
    'vercel.json incompleto.'
  );
}

console.log(
  falhas === 0
    ? '\n✔ Checklist 12.3 inteiro verde — o mesmo código roda no Render e no Vercel.\n'
    : `\n✘ ${falhas} item(ns) do checklist quebrado(s).\n`
);
process.exit(falhas === 0 ? 0 : 1);
