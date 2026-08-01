import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

// Sem SMTP configurado o serviço NÃO falha: registra o e-mail no log. Em
// desenvolvimento isso é o suficiente para copiar o link de verificação, e em
// produção um SMTP ausente não pode impedir alguém de se cadastrar.
let transporte = null;

function obterTransporte() {
  if (!env.SMTP_HOST) return null;
  if (!transporte) {
    transporte = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined
    });
  }
  return transporte;
}

// A suíte precisa do token que só existe dentro do e-mail. Só é preenchido
// em NODE_ENV=test — em qualquer outro ambiente fica vazio.
export const mensagensDeTeste = [];

const urlDoApp = () => env.WEB_ORIGINS[0] ?? 'http://localhost:5173';

async function enviar({ para, assunto, texto, html }) {
  if (env.ehTeste) mensagensDeTeste.push({ para, assunto, texto });

  const smtp = obterTransporte();
  if (!smtp) {
    logger.info({ para, assunto, corpo: texto }, 'E-mail não enviado (SMTP ausente) — conteúdo no log');
    return { entregue: false, motivo: 'smtp_ausente' };
  }

  await smtp.sendMail({ from: env.MAIL_FROM, to: para, subject: assunto, text: texto, html });
  return { entregue: true };
}

export const mailService = {
  mensagensDeTeste,

  async enviarVerificacao(usuario, tokenCru) {
    const link = `${urlDoApp()}/#/verificar-email?token=${tokenCru}`;
    return enviar({
      para: usuario.email,
      assunto: 'Confirme seu e-mail no AuraVision',
      texto:
        `Olá, ${usuario.nome}!\n\n` +
        `Confirme seu e-mail para poder publicar temas na comunidade:\n${link}\n\n` +
        'O link vale por 24 horas. Se não foi você que criou a conta, ignore esta mensagem.',
      html:
        `<p>Olá, ${usuario.nome}!</p>` +
        `<p>Confirme seu e-mail para poder publicar temas na comunidade:</p>` +
        `<p><a href="${link}">Confirmar meu e-mail</a></p>` +
        `<p>O link vale por 24 horas. Se não foi você que criou a conta, ignore esta mensagem.</p>`
    });
  },

  async enviarResetDeSenha(usuario, tokenCru) {
    const link = `${urlDoApp()}/#/nova-senha?token=${tokenCru}`;
    return enviar({
      para: usuario.email,
      assunto: 'Redefinir a senha do AuraVision',
      texto:
        `Olá, ${usuario.nome}!\n\n` +
        `Para escolher uma senha nova, use este link:\n${link}\n\n` +
        'O link vale por 1 hora e só funciona uma vez. Se não foi você que pediu, ignore — sua senha atual continua valendo.',
      html:
        `<p>Olá, ${usuario.nome}!</p>` +
        `<p>Para escolher uma senha nova, use este link:</p>` +
        `<p><a href="${link}">Criar nova senha</a></p>` +
        `<p>O link vale por 1 hora e só funciona uma vez. Se não foi você que pediu, ignore — sua senha atual continua valendo.</p>`
    });
  }
};
