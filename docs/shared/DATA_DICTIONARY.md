# Data dictionary & import contract (v0.2.0)

Source reference: `SAMPLE DATABASE.xlsx`, sheet `REKAP OMZET HMI 2026 (2)`. The real workbook is **not** committed (it is in `.gitignore`). Use `shared/fixtures/*.csv` (synthetic) for tests and demos.

## Column mapping (implemented in both engines)

| Col | Workbook header (old → renamed) | Field | Type / rule |
|---|---|---|---|
| A | NO | `source_no` | Import trace only |
| B | NUMBER OF TRANSACTION | `transaction_number` | Text, leading zeros kept (`001`). Unique per year (DB index) |
| C | NUMBER OF SHIPMENT | `number_of_shipment` | 0 < n ≤ 1 (0.5 = split invoice) |
| D | PERIODE | `month` | Indonesian/English month name or 1–12 |
| — | YEAR (optional column) | `year` | Otherwise from import form, or from the sheet name (e.g. `…2026…`) |
| E | PIC SALES | `sales_pic` | Upper-cased |
| F | NAMA KAPAL | `vessel_name` | Text |
| G | SIZE | `vessel_size` | Number |
| H | DF | `deadweight_df` | Number |
| I | OWNSHIP → **OWNERSHIP COMPANY** | `ownership_company` | Upper-cased; both headers accepted |
| J | (blank) → **OWNERSHIP NAME** | `ownership_name` | Blank header at column J also accepted |
| K | RUTE | `route` | Text |
| L | POL | `pol` | Text |
| M | POD | `pod` | Text |
| N | FREIGHT (1st) / FREIGHT DESCRIPTION | `freight_description` | Text, e.g. `45 EXC` |
| O | FREIGHT (2nd) / FREIGHT RATE | `freight_rate` | Number |
| P | KONTRAK → **CUSTOMER COMPANY** | `customer_company` | Upper-cased; both headers accepted |
| Q | (blank) → **CUSTOMER NAME** | `customer_name` | Blank header at column Q also accepted |
| R | FEE | `fee` | Number; required when DONE |
| S | PAYMENT FEE | `payment_fee_status` | YES / NO / CANCEL / … (does not gate achievement) |
| T | STATUS PROJECT | `project_status` | DONE, ON GOING, PENDING, CANCEL, POTENSI BAD DEBT (aliases normalized) |
| U | TOTAL BUSSINESS / TOTAL BUSINESS | `total_business` | Cached formula value; computed if blank (not for CANCEL) |
| V | PRORATE | `prorate` | Text (`9`, `12`, `CQD`) |
| W | DEMMURAGE / DEMURRAGE | `demurrage` + `demurrage_note` | Number, or text such as `NON DEMM` kept as note |
| X/Y | STAY POL / STAY POD | `stay_pol`, `stay_pod` | Days |
| Z | TOTAL STAY | `total_stay` | Computed if blank |
| AA | PERFORMANCE SHIPMENT | `performance_shipment` | See business rule 16 |
| AB | ISSUE | `issue` | Text |
| AC | KETERANGAN | `notes` | Text |
| — | INVOICE GROUP (optional) | `invoice_group_id` | Links verified split rows; never guessed |

Rows without a transaction number (e.g. `TOTAL DEAL`, dashboard notes) are skipped and reported as "summary/blank rows".
Import is preview-first: insert / update / skip / reject per row with messages; nothing is written until **Commit**.

## Stored entities
- **transactions**: fields above + `id` (UUID), `version` (optimistic locking), `deleted` (soft delete), `created_*`, `updated_*`.
- **targets**: `target_type` (SALES | OWNERSHIP | CUSTOMER), `entity` (upper-cased name), `year`, `month`, `target_amount > 0`; unique per type/entity/year/month.
- **users**: `email` (Google account), `name`, `role`, `sales_pic` (required for SALES), `active`.
- **audit_log**: who, when, action (CREATE/UPDATE/DELETE/IMPORT/TARGETS/USER) and change summary.

Google Edition stores these as tabs `Transactions`, `Targets`, `Users`, `AuditLog` in one private spreadsheet. Professional Edition uses PostgreSQL tables (`apps/professional/backend/migrations/`).
