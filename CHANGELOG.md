# Changelog

## 0.1.0 · 2026-12-21

First public release.

- **Engine** (`shield/engine.js`): 15 rules in four checks: scanner (16
  encodings, up to four layers), provenance, simulation (twice, on a wallet
  copy) and policy. SHA-256 hash-chained audit log.
- **Benchmark:** 100 cases, 78 must-catch attacks, all ending as expected.
- **App** at [striveprotocol.run/app](https://striveprotocol.run/app):
  dashboard, policies, attack lab, benchmark, audit log, how it works.
- **Live wallet** on Robinhood Chain mainnet: every send goes through the
  engine and two `eth_call` simulations before it is signed. Allowlist,
  per-send and daily caps, rate limits, a gas reserve, an injection hold
  that survives restarts.
- **Connect wallet** (EIP-6963): send from your own wallet through Strive.
  It scans, traces and simulates the send on mainnet before you sign.
- Tests and CI on Node 22 and 24.
