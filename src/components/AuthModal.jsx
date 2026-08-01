import React, { useEffect, useRef, useState } from 'react';
import { X, Mail, Lock, User as UserIcon, LogIn, UserPlus, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AuthApi } from '../services/api/auth';

import { ApiClient } from '../services/ApiClient';

const SCRIPT_GOOGLE = 'https://accounts.google.com/gsi/client';

// O client ID vem da API (/publico), com o .env do painel como reserva. Ter uma
// fonte só evita o caso chato de os dois lados divergirem e o login parar sem
// mensagem de erro.
let CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

// Carrega o Google Identity Services SOB DEMANDA — só quando o modal abre.
// Incluir no index.html faria toda visita ao painel baixar script de terceiro.
function carregarGoogle() {
  if (!CLIENT_ID) return Promise.reject(new Error('sem client id'));
  if (window.google?.accounts?.id) return Promise.resolve(window.google);

  return new Promise((resolve, reject) => {
    const existente = document.querySelector(`script[src="${SCRIPT_GOOGLE}"]`);
    if (existente) {
      existente.addEventListener('load', () => resolve(window.google));
      existente.addEventListener('error', reject);
      return;
    }

    const script = document.createElement('script');
    script.src = SCRIPT_GOOGLE;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(window.google);
    script.onerror = () => reject(new Error('Não foi possível carregar o login do Google.'));
    document.head.appendChild(script);
  });
}

export const AuthModal = ({ aberto, aoFechar, modoInicial = 'entrar' }) => {
  const { entrar, registrar, entrarComGoogle, erro, limparErro } = useAuth();

  const [modo, setModo] = useState(modoInicial);
  const [form, setForm] = useState({ nome: '', email: '', senha: '', aceiteTermos: false });
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState(null);
  const [googleIndisponivel, setGoogleIndisponivel] = useState(!CLIENT_ID);
  const [somenteGoogle, setSomenteGoogle] = useState(false);

  const areaDoGoogle = useRef(null);

  useEffect(() => {
    if (!aberto) return undefined;
    limparErro();
    setAviso(null);

    let cancelado = false;

    // A API manda o modo e o client ID; se ela não responder, o painel segue
    // com o .env local e mostra as duas opções.
    const preparar = ApiClient.get('/publico')
      .then((cfg) => {
        if (cancelado) return;
        if (cfg?.googleClientId) CLIENT_ID = cfg.googleClientId;
        if (cfg?.authSomenteGoogle) {
          setSomenteGoogle(true);
          setModo('entrar');
        }
      })
      .catch(() => {});

    preparar.then(() => cancelado || carregarGoogle()
      .then((google) => {
        if (cancelado || !areaDoGoogle.current) return;
        google.accounts.id.initialize({
          client_id: CLIENT_ID,
          callback: async ({ credential }) => {
            setEnviando(true);
            try {
              await entrarComGoogle(credential);
              aoFechar();
            } catch {
              /* o erro já vem pelo contexto */
            } finally {
              setEnviando(false);
            }
          }
        });
        google.accounts.id.renderButton(areaDoGoogle.current, {
          theme: 'filled_black',
          size: 'large',
          text: 'continue_with',
          locale: 'pt-BR',
          width: 300
        });
      })
      .catch(() => !cancelado && setGoogleIndisponivel(true)));

    return () => {
      cancelado = true;
    };
  }, [aberto, entrarComGoogle, aoFechar, limparErro]);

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
      if (modo === 'entrar') aoFechar();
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
