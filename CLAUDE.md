# BrasilTrip

## Context

Calculator for a family trip to Brazil. The user enters an amount in BRL and sees its cost in ARS with each payment method, sorted from cheapest to most expensive.

Backlog: [docs/backlog.md](docs/backlog.md)

## Expensive decisions

- Works offline using the last fetched rates.
- A saved rate is shown at any age, marked "Sin actualizar"; a rate the source delivers already expired is never shown or saved.
- Rates are stored on each device: no accounts, no shared data.

## Stack

Defined in [story #1](docs/stories/01-stack.md). No framework, no build step, no dependencies.

- UI: plain HTML, CSS and JavaScript, installable as a PWA (manifest and service worker).
- Storage: `localStorage`.
- Tests: Node's built-in runner (`node --test`). Keep calculations separate from the UI so they can be tested.
- Hosting: GitHub Pages from `main`. Requires a public repository on GitHub Free.

## Exchange rates

Entered by hand: ARS to BRL cash (exchanged in Brazil) and USD to BRL cash (exchange house).

ARS per USD for USD cash is also entered by hand for now ([story #3](docs/stories/03-cotizacion-dolar-real.md)), until story #9 adds the choice of official, MEP or blue.

Automatic sources, checked on 2026-12-22 (no API key, CORS `*`):

| Rate | Source | Notes |
|---|---|---|
| Pix, ARS per BRL by app | `https://criptoya.com/api/pix` | Unofficial. Use `BRL-ARS.ask`. For Pix from USD, `USD-BRL.bid` is inferred, not documented |
| ARS per USD (official, MEP, blue) | `https://dolarapi.com/v1/dolares` | Unofficial. MEP is `casa: "bolsa"`; use `venta` |
| BRL per USD | Banco Central do Brasil, PTAX `CotacaoDolarPeriodo` | Official. Use `cotacaoVenda`; approximates the Visa/Mastercard rate |

Estimated costs:

- Card paid in ARS: `BRL / PTAX * official sell rate * 1.30`. The 30% is a tax perception.
- USD debit: `BRL / PTAX * selected ARS/USD rate * (1 + card fee)`. No 30% perception.

Caveats:

- Check `time` on every CriptoYa quote: some apps return rates that are months old. Never show an outdated rate as current.
- Banco del Chaco debit fee: 0%. Its official fee schedule (file dated 2026-09-30) lists no fee for purchases abroad, only for ATMs.
- Cocos debit fee: entered by hand, 3% by default. It varies: users reported 0.75% to 3% between 2025-04 and 2026-01. No official figure found (checked 2026-12-22).
- Banco Voii belongs to Grupo Cocos, but its fee schedule does not cover the Cocos card.
- Proposed default USD valuation: MEP for debit, blue for cash.
- External rates are validated before use; an unusable one shows a notice, never a cost.
