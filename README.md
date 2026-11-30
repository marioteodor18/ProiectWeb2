# Poiana Avrigului & Green Garden — Program de Fidelizare și Vouchere QR (P05)

Aplicație web completă de fidelizare multi-locație construită pentru **Pensiunea Poiana Avrigului** și **Green Garden Avrig** (Avrig, Sibiu).

---

## 1. Ce face aplicația

Sistemul înlocuiește cartonașele fizice cu un program digital de fidelitate accesibil direct din browser (mobile-first), cu separare strictă pe roluri și controale anti-fraudă pe server:

- **Portal Oaspete (`GUEST`):**
  - Card digital de membru cu cod QR personal și sold disponibil în timp real.
  - Sistem de niveluri (**Bronze**, **Silver**, **Gold**) calculat pe ultimele 12 luni, cu modal explicativ al beneficiilor.
  - Catalog de recompense cu fotografii; revendicarea emite un **voucher QR unic** cu valabilitate de **10 minute** (cu cronometru live și returnare automată a punctelor în loturi dacă expiră nefolosit).
  - Secțiune **Contul meu** (avatar/poză de profil, date de contact, schimbare parolă) și clopoțel de notificări în timp real.
- **Aplicație Staff / Casă (`STAFF`):**
  - Scanare QR direct cu camera din browser (ecran complet) sau căutare rapidă după numărul de telefon.
  - Acordare puncte (`1 punct / 10 lei` eligibili, cu scăderea taxelor neeligibile), selector de locație și câmpuri obligatorii pentru numărul de bon fiscal (`BF #`) / notă de plată (`NOTĂ #`).
  - Validare vouchere QR cu protecție atomică anti-dublă scanare (`409 Conflict`).
- **Panou Manager (`MANAGER`):**
  - Aprobare/respingere tranzacții mari (`> 1.000 lei`).
  - Anulare sau rambursare parțială cu retragere proporțională de puncte (inclusiv gestionare sold negativ și acoperire automată din acumulările viitoare).
  - Administrare conturi echipă și catalog de oferte/recompense (cu încărcare fotografie).
- **Dashboard Proprietar (`OWNER`):**
  - Indicatori per locație (puncte emise vs. răscumpărate), clienți activi, retenție pe cohorte lunare, top clienți, campanii cu multiplicator (`2x` în extrasezon) și alerte anti-fraudă.
- **Motor FIFO & Jurnal Imutabil (`LoyaltyLedger`):**
  - Punctele se acumulează în loturi (`PointLot`) cu expirare la **12 luni** și se consumă strict **FIFO** (cele mai vechi primele), cu un **job programat** în backend care procesează expirările și avertizările la 30 de zile.

---

## 2. Cum o rulezi local în 5 minute

### Cerințe
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (cu Docker Compose)

### Pași de pornire
1. Clonează repository-ul și intră în director:
   ```bash
   git clone https://github.com/marioteodor18/ProiectWeb2.git
   cd ProiectWeb2
   ```
2. Copiază fișierul de variabile de mediu:
   ```bash
   cp .env.example .env
   ```
3. Pornește întreaga stivă (PostgreSQL, Mailpit, Backend API, Frontend Nginx):
   ```bash
   docker compose up -d --build
   ```
4. Aplică schema și datele demo (dacă baza de date este goală la prima rulare):
   ```bash
   docker exec proiectweb2-backend-1 npx prisma db push
   docker exec proiectweb2-backend-1 npx tsx prisma/seed.ts
   ```

### Adrese locale
- **Aplicație Web (Frontend):** [http://localhost:5173](http://localhost:5173)
- **Backend API Health:** [http://localhost:3000/api/health](http://localhost:3000/api/health)
- **Mailpit (preview email-uri):** [http://localhost:8025](http://localhost:8025)

### Conturi demo (parola pentru toate: `parola123`)
| Rol | Email | Telefon |
|---|---|---|
| Oaspete (`GUEST`) | `oaspete@exemplu.ro` | `0740123456` |
| Recepție Poiana (`STAFF`) | `receptie.poiana@poianaavrigului.ro` | `0740000004` |
| Recepție Green Garden (`STAFF`) | `receptie.greengarden@poianaavrigului.ro` | `0740000005` |
| Manager Poiana (`MANAGER`) | `manager.poiana@poianaavrigului.ro` | `0740000002` |
| Manager Green Garden (`MANAGER`) | `manager.greengarden@poianaavrigului.ro` | `0740000003` |
| Proprietar (`OWNER`) | `proprietar@poianaavrigului.ro` | `0740000001` |

### Rulare teste automate
```bash
cd backend
npm test
```
Rulează **25 de teste** (7 suite Vitest): reguli de fidelitate, expirare FIFO (5 scenarii), anulări/sold negativ, vouchere, protecție la cereri concurente, anti-fraudă și autorizare JWT/RBAC.

---

## 3. Variabile de mediu (`.env.example`)

| Variabilă | Valoare implicită | Descriere |
|---|---|---|
| `COMPOSE_PROJECT_NAME` | `proiectweb2` | Numele stack-ului Docker Compose |
| `POSTGRES_USER` | `poiana` | Utilizatorul bazei de date PostgreSQL |
| `POSTGRES_PASSWORD` | `poiana_dev_pass` | Parola bazei de date PostgreSQL |
| `POSTGRES_DB` | `poiana_loyalty` | Numele bazei de date |
| `JWT_SECRET` | `poiana-avrigului-dev-secret-change-in-prod-2026` | Cheie secretă pentru semnarea token-urilor JWT (de schimbat în producție) |
| `JWT_EXPIRES_IN` | `7d` | Durata de valabilitate a sesiunii JWT |
| `BACKEND_PORT` | `3000` | Portul expus pentru API-ul Express |
| `FRONTEND_PORT` | `5173` | Portul expus pentru interfața web (Nginx) |
| `MAILPIT_UI_PORT` | `8025` | Portul interfeței web Mailpit pentru email-uri locale |

---

## 4. Diagramă de arhitectură

```mermaid
flowchart LR
    U["Browser Mobil / Desktop (React + Vite + Tailwind)"] -->|"HTTP / HTTPS"| N["Frontend Container (Nginx :5173)"]
    N -->|"/api/*"| B["Backend API (Node.js + Express + TypeScript :3000)"]
    B -->|"Job Programat (60s)"| S["Expiration Scheduler (PointLot & Vouchers 10m)"]
    B -->|"Prisma ORM"| DB[("PostgreSQL 16 :5432")]
    S -->|"Prisma ORM"| DB
    B -->|"SMTP :1025"| M["Mailpit / SMTP Server (:8025)"]
```

---

## 5. Ce e gata și ce nu

### Ce este gata
- Autentificare JWT + înregistrare rapidă prin telefon + separare strictă pe 4 roluri (`GUEST`, `STAFF`, `MANAGER`, `OWNER`).
- Portal oaspete complet: card QR, niveluri VIP, vouchere QR cu valabilitate 10 minute și refund automat, oferte cu fotografii reale, notificări clopoțel și editare profil + poză avatar.
- Interfață Staff POS mobile-first cu scaner QR în browser, căutare după telefon, selecție locație și validare atomică a voucherelor.
- Panou Manager (aprobări `> 1.000 lei`, anulări/refunds, gestionare echipă și catalog de oferte) și Dashboard Proprietar (KPI-uri, retenție pe cohorte lunare, campanii, alerte anti-fraudă).
- Logică FIFO cu expirare la 12 luni, jurnal imutabil (`LoyaltyLedger`), job programat și **25/25 teste automate** trecute.
- Documentația de proiect completă: [INTERVIEW.md](INTERVIEW.md), [SUBMISSION.md](SUBMISSION.md), [AI_LOG.md](AI_LOG.md), [CONTEXT.md](CONTEXT.md), [docs/brief.md](docs/brief.md).

### Ce nu este inclus / pași rămași pentru producție
- **Deploy permanent în cloud (AWS):** aplicația rulează complet containerizat cu Docker și a fost expusă temporar prin Cloudflare Tunnel pentru testare pe mobil; urmează configurarea pe instanța AWS dedicată cu certificat SSL/HTTPS propriu.
- **Pass-uri native `.pkpass` / Google Wallet API:** butoanele Apple Wallet și Google Wallet sunt pregătite în interfață cu feedback vizual, dar emiterea de fișiere `.pkpass` semnate necesită certificat Apple Developer în producție.
- **Integrare POS/imprimantă termică Bluetooth:** opțională pentru versiuni viitoare (momentan numărul de bon `BF #` / `NOTĂ #` se introduce de către personal).
