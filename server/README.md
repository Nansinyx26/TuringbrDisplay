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
