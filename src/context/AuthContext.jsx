import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import { ApiClient, Sessao } from '../services/ApiClient';
import { AuthApi } from '../services/api/auth';
import { desarmarAutoLogin } from '../services/googleIdentity';

const AuthContext = createContext(null);

// Sem VITE_API_URL o painel roda 100% offline: as abas de comunidade aparecem
// desabilitadas e NADA aqui tenta rede. É a regra inviolável do projeto.
const COMUNIDADE_DISPONIVEL = ApiClient.isConfigured();

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [carregando, setCarregando] = useState(COMUNIDADE_DISPONIVEL);
  const [erro, setErro] = useState(null);

  // Sessão expirada de vez (refresh recusado): o cliente avisa por callback.
  useEffect(() => {
    Sessao.aoExpirar(() => setUsuario(null));
  }, []);

  // Restaura a sessão no boot. Falhar aqui é o caso normal de quem não está
  // logado — não é erro para mostrar na tela.
  useEffect(() => {
    if (!COMUNIDADE_DISPONIVEL) return;

    let vivo = true;
    AuthApi.restaurar()
      .then((u) => vivo && setUsuario(u))
      .catch(() => vivo && setUsuario(null))
      .finally(() => vivo && setCarregando(false));

    return () => {
      vivo = false;
    };
  }, []);

  const executar = useCallback(async (operacao) => {
    setErro(null);
    try {
      const u = await operacao();
      setUsuario(u);
      return u;
    } catch (e) {
      setErro({ codigo: e.codigo, mensagem: e.mensagem ?? e.message, detalhes: e.detalhes ?? [] });
      throw e;
    }
  }, []);

  const valor = useMemo(
    () => ({
      usuario,
      carregando,
      erro,
      limparErro: () => setErro(null),
      comunidadeDisponivel: COMUNIDADE_DISPONIVEL,
      estaLogado: Boolean(usuario),
      podePublicar: Boolean(usuario?.permissoes?.podePublicar),

      entrar: (email, senha) => executar(() => AuthApi.entrar(email, senha)),
      registrar: (dados) => executar(() => AuthApi.registrar(dados)),
      entrarComGoogle: (credential) => executar(() => AuthApi.entrarComGoogle(credential)),

      async sair() {
        await AuthApi.sair();
        // Sem desarmar o auto_select, o One Tap reautentica no instante
        // seguinte e "sair" não sai.
        desarmarAutoLogin();
        setUsuario(null);
      },

      // Depois de verificar e-mail ou definir senha, o perfil muda.
      recarregar: () => executar(() => AuthApi.eu()),
      atualizarUsuario: (novo) => setUsuario(novo)
    }),
    [usuario, carregando, erro, executar]
  );

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}

// Provider e hook no mesmo arquivo é o padrão consagrado do React; separá-los
// só para agradar o fast refresh espalharia o contexto por dois módulos.
// eslint-disable-next-line react/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth precisa estar dentro de <AuthProvider>.');
  return ctx;
}
