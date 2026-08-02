// Ponto único de contato com o Google Identity Services.
//
// Antes isso morava dentro do AuthModal. Com o One Tap entrando em cena, dois
// lugares chamando `initialize` com callbacks diferentes brigariam — o último a
// rodar venceria, e o login do outro simplesmente pararia de funcionar. Aqui a
// configuração acontece uma vez só e os dois consumidores compartilham.

import { ApiClient } from './ApiClient';

const SCRIPT = 'https://accounts.google.com/gsi/client';

let promessaDoScript = null;
let configurado = false;
let clientIdEmUso = null;
let aoReceberCredencial = null;

// Carrega o SDK sob demanda: incluir no index.html faria toda visita ao painel
// baixar script de terceiro, mesmo de quem nunca vai entrar.
export function carregarGoogle() {
  if (typeof window === 'undefined') return Promise.reject(new Error('sem navegador'));
  if (window.google?.accounts?.id) return Promise.resolve(window.google);
  if (promessaDoScript) return promessaDoScript;

  promessaDoScript = new Promise((resolve, reject) => {
    const existente = document.querySelector(`script[src="${SCRIPT}"]`);
    const alvo = existente ?? document.createElement('script');

    alvo.addEventListener('load', () => resolve(window.google));
    alvo.addEventListener('error', () => {
      promessaDoScript = null;
      reject(new Error('Não foi possível carregar o login do Google.'));
    });

    if (!existente) {
      alvo.src = SCRIPT;
      alvo.async = true;
      alvo.defer = true;
      document.head.appendChild(alvo);
    }
  });

  return promessaDoScript;
}

// O client ID vem da API (/publico), com o .env do painel como reserva. Fonte
// única evita o caso chato de os dois lados divergirem e o login parar calado.
export async function clientIdDoGoogle() {
  const doEnv = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';
  const cfg = await ApiClient.get('/publico').catch(() => null);
  return cfg?.googleClientId || doEnv || '';
}

// `autoSelect` é o que faz "escolher a conta uma vez e entrar direto nas
// próximas": quem já autorizou este site e tem UMA sessão Google ativa é
// autenticado sem ver seletor nenhum.
export async function configurarGoogle({ aoEntrar, autoSelect = true }) {
  aoReceberCredencial = aoEntrar;

  const clientId = await clientIdDoGoogle();
  if (!clientId) throw new Error('sem client id do Google');

  const google = await carregarGoogle();

  // Reconfigurar com o mesmo client id é desperdício; o callback acima já
  // aponta para a função nova.
  if (configurado && clientIdEmUso === clientId) return { google, clientId };

  google.accounts.id.initialize({
    client_id: clientId,
    auto_select: autoSelect,
    // O One Tap não pode sumir só porque a pessoa clicou fora sem querer.
    cancel_on_tap_outside: false,
    // Chrome está removendo cookie de terceiro; sem FedCM o One Tap para de
    // aparecer nas versões novas.
    use_fedcm_for_prompt: true,
    callback: ({ credential }) => aoReceberCredencial?.(credential)
  });

  configurado = true;
  clientIdEmUso = clientId;
  return { google, clientId };
}

export function renderizarBotao(elemento) {
  if (!elemento || !window.google?.accounts?.id) return;
  window.google.accounts.id.renderButton(elemento, {
    theme: 'filled_black',
    size: 'large',
    text: 'continue_with',
    shape: 'pill',
    locale: 'pt-BR',
    width: 300
  });
}

export function mostrarOneTap() {
  window.google?.accounts?.id?.prompt();
}

// Depois de sair, o auto_select precisa ser desarmado — senão o One Tap
// reautentica a pessoa no segundo seguinte e "sair" não sai.
export function desarmarAutoLogin() {
  window.google?.accounts?.id?.disableAutoSelect();
}
