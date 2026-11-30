# Contracts — ProiectWeb2

<!-- graffino-agentic:begin v1 -->
> Promises across a boundary. **Provided:** this repo owns the contract; the text
> lives here only. **Consumed:** a link to the provider's entry plus the fields this
> repo relies on. **External:** what we rely on from a third-party service.
> Changing a provided contract is a PROPOSAL (AGENTS.md → The gate) and the plan
> lists the consumers' files too. Status: `approved` · `proposed` · `superseded-by`.
<!-- graffino-agentic:end -->

## Index
- C-001 · REST API contract between Express backend and React frontend · provided

---

## Provided

### C-001 · REST API contract between Express backend and React frontend
- **Status:** approved
- **Interface:** HTTP JSON API under `/api/*` with Bearer JWT authentication (`backend/src/app.ts`, consumed by `frontend/src/lib/api.ts`). Documentația completă cu exemple request/response se află în [API.md](../../API.md):
  - `GET /api/health`, `GET /api/locations`
  - `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `PUT /api/auth/profile`, `GET /api/auth/notifications`, `POST /api/auth/notifications/read`
  - `GET /api/guest/summary`, `GET /api/guest/rewards`, `POST /api/guest/vouchers`
  - `GET /api/staff/guests/lookup?q=...`, `POST /api/staff/purchases`, `POST /api/staff/vouchers/redeem`, `GET /api/staff/activity`
  - `GET /api/manager/pending-approvals`, `POST /api/manager/transactions/:id/decision`, `POST /api/manager/transactions/:id/cancel`, `GET /api/manager/transactions`, `GET|POST /api/manager/staff`, `PATCH /api/manager/staff/:id/toggle`, `GET|POST /api/manager/rewards`, `PATCH /api/manager/rewards/:id/toggle`
  - `GET /api/owner/dashboard`, `GET|POST /api/owner/campaigns`, `PATCH /api/owner/campaigns/:id/toggle`, `GET /api/owner/alerts`, `PATCH /api/owner/alerts/:id/acknowledge`
- **Evidence:** `API.md`, `backend/src/modules/*/routes.ts` and `frontend/src/components/*.tsx`
- **Confirmed:** 2026-11-25

## Consumed

## External
