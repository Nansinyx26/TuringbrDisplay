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

## Banco de dados (.env)

O painel salva a configuração (tema, fundo, HUD, widgets) em **três camadas**:

| Camada | Onde | Papel |
|---|---|---|
| `localStorage` | navegador | fonte que a tela lê — funciona offline |
| `IndexedDB` | navegador | blobs dos vídeos enviados por você |
| **MongoDB Atlas** | via API em [`server/`](server/) | cópia na nuvem, sobrevive a limpar o navegador e acompanha você em outra máquina |

O front **nunca** fala com o Mongo direto. Ele chama a API, e só o servidor
enxerga a `MONGODB_URI`:

```
painel (VITE_API_URL)  →  API Express (server/.env → MONGODB_URI)  →  Atlas
```

```bash
cp .env.example .env         # painel  — só valores públicos
cp server/.env.example server/.env   # API — MONGODB_URI, JWT, Cloudinary

cd server && npm ci && npm run indexes && npm run dev   # API em :3000
npm run dev                                             # painel em :5173
```

| Variável (painel) | Para que serve |
|---|---|
| `VITE_API_URL` | URL base da API (`http://localhost:3000/api/v1`). **Vazio = modo offline**, sem nuvem. |
| `VITE_CLOUD_SYNC` | `false` desliga a sincronização mesmo com a API no ar. |
| `VITE_DEVICE_NAME` | rótulo desta máquina junto da config salva. |
| `VITE_SYNC_DEBOUNCE_MS` | espera antes de subir alterações (padrão 1500 ms). |

> **Tudo que começa com `VITE_` vai para dentro do bundle e é público.** Senha do
> Atlas, `JWT_ACCESS_SECRET` e `CLOUDINARY_URL` ficam **apenas** em `server/.env`.
> Se `VITE_API_URL` apontar para `localhost` e a página estiver publicada, o
> [ApiClient](src/services/ApiClient.js) desliga a nuvem sozinho em vez de tentar
> falar com o `localhost` de quem visita.

Como funciona na prática ([CloudSync.js](src/services/CloudSync.js)):

- **Offline-first** — grava local primeiro; a nuvem é cópia. API fora do ar não
  trava nem perde nada, e o badge da barra mostra `Offline`.
- **Lê antes de escrever** — no boot puxa a config da nuvem; as gravações ficam
  represadas até essa leitura terminar, senão o estado inicial local
  sobrescreveria a config boa que está no banco.
- **Escrita agrupada** — trocar de tema dispara vários `setState`; sobe uma vez
  só, depois do debounce.
- **Identidade** — um UUID por navegador (`turzx_device_id` no localStorage).
  Enquanto o login não existe (Fase 2 da API), é ele que separa a config deste
  PC da de outro.

Rotas usadas: `GET|PUT|DELETE /api/v1/config/:dispositivoId` — ver
[server/src/routes/config.routes.js](server/src/routes/config.routes.js).

## Pacote de mídia nativo

O pacote nativo tem **50 cenas**, cada uma em **três formatos**, todas geradas
localmente em **480×320 com loop perfeito** — o app não depende de nenhuma CDN.

| Formato | Pasta | Peso | Quando usar |
|---|---|---|---|
| GIF animado | `public/gifs/` | ~38 MB | compatibilidade máxima (telinha e navegador) |
| Vídeo MP4 | `public/videos/` | ~8 MB | fundo animado leve no navegador |
| Imagem JPG | `public/images/` | ~1,3 MB | custo zero de CPU; também é a miniatura da galeria |

> Isso foi uma correção, não uma escolha estética: as fontes usadas antes estão
> mortas. O Mixkit devolve **403** em hotlink (todos os MP4 do banco antigo), a
> chave pública de demonstração do Giphy foi **banida** (`403 BANNED`, então a
> busca online retornava vazio sempre) e 3 dos 6 GIFs fixos davam **404**.

Para regenerar ou editar as cenas:

```bash
npm run media                  # 50 cenas × GIF + MP4 + JPG (~1,2 min)
npm run gifs                   # só os GIFs
npm run media:catalog          # reescreve src/services/mediaCatalog.js

python tools/generate_media_pack.py --scenes cyber-city,matrix-rain
python tools/generate_media_pack.py --gif-colors 48 --gif-step 3   # pacote leve
```

As cenas vivem em `tools/media_scenes.py` (`numpy` + `Pillow`): cada uma desenha
frame a frame usando apenas harmônicas inteiras do tempo, então o último frame
emenda no primeiro sem salto. O MP4 sai por `ffmpeg` direto do pipe (sem PNG
temporário); sem `ffmpeg` no PATH o script grava só GIF + JPG.

O índice consumido pelo painel (`src/services/mediaCatalog.js`) é **gerado** a
partir do catálogo Python — assim o app nunca aponta para um fundo inexistente.

Categorias: Cyberpunk (5), Tecnologia (12), Retro (5), Espaço (4), Abstrato (11),
Natureza (7), Relaxamento (6).

### Busca online (opcional)

A aba Galeria aceita uma **chave própria do Giphy** (grátis em
developers.giphy.com), guardada no `localStorage`. Sem chave, a busca online
fica desativada e o app avisa — em vez de fingir que carregou.

## Montador de HUD

Na aba **Modo Telinha 3.5"**:

- **4 modelos de HUD** base — Cyber, Neon Pulse, Clean Minimal, Retro Arcade —
  e **53 artes de HUD** prontas na aba Arts & HUDs (paleta + desenho + fundo
  pareado, aplicados de uma vez na telinha).
- **Biblioteca de 50 widgets** com busca e filtro por categoria (CPU, GPU,
  Memória, Armazenamento, Rede, Refrigeração, Energia, Sistema, Jogos,
  Decorativo). Ligar um bloco o coloca na telinha; arraste para posicionar.
- **34 sensores** disponíveis por widget (temperaturas, clocks, watts, tensões,
  disco, rede, ping, bomba/água, bateria, uptime, FPS, frametime…).
- **Prévia 1:1**: a tela do mockup tem exatamente 480×320 px, então o que
  aparece é o que a telinha mostra.
- **50 combos prontos** de HUD + fundo pareados.

Os números de temperatura/uso são **simulados no navegador** — nenhuma API web
lê sensores de hardware. O manifesto declara os campos, e o agente host
(`agent/`) é quem os preenche com os valores reais no dispositivo.

## Agente do PC (`agent/`)

É o processo que roda na sua máquina: lê os sensores de verdade, decodifica o
fundo, compõe o HUD do tema exportado pelo painel e empurra os pixels para a
telinha por serial — mandando **só as faixas que mudaram** entre um quadro e o
outro (RGB565 + RLE, protocolo próprio em `agent/src/protocol.js`).

```bash
cd agent && npm install

npm run sim                                       # sem hardware: dispositivo virtual
node src/index.js --list-ports                    # descobre a porta da telinha
npm start -- --theme tema.json --port COM5        # telinha de verdade
node src/index.js --simulate --theme tema.json --frames 40 --out telinha.png
```

| Flag | Para que serve |
|---|---|
| `--simulate` | roda contra o dispositivo virtual, sem telinha plugada |
| `--theme <arq>` | manifesto `.json` exportado pelo painel (Exportar pacote) |
| `--port` / `--baud` | porta serial e velocidade (padrão 115200) |
| `--fps` / `--brightness` | quadros por segundo e brilho |
| `--out <png>` | grava o que a telinha está mostrando (modo simulado) |
| `--frames <n>` | para depois de N quadros — é o que a CI usa |

**Nomes de sensor**: o painel fala `cpuUsage`, `netDl`, `diskUsage`; o leitor do
agente fala `cpuLoad`, `netDown`, `diskPercent`. `agent/src/sensorMap.js` traduz
os 34 campos e `agent/test/manifest.test.js` **quebra** se o painel ganhar um
sensor sem tradução — sem isso, o tema chega na telinha com "--" em quase todo
bloco.

Sensor que o agente não tem como ler (FPS de jogo, watts da fonte, ping) fica
`null` e aparece como `--`: melhor um traço honesto do que um número inventado.
No Windows, temperatura de CPU costuma exigir o LibreHardwareMonitor aberto.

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

`localStorage` para a configuração, `IndexedDB` para os blobs enviados pelo
usuário e **MongoDB Atlas** via API (veja [Banco de dados (.env)](#banco-de-dados-env)).
Ao carregar, a config salva é **reconciliada com os padrões atuais**: uma config
gravada por versão anterior (sem a chave `hud`, por exemplo) não derruba mais a
renderização.

## Estrutura

```
src/
  components/   Navbar, VideoBackground, VideoSelector, ThemeCard, UploadPanel,
                VideoControlsPanel, ThemeSelector, ThemePreview,
                TurzxDisplayMode (montador de HUD), TurzxAutoConnectBar
  services/     UserPreferences (banco de mídia/temas/HUD), ThemeStorage,
                TurzxLink (ponte USB), MediaFetchService (Giphy opcional), i18n
  themes/       CSS por tema + themeManager, videoManager
  services/     mediaCatalog (gerado), hudArts (53 artes de HUD)
public/gifs/    50 GIFs 480×320    public/videos/  50 MP4    public/images/  50 JPG
tools/          media_scenes.py (50 cenas), generate_media_pack.py,
                emit_media_catalog.py, generate_pwa_icons.py, smoke.mjs
```
