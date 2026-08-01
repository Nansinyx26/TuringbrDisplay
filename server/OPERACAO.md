# Operação — AuraVision API

Como colocar no ar, o que monitorar e o que fazer quando quebra.

---

## 1. Deploy no Render (host atual)

O [render.yaml](../render.yaml) na raiz é um blueprint: em **New → Blueprint**,
aponte para o repositório e o serviço nasce configurado. Só os segredos ficam
de fora (`sync: false`) — valor de segredo não se versiona.

**Segredos para colar em Environment:**

| Variável | De onde vem |
|---|---|
| `MONGODB_URI` | Atlas → Connect → Drivers. **Termine com `/auravision`** |
| `JWT_ACCESS_SECRET` | `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` |
| `IP_SALT` | mesmo comando, 32 bytes |
| `CRON_SECRET` | mesmo comando, 32 bytes |
| `GOOGLE_CLIENT_ID` | console do Google, com a origem do painel autorizada |
| `CLOUDINARY_URL` | Cloudinary → Settings → API Keys (**revele o segredo**) |
| `SMTP_*`, `MAIL_FROM` | Brevo, Resend ou similar |
| `API_URL` | a URL pública do próprio serviço |

**Depois do primeiro deploy**, no Shell do serviço:

```bash
npm run indexes        # cria os índices (o boot usa autoIndex: false)
```

**Conferir que ficou de pé** — de fora, contra a URL real:

```bash
npm run checar-producao https://auravision-api.onrender.com
```

Verifica ping, health com banco, CORS liberando o painel e bloqueando
desconhecido, feed com ETag, rotas protegidas devolvendo 401/403 e ausência de
stack em erro.

---

## 2. Cron de ping (obrigatório no plano free)

O Render free **dorme após 15 min** sem tráfego, e a primeira visita depois
disso leva ~50 s. O painel já mostra "acordando o servidor…" após 3 s, mas o
cron evita o problema:

- **cron-job.org** ou **UptimeRobot**, gratuito
- URL: `https://SUA-API/api/v1/ping`
- Intervalo: **10 minutos**

O mesmo ping mantém o cluster do Atlas ativo — o **M0 pausa depois de 30 dias
sem nenhuma conexão**.

Os três jobs precisam de cron separado (o de ping não serve, eles exigem o
segredo):

| Job | Quando | Header |
|---|---|---|
| `POST /api/v1/jobs/flush` | a cada 10 min | `X-Cron-Secret: <CRON_SECRET>` |
| `POST /api/v1/jobs/recalc-hot` | 04:00 diário | idem |
| `POST /api/v1/jobs/reconcile` | 04:30 diário | idem |

No Vercel isso já está no `vercel.json` e o cron nativo cuida.

---

## 3. Front no GitHub Pages

`.env` do painel antes do `npm run deploy`:

```
VITE_API_URL=https://auravision-api.onrender.com/api/v1
VITE_GOOGLE_CLIENT_ID=<mesmo client id da API>
```

> **Cuidado com o `.env` local.** Se `VITE_API_URL` estiver em `localhost`
> na hora do deploy, o valor vai embutido no bundle e localhost passa a ser o
> PC de quem visita. O [ApiClient](src/services/ApiClient.js) detecta essa
> combinação e cai para o modo offline em vez de tentar — mas o certo é
> conferir antes de publicar.

O roteamento é por hash (`#/feed`, `#/tema/slug`) porque o GitHub Pages não faz
fallback de SPA. Nada de `404.html` a manter.

---

## 4. Migração para o Vercel

O código já está pronto — a Fase 9 é configuração, não reescrita.
`npm run portabilidade` verifica os 16 itens do checklist 12.3 e roda no CI.

1. Import do repositório, **Root Directory = `server`**
2. Env vars: as mesmas do Render, com duas mudanças:
   - `SERVERLESS=true` (reduz o pool do Mongo de 10 para 3 conexões — várias
     instâncias × pool grande estouraria o limite do M0)
   - `RATE_LIMIT_STORE=mongo` (**obrigatório**: em memória, cada instância teria
     seu próprio contador e o limite de 10/15 min viraria 10 × instâncias)
3. Os crons já estão no `vercel.json`; configure `CRON_SECRET` — o cron do
   Vercel manda `Authorization: Bearer`, que o middleware aceita.
4. `npm run checar-producao https://sua-api.vercel.app`

**Se o painel também for para o Vercel**, painel e API ficam na mesma origem:
acaba o CORS e o refresh vira cookie de primeira parte (mais seguro e mais
simples). Aí `AUTH_REFRESH_TRANSPORT` pode ficar fixo em `cookie`.

---

## 5. Backup e restauração

O M0 **não tem backup automático**. A Action semanal
([backup.yml](../.github/workflows/backup.yml)) roda `mongodump` e guarda um zip
protegido por senha como artifact — precisa dos secrets `MONGODB_URI`,
`JWT_ACCESS_SECRET`, `IP_SALT` e `BACKUP_ZIP_PASSWORD`.

Manual:

```bash
npm run backup                                        # dump em ./backups/<data>
mongorestore --uri="$MONGODB_URI" --drop --gzip <pasta>
```

---

## 6. Quando quebra

| Sintoma | Causa provável |
|---|---|
| `MongoServerSelectionError` | Network Access sem `0.0.0.0/0`, ou cluster pausado por inatividade |
| `bad auth` | senha da URI errada, ou faltou `encodeURIComponent` em senha com `@ # / :` |
| Dados sumiram | URI sem `/auravision` — o Mongoose gravou no banco `test` |
| `401 Invalid Signature` no upload | `CLOUDINARY_URL` com o segredo mascarado (`*`) copiado do painel |
| Login do Google não aparece | `VITE_GOOGLE_CLIENT_ID` vazio, ou origem não autorizada no console |
| Primeira visita leva 50 s | cold start do Render free — configure o cron de ping |
| Feed lento com a base grande | rode `npm run indexes`; confirme `IXSCAN` no `explain` |
| Contador estranho no feed | `POST /jobs/reconcile` reconta e corrige |
| E-mail não chega | `SMTP_HOST` vazio: o link sai no log do `pino`, procure por `verificar-email` |

**Boot com aviso é normal**: o `env.js` reclama de configuração incompleta
(SMTP ausente, segredo mascarado, URI sem banco) sem derrubar o processo. Só
falta de variável **obrigatória** mata o boot, e aí a mensagem diz qual.
