# Decisions — ProiectWeb2

<!-- graffino-agentic:begin v1 -->
> Constraints the code must obey. Status: `approved` (obey) · `proposed` (do not
> build on it) · `superseded-by <ID>` (kept to explain old code).
> Adding or changing an entry needs the user's OK (AGENTS.md → The gate).
<!-- graffino-agentic:end -->

## Index
- D-001 · All server services run containerized in Docker
- D-002 · Full-stack TypeScript architecture (Express, Prisma, PostgreSQL, React, Vite, Tailwind)
- D-003 · Poiana Avrigului & Green Garden loyalty program business rules
- D-004 · Demo feedback UI requirements (staff phone search button & voucher peak-season header)
- D-005 · Active vouchers expire in 10 minutes with automatic FIFO point refund
- D-006 · Single-modal staff POS award flow with mandatory receipt or bill number
- D-007 · Strict role separation in navigation and universal account profile with avatar
- D-008 · Scheduled background job for FIFO lot and 10-minute voucher expirations
- D-009 · Mobile-first Guest bottom navigation, Management filter tabs, and Portal modals

---

## D-001 · All server services run containerized in Docker
- **Status:** approved
- **Date:** 2026-11-05
- **Rule:** All server-side components, backend services, background workers, and databases must run containerized in Docker.
- **Why:** Ensures consistent environments across developer machines and deployment, eliminating host-dependent configuration drift.
- **Rejected:** Running server services and databases directly on the host OS.
- **Evidence:** User instruction: "mi am isntalat docker si il vom folosi pentru orice chestie legata de server"
- **Source:** user · confidence high
- **Confirmed:** 2026-11-05

## D-002 · Full-stack TypeScript architecture (Express, Prisma, PostgreSQL, React, Vite, Tailwind)
- **Status:** approved
- **Date:** 2026-11-25
- **Rule:** Backend runs Node.js + Express + TypeScript + Prisma ORM connected to PostgreSQL; frontend runs React + Vite + Tailwind CSS using CSS custom property tokens (`frontend/src/index.css`); authentication uses JWT with RBAC (`GUEST`, `STAFF`, `MANAGER`, `OWNER`); local email testing uses Mailpit in Docker.
- **Why:** Directly selected during project architecture interview and keeps full-stack type safety inside Docker containers.
- **Evidence:** User interview answers (`2026-11-25`) and approved `/plan` (`ok`).
- **Source:** user · confidence high
- **Confirmed:** 2026-11-25

## D-003 · Poiana Avrigului & Green Garden loyalty program business rules
- **Status:** approved
- **Date:** 2026-11-25
- **Rule:** Loyalty points earn at `Math.floor(eligibleAmount / 10)` (1 pt / 10 lei, excluding tourist taxes and special tariff events; online bookings included); points expire in 12 calendar months per `PointLot` and are spent FIFO; `LoyaltyLedger` is immutable for at least 5 years (no manual admin adjustments; only Manager/Owner cancellations within 30 days with a mandatory written reason, invalidating unused vouchers and allowing negative `debtPoints` balance); tiers (`Bronze` 0–149 / 0%, `Silver` 150–499 / 3%, `Gold` 500+ / 5%) use trailing 12-month earned points; bonuses (+20 signup, +30 first visit, +50 first visit at the other location); rewards catalog (500 / 1000 / 2500 / 5000 pts) issues single-use vouchers (max 3 active/guest, cross-location, blocked during peak season 1 Jul–31 Aug and legal holidays, points refunded if expired unused); transactions >1.000 lei require Manager approval; non-blocking fraud alerts emit at ≥5 grants/day/guest/location and ≥5/week same staff+guest; simultaneous campaigns never stack (highest multiplier applies).
- **Why:** Explicitly agreed and confirmed in writing by the business owner in the requirements interview (`25.11.2026`).
- **Evidence:** `INTERVIEW · Pensiunea Poiana Avrigului și Green Garden.pdf` (pages 1–13) and approved `/plan`.
- **Source:** user · confidence high
- **Confirmed:** 2026-11-25

## D-004 · Demo feedback UI requirements (staff phone search button & voucher peak-season header)
- **Status:** approved
- **Date:** 2026-11-25
- **Rule:** The staff POS screen (`frontend/src/components/StaffPOS.tsx`) must place a dedicated "Caută după telefon" button directly beneath the QR camera scanner zone; the guest digital voucher card (`frontend/src/components/GuestPortal.tsx`) must display the expiration date and peak-season restriction notice prominently at the top of the voucher.
- **Why:** Requested by the owner and reception staff during the live demo review (`25.11.2026`).
- **Evidence:** `INTERVIEW · Pensiunea Poiana Avrigului și Green Garden.pdf` (page 13) and approved `/plan`.
- **Source:** user · confidence high
- **Confirmed:** 2026-11-25

## D-005 · Active vouchers expire in 10 minutes with automatic FIFO point refund
- **Status:** approved
- **Date:** 2026-11-30
- **Rule:** Claimed reward vouchers expire exactly 10 minutes (`VOUCHER_VALIDITY_MINUTES = 10`) after issuance; expired unused vouchers are marked `EXPIRED` and their points are refunded to the original `PointLot` entries with a `VOUCHER_EXPIRE_REFUND` ledger entry.
- **Why:** Prevents guests from hoarding claimed vouchers for months while ensuring they never lose points if they cannot scan in time at the counter.
- **Rejected:** Leaving claimed vouchers active for 6 months.
- **Evidence:** `backend/src/modules/vouchers/rules.ts`, `backend/src/modules/vouchers/service.ts`, commit b5bf2cb
- **Source:** user · confidence high
- **Confirmed:** 2026-11-30

## D-006 · Single-modal staff POS award flow with mandatory receipt or bill number
- **Status:** approved
- **Date:** 2026-11-30
- **Rule:** Staff award points exclusively inside `AwardPointsModal` after QR scan or phone lookup, requiring location selection and either a receipt (`BF #`) or bill (`NOTĂ #`) number; closing with `X` resets selection and awards zero points.
- **Why:** Eliminates duplicate on-page forms and accidental partial submissions while enforcing fiscal traceability per transaction.
- **Rejected:** Keeping a secondary static form below the QR scanner on `StaffPOS.tsx`.
- **Evidence:** `frontend/src/components/StaffPOS.tsx`, `frontend/src/components/AwardPointsModal.tsx`, commit bf049b8
- **Source:** user · confidence high
- **Confirmed:** 2026-11-30

## D-007 · Strict role separation in navigation and universal account profile with avatar
- **Status:** approved
- **Date:** 2026-11-30
- **Rule:** Only `GUEST` accounts see the digital loyalty card and points; `STAFF`, `MANAGER`, and `OWNER` see operational views only, while all authenticated roles share `PUT /api/auth/profile` and the top-right profile dropdown (`AccountSettings`) to update contact details, password, and avatar photo.
- **Why:** Prevents internal staff/manager card abuse while allowing every user to manage their credentials and profile picture.
- **Rejected:** Exposing the guest loyalty card tab to staff and manager accounts.
- **Evidence:** `frontend/src/App.tsx`, `frontend/src/components/AccountSettings.tsx`, `backend/src/modules/auth/routes.ts`, commits 515a1b1, f34c7e8, ebb0489
- **Source:** user · confidence high
- **Confirmed:** 2026-11-30

## D-008 · Scheduled background job for FIFO lot and 10-minute voucher expirations
- **Status:** approved
- **Date:** 2026-11-30
- **Rule:** The backend server runs `startExpirationScheduler` every 60 seconds (`runScheduledExpirationJob`) to process expired 12-month `PointLot` entries, 30-day expiry warnings, and expired 10-minute vouchers proactively in addition to request-time checks.
- **Why:** Satisfies proactive scheduled expiration requirements and keeps guest balances and notifications up to date even without active page visits.
- **Rejected:** Relying solely on lazy expiration during `GET /api/guest/summary`.
- **Evidence:** `backend/src/modules/loyalty/scheduler.ts`, `backend/src/server.ts`, commit 9cb8003
- **Source:** user · confidence high
- **Confirmed:** 2026-11-30

## D-009 · Mobile-first Guest bottom navigation, Management filter tabs, and Portal modals
- **Status:** approved
- **Date:** 2026-12-01
- **Rule:** `GuestPortal` uses a fixed 4-tab bottom navigation bar (`Card`, `Vouchere`, `Recompense`, `Istoric`) with a forest/gold hero card, overlapping Digital Pass QR card, `createPortal(..., document.body)` for all modals, and 15-second auto-dismiss on activation banners; `ManagerPanel` is renamed `Management` and split into 4 filter tabs; `AuthScreen` uses the forest/gold hero card layout with *„Programul nostru”* branding; mobile inputs enforce `16px` font-size and `focusout`/tab-switch scroll resets.
- **Why:** Eliminates long mobile scrolling, fixes iOS Safari input auto-zoom, prevents CSS `transform` animations from offsetting `position: fixed` modals, and keeps Light/Dark mode consistent via `@custom-variant dark`.
- **Rejected:** Single long-scrolling guest/management pages and inline `position: fixed` modals inside animated containers.
- **Evidence:** `frontend/src/components/GuestPortal.tsx`, `frontend/src/components/AuthScreen.tsx`, `frontend/src/components/ManagerPanel.tsx`, `frontend/src/components/NotificationBell.tsx`, `frontend/src/App.tsx`, `frontend/src/index.css`, commits `1ef6765`, `ae0fd86`, `188ee61`, `14b4ff0`, `956c8d2`
- **Source:** user · confidence high
- **Confirmed:** 2026-12-01
