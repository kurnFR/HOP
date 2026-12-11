# Canonical business rules

These rules are authoritative for both editions. Changes require updates to both baselines and shared tests.

1. Only `STATUS PROJECT = DONE` contributes to target realization.
2. Sales realization = `SUM(FEE)` by Sales PIC and period. Sales achievement = realization / Sales target × 100.
3. Ownership realization = `SUM(TOTAL BUSINESS)` by Ownership Company and period. Ownership achievement = realization / Ownership target × 100.
4. Customer realization = `SUM(TOTAL BUSINESS)` by Customer Company and period. Customer achievement = realization / Customer target × 100.
5. Targets are monthly by type, entity, year and month; Sales targets active first. Ownership/Customer target infrastructure exists but values may be empty. Missing or nonpositive target displays **Not Set**; >100% is valid.
6. Invoice equivalents = `SUM(NUMBER OF SHIPMENT)`; two 0.5 split rows represent one equivalent. Transaction count is `COUNT(rows)` separately.
7. Never multiply FEE or TOTAL BUSINESS by 0.5 again. Assumption: row values already reflect allocation; verify during import reconciliation.
8. `TOTAL BUSINESS` is business value handled, not trader revenue. `FEE` is trader fee income. Effective fee rate = FEE / TOTAL BUSINESS × 100; it is not net profit margin.
9. Sales, Ownership and Customer are dimensions of the **same** transactions. Never add their aggregates together.
10. YTD achievement = sum eligible realization / sum corresponding monthly targets, not average monthly percentages. Missing-month target policy is open.
11. Use decimal-safe currency arithmetic, explicit year/month, and no silent conversion of missing financial amounts to zero.
12. Non-achievement dashboards may include other statuses if explicitly labeled; achievement stays DONE-only.

## Golden verification scenarios (illustrative)
- Two DONE rows, each count 0.5, FEE 5,000,000 and business 200,000,000: invoice equivalents 1; fee 10,000,000; business 400,000,000.
- Sales target 20,000,000 -> achievement 50%.
- Ownership target 800,000,000 -> achievement 50%.
- Customer target absent -> Not Set, while business realization remains visible.
- CANCEL row with fee 9,000,000 -> excluded from all three achievement realizations.
