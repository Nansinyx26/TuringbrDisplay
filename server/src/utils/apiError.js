// Erro de aplicação com código estável e mensagem já pronta para exibir em
// pt-BR. Nada de mensagem crua de biblioteca chegando na tela do usuário.

export class ApiError extends Error {
  constructor(status, codigo, mensagem, detalhes = []) {
    super(mensagem);
    this.name = 'ApiError';
    this.status = status;
    this.codigo = codigo;
    this.mensagem = mensagem;
    this.detalhes = detalhes;
    this.esperado = true;
  }

  static naoAutenticado(mensagem = 'Você precisa entrar na sua conta para continuar.') {
    return new ApiError(401, 'NAO_AUTENTICADO', mensagem);
  }

  static semPermissao(mensagem = 'Você não tem permissão para esta ação.') {
    return new ApiError(403, 'SEM_PERMISSAO', mensagem);
  }

  static naoEncontrado(codigo = 'NAO_ENCONTRADO', mensagem = 'Recurso não encontrado.') {
    return new ApiError(404, codigo, mensagem);
  }

  static conflito(codigo, mensagem) {
    return new ApiError(409, codigo, mensagem);
  }

  static invalido(codigo, mensagem, detalhes = []) {
    return new ApiError(422, codigo, mensagem, detalhes);
  }
}
