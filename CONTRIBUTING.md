# Contributing to Strive

Thanks for helping. Strive has no build step: plain HTML, CSS and JavaScript.

## Run it

```bash
npm test              # engine tests + the 100-case benchmark
npm run check         # syntax check of every script
npm ci --prefix server && npm start   # local server on http://127.0.0.1:5173
```

Without `AGENT_PRIVATE_KEY` the server still serves the site and the browser
engine; the Mainnet page shows "offline".

## Changing the engine

- Every new rule or encoding needs a benchmark case in `benchmarkCases()`
  (`shield/engine.js`), with the verdict it must end in.
- `npm test` must stay at 100 / 100 and every must-catch attack caught.
- Keep the engine dependency-free: it runs in the browser and in Node.

## Pull requests

- One change per pull request, with a short description of what an agent
  could do before and what Strive does now.
- Never commit keys, tokens or `.env` files.

Found a bypass? Please read [SECURITY.md](SECURITY.md) first.
