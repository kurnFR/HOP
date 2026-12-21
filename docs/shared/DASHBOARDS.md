# Dashboards & UI (v0.3.1)

One shared UI (`apps/web-ui`) serves both editions: vanilla HTML/CSS/JS with a dependency-free animated SVG chart library (`charts.js`). It works inside Google Apps Script's sandbox and behind the Professional Edition's strict Content-Security-Policy.

## Global filters
The initial view compares YTD through the current month with the same months last year. Filters include year, period, as-of month, comparison, Sales PIC (hidden for Sales role), Ownership, Customer, Status, Route. Active filters appear as removable chips. Clicking chart elements or ranking rows drills down.

## Time controls (every dashboard)
**Period** (MTD, QTD, YTD, Rolling 3M/6M/12M, Full year, Custom) · **As of month** · **Compare** (vs last year / vs previous period / none). A bar under the filters shows the exact windows, e.g. *JAN–NOV 2026 vs JAN–NOV 2025*. Every KPI shows a ▲/▼ growth chip against the comparison window; tables show a growth column; monthly charts show last year as a dashed line.

## Auto-play (TV mode)
▶ button in the header: seconds per step (default **10 s**), rotate dashboards, time views (MTD → QTD → YTD → R12M), months, and sales focus (team → top 5). Options advance like an odometer: dashboards every step, the next ticked option after each full round. Progress bar + "now playing" pill; pauses while a form is open or the tab is hidden; **Esc** pauses; `index.html?autoplay=10` starts it automatically on a wall screen.

## Pages
| Page | Highlights |
|---|---|
| **Executive** | KPIs with sparklines (business handled, trader fee, sales achievement, effective fee rate, transactions + invoice eq., avg stay, demurrage); business vs fee combo; **Business Pulse** equalizer; sales target vs fee with achievement line; achievement gauge; status donut; top 10 customers / ownership / routes; performance donut |
| **Time Analysis** | Comparison cards (MTD vs last month, MTD vs same month LY, QTD vs last quarter, YTD vs LY, R12M vs prior); time-intelligence matrix (all metrics × MTD/QTD/YTD/R12M × Δ prev/Δ LY, click a row to chart it); this year vs last year + YoY line; cumulative YTD race; MoM and YoY growth diverging bars; rolling 12M trend; seasonality index; top gainers/decliners by Sales PIC/Customer/Ownership/Route |
| **Sales** | Monthly / Period / YTD toggle; target, fee, achievement, remaining; ranking table with progress bands; gauge + pulse; monthly target vs fee; contribution donut; **achievement heatmap** (PIC × month); trend lines vs 100% |
| **Ownership** | Top 10 with target markers and Not Set badges; monthly business (target bars appear once set); performance table + CSV export; avg stay ranking; business share |
| **Customer** | As Ownership plus top-5 concentration, activity ranking, route mix |
| **Operations** | Records vs invoice equivalents; status mix; shipments by month stacked by status; Top 10 Route/POL/POD (requested in workbook); avg stay by route; open issues |
| **Financial** | DONE-only vs all-status toggle; business vs fee; effective fee rate by month; fee not yet paid; payment donut; demurrage by route; fee by sales/customer/ownership |
| **Transactions** | Search, sort, paginate; add/edit modal with auto TOTAL BUSINESS, TOTAL STAY and performance; role-aware field locking; version conflict handling; soft delete; CSV export |
| **Targets** | Sales / Ownership / Customer tabs; editable 12-month grid; fill row; CSV import + template; realization and achievement per entity |
| **Import** | Drag-and-drop CSV (and XLSX in Professional); preview with insert/update/skip/reject and messages; commit |
| **Data Quality** | Errors, warnings, rule mismatches, duplicates, missing sales targets |
| **Administration** | Users & roles, permission matrix, audit log |

## Motion ("live rhythm")
Count-up KPIs, growing bars, line draw-in, donut sweep, gauge sweep with glow when ≥ 100%, staggered card entrance, pulsing latest data point, a scanner sweep across charts, the **Business Pulse** equalizer whose beat follows monthly values, an ECG "LIVE" indicator, beating KPI icons and an animated ocean background.
The 🎵 button pauses continuous motion; `prefers-reduced-motion` is respected automatically. Server editions refresh data every 2 minutes (paused while editing).

## Responsive & accessible
Desktop sidebar → icon rail (≤ 1080px) → slide-in drawer with filter toggle (≤ 760px); 2-column KPIs on phones. Dark/light themes, keyboard navigation, focus rings, ARIA labels, live regions for toasts.
