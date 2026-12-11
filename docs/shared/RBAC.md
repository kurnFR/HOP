# Role-based access control (proposed matrix, pending sign-off)

Every operation, export, aggregate and record lookup must enforce permissions **server-side**. Default deny. Google identity must be verified, not client-supplied email. Sales users are linked to a canonical Sales ID.

| Capability | Admin | Management | Sales | Operations |
|---|---|---|---|---|
| Executive/Financial dashboards | All | All | No | No |
| Sales dashboard | All | All | Own | No |
| Ownership/Customer dashboards | All | All | Limited/own | Operational scope |
| Transactions read | All | All | Own | Assigned/all per policy |
| Transactions create/edit | All | Read only | Own, restricted fields | Authorized fields |
| Import | All | No | No | Restricted |
| Targets edit/import | All | No | No | No |
| Users/roles manage | All | No | No | No |
| Export | All | All | Own | Restricted |

**Security acceptance:** unregistered users see no company data; a Sales user cannot change a filter/ID to retrieve another PIC's records; target writes are Admin-only; exports respect row scopes; all sensitive writes are audited. Exact Operations field permissions and Sales financial visibility remain open.
