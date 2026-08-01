// Rotas de conta. O envelope da API já é desembrulhado pelo ApiClient, então
// aqui tudo devolve `dados` direto.
import { ApiClient, Sessao } from '../ApiClient';

// Toda entrada de sessão passa por aqui: guarda o access em memória e o
// refresh no localStorage quando a API o devolve no corpo.
function guardarSessao(dados) {
  Sessao.definirAccessToken(dados.accessToken);
  if (dados.refreshToken) Sessao.guardarRefresh(dados.refreshToken);
  return dados.usuario;
}

export const AuthApi = {
  registrar: (dados) => ApiClient.post('/auth/register', dados).then(guardarSessao),

  entrar: (email, senha) => ApiClient.post('/auth/login', { email, senha }).then(guardarSessao),

  entrarComGoogle: (credential) => ApiClient.post('/auth/google', { credential }).then(guardarSessao),

  vincularGoogle: (credential) =>
    ApiClient.post('/auth/google/link', { credential }).then((d) => d.usuario),

  desvincularGoogle: () => ApiClient.del('/auth/google/unlink').then((d) => d.usuario),

  definirSenha: (senha, senhaAtual) =>
    ApiClient.post('/auth/set-password', { senha, senhaAtual }).then(guardarSessao),

  // Restaura a sessão no boot: se houver refresh válido, volta logado.
  async restaurar() {
    const dados = await ApiClient.request('/auth/refresh', {
      method: 'POST',
      body: { refreshToken: Sessao.lerRefresh() ?? undefined },
      semRenovacao: true
    });
    return guardarSessao(dados);
  },

  async sair() {
    await ApiClient.post('/auth/logout', {}).catch(() => {});
    Sessao.limpar();
  },

  sairDeTudo: () => ApiClient.post('/auth/logout-all', {}).finally(() => Sessao.limpar()),

  eu: () => ApiClient.get('/auth/me').then((d) => d.usuario),

  verificarEmail: (token) => ApiClient.post('/auth/verify-email', { token }).then((d) => d.usuario),
  reenviarVerificacao: (email) => ApiClient.post('/auth/resend-verification', { email }),
  esqueciSenha: (email) => ApiClient.post('/auth/forgot-password', { email }),
  redefinirSenha: (token, senha) => ApiClient.post('/auth/reset-password', { token, senha }).then(guardarSessao)
};

export const UsuariosApi = {
  perfil: (handle) => ApiClient.get(`/users/${handle}`),
  atualizarPerfil: (dados) => ApiClient.patch('/users/me', dados).then((d) => d.usuario),

  lerPreferencias: () => ApiClient.get('/users/me/preferencias'),
  gravarPreferencias: (preferencias) => ApiClient.put('/users/me/preferencias', { preferencias }),

  meusTemas: (status) => ApiClient.get(`/users/me/temas${status ? `?status=${status}` : ''}`),
  meusFavoritos: () => ApiClient.get('/users/me/favoritos'),
  exportarDados: () => ApiClient.get('/users/me/export')
};
