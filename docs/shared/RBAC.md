# Role-based access control (v0.2.0, implemented, matrix pending sign-off)

Implemented in `shared/rbac.js` (Google Edition) and `apps/professional/backend/app/rbac.py` (Professional Edition).
**Every rule is enforced on the server.** The browser only hides what the server would refuse anyway.

| Capability | Admin | Management | Sales | Operations |
|---|---|---|---|---|
| Dashboards | All 6 | All 6 | Sales, Operations (own data) | Ownership, Customer, Operations |
| Transactions visible | All | All | **Own Sales PIC only** | All, **FEE hidden** |
| Create transaction | ✅ | ❌ | ✅ (PIC forced to self) | ✅ (no fee) |
| Edit transaction | All fields | ❌ read-only | Own rows; cannot change PIC | Operational fields only* |
| Delete (soft) | ✅ | ❌ | ❌ | ❌ |
| Import Excel/CSV | ✅ | ❌ | ❌ | ✅ (fee not imported) |
| Targets | Edit/import all types | View all | View own Sales target | View Ownership/Customer |
| Users & audit log | ✅ | ❌ | ❌ | ❌ |
| Export CSV | ✅ | ✅ | Own rows | ✅ without fee |
| Data Quality page | ✅ | ✅ | ❌ | ✅ |

\* Operational fields: vessel, size, DF, route, POL, POD, status, prorate, demurrage (+note), stays, performance, issue, notes, ownership/customer contact names.

## Guarantees (covered by automated tests)
- Unregistered or inactive accounts receive no data.
- A Sales user cannot read or edit another PIC's transaction by changing IDs, filters or request bodies.
- Operations never receives FEE values, and cannot change FEE or TOTAL BUSINESS.
- Only Admin can change targets, users, or delete transactions; admins cannot remove their own admin access.
- Every write is audited.

## Open decisions
- Should Management edit targets?
- Should Sales see company-wide Customer/Ownership dashboards?
- Should Operations see TOTAL BUSINESS (currently yes, as it is the ownership/customer realization)?
