# Lumora — landing page

A single self-contained page: `site/index.html` holds the markup, one `<style>`
block and one `<script type="module">`. There is no build step, no bundler and
no `package.json` — the only dependency is the Lenis smooth-scroll module,
loaded at runtime through an importmap from unpkg.

`site/` is kept deliberately small because everything in it is published:

| File                | Published? | Purpose                                     |
| ------------------- | ---------- | ------------------------------------------- |
| `site/index.html`   | yes        | the whole site                              |
| `site/_headers`     | no         | edge cache + security headers (CF metadata) |

Keep it that way — any file added to `site/` becomes publicly reachable.

## Deploy to Cloudflare

Everything below publishes **only this directory**. `wrangler.jsonc` lives in
the repository root and points at `./site`.

### Option A — Workers static assets (what `wrangler.jsonc` configures)

```bash
npx wrangler login          # or: export CLOUDFLARE_API_TOKEN=...
npx wrangler deploy         # run from the repository root
```

Serves at `https://lumora-studio.<your-subdomain>.workers.dev`. Rename the
project by changing `name` in `wrangler.jsonc`.

### Option B — Cloudflare Pages, connected to Git

In the dashboard: **Workers & Pages → Create → Pages → Connect to Git**, pick
this repository, then set

| Setting                | Value    |
| ---------------------- | -------- |
| Framework preset       | None     |
| Build command          | *(empty)* |
| Build output directory | `site`   |

Every push to the production branch redeploys; other branches get preview URLs.
Nothing in this repository needs to change for this option.

### Option C — Pages direct upload, no Git connection

```bash
npx wrangler pages deploy site --project-name lumora-studio
```

### CI

`.github/workflows/deploy-lumora-site.yml` runs Option A on every push to
`master` that touches `site/` or `wrangler.jsonc`. It needs two repository
secrets:

- `CLOUDFLARE_API_TOKEN` — created from the **Edit Cloudflare Workers** template
- `CLOUDFLARE_ACCOUNT_ID` — shown in the Cloudflare dashboard sidebar

## Custom domain

Workers: **Settings → Domains & Routes → Add custom domain**.
Pages: **Custom domains → Set up a custom domain**.
Either way the zone must already be on the Cloudflare account; the certificate
is issued automatically.

## Local preview

```bash
npx wrangler dev            # edge runtime, applies _headers
python3 -m http.server -d site 8000   # plain static server
```

Open the file directly over `file://` and the Lenis import is blocked by CORS —
serve it over HTTP.
