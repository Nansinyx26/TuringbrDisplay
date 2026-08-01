// Validação do ambiente. Se faltar algo obrigatório, o processo cai AQUI —
// nunca no meio de uma requisição em produção.

import { config as carregarDotenv } from 'dotenv';
import { z } from 'zod';

// A suíte NÃO pode ler o .env de quem roda: mudar uma flag na sua máquina
// quebraria testes na máquina dos outros e no CI. Em teste, os valores vêm do
// próprio arquivo de teste (cada um roda em processo separado).
if (process.env.NODE_ENV !== 'test') carregarDotenv();

const booleano = (padrao) =>
  z
    .string()
    .default(padrao)
    .transform((v) => ['true', '1', 'yes', 'sim'].includes(v.trim().toLowerCase()));

const listaDeOrigens = z
  .string()
  .default('http://localhost:5173')
  .transform((v) =>
    v
      .split(',')
      .map((o) => o.trim().replace(/\/+$/, ''))
      .filter(Boolean)
  );

const ehTeste = process.env.NODE_ENV === 'test';

// Em teste a URI vem do mongodb-memory-server, e os segredos ganham valor fixo:
// a suíte não pode depender de um .env preenchido na máquina de quem roda.
const obrigatorioForaDeTeste = (schema, valorDeTeste) =>
  ehTeste ? schema.default(valorDeTeste) : schema;

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  API_URL: z.string().url().default('http://localhost:3000'),
  WEB_ORIGINS: listaDeOrigens,
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

  MONGODB_URI: obrigatorioForaDeTeste(
    z.string().min(1, 'MONGODB_URI é obrigatória.'),
    'mongodb://127.0.0.1:27017/auravision_test'
  ),

  JWT_ACCESS_SECRET: obrigatorioForaDeTeste(
    z.string().min(32, 'JWT_ACCESS_SECRET precisa de pelo menos 32 caracteres.'),
    'segredo-de-teste-'.padEnd(48, 'x')
  ),
  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_TTL: z.string().default('30d'),
  AUTH_REFRESH_TRANSPORT: z.enum(['cookie', 'body']).default('cookie'),
  IP_SALT: obrigatorioForaDeTeste(
    z.string().min(16, 'IP_SALT precisa de pelo menos 16 caracteres.'),
    'sal-de-teste-'.padEnd(24, 'x')
  ),
  GOOGLE_CLIENT_ID: z.string().default(''),

  STORAGE_DRIVER: z.enum(['cloudinary', 's3', 'local']).default('cloudinary'),
  CLOUDINARY_URL: z.string().default(''),
  S3_ENDPOINT: z.string().default(''),
  S3_BUCKET: z.string().default(''),
  S3_ACCESS_KEY: z.string().default(''),
  S3_SECRET_KEY: z.string().default(''),

  SMTP_HOST: z.string().default(''),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z.string().default(''),
  SMTP_PASS: z.string().default(''),
  MAIL_FROM: z.string().default('AuraVision <nao-responda@auravision.app>'),

  // Só-Google: sem cadastro por e-mail/senha, sem verificação, sem reset de
  // senha — logo, sem precisar de SMTP para nada. O Google entrega o e-mail já
  // verificado no ID token, então a identidade continua garantida.
  AUTH_SOMENTE_GOOGLE: booleano('false'),

  // Vale só quando há conta local. Com SMTP ausente, exigir verificação
  // trancaria todo mundo fora da publicação.
  EXIGIR_VERIFICACAO_EMAIL: booleano('true'),

  MODERACAO_PREVIA: booleano('false'),
  MAX_UPLOAD_MB: z.coerce.number().int().positive().max(100).default(25),
  MAX_CAPA_MB: z.coerce.number().int().positive().max(20).default(3),
  UPLOAD_DIRECT: booleano('true'),
  SERVERLESS: booleano('false'),
  CRON_SECRET: z.string().default(''),
  RATE_LIMIT_STORE: z.enum(['memory', 'mongo']).default('memory')
});

const resultado = schema.safeParse(process.env);

if (!resultado.success) {
  const problemas = resultado.error.issues
    .map((i) => `  • ${i.path.join('.')}: ${i.message}`)
    .join('\n');
  // Sem logger ainda: o logger depende deste módulo.
  console.error(`\n[env] Configuração inválida — o processo não pode subir:\n${problemas}\n`);
  process.exit(1);
}

export const env = Object.freeze({
  ...resultado.data,
  ehProducao: resultado.data.NODE_ENV === 'production',
  ehTeste: resultado.data.NODE_ENV === 'test',
  ehDesenvolvimento: resultado.data.NODE_ENV === 'development'
});

// Avisos de configuração incoerente: não derrubam o processo, mas aparecem no boot.
export function avisosDeConfiguracao() {
  const avisos = [];

  if (env.ehProducao && env.STORAGE_DRIVER === 'local') {
    avisos.push(
      'STORAGE_DRIVER=local em produção: Render e Vercel têm disco efêmero, a mídia some no próximo deploy.'
    );
  }
  if (env.STORAGE_DRIVER === 'cloudinary' && !env.CLOUDINARY_URL) {
    avisos.push('STORAGE_DRIVER=cloudinary sem CLOUDINARY_URL: o upload vai falhar.');
  }
  // O painel do Cloudinary exibe o api_secret mascarado; copiar sem revelar é
  // um engano fácil e o erro só apareceria na primeira assinatura de upload.
  if (env.CLOUDINARY_URL.includes('*')) {
    avisos.push('CLOUDINARY_URL com api_secret mascarado (*): revele o segredo no painel e cole o valor real.');
  }
  if (env.STORAGE_DRIVER === 's3' && !(env.S3_ENDPOINT && env.S3_BUCKET && env.S3_ACCESS_KEY)) {
    avisos.push('STORAGE_DRIVER=s3 sem S3_ENDPOINT/S3_BUCKET/S3_ACCESS_KEY: o upload vai falhar.');
  }
  if (!env.GOOGLE_CLIENT_ID) {
    avisos.push('GOOGLE_CLIENT_ID vazio: o login com Google fica indisponível.');
  }
  if (env.AUTH_SOMENTE_GOOGLE) {
    // Neste modo o SMTP é irrelevante: não há verificação nem reset de senha.
    if (!env.GOOGLE_CLIENT_ID) {
      avisos.push(
        'AUTH_SOMENTE_GOOGLE=true sem GOOGLE_CLIENT_ID: ninguém consegue entrar. ' +
          'Preencha o client ID ou desligue o modo só-Google.'
      );
    }
  } else if (!env.SMTP_HOST && env.EXIGIR_VERIFICACAO_EMAIL) {
    avisos.push(
      'SMTP_HOST vazio COM EXIGIR_VERIFICACAO_EMAIL=true: ninguém consegue confirmar a conta ' +
        'para publicar. O link só sai no log. Configure SMTP, use EXIGIR_VERIFICACAO_EMAIL=false ' +
        'ou ligue AUTH_SOMENTE_GOOGLE=true.'
    );
  } else if (!env.SMTP_HOST) {
    avisos.push(
      'SMTP_HOST vazio: contas locais nascem verificadas (EXIGIR_VERIFICACAO_EMAIL=false). ' +
        'Reset de senha continua saindo só no log.'
    );
  }
  if (env.ehProducao && !env.CRON_SECRET) {
    avisos.push('CRON_SECRET vazio em produção: as rotas de job ficam recusando chamadas.');
  }
  if (env.SERVERLESS && env.RATE_LIMIT_STORE === 'memory') {
    avisos.push(
      'SERVERLESS=true com RATE_LIMIT_STORE=memory: cada instância conta separado e o limite fura.'
    );
  }
  if (env.MONGODB_URI.includes('<db_password>')) {
    avisos.push('MONGODB_URI ainda tem o placeholder <db_password> — troque pela senha real.');
  }
  if (/mongodb\+srv:\/\/[^/]+\/?(\?|$)/.test(env.MONGODB_URI)) {
    avisos.push(
      'MONGODB_URI sem nome de banco: o Mongoose vai gravar em `test`. Acrescente /auravision antes do "?".'
    );
  }

  return avisos;
}
