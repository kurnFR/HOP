# Development workflow

## Golden rule: one source of truth
- Business logic lives in `shared/*.js` **and** its Python mirror `apps/professional/backend/app/{calculations,rbac,service}.py`. Change both, together.
- The UI lives in `apps/web-ui`. Google Apps Script files `Shared.gs`, `Index.html`, `Styles.html`, `Js*.html` are **generated**: run `python tools/build.py`, never edit them directly. CI fails if they are stale.

## Every change must
1. Have an issue (feature/bug template) describing affected edition(s).
2. Update code and tests. For rule changes, update `shared/fixtures/expected_results.json` with hand-calculated values.
3. Update the living docs: `docs/editions/*`, `docs/shared/*` when affected, and `CHANGELOG.md`.
4. State verification honestly: *Implemented*, *Tested (automated)*, *Verified live*.
5. Go through a pull request.

## Commands
```bash
python tools/build.py && python tools/build.py --check
node --test tests/*.test.js
cd apps/professional/backend && python -m pytest -q tests
python tools/ui_smoke.py           # optional: headless render of every page
```

## Branches & commits
`feature/…`, `fix/…`, `docs/…`; conventional commits (`feat(google): …`, `fix(api): …`, `docs: …`).

## Never commit
Real workbooks/exports, `.env`, OAuth secrets, `.clasp.json`, databases or backups.
