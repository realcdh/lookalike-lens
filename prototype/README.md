# Prototype setup

The app is static files in [`../docs`](../docs): no build step, no backend, no keys.

| Tool | Version | Needed for |
|---|---|---|
| Any modern browser | Chrome, Firefox, Safari, Edge | the app |
| Python 3 | 3.9+ | a local static server (or use any other) |
| Node.js | 18+ | tests and the census/evaluation scripts only |

```bash
git clone https://github.com/realcdh/lookalike-lens
cd lookalike-lens/docs
python3 -m http.server 8000      # open http://localhost:8000
```

Live copy: https://realcdh.github.io/lookalike-lens/

Tests (no network): `node --test tests/*.test.mjs` from the repository root.

Reproducing the census and the held-out evaluation: see "Run it" in the [main README](../README.md).
The app needs outbound HTTPS to `cloudflare-dns.com`, `dns.google`, `data.iana.org` and registry RDAP servers.
