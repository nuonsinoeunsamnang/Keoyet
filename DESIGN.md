# Keoyet Design Rules

Plain CSS only. No Tailwind, Sass, component library, dark mode, or animation.
All tokens live in `:root` inside `source/app/globals.css`.

## Allowed values
- Colors (16): `--bg`, `--surface`, `--ink`, `--ink-muted`, `--line`, `--control`,
  `--brand`, `--brand-deep`, `--brand-soft`, `--accent`, `--ok`, `--ok-soft`,
  `--warn`, `--warn-soft`, `--bad`, `--bad-soft`. No raw hex elsewhere.
- Sizes (6): `--text-xs` (14px min), `--text-sm` (15px), `--text-md` (16px),
  `--text-lg` (20px), `--text-xl` (26px), `--text-2xl` (30-44px).
- Weights (3): `--weight-regular` (400), `--weight-medium` (500), `--weight-semibold` (600).
- Spaces (6): `--space-1`..`--space-6` (4, 8, 12, 16, 24, 40px). Tap floor: `44px`.
- Radii (2): `--radius-sm` (8px), `--radius-md` (12px). (`50%` circular avatars/checks, `0` resets only.)

## Hard rules
1. Interactive borders (`input`, `select`, `textarea`, `.option`, `.dropzone`) use `--control` (≥3:1).
2. Placeholders and hints use `--ink-muted` (≥4.5:1; never lighter).
3. `--accent` gold is fill-only with `--ink` text. Never gold on white (1.47:1).
4. `--line` is for decorative dividers only, never input or button boundaries.
5. Every status uses icon + word + tint: confirmed (`✓`), likely (`~`),
   not checked (`○` dashed border), missing (`△`), waiting (`◷`), failed (`×`).
6. Never use `opacity` below `1` on readable text or status rows.
7. Khmer (`:lang(km)`): `line-height: 1.75` body / `1.5` headings, `letter-spacing: 0`.
8. Use Arabic digits (`0-9`) with `tabular-nums` in prices, quantities, dates, and IDs.
9. Forms open full-page (`100dvh`) on screens `<= 640px`; `<dialog>` on desktop only.
10. Keep `@media print` A4 rules intact: hide nav/buttons, `break-inside: avoid` on quotes.

## Checks before every PR
- Run `npm run check` (includes `npm run check:design` for tokens, contrast, tap floor, 360px KM).
- Inspect 360×640 screenshots in English and Khmer for any screen change.
- Mark new Khmer strings `[KH-CHECK]` until a native speaker reviews them.
