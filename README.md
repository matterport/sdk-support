
# Bundle SDK — Private Model Embed (PME)

## Getting Started
### Step 1 - Download & import Bundle SDK
1) Download Bundle SDK, https://static.matterport.com/showcase-sdk/bundle/showcase-bundle_25.7.1_webgl-818-g55ca17aa5f.zip.zip
    - Get the latest version, https://matterport.github.io/showcase-sdk/sdkbundle_home.html#latest-version
2) Rename `showcase-bundle` to `bundle`

### Step 2 - Add credentials
1) create a `.env` file
2) Copy the template from `.env.example`
3) You may delete the example template `.env.example`

### Step 3 - Add your model id
1) add your private model id on line 16

### Step 4 - install & start
1) npm install
2) npm start

`npm start` runs both processes (via `concurrently`):
- **client** — `webpack-dev-server` on `http://localhost:3000`
- **server** — the PME token backend (`tsx watch server/index.ts`) on `http://localhost:3001`

The dev server proxies `/api/*` to the backend.

## Security model
The OAuth client credentials (`PME_CLIENT_ID` / `PME_CLIENT_SECRET`)
**never reach the browser**. All credential use happens server-side:

- `server/pme.ts` runs the OAuth `client_credentials` grant and mints the PME
  link using the secret.
- `server/index.ts` exposes `GET /api/pme-token?model=<sid>` and returns only
  the short-lived `{ access_token, expires_in }`.
- `src/pme.ts` (client) just calls that endpoint — no secret is bundled.

`SDK_KEY` is a publishable application key and is the only credential that is
intentionally present in the client bundle.

The example targets the standard Matterport cloud (`api.matterport.com` /
`my.matterport.com`). If you run against Gov Cloud, uncomment the `gc1-*` host
lines in `server/pme.ts` and `src/index.ts`.

### Endpoint authorization
Because `/api/pme-token` mints tokens for **private** models, it is guarded by
two independent layers in `server/auth.ts`:

| Layer | Env var | Behavior |
| --- | --- | --- |
| Caller auth | `PME_API_TOKEN` | If set, callers must send `Authorization: Bearer <token>` or get `401`. If unset, the endpoint runs **open** and logs a startup warning (local dev only). |
| Model allowlist | `PME_ALLOWED_MODELS` | Comma-separated SIDs the server may mint for. A request for any other SID gets `403`. If unset, all SIDs are allowed. |

Responses: `400` (missing `model`), `401` (failed caller auth), `403` (model
not allowed), `500` (upstream Matterport error).

> **A browser cannot safely hold `PME_API_TOKEN`** — putting it in client code
> re-exposes a secret. The bearer check is meant for **server-to-server** use.
> For a browser app, front `/api/pme-token` with your own authenticated session
> (cookie/JWT) and replace `authorize()` in `server/auth.ts` with that check.
> Also tighten CORS for production; the dev-server proxy is local-only.
