# AI_LOG.md — Jurnal de colaborare AI

<!-- Format impus de cursul Web Avansat · Minim 10 intrări -->

## 2026-11-05 · Inițializare structură de proiect și Docker
* **Unealta:** Antigravity (comanda: prompt liber).
* **Ce am cerut (pe scurt):** O configurație Docker Compose pentru PostgreSQL și servicii de bază pentru un proiect web full-stack.
* **Ce am primit:** Un fișier `docker-compose.yml` care includea servicii inutile precum Redis și un container Nginx configurat pentru fișiere statice PHP.
* **Ce am făcut cu ea:** Am eliminat containerele redundante, am păstrat doar PostgreSQL 16 Alpine și Mailpit pentru testarea notificărilor prin email și am definit rețeaua izolată conform cerințelor de laborator.

---

## 2026-11-05 · Rularea skill-ului Graffino Agentic Code Setup
* **Unealta:** Antigravity (comanda: `/graffino-agentic-code-setup`).
* **Ce am cerut (pe scurt):** Structurarea registrului de decizii, a contractelor API și a regulilor de dezvoltare.
* **Ce am primit:** Fișierele de lucru `AGENTS.md`, `CLAUDE.md`, `CONTEXT.md` și structura `docs/agents/` cu primele decizii propuse.
* **Ce am făcut cu ea:** Am validat registrul cu `python docs/agents/tools/ledger-lint.py --fix` și am înregistrat decizia D-001 (toate serviciile server rulează în containere Docker).

---

## 2026-11-19 · Analiza cerințelor din interviul de client (P05)
* **Unealta:** Antigravity (comanda: prompt liber).
* **Ce am cerut (pe scurt):** Extragerea regulilor de business și a twist-ului din fișa P05 și din documentul de interviu cu proprietarul Pensiunii Poiana Avrigului & Green Garden.
* **Ce am primit:** O listă preliminară care omitea cerința de permisiune a soldului negativ în cazul anulării după ce punctele au fost deja consumate.
* **Ce am făcut cu ea:** Am recitit întrebările Î28 și Î29 din interviu și am specificat explicit în registrul de decizii regula soldului negativ până la acumulări viitoare, precum și blocarea voucherului nefolosit.

---

## 2026-11-25 · Proiectare schemă bază de date Prisma (PostgreSQL)
* **Unealta:** Antigravity (comanda: `/plan`).
* **Ce am cerut (pe scurt):** O schemă Prisma relațională completă pentru clienți, tranzacții, loturi de puncte (PointLot), vouchere și audit imutabil (LoyaltyLedger).
* **Ce am primit:** O schemă care folosea un singur câmp `pointsBalance` în tabela `User` și calcula expirarea printr-un câmp calculat global, încălcând cerința FIFO.
* **Ce am făcut cu ea:** Am respins varianta naivă și am structurat modelul `PointLot` (cu `initialPoints`, `remainingPoints`, `expiresAt`) și tabela append-only `LoyaltyLedger` pentru a respecta strict cerința de audit pe 5 ani.

---

## 2026-11-25 · Algoritmul de consum puncte FIFO
* **Unealta:** Antigravity (comanda: `/build`).
* **Ce am cerut (pe scurt):** Funcția de consumare puncte la generarea unui voucher, respectând ordinea FIFO a celor mai vechi loturi neexpirate.
* **Ce am primit:** O interogare simplă de scădere a balanței care nu bloca rândurile și risca race conditions la cereri simultane.
* **Ce am făcut cu ea:** Am rescris algoritmul într-o tranzacție Prisma `prisma.$transaction` cu blocare și decrementare pas cu pas a loturilor ordonate crescător după `expiresAt`, returnând exact loturile afectate pentru trasabilitate în `LoyaltyLedger`.

---

## 2026-11-25 · Teste automate pentru concurență la răscumpărarea voucherelor
* **Unealta:** Antigravity (comanda: `/build`).
* **Ce am cerut (pe scurt):** Test automat care simulează două scanări concurente ale aceluiași voucher la două puncte de vânzare diferite (recepție vs restaurant).
* **Ce am primit:** Două apeluri succesive în `Promise.all` fără o constrângere tranzacțională atomică pe statusul voucherului.
* **Ce am făcut cu ea:** Am implementat o verificare atomică `prisma.voucher.updateMany` cu condiția `status: ACTIVE` înainte de marcare ca `REDEEMED`, astfel încât o a doua cerere concurentă să primească 0 rânduri modificate și să returneze eroare 409 Conflict.

---

## 2026-11-25 · Reguli de restricție sezon de vârf (Peak Season)
* **Unealta:** Antigravity (comanda: prompt liber).
* **Ce am cerut (pe scurt):** Logica de validare a voucherelor pentru a bloca utilizarea în perioadele de vârf (1 iulie – 31 august și sărbători legale).
* **Ce am primit:** O verificare simplă doar pentru luna iulie și august, ignorând sărbătorile legale românești menționate în interviu (Paște, Crăciun, Revelion).
* **Ce am făcut cu ea:** Am definit o listă de date de sărbători legale și un helper `isPeakSeason(date)` apelat atât pe server la validarea voucherului, cât și pe frontend pentru atenționarea oaspetelui.

---

## 2026-11-25 · Fix Dockerfile la faza de seed backend
* **Unealta:** Antigravity (comanda: prompt liber / debugging).
* **Ce am cerut (pe scurt):** Depanarea containerului `backend` care se oprea cu eroare `Cannot find module /app/src/index.ts` la rularea scriptului de seed.
* **Ce am primit:** Sugestia de a rula manual `npm run seed` din afara containerului pe mașina host.
* **Ce am făcut cu ea:** Am corectat etapa `stage-1` din [backend/Dockerfile](file:///C:/Users/Admin/ProiectWeb2/backend/Dockerfile) adăugând `COPY --from=builder /app/src ./src`, permițând rularea autonomă a `prisma db seed` în containerul Docker fără dependențe de mașina host.

---

## 2026-11-25 · Feedback UI post-demo (căutare telefon și alertă voucher)
* **Unealta:** Antigravity (comanda: `/build`).
* **Ce am cerut (pe scurt):** Implementarea cerințelor venite de la proprietar în urma sesiunii de demo (căutare după telefon dedicată la staff și evidențierea restricției de sezon de vârf).
* **Ce am primit:** Un câmp ascuns într-un meniu dropdown pe ecranul de staff.
* **Ce am făcut cu ea:** Am modificat `StaffPOS.tsx` plasând un buton mare, proeminent, direct sub camera de scanare QR pentru acces rapid la casă, și am adăugat un banner de avertizare stilizat în `GuestPortal.tsx`.

---

## 2026-11-25 · Eliminarea accesului rapid conturi demo la autentificare
* **Unealta:** Antigravity (comanda: prompt liber).
* **Ce am cerut (pe scurt):** Curățarea ecranului `AuthScreen.tsx` de butoanele de „Acces rapid conturi demo” pentru un aspect 100% de producție.
* **Ce am primit:** Ștergerea completă a definiției `DEMO_ACCOUNTS`, a funcției `fillDemo` și a markup-ului asociat.
* **Ce am făcut cu ea:** Am verificat că build-ul Vite trece curat (`npm run build`), am reconstruit containerul Docker frontend (`docker compose up -d --build frontend`) și am documentat credențialele de test în `SUBMISSION.md` și `README.md` pentru evaluatori.

---

## 2026-12-01 · Redesign mobil Portal Oaspete, Autentificare și Management + fix-uri iOS Safari
* **Unealta:** Antigravity (comanda: prompt liber).
* **Ce am cerut (pe scurt):** Refacerea interfeței de Oaspete (`GuestPortal.tsx`) cu navigare fixă jos (`Card / Vouchere / Recompense / Istoric`), refacerea ecranului de autentificare (`AuthScreen.tsx`) în stil *Poiana Avrigului & Green Garden*, filtre individuale în `Management`, notificări interactive și eliminarea bugurilor de scroll/zoom pe mobil.
* **Ce am primit:** Prima variantă avea ferestrele popup randate în interiorul containerului animat cu `transform` (decalând poziția `fixed` la scroll) și Light Mode suprascris pe telefoanele cu tema OS dark.
* **Ce am făcut cu ea:** Am mutat toate popup-urile prin `createPortal(..., document.body)`, am adăugat `@custom-variant dark` în `index.css`, am blocat scroll-ul de fundal și zoom-ul automat la tastare (`16px` pe mobil + reset `focusout`), am adăugat animații fluide `animate-tab-enter`, clopoțel animat auriu (`animate-bell-ring`) și auto-închidere la 15s pentru bannerul de voucher activat.
