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
- **Rule:** Loyalty points earn at `Math.floor(eligibleAmount / 10)` (1 pt / 10 lei, excluding tourist taxes and special tariff events; online bookings included); points expire in 12 calendar months per `PointLot` and are spent FIFO; `LoyaltyLedger` is immutable for at least 5 years (no manual admin adjustments; only Manager/Owner cancellations within 30 days with a mandatory written reason, invalidating unused vouchers and allowing negative `debtPoints` balance); tiers (`Bronze` 0–149 / 0%, `Silver` 150–499 / 3%, `Gold` 500+ / 5%) use trailing 12-month earned points; bonuses (+20 signup, +30 first visit, +50 first visit at the other location); rewards catalog (500 / 1000 / 2500 / 5000 pts) issues single-use 6-month vouchers (max 3 active/guest, cross-location, blocked during peak season 1 Jul–31 Aug and legal holidays, points refunded if expired unused); transactions >1.000 lei require Manager approval; non-blocking fraud alerts emit at ≥5 grants/day/guest/location and ≥5/week same staff+guest; simultaneous campaigns never stack (highest multiplier applies).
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
