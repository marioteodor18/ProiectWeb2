# P05 · Fidelizare și vouchere pentru 2–3 locații

**Categoria:** A · Afaceri locale  
**Dificultate:** ★★★  
**Efort estimat:** ~32h  
**Runda:** 1  
**Student:** 1 student  

**Pe scurt:** Program de fidelizare cu puncte, niveluri și vouchere QR pentru o afacere reală cu mai multe puncte de vânzare (cafenele, brutării, spălătorii, saloane), cu aplicație pentru staff și portal pentru client.

---

## 🧑 Input uman obligatoriu
O afacere reală cu minim 2 locații (sau un vânzător cu mai multe standuri / piețe). Interviu cu proprietarul: ce vrea să recompenseze, cât își permite să dea înapoi (procent din vânzări), ce campanii ar face, cum ar vrea să folosească staff-ul aplicația la casă. `INTERVIEW.md` + regulile programului negociate și semnate de el (un email de confirmare e suficient).

---

## Context real
"A 10-a cafea gratis" pe cartonaș funcționează, dar patronul nu știe cine sunt clienții fideli, câte puncte sunt "în circulație" și dacă staff-ul din locația 2 le dă prietenilor puncte pe gratis. Tu construiești programul lui, cu regulile lui și cu controalele de care are nevoie.

---

## Cerințe funcționale (must)
- Clienți identificați prin telefon sau prin QR personal (card digital în browser, fără aplicație nativă).
- Aplicație de staff (mobile-first): scanează QR-ul clientului cu camera din browser, introduce suma, acordă puncte; fiecare operațiune e legată de o locație și un angajat.
- Niveluri (ex: Bronze / Silver / Gold) cu praguri și beneficii; retrogradare după inactivitate.
- Catalog de recompense; clientul schimbă puncte pe un voucher cu QR, unic, de unică folosință, cu expirare.
- Campanii: puncte duble pe interval, bonus la prima vizită în locația nouă, programate în avans.
- Dashboard proprietar: puncte emise / răscumpărate per locație, clienți activi, retenție pe cohorte lunare, top clienți, angajați cu activitate anormală.
- Portal client: sold, istoric, vouchere, notificări pe email la expirare.
- Roluri: client, staff (per locație), manager (toate locațiile).

---

## Cerințe tehnice specifice
- Scanare QR în browser (`getUserMedia` + o librărie de decodare), fără app store.
- Endpoint-ul de răscumpărare voucher e **idempotent** și **rezistent la cereri concurente**: două scanări în același timp nu dau două răscumpărări (test).
- Job programat pentru expirarea punctelor și a voucherelor.
- Jurnal imutabil (append-only) al tuturor mișcărilor de puncte (`LoyaltyLedger`).

---

## 🌀 Twist: puncte care expiră FIFO și reguli anti-fraudă
Punctele expiră la N luni de la câștigare, iar o răscumpărare consumă **cele mai vechi puncte primele**; soldul și "punctele care expiră luna asta" trebuie să fie corecte în orice moment, inclusiv după anulări de tranzacții. În plus, regulile anti-fraudă negociate cu patronul (ex: maxim 2 acordări / zi / client / locație, sumă maximă per acordare fără aprobare de manager, alertă când un angajat acordă puncte aceluiași client de 5 ori într-o săptămână) trebuie aplicate pe server și vizibile în dashboard.

---

## Variabilele tale
- **Afacerea reală și locațiile ei:** Pensiunea Poiana Avrigului (11 camere + restaurant) și Green Garden Avrig (5 camere).
- **Regulile programului (puncte per leu, praguri, expirare) negociate cu proprietarul:** 1 punct la 10 lei cheltuiți; Bronze (0–149 pct / 0%), Silver (150–499 pct / 3%), Gold (500+ pct / 5%); expirare 12 luni per `PointLot` (consum FIFO).
- **Regulile anti-fraudă și pragurile lor:** Alertă dacă un angajat acordă puncte aceluiași client de ≥ 5 ori/săptămână sau ≥ 5 acordări/zi/client/locație; tranzacțiile > 1.000 lei necesită aprobare prealabilă de manager.

---

## ✅ Definition of Done
- Un client real primește puncte la o locație și răscumpără un voucher la alta, pe live, de pe telefon.
- Expirarea FIFO e corectă pe minim 5 scenarii testate (inclusiv anulare de tranzacție).
- Dubla răscumpărare e imposibilă (test de concurență).
- Dashboard-ul arată retenția pe cohorte și alertele anti-fraudă.
- Proprietarul a validat regulile și feedback-ul e în `INTERVIEW.md`.

---

## La susținere te întrebăm
- Cum calculezi soldul unui client cu 50 de tranzacții, 3 anulări și 2 expirări?
- Ce se întâmplă dacă staff-ul scanează un voucher și conexiunea cade înainte de răspuns?
- Cum ai alege să scalezi dacă ar avea 30 de locații?
