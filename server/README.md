# AuraVision API

Backend da comunidade de temas da Telinha **Turzx 3.5" IPS (480×320)**.
Node 20 LTS · ESM · Express 4 · MongoDB Atlas (M0) + Mongoose 8.

## Rodando local

```bash
cd server
cp .env.example .env     # e preencha (veja abaixo)
npm ci
npm run dev              # http://localhost:3000/api/v1/health
```

| Script | O que faz |
|---|---|
| `npm run dev` | sobe com `--watch` |
| `npm start` | entrypoint de produção (Render) |
| `npm test` | vitest + mongodb-memory-server (**nunca** toca o Atlas) |
| `npm run lint` | oxlint |

## Variáveis obrigatórias

O processo **não sobe** se faltar `MONGODB_URI`, `JWT_ACCESS_SECRET` (≥32 chars) ou
`IP_SALT` (≥16 chars) — [src/config/env.js](src/config/env.js) valida tudo com zod e
derruba o boot com a lista do que está errado. Configuração incoerente (ex.:
`STORAGE_DRIVER=cloudinary` sem `CLOUDINARY_URL`) vira aviso no log, não erro.

Gerar segredos:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

### MongoDB Atlas

A URI **precisa** terminar com o nome do banco antes do `?`:

```
mongodb+srv://usuario:SENHA@cluster.xxxxx.mongodb.net/auravision?retryWrites=true&w=majority
                                                     ^^^^^^^^^^^
```

Sem isso o Mongoose grava no banco `test`. Se a senha tiver `@ # / : ? &`, passe por
`encodeURIComponent` antes de colar. Falha com `MongoServerSelectionError` em produção
é quase sempre Network Access (`0.0.0.0/0`) ou cluster pausado por inatividade.

## Estado atual

Pronto: `server/` inicializado, env validado, conexão Mongo em cache global, `app.js`
exportado sem `listen`, `/health` e `/ping`, CORS por whitelist, logger `pino`,
error handler com envelope pt-BR, CI em `.github/workflows/server-ci.yml`.

**Config do painel persistida no Atlas** — o painel deixou de usar o "sync
simulado" e agora grava de verdade:

| Rota | O que faz |
|---|---|
| `GET /api/v1/config/:dispositivoId` | devolve a config salva (404 `CONFIG_NAO_ENCONTRADA` se não houver) |
| `PUT /api/v1/config/:dispositivoId` | cria (**201**) ou atualiza (**200**) — upsert, incrementa `revisao` |
| `DELETE /api/v1/config/:dispositivoId` | apaga a cópia da nuvem |

Model: [src/models/PainelConfig.js](src/models/PainelConfig.js). O `config` é
`Mixed` de propósito — o formato do painel muda a cada versão e quem reconcilia
é o próprio front (`ThemeStorage.mergeWithDefaults`); um schema rígido aqui só
geraria 422 em cima de dado que o cliente sabe tratar. TTL de 1 ano sem
gravação limpa configs abandonadas do M0.

`dispositivoId` é um UUID gerado no navegador. **Não é autenticação**: quem
souber o id lê e escreve. Quando o `/auth` entrar (Fase 2), o model ganha
`usuarioId` e a rota passa a exigir token.

### Fase 1 — models, índices e seed

13 models em [src/models/](src/models/), registrados no barrel `index.js` — model
fora dessa lista **não ganha índice em produção**.

| Script | O que faz |
|---|---|
| `npm run catalogo` | regenera `src/constants/` a partir do catálogo do front |
| `npm run indexes` | `syncIndexes()` em todos os models (o boot usa `autoIndex: false`) |
| `npm run seed` | limpa e recria: usuário `@auravision` + 50 temas oficiais |
| `npm run backup` | `mongodump` local; a Action semanal faz o mesmo e guarda zip com senha |

`node scripts/seed.js --force --extra=450` acrescenta temas sintéticos para medir
o feed na Fase 4. O seed **recusa rodar** com `NODE_ENV=production`.

**O catálogo é gerado, não copiado.** `src/constants/nativeScenes.js` e
`hudWidgets.js` saem de `src/services/` do front, porque em produção o root do
deploy é `server/` e `../../src` não existe lá. `tests/catalogo.test.js` quebra se
o painel mudar e ninguém rodar `npm run catalogo`.

**O `manifest` guarda os 50 widgets, não 9.** O painel evoluiu para uma
biblioteca de 50 blocos arrastáveis; `layout` é mapa de todos eles e `posicoes`
guarda x/y em pixels reais da tela 480×320. Sem isso o tema baixado não fica
idêntico ao do autor. Os 9 booleanos do rascunho da spec são exatamente os
widgets que já vêm ligados.

**Restaurar backup:**

```bash
mongorestore --uri="$MONGODB_URI" --drop --gzip --nsInclude='auravision.*' <pasta>
```

### Fase 2 — autenticação

Com Gmail **e/ou** sem Gmail, sempre na mesma conta. 13 rotas em
[src/routes/auth.routes.js](src/routes/auth.routes.js) + 8 em
[users.routes.js](src/routes/users.routes.js).

- **Senha**: `argon2id` (compilou nativo; ~110 ms por hash).
- **Access token**: JWT HS256 de 15 min. O middleware recarrega o usuário do
  banco a cada requisição — conta banida perde acesso antes do token expirar.
- **Refresh**: 64 bytes aleatórios, 30 dias, **rotativo**, só o sha256 no banco.
  Reapresentar um token já revogado derruba a **família inteira**.
- **Cookie**: `httpOnly`, `Path=/api/v1/auth`. `SameSite=None; Secure` só em
  produção — em `http://localhost` o navegador descartaria o cookie, então
  local usa `Lax`. Com `AUTH_REFRESH_TRANSPORT=body` o refresh volta no JSON.
- **Bloqueio progressivo**: 5 falhas em 15 min → 1 min, 5 min, 15 min.
- **Vínculo Google**: e-mail novo cria conta verificada; e-mail existente só é
  vinculado se o Google disser `email_verified: true` — senão qualquer um
  criaria uma conta Google com e-mail alheio e assumiria a conta local.
- **Desvincular Google** exige senha definida, senão a conta ficaria sem acesso.
- **LGPD**: `GET /users/me/export` (sem nada de autenticação, nem em hash) e
  `DELETE /users/me` com reautenticação obrigatória, anonimização do documento
  e escolha entre remover os temas ou mantê-los anônimos.

**Sem SMTP configurado nada quebra**: o [mailService](src/services/mailService.js)
registra o conteúdo do e-mail no log do `pino`, e o link de verificação sai de lá
em desenvolvimento.

`PUT /users/me/preferencias` é o destino real do `syncToDatabase()` que o painel
simulava.

### Fase 3 — storage, mídia e publicação

O arquivo **nunca** passa pela API:

```
POST /uploads/assinar  →  credencial assinada (public_id definido pelo servidor)
browser  ──arquivo──▶  Cloudinary / R2         (com barra de progresso)
POST /themes           →  só JSON + a chave devolvida pelo storage
API  ──consulta──▶  provedor                   (confere mime, bytes, dimensões)
```

É o que faz o mesmo código rodar no Render e no Vercel, onde a infraestrutura
corta o corpo da requisição em 4,5 MB e nenhuma configuração muda isso.

- **Adapter** em [services/storage/](src/services/storage/): `cloudinary` (padrão),
  `s3` (R2/Backblaze, SigV4 escrito à mão para não carregar 15 MB de SDK) e
  `local` (só dev). Trocar de provedor é trocar `STORAGE_DRIVER`.
- **Thumbs** são URL de transformação montada na leitura (`c_fill,w_480,h_320,f_webp,q_82`
  e a de 240×160). Sem `sharp` em lugar nenhum. O `Asset` guarda a **chave**,
  nunca a URL pronta — o SDK anexa um token de analytics que muda de versão para
  versão e poluiria o banco.
- **Resolução divergente não rejeita**: marca `avisos: ['resolucao_divergente']`
  e a entrega sai normalizada em 480×320 pelo CDN.
- **Dedupe** pelo etag do provedor; `usadoPor` é refcount e o binário só sai do
  storage quando chega a zero.
- **Fallback multipart** (`UPLOAD_DIRECT=false`) valida por **magic bytes** com
  `file-type` — um `.exe` renomeado para `.gif` é recusado pelo conteúdo.
- **Download** `.avtheme` (ZIP com `manifest.json`, `LEIA-ME.txt`, mídia e capa)
  ou `?formato=json` para o import do painel. Fundo nativo não empacota mídia:
  o painel já tem a cena em `/public`.

### Fase 4 — feed, busca e tarefas agendadas

`GET /feed?ordenar=recentes|populares|hot|downloads&categoria=&tags=a,b&hudStyle=&autor=&busca=&oficial=&cursor=&limite=`

Medido contra o Atlas com **500 temas**:

| Ordenação | Plano | Examinados | Mediana |
|---|---|---|---|
| recentes | `LIMIT→FETCH→IXSCAN` | 20 para 20 | 22 ms |
| hot | `LIMIT→FETCH→IXSCAN` | 20 para 20 | 19 ms |
| downloads | `LIMIT→FETCH→IXSCAN` | 20 para 20 | 23 ms |
| populares | `LIMIT→FETCH→IXSCAN` | 20 para 20 | 20 ms |

Nenhum `SORT` em memória, nenhum `COLLSCAN`, e cada uma cai no índice composto
esperado. Varrer os 500 por cursor leva 322 ms em 10 páginas.

- **Cursor** é base64 de `(valor da ordenação, _id)`. O `_id` é o desempate que
  dá ordem total — sem ele, dois temas com o mesmo `hotScore` apareceriam duas
  vezes ou sumiriam entre páginas.
- **Ordem do pipeline**: `$match → $sort → $limit` e só então `$lookup`. O
  `$lookup` de autor e capa junta no máximo 21 documentos, nunca a coleção.
- **`minhaReacao`/`favoritado`** saem de **duas queries fixas** (`reactions` e
  `bookmarks` com `$in` dos ids da página), nunca de `$lookup` nem de N+1.
- **Busca** ordena por relevância do índice de texto; o cursor passa a ser
  `(score, _id)`.
- **ETag + `Cache-Control: public, max-age=30`** só no feed anônimo. A resposta
  de quem está logado sai `private, no-store` — e o ETag automático do Express
  foi desligado (`app.set('etag', false)`), senão ele marcaria também a
  resposta personalizada.

**Jobs** (`POST` ou `GET`, protegidos por `CRON_SECRET` comparado com
`timingSafeEqual`; aceita `X-Cron-Secret` ou `Authorization: Bearer`):

| Rota | O que faz |
|---|---|
| `/jobs/flush` | grava o buffer de visualizações |
| `/jobs/recalc-hot` | recalcula o `hotScore` em lotes de 200 |
| `/jobs/reconcile` | reconta comentários e reações e corrige divergência |

> **O seed e o reconcile brigam de propósito.** `scripts/seed.js` põe números
> fictícios em `metrics.reacoes` e `metrics.comentarios` para dar variedade às
> ordenações, mas não cria `Comment` nem `Reaction` por trás. Rodar
> `/jobs/reconcile` no banco semeado zera os dois — é o job funcionando.

### Fase 5 — comentários, reações, favoritos, downloads e notificações

| Rota | Regra |
|---|---|
| `GET/POST /themes/:id/comentarios` | 2 níveis; responder a uma resposta ancora na raiz |
| `PATCH/DELETE /comentarios/:id` | edição livre por 15 min, depois marca "editado"; soft delete |
| `POST /themes/:id/reacoes` | toggle — o mesmo tipo de novo remove |
| `DELETE /themes/:id/reacoes/:tipo` | remoção explícita, idempotente |
| `POST/DELETE /themes/:id/favoritar` | upsert, favoritar duas vezes não duplica |
| `GET /themes/:id/download` | conta 1 por (tema, usuário\|ip) a cada 24 h |
| `GET /notificacoes` + `PATCH .../lida` + `PATCH /notificacoes/lidas` | mensagem já montada em pt-BR |

- **Contadores sempre por `$inc` atômico**, nunca ler-somar-gravar: duas reações
  simultâneas na versão ingênua perderiam uma contagem. O `hotScore` acompanha
  cada interação e o job diário só reconcilia.
- **Soft delete de comentário** troca o corpo por "Comentário removido." e
  esconde o autor, mas mantém o nó — a resposta de outra pessoa continua fazendo
  sentido no lugar dela.
- **Notificações**: nunca para quem fez a ação; reações agrupam em
  "Fulano e mais N reagiram" enquanto não lidas; menção `@handle` limitada a 5
  por comentário e sem duplicar quem já foi avisado.
- **Anti-spam**: conta com menos de 24 h ou sem e-mail confirmado fica em 10
  comentários e 3 temas por dia.
- **Download em transação**: criar o registro e incrementar o contador caem
  juntos ou não caem. Verificado contra o Atlas — 4 chamadas seguidas contam 1.

**Os testes agora sobem `MongoMemoryReplSet`, não `MongoMemoryServer`.** Transação
multi-documento só existe em replica set; num standalone o caminho do download
cairia sempre no fallback e o teste não provaria nada. A suíte ficou mais lenta
(~26 s), e é o preço de testar o que roda em produção.

### Fase 6 — moderação, denúncias, admin e audit log

`POST /reports` é de qualquer pessoa logada. O resto exige `moderator` ou `admin`:

| Rota | O que faz |
|---|---|
| `GET /admin/temas?status=` | fila de moderação, com o autor já hidratado |
| `PATCH /admin/temas/:id/moderar` | `aprovar` \| `rejeitar` \| `remover` \| `restaurar` |
| `GET /admin/reports?status=` | fila de denúncias, com o alvo hidratado |
| `PATCH /admin/reports/:id` | resolver ou descartar |
| `DELETE /admin/comentarios/:id` | remove comentário denunciado |
| `PATCH /admin/usuarios/:id/status` | `ativo` \| `suspenso` \| `banido` |
| `GET /admin/metricas` | temas, contas, denúncias, engajamento, storage |
| `GET /admin/auditoria` | quem fez o quê, filtrável por recurso e ator |

- **Denúncia é única por (pessoa, alvo)** — índice único impede brigada inflando
  a fila. Não dá para denunciar o próprio conteúdo nem alvo inexistente.
- **Resolver o conteúdo resolve a fila**: remover ou rejeitar um tema fecha
  automaticamente as denúncias abertas que apontavam para ele.
- **Suspender ou banir revoga as sessões na hora** — sem isso a pessoa
  continuaria agindo até o access token de 15 min expirar.
- **Moderador não mexe em admin**; ninguém modera a própria conta.
- **`GET /admin/auditoria`** existe porque o audit log grava desde a Fase 2, mas
  sem leitura ele é write-only e não responde "por que meu tema sumiu?".

### Armadilha: `min: 0` no schema não vale para `$inc`

O `stats.temasPublicados` chegou a **-1** num teste. A causa: `min: 0` é
validador de *documento* e o `$inc` vai direto ao banco, sem passar por ele.
Basta um decremento sem incremento correspondente — tema criado por script,
migração, reprocessamento — para o contador ficar negativo **para sempre**, e no
caso das métricas isso desordena o feed.

Todo decremento agora passa por [`utils/contadores.js`](src/utils/contadores.js)
e por `ajustarMetrica`, que aplicam a mesma guarda:

```js
// só decrementa se houver o que decrementar
const filtro = delta < 0
  ? { _id, [campo]: mongoose.trusted({ $gte: Math.abs(delta) }) }
  : { _id };
```

### Armadilha: contador reconciliado vira N+1 sem querer

A primeira versão do `reconcile` fazia dois `countDocuments` por tema. Com 500
temas isso é **1000 queries e 10,3 s** — estouraria o teto de 100 ops/s do M0 e
o limite de tempo da função no Vercel, onde nenhuma rota pode passar de 2 s.

Agora são **duas agregações agrupadas por `themeId`** e a comparação acontece na
aplicação: **323 ms**, 32× mais rápido. Vale a regra geral do projeto — se um
job percorre documentos, as contagens vêm agrupadas antes do laço, nunca dentro.

### Armadilha: o Cloudinary recusa parâmetro que ele não conhece

A spec pedia o tamanho máximo **embutido na assinatura**, para o provedor
recusar o arquivo grande antes de gastar execução de função. Isso não existe no
Upload API do Cloudinary: assinar um `max_bytes` faz a assinatura divergir e
todo upload volta `401 Invalid Signature` — o erro chega a mostrar a
string-a-assinar que ele esperava, sem o parâmetro.

O que assinamos é `public_id`, `timestamp` e `allowed_formats` (esse é válido, e
já barra formato errado no provedor). O teto de bytes é conferido na
**confirmação**, que apaga o objeto se vier acima do limite, e `bytesMaximos`
volta na resposta para o front barrar antes de gastar a banda de quem publica.
Para recusa de tamanho do lado do provedor seria preciso um *upload preset* com
limite configurado no painel do Cloudinary.

### Armadilha: `sanitizeFilter` quebra operador que o SERVIDOR monta

`config/db.js` liga `mongoose.set('sanitizeFilter', true)` (exigência de
segurança da seção 9). O efeito colateral não é óbvio: ele age sobre **todo**
filtro, inclusive os que nós construímos, e não só sobre entrada do usuário.

| Sintoma | Onde aparece |
|---|---|
| `$text is not allowed with sanitizeFilter` | busca do feed |
| `CastError` estranho em `$gt` / `$in` / `$ne` | validade de token, `$in` de ids |

O que acontece: qualquer valor com chave `$` vira `{ $eq: { $gt: … } }`, e aí o
cast falha. Passar `{ sanitizeFilter: false }` nas opções do `find` **não**
resolve.

As duas saídas corretas, ambas em uso:

```js
// 1) operador montado pelo servidor → marque como confiável
User.findOne({ 'reset.expiraEm': mongoose.trusted({ $gt: new Date() }) });

// 2) $text → aggregate, que não passa pelo sanitizador
Theme.aggregate([{ $match: { $text: { $search: termo } } }, …]);
```

Nenhuma das duas afrouxa a segurança: o valor marcado como `trusted` nunca vem
do cliente, e o termo de busca é validado por zod antes do `$search`.

Próximas fases: auth (2), publicação (3), feed (4), social (5),
moderação (6), front (7), deploy (8), Vercel (9).

## Contratos que valem para o projeto inteiro

**Resposta**

```json
{ "ok": true,  "dados": {}, "meta": { "proximoCursor": null } }
{ "ok": false, "erro": { "codigo": "TEMA_NAO_ENCONTRADO", "mensagem": "Tema não encontrado.", "detalhes": [] } }
```

**Portabilidade Render → Vercel** (regras da seção 12.3 da spec, já valendo):
`app.js` nunca chama `listen`; zero acesso a disco fora do adapter de storage;
zero `setInterval` (todo job é rota + cron protegida por `CRON_SECRET`); zero estado
em memória entre requisições; conexão do Mongo em cache global; nada acima de 4 MB
entrando ou saindo da API.
