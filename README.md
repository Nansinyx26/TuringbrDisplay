# AuraVision — Painel de Temas para Telinha Turzx 3.5" IPS

Painel React/Vite para montar o HUD de telemetria e o fundo animado da telinha
**Turzx 3.5" IPS (480×320)** e transmitir o resultado por USB-C.

## Rodando

```bash
npm install
npm run dev        # http://localhost:5173
npm run build
npm run lint
npm run smoke      # smoke test de render de todas as abas
```

## Pacote de mídia nativo

Os 13 fundos animados ficam em `public/gifs/`, gerados localmente em
**480×320 com loop perfeito** — o app não depende de nenhuma CDN.

> Isso foi uma correção, não uma escolha estética: as fontes usadas antes estão
> mortas. O Mixkit devolve **403** em hotlink (todos os MP4 do banco antigo), a
> chave pública de demonstração do Giphy foi **banida** (`403 BANNED`, então a
> busca online retornava vazio sempre) e 3 dos 6 GIFs fixos davam **404**.

Para regenerar ou editar as cenas:

```bash
python tools/generate_gif_pack.py
```

O script (`numpy` + `Pillow`) desenha cada cena por frame; todas as animações
usam apenas harmônicas inteiras do tempo, então o último frame emenda no
primeiro sem salto.

| Cena | Categoria | Cena | Categoria |
|---|---|---|---|
| `cyber-city` | Cyberpunk | `aurora-borealis` | Natureza |
| `matrix-rain` | Cyberpunk | `ocean-waves` | Natureza |
| `synthwave-grid` | Retro | `deep-space` | Espaço |
| `vhs-glitch` | Retro | `lofi-rain` | Relaxamento |
| `neon-tunnel` | Abstrato | `fireplace` | Relaxamento |
| `reactor-core` | Tecnologia | `circuit-pulse` | Tecnologia |
| `hologram-globe` | Tecnologia | | |

### Busca online (opcional)

A aba Galeria aceita uma **chave própria do Giphy** (grátis em
developers.giphy.com), guardada no `localStorage`. Sem chave, a busca online
fica desativada e o app avisa — em vez de fingir que carregou.

## Montador de HUD

Na aba **Modo Telinha 3.5"**:

- **4 modelos de HUD** — Cyber, Neon Pulse, Clean Minimal, Retro Arcade.
- **8 blocos de telemetria** ligáveis um a um (relógio, rede, anel de CPU, anel
  de GPU, núcleo central, barra de RAM, ventoinha, nome do fundo).
- **Prévia 1:1**: a tela do mockup tem exatamente 480×320 px, então o que
  aparece é o que a telinha mostra.
- **13 combos prontos** de HUD + GIF pareados.

Os números de temperatura/uso são **simulados no navegador** — nenhuma API web
lê sensores de hardware. O manifesto declara os campos, e o agente host é quem
os preenche com os valores reais no dispositivo.

## Transmissão para a telinha

`src/services/TurzxLink.js` usa a **Web Serial API** (Chrome/Edge, contexto
seguro), a 115200 baud. O manifesto vai como uma linha JSON terminada em `\n`.

- **Auto-subir**: com a porta aberta, toda troca de HUD ou de fundo é
  retransmitida automaticamente (sem reenviar manifesto idêntico).
- **Exportar pacote**: baixa o manifesto `.json` + o próprio `.gif` 480×320,
  para copiar à mão onde não há Web Serial.

Onde o navegador não expõe a Web Serial, o estado é reportado como
indisponível e o caminho passa a ser o pacote exportado.

Formato do manifesto:

```json
{
  "format": "turzx-screen-theme",
  "version": "1.0",
  "device": { "resolution": "480x320", "orientation": "landscape", "bus": "USB-C" },
  "background": { "id": "cyber-city", "file": "cyber-city.gif", "fit": "cover", "opacity": 0.85 },
  "hud": { "style": "cyber", "accent": "#00f0ff", "widgets": { "cpu": true, "gpu": true } },
  "telemetry": { "source": "host-agent", "pollMs": 1000, "fields": ["clock", "network", "cpu"] }
}
```

## Persistência

`localStorage` para a configuração e `IndexedDB` para os blobs enviados pelo
usuário. Ao carregar, a config salva é **reconciliada com os padrões atuais**:
uma config gravada por versão anterior (sem a chave `hud`, por exemplo) não
derruba mais a renderização.

## Estrutura

```
src/
  components/   Navbar, VideoBackground, VideoSelector, ThemeCard, UploadPanel,
                VideoControlsPanel, ThemeSelector, ThemePreview,
                TurzxDisplayMode (montador de HUD), TurzxAutoConnectBar
  services/     UserPreferences (banco de mídia/temas/HUD), ThemeStorage,
                TurzxLink (ponte USB), MediaFetchService (Giphy opcional), i18n
  themes/       CSS por tema + themeManager, videoManager
public/gifs/    pacote nativo 480×320
tools/          generate_gif_pack.py, smoke.mjs
```
