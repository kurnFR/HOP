# Source data dictionary and target model

Reference: `SAMPLE DATABASE.xlsx`, worksheet `REKAP OMZET HMI 2026 (2)`. The user has renamed I/J/P/Q; importer should support old header aliases while enforcing approved canonical labels.

| Column | Canonical field | Notes |
|---|---|---|
| A | source_row_number | Provenance only |
| B | transaction_number | Text; preserve `001` |
| C | number_of_shipment | Decimal; split invoice 0.5 |
| D | period | Indonesian month; year from verified import context |
| E | sales_pic | Master ID lookup |
| F | vessel_name | Text |
| G | vessel_size | Numeric |
| H | deadweight_df | Numeric |
| I | ownership_company | Renamed header: OWNERSHIP COMPANY |
| J | ownership_name | Renamed header: OWNERSHIP NAME |
| K | route | Text |
| L | pol | Port of loading |
| M | pod | Port of discharge |
| N | freight_description | Text/qualifier |
| O | freight_rate | Numeric |
| P | customer_company | Renamed header: CUSTOMER COMPANY |
| Q | customer_name | Renamed header: CUSTOMER NAME |
| R | fee | Trader fee |
| S | payment_fee_status | Not achievement gate |
| T | project_status | DONE achievement gate |
| U | total_business | Cached/formula; reconcile with freight_rate × DF |
| V | prorate | Units to confirm |
| W | demurrage | Amount |
| X | stay_pol | Duration |
| Y | stay_pod | Duration |
| Z | total_stay | Compare X + Y |
| AA | performance_shipment | Classification |
| AB | issue | Text |
| AC | notes | KETERANGAN |

## Core entities
- Transactions: immutable UUID, source provenance, transaction_number, optional verified invoice_group_id, year/month, parties, status, fee, business value, operational fields, timestamps and row version.
- SalesPeople, OwnershipCompanies, Customers: stable IDs, canonical names, aliases, active flag.
- Targets: target_type (`SALES`, `OWNERSHIP`, `CUSTOMER`), entity ID, year, month, amount. Unique per type/entity/month; amount > 0.
- Users, Roles, Permissions, AuditLogs, ImportHistory.

**Import controls:** preview, field validation, duplicate detection, formula cache check, reconciliation, explicit update/insert decision, audit and rollback strategy. Transaction number alone is not guaranteed unique; invoice group IDs must not be guessed.
