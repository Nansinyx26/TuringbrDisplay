import { OAuth2Client } from 'google-auth-library';
import { env } from '../config/env.js';
import { ApiError } from '../utils/apiError.js';

// O front usa Google Identity Services e manda o ID token. Aqui a assinatura, o
// `aud`, o `iss` e a expiração são verificados pela biblioteca do Google —
// nunca decodificamos o JWT à mão.
let cliente = null;

function obterCliente() {
  if (!env.GOOGLE_CLIENT_ID) {
    throw new ApiError(
      503,
      'GOOGLE_NAO_CONFIGURADO',
      'O login com Google não está disponível no momento.'
    );
  }
  if (!cliente) cliente = new OAuth2Client(env.GOOGLE_CLIENT_ID);
  return cliente;
}

export async function verificarIdToken(credential) {
  const ticket = await obterCliente()
    .verifyIdToken({ idToken: credential, audience: env.GOOGLE_CLIENT_ID })
    .catch(() => {
      throw new ApiError(
        401,
        'GOOGLE_TOKEN_INVALIDO',
        'Não foi possível validar seu login do Google. Tente de novo.'
      );
    });

  const payload = ticket.getPayload();

  if (!payload?.sub || !payload?.email) {
    throw new ApiError(401, 'GOOGLE_TOKEN_INCOMPLETO', 'O Google não devolveu os dados da conta.');
  }

  // Emissor: a biblioteca já checa, mas a verificação explícita documenta a
  // regra e protege contra mudança de default numa atualização.
  if (!['accounts.google.com', 'https://accounts.google.com'].includes(payload.iss)) {
    throw new ApiError(401, 'GOOGLE_EMISSOR_INVALIDO', 'Origem do login do Google não reconhecida.');
  }

  return {
    providerId: payload.sub,
    email: String(payload.email).toLowerCase(),
    emailVerificado: payload.email_verified === true,
    nome: payload.name || String(payload.email).split('@')[0],
    avatarUrl: payload.picture ?? null
  };
}
