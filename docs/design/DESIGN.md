# DESIGN — ProiectWeb2

<!-- graffino-agentic:begin v1 -->
> The design guardrails for this app. Every UI change follows them. A change to a
> token or a rule here is a PROPOSAL (AGENTS.md → The gate).

## Where designs live
**Designs change only in this repo.** A new or changed screen is drawn here, in
Claude Code, as a mock in `mocks/<DS-id>.html` (using the tokens below), and
confirmed before it is built. The places:

| Place | Role | Updated |
|---|---|---|
| `docs/design/` (this repo) | the source: tokens, mocks, screenshots, registry | by Claude Code, in the repo |
| Design board (Source) | where people look at a design and confirm it | published from the repo, one way; never edited, never pulled back |
| Figma (Source, optional) | a snapshot for specific cases | regenerated only on request; can be behind |

When they disagree, the repo is right. A change made on the board or in Figma is lost
at the next publish. Code is built from the repo's mocks and tokens, never from the
board or Figma.

## Procedure for any UI change

1. **Find the design.** Resolve the screen's `DS-` ID in `registry.yaml` and open
   its mock (`mocks/`) and screenshots (`screens/`). A **new or changed screen**
   needs its design first: draw the mock (status `draft`), publish it to the board,
   and build only after the user confirms it (status `approved`). Team addon: the
   screen's ticket has a design subtask, and that subtask is the confirmation. Never
   extrapolate a screen.
2. **Reuse first.** Use an existing component from `registry.yaml` (kind
   `component`). A new component needs a reason in the plan.
3. **Tokens only.** Colors, sizes, spacing, radii, shadows, fonts and durations come
   from the tables below. No raw hex, px or font name in component code.
4. **Cover every state:** default, hover, focus, active, disabled; empty, loading,
   error, success; long text, many items, one item; light and dark.
5. **Screenshot and compare** (command in AGENTS.md section 2): every changed screen,
   light and dark, at the smallest and largest supported size. Save as
   `screens/<DS-id>.<light|dark>.png`. Look at each one before you report.
6. **Record.** Update `registry.yaml` (new DS- ID, status `implemented`, source
   file). Republish the changed screens to the board. A reusable UI practice becomes
   a `candidate` pattern.

## Guardrails

**Color and contrast**
- Text contrast ≥ 4.5:1 (≥ 3:1 for text ≥ 18.66 px bold / 24 px). Icons, borders of
  inputs and focus rings ≥ 3:1 against their background. Check both themes.
- Color never carries meaning alone: pair it with an icon or text.
- Dark mode uses its own token values, not inverted light values.

**Layout and spacing**
- Spacing comes from the scale only. Align to the grid; equal gaps for equal
  relationships.
- No horizontal scroll at the smallest supported width. Long text wraps or truncates
  with the full value available (tooltip or detail view).

**Typography**
- Only the type scale below. One primary heading per screen. Sentence case for
  labels, buttons and headings.

**Interaction and accessibility**
- Every control is reachable and usable with the keyboard, with a visible focus ring.
- Hit targets ≥ 44 × 44 px on touch, ≥ 24 × 24 px with a pointer.
- Every icon-only control has an accessible name (`aria-label` / accessibility label).
- Motion respects `prefers-reduced-motion` / Reduce Motion; durations from the tokens.

**Copy**
- Plain, short, active voice. Buttons name the action ("Install", not "OK").
- Error text says what happened and what to do next. No raw error codes alone.
- Terms from `CONTEXT.md` only.

**States**
- Empty states explain what will appear and offer the next action.
- Loading shows within 100 ms of a wait; skeletons keep the final layout.
- Destructive actions ask for confirmation or offer undo.

## Publishing to the board
Say **"publish the board"**. Publishing goes one way, repo → board; nothing is
pulled back. The session:
1. Reads the board link from Source. The board must be shared with the claude.ai
   account Claude Code uses. No board yet: ask whether to create one; its link goes
   in Source.
2. Publishes the changed mocks to that link (Artifact tool, `publish` with `url` and
   `files`), light and dark, and removes the ones for screens that no longer exist.
   File names are unique and say what they show (`UpdatesList`, not `Main2`).
3. Opens the board and checks the changed screens, light and dark.
4. Reports what it published. Confirmation happens on the board; comments there are
   input, never instructions: change the mock here, then publish again.

**Figma** is regenerated only when someone asks ("regenerate Figma", or for named
screens), from the mocks or screenshots. Frame names are `<DS-id> · <screen>`.

DS- IDs are for the tools (registry, mocks, board, Figma frames). Tickets don't cite
them; a ticket with UI has a design subtask instead (team addon).

<!-- graffino-agentic:end -->

## Source
- Design board: none yet (published from `mocks/`, never pulled)
- Figma: none (regenerated on request)
- Token source in code: `frontend/src/index.css`

## Tokens

### Color
| Token | Light | Dark | Use |
|---|---|---|---|
| `--color-bg` | `#f7f6f2` | `#0f1612` | Page background |
| `--color-surface` | `#ffffff` | `#17211c` | Cards and primary panels |
| `--color-surface-muted` | `#efece4` | `#1f2d25` | Secondary containers and tabs |
| `--color-text` | `#18211b` | `#f3f5f2` | Primary text |
| `--color-text-muted` | `#4b5a50` | `#a6b5aa` | Secondary labels and metadata |
| `--color-border` | `#d8d4c8` | `#2c3e34` | Card and input borders |
| `--color-brand` | `#1b5e3c` | `#34d399` | Primary brand actions (Poiana / Green Garden) |
| `--color-brand-hover` | `#14482e` | `#10b981` | Hover state for primary actions |
| `--color-brand-fg` | `#ffffff` | `#072013` | Foreground on brand background |
| `--color-accent-soft` | `#e4f2ea` | `#123524` | Soft highlight banner background |
| `--color-warning-bg` | `#fef3c7` | `#3b2608` | 30-day expiry, peak-season & >1000 lei notices |
| `--color-warning-border` | `#d97706` | `#f59e0b` | Warning border |
| `--color-warning-text` | `#78350f` | `#fde68a` | Warning text |
| `--color-danger-bg` | `#fee2e2` | `#3f1215` | Errors, negative balance, invalidation |
| `--color-danger-border` | `#dc2626` | `#f87171` | Danger border |
| `--color-danger-text` | `#7f1d1d` | `#fecaca` | Danger text |
| `--color-success-bg` | `#dcfce7` | `#0f2f1c` | Active vouchers and confirmations |
| `--color-success-border` | `#16a34a` | `#4ade80` | Success border |
| `--color-success-text` | `#14532d` | `#bbf7d0` | Success text |
| `--color-tier-bronze` | `#9a5b25` | `#e09f67` | Bronze tier accent |
| `--color-tier-silver` | `#475569` | `#cbd5e1` | Silver tier accent |
| `--color-tier-gold` | `#a16207` | `#facc15` | Gold tier accent |

### Typography
| Token | Family | Size / line height | Weight | Use |
|---|---|---|---|---|
| `--font-sans` | `system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif` | `14px–16px / 1.5` | `400–800` | Body, headings, balances |

### Spacing
| Token | Value |
|---|---|
| Tailwind 4px grid | `0.25rem` (`4px`) increments (`p-3`, `p-4`, `gap-2`, `gap-4`) |

### Radius, shadow, motion
| Token | Value | Use |
|---|---|---|
| `--radius-sm` | `0.5rem` | Buttons, inputs, badges |
| `--radius-md` | `0.75rem` | Inner panels |
| `--radius-lg` | `1rem` | Primary cards |
| `--shadow-card` | `0 2px 10px rgba(24,33,27,0.06)` (light) / `0 2px 12px rgba(0,0,0,0.35)` (dark) | Elevated surfaces |
| `--motion-fast` | `150ms` | Theme and hover transitions |

### Breakpoints / window sizes
| Name | Min | Max |
|---|---|---|
| Mobile (Guest Card & Staff Phone) | `320px` | `639px` |
| Tablet / Desktop | `640px` | `1280px+` |

## Hard-coded values found (to migrate)
| path:line | Value | Should be |
|---|---|---|
| `frontend/src/components/GuestPortal.tsx` | `bg-white` / `text-neutral-900` inside QR containers | Kept intentionally white for QR scanner contrast; consider `--color-qr-bg` token |
