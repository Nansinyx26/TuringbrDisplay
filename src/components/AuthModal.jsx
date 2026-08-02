import React, { useEffect, useRef, useState } from 'react';
import { X, Mail, Lock, User as UserIcon, LogIn, UserPlus, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AuthApi } from '../services/api/auth';

import { ApiClient } from '../services/ApiClient';
import { configurarGoogle, renderizarBotao } from '../services/googleIdentity';

export const AuthModal = ({ aberto, aoFechar, aoEntrarComSucesso, modoInicial = 'entrar' }) => {
  const { entrar, registrar, entrarComGoogle, erro, limparErro } = useAuth();

  const [modo, setModo] = useState(modoInicial);
  const [form, setForm] = useState({ nome: '', email: '', senha: '', aceiteTermos: false });
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState(null);
  const [googleIndisponivel, setGoogleIndisponivel] = useState(false);
  const [somenteGoogle, setSomenteGoogle] = useState(false);

  const areaDoGoogle = useRef(null);

  // `aoFechar`, `limparErro` e `entrarComGoogle` ganham identidade nova a cada
  // render do App. Se entrarem como dependência do efeito abaixo, ele
  // re-executa sem parar e o renderButton recria o botão do Google embaixo do
  // clique de quem está tentando entrar. Guardar em ref mantém sempre a versão
  // mais recente sem virar dependência.
  const refs = useRef({});
  refs.current = { aoFechar, aoEntrarComSucesso, entrarComGoogle, limparErro };

  useEffect(() => {
    if (!aberto) return undefined;
    refs.current.limparErro();
    setAviso(null);

    let cancelado = false;

    // A API diz qual modo está ativo; se ela não responder, o painel mostra as
    // duas opções e deixa a própria API recusar o que não vale.
    ApiClient.get('/publico')
      .then((cfg) => {
        if (cancelado || !cfg?.authSomenteGoogle) return;
        setSomenteGoogle(true);
        setModo('entrar');
      })
      .catch(() => {})
      // A configuração do Google mora em services/googleIdentity.js, comum ao
      // modal e ao One Tap — dois `initialize` concorrentes se anulariam.
      .then(() =>
        configurarGoogle({
          aoEntrar: async (credential) => {
            setEnviando(true);
            try {
              await refs.current.entrarComGoogle(credential);
              refs.current.aoFechar();
              refs.current.aoEntrarComSucesso?.();
            } catch {
              /* o erro já vem pelo contexto e aparece no modal */
            } finally {
              setEnviando(false);
            }
          }
        })
      )
      .then(() => !cancelado && renderizarBotao(areaDoGoogle.current))
      .catch(() => !cancelado && setGoogleIndisponivel(true));

    return () => {
      cancelado = true;
    };
    // Só `aberto`: o resto vem por ref, de propósito (ver comentário acima).
  }, [aberto]);

  // Esc fecha, como qualquer modal.
  useEffect(() => {
    if (!aberto) return undefined;
    const aoTeclar = (e) => e.key === 'Escape' && aoFechar();
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [aberto, aoFechar]);

  if (!aberto) return null;

  const alterar = (campo) => (e) =>
    setForm((atual) => ({
      ...atual,
      [campo]: e.target.type === 'checkbox' ? e.target.checked : e.target.value
    }));

  const enviar = async (e) => {
    e.preventDefault();
    setEnviando(true);
    setAviso(null);

    try {
      if (modo === 'entrar') {
        await entrar(form.email, form.senha);
      } else {
        await registrar({
          nome: form.nome,
          email: form.email,
          senha: form.senha,
          aceiteTermos: form.aceiteTermos
        });
        setAviso('Conta criada! Confirme o e-mail que enviamos para poder publicar temas.');
      }
      if (modo === 'entrar') {
        aoFechar();
        aoEntrarComSucesso?.();
      }
    } catch {
      /* o erro já vem pelo contexto */
    } finally {
      setEnviando(false);
    }
  };

  const recuperarSenha = async () => {
    if (!form.email) {
      setAviso('Escreva seu e-mail acima para receber o link de recuperação.');
      return;
    }
    await AuthApi.esqueciSenha(form.email).catch(() => {});
    setAviso('Se houver uma conta com esse e-mail, enviamos as instruções por lá.');
  };

  return (
    <div className="auth-modal-overlay" onClick={aoFechar}>
      <div className="auth-modal glass-card" onClick={(e) => e.stopPropagation()}>
        <button className="auth-modal-close" onClick={aoFechar} aria-label="Fechar">
          <X size={18} />
        </button>

        <div className="auth-modal-header">
          <h2>{modo === 'entrar' ? 'Entrar na comunidade' : 'Criar sua conta'}</h2>
          <p>Publique seus temas da Telinha Turzx e veja o que a comunidade está criando.</p>
        </div>

        {/* Google e e-mail na MESMA tela: quem já tem Gmail não precisa de senha,
            e quem não quer usar Google não é obrigado. Com AUTH_SOMENTE_GOOGLE
            na API, o formulário de senha some — não adianta mostrar campo que a
            API vai recusar. */}
        {!googleIndisponivel && (
          <>
            <div className="auth-google-area" ref={areaDoGoogle} />
            {!somenteGoogle && <div className="auth-divisor"><span>ou use e-mail e senha</span></div>}
          </>
        )}

        {somenteGoogle && (
          <p className="auth-somente-google">
            Esta comunidade entra com a conta Google. Nada de mais uma senha para lembrar — e seu
            e-mail já chega confirmado, então você pode publicar na hora.
          </p>
        )}

        {googleIndisponivel && somenteGoogle && (
          <div className="auth-erro">
            <AlertCircle size={15} />
            <div><strong>O login está indisponível no momento.</strong></div>
          </div>
        )}

        {!somenteGoogle && (
        <form className="auth-form" onSubmit={enviar}>
          {modo === 'criar' && (
            <label className="auth-campo">
              <UserIcon size={15} />
              <input
                type="text" placeholder="Seu nome" value={form.nome}
                onChange={alterar('nome')} required minLength={2} maxLength={60}
                autoComplete="name"
              />
            </label>
          )}

          <label className="auth-campo">
            <Mail size={15} />
            <input
              type="email" placeholder="seu@email.com" value={form.email}
              onChange={alterar('email')} required autoComplete="email"
            />
          </label>

          <label className="auth-campo">
            <Lock size={15} />
            <input
              type="password"
              placeholder={modo === 'criar' ? 'Senha (mín. 8, com letra e número)' : 'Sua senha'}
              value={form.senha} onChange={alterar('senha')} required
              autoComplete={modo === 'criar' ? 'new-password' : 'current-password'}
            />
          </label>

          {modo === 'criar' && (
            <label className="auth-termos">
              <input type="checkbox" checked={form.aceiteTermos} onChange={alterar('aceiteTermos')} required />
              <span>Li e aceito os termos de uso da comunidade.</span>
            </label>
          )}

          {erro && (
            <div className="auth-erro">
              <AlertCircle size={15} />
              <div>
                <strong>{erro.mensagem}</strong>
                {erro.detalhes?.length > 0 && (
                  <ul>
                    {erro.detalhes.map((d, i) => <li key={i}>{d.mensagem}</li>)}
                  </ul>
                )}
              </div>
            </div>
          )}

          {aviso && <div className="auth-aviso">{aviso}</div>}

          <button type="submit" className="btn btn-primary auth-enviar" disabled={enviando}>
            {modo === 'entrar' ? <LogIn size={16} /> : <UserPlus size={16} />}
            {enviando ? 'Aguarde…' : modo === 'entrar' ? 'Entrar' : 'Criar conta'}
          </button>
        </form>
        )}

        <div className="auth-rodape">
          {somenteGoogle ? null : modo === 'entrar' ? (
            <>
              <button className="btn-link" onClick={() => { setModo('criar'); limparErro(); }}>
                Não tenho conta
              </button>
              <button className="btn-link" onClick={recuperarSenha}>Esqueci minha senha</button>
            </>
          ) : (
            <button className="btn-link" onClick={() => { setModo('entrar'); limparErro(); }}>
              Já tenho conta
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
