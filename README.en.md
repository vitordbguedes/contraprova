# Contraprova

[Português](README.md)

When a business metric leaves its range, Contraprova finds where and why it moved, tries to break its own explanation, and only then asks a person for a decision. It is seven n8n workflows, with a purpose-built JavaScript engine and a local AI that writes the report.

[See the site](https://vitordbguedes.github.io/vitor-guedes-portfolio/p/contraprova/?lang=en)

## Problem

A metric alert says something moved. Whoever gets it tends to look at the biggest group, blame the usual suspect and chase the wrong team. I measured that over 59 weeks of real Olist orders: in the 48 reports where a comparison was possible, the hurried reading would get both place and cause right in 4.

## What it does

In August 2018, late deliveries reached 9.4%. The expected level was 1.8%. The hurried reading would be "São Paulo, transport". The report showed something else: the promised delivery time had dropped from 17.8 to 11.6 days, which accounts for 81% of the change. Transport accounts for 2%. The suggested action was to bring SP and PR back to 16 days. Replayed with that promise, the same 1,070 deliveries would be 2.9% late instead of 14.0%. This is a simulation: nobody applied it.

## With your own data

On the site, the "Bring your own spreadsheet" section runs the same engine on any table with a date and at least 9 weeks (or 9 months). It takes CSV, Excel and pasted text. The spreadsheet never leaves the browser.

On 1,500 simulated funnels with a problem planted in the last week, the engine noticed 55%. When it gave a finding, it got the place right in 90% and the cause in 98%. On 500 funnels with no problem, it opened a case in 11 (2.2%). To repeat: `node avaliacao/livre.js 500`.

## How it decides

1. **Reads** six metrics a week, each against its own range.
2. **Locates** the group that left its own normal, discounting its size.
3. **Breaks down** the change across the possible factors.
4. **Tries to break** the explanation with eight counter-tests: records, chance, calendar, size, without the group, the rest, the yardstick and repetition.
5. **Writes** the report with AI. Every number is checked against the meaning it has in the evidence.
6. **Waits** for a person to approve, adjust or refuse.
7. **Returns** in the following weeks to see whether it worked.

Details, in Portuguese, in [docs/arquitetura.md](docs/arquitetura.md) and [docs/decisoes](docs/decisoes).

## Evidence

I planted 1,650 known problems in normal weeks and compared the output with the answer key.

| Measure | Result |
|---|---|
| Problems seen | 65% |
| Right cause, when it gave a verdict | 98% |
| Right place, when it gave a verdict | 88% |
| Right place by top contribution, top variation and Adtributor | 72% each |
| Nationwide problem with no false culprit | 97% |

The place comparison counts only cases with a verdict for Contraprova, and every case seen for the others, which always point at someone. For slower transport and wrong prices, top contribution still locates better (78% against 63%, and 96% against 64%).

On n8n 2.49.9, with the AI on an ordinary processor, the 59 weeks were replayed with no failures and the same 22 cases and 58 reports as the engine. A week with a case takes a median of 53 s, nearly all of it writing. Of 41 AI texts, 34 passed the first check and 7 the second. Of 81 customer comments the AI read as a delivery problem, the database confirmed 68.

Full results in [avaliacao/resultados](avaliacao/resultados).

## Running it

Needs Node 20 or newer.

```sh
npm ci
npm run check        # lint, types, tests, workflows up to date, site
npm run historia     # replays the 59 weeks
npm run plantados    # plants problems and compares methods
npx --yes serve dist # opens the site
```

The workflows need Postgres and n8n. For AI writing, any endpoint that speaks the OpenAI format works. Load the data with `ferramentas/carregar.sh`, import the files in `fluxos/`, set the Postgres credential, and adjust the `contraprova.ajustes` table.

## Limits

- Cause here means the factor that explains the arithmetic. The engine says the promise got shorter, not who shortened it.
- Weak problems vanish in weekly variation: 35% of the planted ones were not seen.
- The data runs from 2016 to 2018, with a single useful year of history for recurring dates.
- No action was applied at Olist, and the project has no ties to the company.

## Authorship

A project by Vitor Guedes. Built with AI agents; the business rules, product decisions and validation are mine.

Data: Brazilian E-Commerce Public Dataset by Olist, [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), non-commercial. Fonts and libraries in [licencas](licencas).

© 2026 Vitor Guedes. All rights reserved. Terms in [LICENSE](LICENSE).
