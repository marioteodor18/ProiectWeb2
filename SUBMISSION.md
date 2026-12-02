# SUBMISSION · P05 · Roman Mario Teodor
- Live URL: https://fidelizare-poianaavrigului.duckdns.org (local: http://localhost:5173)
- Repo: https://github.com/marioteodor18/ProiectWeb2
- Conturi de test: oaspete@exemplu.ro / parola123 · receptie.poiana@poianaavrigului.ro / parola123 · receptie.greengarden@poianaavrigului.ro / parola123 · manager.poiana@poianaavrigului.ro / parola123 · manager.greengarden@poianaavrigului.ro / parola123 · proprietar@poianaavrigului.ro / parola123
- Rulare locală: docker compose up -d --build (vezi README.md)
- Comanda de teste: npm test (în folderul backend/)
- Client real: Pensiunea Poiana Avrigului & Green Garden Avrig (INTERVIEW.md)
- Variabile: 1 pt / 10 lei întregi (rotunjire în jos), expirare 12 luni per PointLot (FIFO), alertă anti-fraudă la a 5-a acordare/săptămână între același angajat și oaspete, tranzacții > 1.000 lei necesită aprobare manager.

## Self-check Definition of Done
| Item DoD | Status | Dovadă |
|---|---|---|
| Un client real primește puncte la o locație și răscumpără un voucher la alta, pe live, de pe telefon | OK | frontend/src/components/StaffPOS.tsx, frontend/src/components/GuestPortal.tsx |
| Expirarea FIFO e corectă pe minim 5 scenarii testate (inclusiv anulare de tranzacție) | OK | backend/tests/fifo.expiry.test.ts (5 teste), backend/tests/cancellation.test.ts (4 teste) |
| Dubla răscumpărare e imposibilă (test de concurență) | OK | backend/tests/vouchers.concurrency.test.ts, backend/tests/vouchers.test.ts (4 teste) |
| Dashboard-ul arată retenția pe cohorte și alertele anti-fraudă | OK | frontend/src/components/OwnerDashboard.tsx, backend/src/modules/owner/routes.ts, backend/tests/antifraud.test.ts |
| Job programat pentru expirarea punctelor și a voucherelor (10 min) | OK | backend/src/modules/loyalty/scheduler.ts, backend/src/server.ts |
| Proprietarul a validat regulile și feedback-ul e în INTERVIEW.md | OK | INTERVIEW.md, docs/agents/DECISIONS.md (D-003, D-004) |

## Ce nu am terminat și de ce
- Toate cerințele funcționale „must”, twist-ul FIFO / anti-fraudă și Definition of Done sunt complet implementate și verificate. Pe viitor, opțional, se poate adăuga integrare directă cu imprimantă termică Bluetooth pentru bonuri fizice de recepție.

## Cum verifici twist-ul în 2 minute
1. Autentifică-te ca oaspete cu `oaspete@exemplu.ro` / `parola123` pe `http://localhost:5173`. Soldul este distribuit în loturi FIFO (`PointLot`).
2. Generează un voucher de desert (500 puncte) — valabil 10 minute cu cronometru live (dacă expiră nefolosit, punctele sunt returnate automat). Sistemul consumă cele mai vechi puncte din primul lot FIFO.
3. Răscumpărare voucher: autentifică-te ca recepție (`receptie.poiana@poianaavrigului.ro` / `parola123`), scanează QR-ul sau introdu codul voucherului. La prima scanare devine `USED`. O a doua încercare concurentă sau imediată este respinsă tranzacțional cu eroare 409 Conflict.
4. Tranzacțiile acordate de staff pentru sume > 1.000 lei necesită aprobarea managerului din interfață (`manager.poiana@poianaavrigului.ro`) înainte de creditarea punctelor.
