# AGENTS.md — ProiectWeb2

<!-- graffino-agentic:begin v1 -->
## How we work here

**Before any work:** `git fetch --all --prune`, then `git pull --ff-only`. Stop on a
non-fast-forward or on uncommitted changes you did not make.

**Always load** (indexes; open the entry, or its topic file, before you rely on it):
`docs/agents/DECISIONS.md`, `docs/agents/PATTERNS.md`,
`docs/agents/CONTRACTS.md`, `docs/agents/OPEN-QUESTIONS.md`, `CONTEXT.md`.

**Load on demand:**

| When | Load |
|---|---|
| You rely on an entry | the entry, or its topic file under `docs/agents/<kind>/` |
| Structural work | `docs/agents/ARCHITECTURE.md` |
| Old code or a past decision needs explaining | `docs/agents/DECISIONS-SUPERSEDED.md`, `PATTERNS-SUPERSEDED.md` (never obeyed) |

**Flow:** a change to more than a few lines, or one with a design choice, starts with
`/plan`. The approved plan runs with `/build`. Small fixes go straight to build, with
tests first where tests exist.

### The gate
Ask yourself: **does this change something already approved?**
- **Do, then report:** add a `candidate` pattern; add or answer an open question
  (only with an answer the user gave); write a `Proposed answer` the evidence
  supports (the question stays `investigating` until the user confirms it); fix a
  typo, link or moved path; code that follows the approved entries.
- **Propose and wait:** change, supersede or delete an `approved` pattern or
  decision; promote `candidate → approved`; add a decision; code that contradicts an
  entry. Use this shape, then stop:

```text
PROPOSAL: <add-decision | change | supersede | promote | delete>
- Existing: <ID and what it says, or "none">
- Proposed: <the new rule>
- Why now: <what changed>
- Impact: <files that follow the old rule>
- If approved: <old ID> → superseded-by <new ID> (kept, not deleted)
```
Before you propose, check `docs/agents/REJECTED.md`: never re-propose a rejected item
without new evidence. A rejected proposal is added there with the reason.

### Hard rules
- Build only from `approved` entries. Unanswered means out of scope: record a Q-,
  never invent a value, a requirement or a behaviour.
- Add nothing nobody asked for. Note it as a suggestion instead.
- Build the smallest change that meets the approved criteria, reusing existing code.
  A new abstraction, dependency, configuration option, extension point or broad
  refactor needs a concrete reason today. Never at the cost of tests or error handling.
- Tests first where the repo has tests. Never change what an existing test asserts
  to make code pass; an assertion you think is wrong goes to the user.
- Never write a secret, token, password or personal data into a file, commit or log.
- Never push, tag, release, or deploy without the user's go for that action.
- When you cite past work, label the intent: **replicate** (only for an `approved`
  pattern) or **for awareness only**. History is not a template.
- The code wins over any document. When they disagree, say so and fix the document.
- Report honestly: a failed check is reported with its output; a skipped step is
  named with its reason.

### Ledger rules
- IDs are one sequence per kind in this repo: `D-`, `PATTERN-`, `C-`, `Q-`. Never renumber.
- A provided contract (C-) lives here only; consumers link to it. Changing one is a
  PROPOSAL, and the plan names the consumer files too.
- Superseded entries stay (`status: superseded-by <ID>`) so old code stays explainable.
  Their index lines live in `DECISIONS-SUPERSEDED.md` / `PATTERNS-SUPERSEDED.md`, not
  in the always-loaded indexes; the lint (`--fix`) moves them.
- After any ledger change: `python3 docs/agents/tools/ledger-lint.py --fix` (next free
  ID: `--next D`). It must pass.
- **Confirmed:** when the user confirms an entry in a plan, set `- **Confirmed:** <date>`
  on it. Any edit to an entry removes its Confirmed line.
- A new reusable practice becomes a `candidate` pattern in the same session.
- A settled constraint becomes a decision PROPOSAL in the same session.
<!-- graffino-agentic:end -->

## 1. What this repo is
Full-stack loyalty web application (**ProiectWeb2**) for **Pensiunea Poiana Avrigului** (11 rooms + restaurant) and **Green Garden Avrig** (5 rooms).
All server-side services, dependencies, mail testing, and databases run in Docker containers (`D-001`, `D-002`).

## 2. Stack and commands
Docker, Docker Compose, Node.js (Express + TypeScript + Prisma), PostgreSQL 16, React + Vite + Tailwind CSS.

```bash
# Start full containerized stack (db, mailpit, backend, frontend)
docker compose up -d --build
docker compose ps
docker compose down

# Backend tests and type-check (from backend/)
npm test
npm run build

# Frontend type-check and production build (from frontend/)
npm run build

# Ledger validation (from repo root)
python docs/agents/tools/ledger-lint.py --fix
```
*(Screenshot command pending Q-003)*

## 3. Layout
- `backend/`: Express + TypeScript API, Prisma schema & seed (`prisma/`), Vitest tests (`tests/`), Dockerfile.
- `frontend/`: React + Vite + Tailwind CSS UI (`src/`), Nginx config, Dockerfile.
- `docs/agents/`: Decisions, patterns, contracts, architecture, and ledger lint tools.
- `docs/design/`: Design guardrails, CSS token documentation (`DESIGN.md`), and UI registry (`registry.yaml`).
- `.claude/` & `.agents/`: Planner and builder agent roles and skills.

## 4. Rules for this repo
- All server services, databases, and background tasks must run containerized using Docker (`D-001`).
- Follow all loyalty domain rules in `D-003` and demo UI rules in `D-004`.
- No secrets, API keys, or credentials stored in repository code or Docker images (use `.env` locally, `.env.example` in git).

## 5. Release
Branch: `main`. Local commits on feature branches; push or merge to `main` only on explicit user approval.

## 6. Definition of done
- Backend unit/domain tests pass (`cd backend && npm test`).
- Backend TypeScript compiles (`cd backend && npm run build`).
- Frontend TypeScript & Vite build pass (`cd frontend && npm run build`).
- Ledger lint passes (`python docs/agents/tools/ledger-lint.py --fix`).
- Server containers start and report healthy via `docker compose up -d --build` (requires Docker Desktop running).
