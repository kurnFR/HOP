# Canonical business rules (v0.3.1)

These rules are the single source of truth for **both editions**.
Implemented in `shared/calculations.js` (Google Edition + browser) and `apps/professional/backend/app/calculations.py` (Professional Edition).
Both engines must pass the hand-calculated golden fixtures in `shared/fixtures/`. **Any rule change requires updating both engines, `expected_results.json`, this file and the changelog.**

## Transaction imports

Use a whole year from 2000 through 2100 and a month from 1 through 12 or a supported month name. Only an absent or blank year inherits the default year. Reject a row if a supplied numeric field cannot be parsed. The demurrage column also accepts a text note such as CQD. A changed import year or duplicate policy invalidates the preview. Both engines check the same examples in `expected_results.json`.

### Update imports and number format

- "Update existing" changes only the columns present in the file. A blank cell in a present column clears that value. The merged record is validated, with the user's role limits applied.
- In money and size fields, one dot before exactly three digits is a thousands separator (`750.000` = 750000). Shipment counts and stay days keep the dot as a decimal point.
- CSV files may be separated by commas or semicolons. A file without a transaction number column is refused.

## Realization and achievement

| # | Rule | Status |
|---|---|---|
| 1 | Only `STATUS PROJECT = DONE` contributes to target realization. | Confirmed by business |
| 2 | **Sales** realization = Σ `FEE` per Sales PIC per month (the trader's fee income). | Confirmed |
| 3 | **Ownership** realization = Σ `TOTAL BUSINESS` per Ownership Company per month. | Confirmed |
| 4 | **Customer** realization = Σ `TOTAL BUSINESS` per Customer Company per month. | Confirmed |
| 5 | Achievement % = covered realization ÷ target × 100. Missing or non-positive target → **Not Set** (never 0%). Above 100% is allowed. | Confirmed |
| 6 | Multi-month (period / YTD) achievement = Σ covered realization ÷ Σ monthly targets. Never an average of monthly percentages. | Confirmed |
| 7 | **Covered realization**: only realization in entity-months that have a target counts toward achievement. Realization without a target is shown separately as "+Rp … without target". | ⚠️ **Decision made in v0.2.0, please confirm** |
| 8 | The status filter on dashboards never changes achievement (always DONE-only). | Confirmed |
| 9 | Sales, Ownership and Customer are three views of the same transactions. Their totals must never be added together. | Confirmed |

**Why rule 7:** Without it, when only one ownership company has a target, *all* companies' business would be compared against that one target (the demo showed 170%). The same applies to a salesperson without a target for some months.

## Invoice counting

| # | Rule | Status |
|---|---|---|
| 10 | `NUMBER OF SHIPMENT` = invoice-equivalent count. A split invoice is recorded as two rows of 0.5 → 0.5 + 0.5 = 1. | Confirmed |
| 11 | Transaction count (`COUNT(rows)`) and invoice equivalents (`SUM(number_of_shipment)`) are reported separately. | Confirmed |
| 12 | FEE and TOTAL BUSINESS are **never** multiplied by 0.5 again; row amounts are assumed already allocated. | Assumption, verify with invoices |

## Derived values

| # | Rule | Status |
|---|---|---|
| 13 | If TOTAL BUSINESS is blank and FREIGHT RATE and DF exist, TOTAL BUSINESS = FREIGHT RATE × DF (flagged `TOTAL_BUSINESS_COMPUTED`). Imported values are never overwritten. | From workbook formula |
| 14 | TOTAL BUSINESS is **not** auto-computed for CANCEL rows (cancelled deals carry no business value; matches the workbook). | ⚠️ Decision in v0.2.0, please confirm |
| 15 | TOTAL STAY = STAY POL + STAY POD when blank; mismatches are flagged in Data Quality. | From workbook |
| 16 | Performance (from workbook note, column Z): 0–8 VERY GOOD, 9 GOOD, 10 AVERAGE HIGHEST, else UNDER PERFORMANCE. Suggested automatically on entry; stored values are kept and mismatches are flagged. | ⚠️ Open: the workbook data also uses **AVERAGE** (stay 11–13), which the rule does not define |
| 17 | Effective fee rate = Σ FEE ÷ Σ TOTAL BUSINESS × 100. It is **not** a profit margin. | Confirmed |
| 18 | Text values in DEMURRAGE (e.g. `NON DEMM`) are kept in `demurrage_note`; PRORATE stays text (e.g. `CQD`). | Implemented |

## Time intelligence

| # | Rule | Status |
|---|---|---|
| 19 | A **period** is a window of months ending at the *as-of* month: MTD = as-of month, QTD = quarter start → as-of, YTD = Jan → as-of, R3M/R6M/R12M = last 3/6/12 months (may cross years), Full year, or Custom range. | Implemented |
| 20 | **MTD = the as-of month.** Transactions carry a month (PERIODE), not a day, so MTD is the same as "this month". | ✅ Confirmed 2026-12-11 |
| 21 | **YTD = JAN of this year → as-of month (default: today's month). Last year's YTD = the same months of last year** (e.g. JAN–DEC 2026 vs JAN–DEC 2025; JAN–JUN 2026 vs JAN–JUN 2025). For YTD, "previous period" and "same period last year" are identical (shift 12 months). | ✅ Confirmed 2026-12-11 |
| 21a | Other "previous period" comparisons: MTD → previous month; QTD → same months-to-date of the previous quarter (shift 3); R3M → prior 3M; R6M → prior 6M; R12M / Full year → shift 12. "Same period last year" always shifts 12 months. | Implemented; QTD rule open (DECISIONS) |
| 22 | Growth % = (current − previous) ÷ \|previous\| × 100. If the previous value is zero or missing → **no base** (never ±∞ or 100 %). | ✅ Confirmed 2026-12-11 |
| 23 | Ratios (sales achievement, effective fee rate) compare in **percentage points (pp)**, not %. | ✅ Confirmed 2026-12-11 |
| 24 | "Lower is better" metrics (avg stay, demurrage, top-5 concentration, cancel/bad-debt count, unpaid fee) show a decrease as green. | Implemented |
| 25 | Achievement in comparison periods uses the same covered-realization rule (7) with that period's targets. | Implemented |
| 26 | Rolling-12M trend values are only shown once 12 months of history exist (no misleading ramp-up). | Implemented |
| 27 | **Default view: YTD vs last year, as of the current month.** | ✅ Confirmed 2026-12-11 |

Golden time checks (`expected_results.json → time`): APR 2026 vs MAR 2026 → fee −40 %, business −66.67 %, invoice eq. +50 %, sales achievement −66.67 pp, fee rate +1.78 pp; vs APR 2025 → no base. YTD rule locked by `tests/ytd_rule.test.js`.

## Achievement bands (UI)
`≥ 100%` achieved (green) · `80–99.99%` near (amber) · `< 80%` behind (red) · no target → Not Set (grey).

## Golden verification (see `shared/fixtures/expected_results.json`)
- Split invoice rows 002 + 003 → 1 invoice equivalent; fees are summed as recorded.
- ANDI Mar–Apr: DONE fee 15M vs target 30M → **50%** (ON GOING row excluded).
- BELLA Mar–Apr: DONE fee 17M, but April has no target → covered 5M vs 10M → **50%**, 12M shown as without target.
- PT A (ownership) March: 900M vs 800M → **112.5%**. PT B has no target → **Not Set**.
- CANCEL row 004 is excluded everywhere and gets no computed business value.
