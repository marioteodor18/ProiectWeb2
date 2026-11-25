# Architecture — ProiectWeb2

<!-- graffino-agentic:begin v1 -->
> How this repo is built, generated from the code at backfill and kept current by
> whoever changes the structure. The code wins: when this page is wrong, fix it.
<!-- graffino-agentic:end -->

## Overview
Full-stack loyalty web application for **Pensiunea Poiana Avrigului** (11 rooms + restaurant) and **Green Garden Avrig** (5 rooms).
All server-side components, mail testing, frontend serving, and data persistence run inside Docker containers (`D-001`, `D-002`).

```text
[Browser / Mobile PWA]
        │
        ▼ (HTTP :5173)
[Frontend Container (Nginx + React/Vite/Tailwind)]
        │  (/api/* proxy)
        ▼ (HTTP :3000)
[Backend Container (Node.js + Express + TS + Prisma)] ──► [Mailpit Container (:1025 SMTP / :8025 UI)]
        │
        ▼ (TCP :5432)
[Database Container (PostgreSQL 16 + pg_data volume)]
```

## Parts
| Part | Path | Responsibility | Talks to |
|---|---|---|---|
| Orchestration | `docker-compose.yml` | Container lifecycle for db, mailpit, backend, frontend | Docker Engine |
| Backend API | `backend/src/` | Auth/RBAC, FIFO loyalty engine, vouchers, fraud alerts, owner analytics | PostgreSQL, Mailpit |
| Database Schema & Seed | `backend/prisma/` | Schema definition and idempotent initial seed (2 locations, 4 rewards, demo accounts) | PostgreSQL |
| Frontend UI | `frontend/src/` | Guest QR card & vouchers, Staff POS scanner, Manager approvals/cancellations, Owner dashboard | Backend `/api/*` |
| Design System | `docs/design/` | Light/Dark CSS tokens, guardrails, screen registry | Frontend components |

## Data flow
1. Guest registers (receiving +20 pts `SIGNUP_BONUS`) and displays personal QR token or dictates phone number at reception/restaurant.
2. Staff scans QR or clicks "Caută după telefon", enters receipt amount; backend calculates `floor(eligible / 10) * bestCampaignMultiplier`.
3. Amounts `<= 1.000 lei` credit a 12-month `PointLot` immediately (plus +30 first visit / +50 other location bonuses); amounts `> 1.000 lei` enter `PENDING_APPROVAL` for location Manager approval.
4. Guest redeems points FIFO into single-use 6-month QR `Voucher` (max 3 active); Staff validates atomically outside peak season (1 Jul–31 Aug & legal holidays).
5. Manager/Owner can cancel/refund within 30 days with a mandatory written reason (invalidating active vouchers or creating negative `debtPoints`).

## State and storage
| What | Where | Owner | Notes |
|---|---|---|---|
| Loyalty, users, ledger, vouchers | PostgreSQL `pg_data` Docker volume | Backend Prisma | Immutable `LoyaltyLedger` retained ≥5 years |
| Auth session & theme preference | Browser `localStorage` (`pw2_auth_token`, `pw2_theme`) | Frontend | Stateless JWT auth |

## Configuration
| Name | Where set | Used by | Notes |
|---|---|---|---|
| `DATABASE_URL`, `JWT_SECRET` | `.env` / `docker-compose.yml` | Backend | Template in `.env.example` |
| `SMTP_HOST`, `SMTP_PORT` | `docker-compose.yml` | Backend mailer | Points to `mailpit:1025` in Docker |

## Build, deploy, runtime
Built and started via `docker compose up -d --build`. Backend runs `prisma db push`, seeds initial locations/rewards/holidays/demo users, and serves port `3000`. Frontend builds static assets served by Nginx on port `5173`.

## Boundaries
- Staff and Manager queries are strictly scoped to their assigned `locationId` (except `OWNER` who accesses both locations).
- No manual arbitrary admin point adjustments exist anywhere in the API (`D-003`).
