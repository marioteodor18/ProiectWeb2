# Patterns — ProiectWeb2

<!-- graffino-agentic:begin v1 -->
> How we build things here. Copy only `approved` entries. `candidate` = seen once or
> not yet confirmed; agents add these freely. Promotion needs the user's OK.
<!-- graffino-agentic:end -->

## Index
- PATTERN-001 · Atomic conditional voucher redemption and immutable loyalty ledger · candidate

---

## PATTERN-001 · Atomic conditional voucher redemption and immutable loyalty ledger
- **Status:** candidate
- **How:** Voucher validation uses an atomic conditional `updateMany({ where: { id, status: 'ACTIVE', expiresAt: { gt: now } } })` inside a Prisma `$transaction` and re-queries on `count === 0` to return exact prior usage timestamp and location (`409 Conflict`). All point movements append a new immutable `LoyaltyLedger` row rather than mutating or deleting history.
- **Example:** `backend/src/modules/vouchers/service.ts` (`redeemVoucherAtPOS`), `backend/src/modules/loyalty/service.ts` (`grantPointsLotAndOffsetDebt`)
