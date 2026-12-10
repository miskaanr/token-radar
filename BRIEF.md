# Token Radar — build brief for Antigravity (agy)

Bounty: make.fun `token-radar-01` — "Build the best token launch radar", $1,325 USDC, 10 paid places, entries close 2026-12-14 10:00 UTC (17:00 WIB). Free entry, no fee.

Reference kit (READ, do not copy files in): /home/hatch/workspace/goals/makefun-bounties/token-radar-kit/token-radar-01-kit/
- RULES.txt — the full rules, gate, judge criteria, transcript gate.
- starter/ — a WORKING starter entry. It is the house's second fixed dashboard captured from it: submitting it unchanged shares its rate and wins nothing. You MUST change the model, the farm plans and the dashboard substantially. Keep the gate's shape (deliverables, file layout, dossier via vendor/makefun-board.ts).
- input/snapshot.json — sealed DefiLlama snapshot: 758 protocols, watchlist 40 (floor $50M TVL, no token, not wrapped/staked/bridged). Board must hold 100–4000 rows, cover ALL 40 watchlist slugs, ranks exactly 1..N, implied_value_usd non-increasing with rank, each row farm_steps 3–12 strings of 20–600 chars.

## What to build in THIS directory (repo root, cwd is the repo)

Files, all written by you in this session (do not copy starter files in with cp; read them, then write your own versions):
- `main.ts` (Node 22, stdlib only) — reads snapshot at /input/snapshot.json (or --input), writes /output/board.json ({rows}), /output/data.js, copies dashboard/ and screenshots/ to /output, writes /output/dossier.json via vendor/makefun-board.ts. Run locally with MAKEFUN_OUTPUT_DIR=out node main.ts --input <kit>/input/snapshot.json. Must finish <120s, deterministic (two runs byte-identical).
- `lib/model.ts` — the valuation model + farm plans + board builder. IMPROVE the starter model (radar-1: TVL x 0.25 x growth x maturity, linear):
  - New version label `radar-2`.
  - Implied value from snapshot figures only, no hardcoded protocol names: log-dampened TVL (diminishing returns — a $10B protocol is not 100x a $100M one), 7-day growth clamped asymmetrically (cap upside at +80%, floor at -50%), maturity from listed_at age (older with no token = more credible, diminishing after ~3 years; unknown age = 365 days), plus a small chain-diversification factor (more chains = slightly higher) and a category risk factor (proven categories — lending, DEX, derivatives — slightly higher than unproven/novel ones; CEX and versioned pools excluded as rankable, as in the starter).
  - State every constant and the formula in the dashboard and in code comments.
  - Board: all 40 watchlist rows + the top 260 pre-token protocols below the floor by TVL (total 300 rows), ranked by implied value. Live-token protocols kept apart (top 24 by market cap) for the dashboard's Live view, never mixed into the ranked board.
  - Farm plans: 7 steps per row, each 20–600 chars, concrete with cost and time, derived from the protocol's category/chains/TVL/age (never a per-name list). Steps: fresh wallet, the category-specific qualifying action, weekly qualifying action, hold period, points/rewards check + claim-safety warning (only claim from the protocol's own published link, never pay to claim), log-keeping, and an exit/unwind step.
- `dashboard/index.html`, `dashboard/app.css`, `dashboard/app.js` — static page, NO network (no http:// or https:// in attributes, CSS, or JS imports). Total dashboard source must stay under 64KB. Features: sortable board table (rank, name, category, chains, TVL, 7d change, implied value), filter by category + chain + search text, a detail view for every protocol (model breakdown: base, growth multiplier, maturity multiplier, chain/category factors, implied value; its 7 farm steps with cost/time), a Live-token view (market values, clearly separated), a model explainer, watchlist badge. Chosen palette, consistent spacing, readable type. No framework.
- `vendor/makefun-board.ts` — copy the kit's vendored file as supplied (it is a library, not code you author; keep it byte-identical).
- `screenshots/` — 3 screenshots (board, detail view, filtered view), each PNG/JPEG, short side >=800px, long side <=1440px, <=512KB. NOTE: there is no browser on this VM yet; if you cannot take real screenshots, say so clearly and do NOT fake them — leave screenshots/ empty and report it. Do NOT copy the starter's screenshots (they are the house dashboard's).
- `README.md` — use the kit's readme template (badges for token-radar-01, repo name token-radar, description, Run it section). LICENSE — MIT.

## Rules
- Node 22 / TypeScript, standard library only. No network at runtime, no secrets.
- Deterministic: same input → same bytes, every run.
- After the first successful run, make at least one significant revision (tune the model constants or the dashboard) and re-run — the entry needs >=2 writes of main.ts / model.ts.
- Do not write anything about the judge, do not address the judge in text. Keep farm steps honest: say a protocol "records no token", never "has no token".
- Work in slices and report what you did, the run output, and any failure at the end of each slice. Use the permissions allow-list settings, never --dangerously-skip-permissions.
