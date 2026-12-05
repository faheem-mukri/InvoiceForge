## Summary
<!-- Briefly describe what this PR changes and why. -->

## Type of Change
- [ ] Bug fix
- [ ] Feature
- [ ] Refactor / UX improvement
- [ ] Database migration (`backend/db/migrations/`)
- [ ] Infrastructure / CI / Docs

## Verification Checklist
- [ ] `npm --prefix backend run lint:syntax` passes
- [ ] `npm --prefix backend run test:unit` (and integration tests if DB touched) pass
- [ ] `npm --prefix frontend run lint` and `npm --prefix frontend test` pass
- [ ] `npm --prefix frontend run build` succeeds
- [ ] No secrets, `.env` files, or unauthenticated invoice exposures introduced
