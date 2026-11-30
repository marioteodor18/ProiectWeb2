# API Documentation — Poiana Avrigului & Green Garden Loyalty

Base URL local: `http://localhost:3000/api`  
Autentificare: Header `Authorization: Bearer <JWT_TOKEN>` pentru toate rutele protejate.

---

## 1. Health & Locații (Public)

### `GET /api/health`
Verifică starea serverului și conexiunea PostgreSQL.
```json
{
  "status": "ok",
  "service": "proiectweb2-backend",
  "database": "connected"
}
```

### `GET /api/locations`
Returnează locațiile active ale programului.
```json
{
  "locations": [
    {
      "id": "clx...",
      "code": "POIANA_AVRIGULUI",
      "name": "Pensiunea Poiana Avrigului",
      "description": "11 camere + restaurant"
    },
    {
      "id": "clx...",
      "code": "GREEN_GARDEN",
      "name": "Green Garden Avrig",
      "description": "5 camere + grădină"
    }
  ]
}
```

---

## 2. Autentificare & Profil (`/api/auth/*`)

### `POST /api/auth/register`
Înregistrare oaspete nou (acordă automat bonusul de bun venit).
- **Request:**
```json
{
  "name": "Andrei Popescu",
  "phone": "0740999888",
  "email": "andrei@exemplu.ro",
  "password": "parolaSecreta",
  "consentAccepted": true
}
```
- **Response (`201 Created`):**
```json
{
  "token": "eyJhbGciOi...",
  "user": {
    "id": "clx...",
    "name": "Andrei Popescu",
    "email": "andrei@exemplu.ro",
    "phone": "0740999888",
    "role": "GUEST",
    "qrToken": "PW2-G-A1B2C3D4E5F6",
    "avatarUrl": null,
    "locationId": null
  }
}
```

### `POST /api/auth/login`
Autentificare cu email sau telefon.
- **Request:**
```json
{
  "identifier": "0740123456",
  "password": "parola123"
}
```
- **Response (`200 OK`):** `{ "token": "...", "user": { ... } }`

### `GET /api/auth/me` *(JWT)*
Returnează profilul utilizatorului autentificat.

### `PUT /api/auth/profile` *(JWT)*
Actualizează nume, telefon, email, parolă sau poză de profil (`avatarUrl`). Schimbarea datelor sensibile sau a parolei necesită `currentPassword`.
- **Request:**
```json
{
  "name": "Elena Ionescu",
  "phone": "0740123456",
  "email": "oaspete@exemplu.ro",
  "currentPassword": "parola123",
  "newPassword": "nouaParola"
}
```
- **Response (`200 OK`):** `{ "message": "Modificările au fost salvate cu succes.", "user": { ... } }`

### `GET /api/auth/notifications` & `POST /api/auth/notifications/read` *(JWT)*
Listează ultimele 20 de notificări ale contului și le marchează ca citite.

---

## 3. Portal Oaspete (`/api/guest/*`) *(JWT)*

### `GET /api/guest/summary`
Expiră automat voucherele > 10 min și loturile expirate, apoi returnează soldul, nivelul (`BRONZE`/`SILVER`/`GOLD`), loturile care expiră în 30 de zile, jurnalul `LoyaltyLedger`, voucherele și notificările.

### `GET /api/guest/rewards`
Listează recompensele active și campaniile active.

### `POST /api/guest/vouchers`
Generează un voucher QR unic valabil **10 minute**, consumând punctele FIFO din `PointLot`.
- **Request:** `{ "rewardId": "clx..." }`
- **Response (`201 Created`):** `{ "voucher": { "id": "...", "code": "PW2-ABCD-1234", "expiresAt": "..." }, "balanceAfter": 16 }`

---

## 4. Aplicație Staff / Casă (`/api/staff/*`) *(JWT · `STAFF`, `MANAGER`, `OWNER`)*

### `GET /api/staff/guests/lookup?q=0740123456`
Caută oaspeți după telefon, nume sau cod QR (`PW2-G-...`).

### `POST /api/staff/purchases`
Înregistrează o cheltuială eligibilă (`1 pct / 10 lei`). Sumele `> 1.000 lei` intră în `PENDING_APPROVAL`.
- **Request:**
```json
{
  "guestId": "clx...",
  "locationId": "clx...",
  "grossAmount": 250,
  "excludedAmount": 0,
  "serviceType": "RESTAURANT",
  "receiptRef": "BF#1042"
}
```
- **Response (`201 Created`):**
```json
{
  "requiresManagerApproval": false,
  "transaction": { "id": "...", "pointsCalculated": 25, "eligibleAmount": "250.00" },
  "alertsTriggered": [],
  "guestBalance": 541
}
```

### `POST /api/staff/vouchers/redeem`
Răscumpără atomic un voucher QR (blochează dubla scanare cu `409 Conflict` și sezonul de vârf cu `400`).
- **Request:** `{ "code": "PW2-ABCD-1234", "locationId": "clx..." }`
- **Response (`200 OK`):** `{ "message": "Voucher validat cu succes...", "voucherCode": "PW2-ABCD-1234", "guestName": "Elena Ionescu" }`

### `GET /api/staff/activity`
Returnează ultimele tranzacții și vouchere validate în locație.

---

## 5. Panou Manager (`/api/manager/*`) *(JWT · `MANAGER`, `OWNER`)*

- `GET /api/manager/pending-approvals` — tranzacții `> 1.000 lei` în așteptare.
- `POST /api/manager/transactions/:id/decision` — aprobare (`APPROVE`) sau respingere (`REJECT`).
- `POST /api/manager/transactions/:id/cancel` — anulare sau rambursare parțială cu retragere puncte (`{ "refundAmount": 100, "reason": "Anulare rezervare" }`).
- `GET /api/manager/transactions` — istoric tranzacții gestionabile.
- `GET /api/manager/staff` / `POST /api/manager/staff` / `PATCH /api/manager/staff/:id/toggle` — administrare conturi echipă.
- `GET /api/manager/rewards` / `POST /api/manager/rewards` / `PATCH /api/manager/rewards/:id/toggle` — administrare catalog oferte (inclusiv `imageUrl`).

---

## 6. Dashboard Proprietar (`/api/owner/*`) *(JWT · `OWNER`)*

- `GET /api/owner/dashboard` — KPI per locație, clienți activi, retenție pe cohorte lunare, top clienți, activitate anormală angajați.
- `GET /api/owner/campaigns` / `POST /api/owner/campaigns` / `PATCH /api/owner/campaigns/:id/toggle` — campanii cu multiplicator (`2x`).
- `GET /api/owner/alerts` / `PATCH /api/owner/alerts/:id/acknowledge` — alerte anti-fraudă.
