# Development and documentation workflow

## Every change must
1. Create an issue or record a decision explaining the change and affected edition(s).
2. Update the applicable edition baseline in `docs/editions/`.
3. Update shared rules, schema, RBAC, dashboard definitions and fixtures if affected.
4. Add an entry to `CHANGELOG.md` and the edition's local history.
5. Include verification steps/results; distinguish planned, implemented, and tested.
6. Use a pull request and review before merging to `main`.

## Suggested branches and commits
- `feature/google-target-import`
- `fix/professional-achievement-filter`
- `docs/update-ownership-mapping`
- Conventional commits: `feat(google): ...`, `fix(api): ...`, `docs: ...`.

## Definition of done
Code reviewed; permissions checked; tests pass; migration and rollback documented where relevant; docs and changelog updated. Never commit passwords, OAuth credentials, company spreadsheets, personal data or production `.env` files.

## Versioning
Start at 0.1.0. Increment versions for meaningful milestones and releases; documentation changes can be logged without falsely implying a software release.
