
# Bundle SDK for Gov Cloud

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
The OAuth client credentials (`GOV_PME_CLIENT_ID` / `GOV_PME_CLIENT_SECRET`)
**never reach the browser**. All credential use happens server-side:

- `server/pme.ts` runs the OAuth `client_credentials` grant and mints the PME
  link using the secret.
- `server/index.ts` exposes `GET /api/pme-token?model=<sid>` and returns only
  the short-lived `{ access_token, expires_in }`.
- `src/pme.ts` (client) just calls that endpoint — no secret is bundled.

`GOV_KEY` is a publishable application key and is the only credential that is
intentionally present in the client bundle.

> Production: serve the backend behind your own auth/session and tighten CORS;
> the dev-server proxy is for local development only.
