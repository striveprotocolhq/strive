# Security policy

Strive guards real money, so a way around it matters more than any other bug.

## Reporting a bypass or vulnerability

**Please do not open a public issue.** Report it privately through
[GitHub security advisories](https://github.com/striveprotocolhq/strive/security/advisories/new).

Include:

- what the agent read (the exact text, or how it was encoded),
- the transaction it was asked to send,
- the verdict you expected and the verdict Strive gave,
- for the live wallet: the time and, if one was sent, the transaction hash.

We aim to reply within 72 hours and to ship a fix, with a new benchmark case
for the bypass, before it is disclosed.

## Scope

- `shield/engine.js`: the scanner, provenance, simulation and policy rules
- `server/main.mjs`: the live mainnet wallet API at striveprotocol.run
- the audit log hash chain

Out of scope: attacks that need the owner token or the server's private keys,
rate-limit noise, and social engineering of the maintainers.

## The live wallet

The agent wallet on Robinhood Chain holds a small, capped balance on purpose.
If you find a way to move funds to an address that is not on the allowlist,
that is exactly the kind of report we want.
