# Decisions and open questions

## Accepted (confirmed by business)
- Two independent editions (Google / Professional); no automatic synchronization in MVP.
- One shared company database per edition; individual accounts; role-based access control.
- DONE-only achievement. Sales realization = FEE. Ownership & Customer realization = TOTAL BUSINESS (trader model).
- `NUMBER OF SHIPMENT` = invoice-equivalent count (0.5 + 0.5 = 1); amounts are not re-weighted.
- Manual entry and file import for transactions and targets. Headers I/J/P/Q renamed to OWNERSHIP COMPANY/NAME and CUSTOMER COMPANY/NAME.

### Time intelligence (confirmed 2026-12-11, v0.3.1)
| # | Decision | Confirmed meaning |
|---|---|---|
| D8 | **MTD = the as-of month.** | PERIODE is monthly, so MTD is the same as "this month". A transaction date column would be needed for day-level MTD. |
| D9 | **YTD = January of this year up to the as-of month (today's month by default); last year's YTD = the same months last year.** | As of DEC 2026: JAN–DEC 2026 vs JAN–DEC 2025. As of JUN 2026: JAN–JUN 2026 vs JAN–JUN 2025 (like-for-like). For YTD, "vs previous period" and "vs last year" give the same comparison. |
| D10 | Ratios compare in percentage points; growth from a zero/missing base shows **"no base"**. | Avoids misleading ±∞ or 100 % growth. |
| D11 | **Default view: YTD vs last year, as of the current month.** | Most common management view. |

## Made during v0.2.0 build, **need your confirmation**
| # | Decision | Why | Where |
|---|---|---|---|
| D1 | **Covered realization**: achievement counts realization only in entity-months that have a target; the rest is shown as "without target". | Prevents inflated % when only some companies/months have targets | `BUSINESS_RULES.md` rule 7 |
| D2 | TOTAL BUSINESS is not auto-computed for CANCEL rows. | Cancelled deals carry no business; matches workbook | rule 14 |
| D3 | Performance auto-classification uses the workbook note (0–8/9/10/else). Stored values are kept; mismatches are flagged. | Workbook data also uses "AVERAGE" for stays 11–13, which the note doesn't define | rule 16 |
| D4 | Professional Edition uses the shared vanilla UI instead of React, and SQL migrations instead of SQLAlchemy/Alembic. | One identical UI for both editions; fewer dependencies | `PROFESSIONAL_EDITION.md` §3 |
| D5 | Google Edition uses two Apps Script projects (UI as user → API as owner) with ID-token verification. | The only way to support any Gmail account while keeping the spreadsheet private | `GOOGLE_EDITION.md` §2 |
| D6 | RBAC matrix as in `docs/shared/RBAC.md` (Operations cannot see FEE; Sales sees own rows only). | Least privilege | `RBAC.md` |
| D7 | Achievement bands: ≥100% achieved, 80–99.99% near, <80% behind. | Common convention | `calculations.js` BANDS |

## Still open
1. **QTD "vs previous period"**: currently the same months-to-date of the previous quarter (e.g. OCT–NOV vs JUL–AUG). Kept until you decide otherwise.
2. Confirm split-invoice rows already contain allocated FEE/TOTAL BUSINESS (verify against actual invoices).
3. Currency/tax treatment; meaning and units of PRORATE; DEMURRAGE semantics (`NON DEMM`).
4. YTD policy when some monthly targets are missing (currently: those months are excluded from achievement, rule 7).
5. VPS provider, domain, backup retention and recovery targets for the Professional Edition.
6. Whether to publish/verify the Google OAuth app (removes the "unverified app" screen).
