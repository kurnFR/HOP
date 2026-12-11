# Architecture decisions and open questions

## Accepted
- Two independent editions; no automatic synchronization in MVP.
- One shared company database per edition, with individual accounts and RBAC.
- Google edition: Google Apps Script + private Google Sheets; Professional edition: React/FastAPI/PostgreSQL on VPS.
- DONE-only target achievement; Sales by FEE; Ownership/Customer by TOTAL BUSINESS.
- `NUMBER OF SHIPMENT` is invoice-equivalent count, not an additional financial weighting.
- Manual entry and Excel import for transactions and targets.

## Blocking and open
1. **Google security spike:** verify external Gmail identity, server-side RBAC and private company sheet access under a viable Apps Script deployment/OAuth design. `Session.getActiveUser().getEmail()` may be blank. Do not launch until proven.
2. Approve precise role/field/row permissions.
3. Verify split rows already contain allocated FEE/business values.
4. Confirm currency, tax, status aliases, prorate and port-stay units, exceptions to business value formula.
5. Agree YTD treatment when some monthly targets are missing.
6. Professional identity provider, VPS/domain, backup retention and operational recovery requirements.
