# Design notes

A simple timer app, not a component library. The references below were used as
design philosophy; no code was copied from them and no effect was added just
because a reference offers it.

Design read: a calm, single-purpose utility for one person tracking focused
work. Dials (Taste Skill): variance 3/10, motion 3/10, density 5/10. One
accent hue (green) for the app chrome; saved timers carry their own colours
because colour is data there, not decoration. Zero gradients, zero emoji,
one radius scale, every state designed (empty, demo, error, success,
disabled, paused, running).

## What was taken from each reference

1. **Impeccable (pbakaus)** — Operate mode for an app screen: precision and
   familiar patterns over landing-page boldness. Refused its named slop tells:
   gradient text, purple-blue gradients, cards nested in cards, identical
   icon-tile cards, small eyebrow labels above every heading (one eyebrow is
   used, where it carries state). Quality floor: contrast, spacing rhythm,
   every state designed.
2. **Vercel Web Interface Guidelines** — semantic HTML before ARIA, visible
   `:focus-visible` rings, 44px hit targets, 16px mobile inputs (no iOS
   zoom), labels on every control, tabular numbers for comparisons,
   `prefers-reduced-motion`, safe-area padding, optimistic-feeling mutations
   reconciled with the server response, destructive actions confirmed.
3. **Anti UI Slop (uizze)** — design contract first: the screen's one job is
   starting/stopping a timer, so the dial and primary action dominate;
   statistics and timeline are subordinate. Real states (loading is instant
   via SSR, empty, error, success, disabled), product-specific copy
   (GATE/OS/Gym presets, "independent" vs "saved"), no filler metrics, no
   inert controls, finish-gate counts: 1 accent hue, 1 radius scale,
   0 gradients, 0 emoji.
4. **Make Interfaces Feel Better (Jakub Krehel)** — concentric radii
   (28px panels, 18px inner surfaces, pill controls), tabular numerals on the
   elapsed time, clock and stats so digits never shift layout, antialiased
   text, balanced heading wrap, layered soft shadows instead of heavy
   borders, optical nudge on play/pause glyphs, interruptible CSS transitions
   (no keyframe restarts on state change).
5. **Taste Skill (Leonxlnx)** — the design read and dials above; one theme
   per appearance, one accent, even margins, effects only where they fit
   (here: almost none — a timer is a dashboard-class surface, which the skill
   itself says is out of its landing-page scope, so its variance/motion
   defaults were deliberately turned down). Verified at desktop and mobile
   widths.
6. **Emil Kowalski design engineering** — motion restraint by frequency:
   the per-second dial updates without decorative animation; button press
   `scale(.97)` in ~140ms with a custom ease-out curve; panel entrance is a
   single 420ms staggered fade/rise on load only; nothing animates from
   `scale(0)`; only `transform`/`opacity` animate; reduced motion removes it.
7. **affectUI** — product-UI mindset: quiet state changes, status that
   settles, numbers that don't jitter, dark mode and reduced motion built
   in, components as owned source. Its rolling number ticker, grid/gradient
   backgrounds and text reveals were rejected for a timer: motion that
   competes with reading elapsed time is slop here.
8. **Apple Human Interface Guidelines** — clarity, deference, depth: the
   elapsed time is the content and chrome recedes; system font stack (SF on
   Apple hardware), semantic colour tokens that adapt to light/dark, 44pt
   targets, legible type scale, status shown with text + colour (never
   colour alone), safe areas, concise sentence-case copy.

## Previously named UI libraries

React Bits, Aceternity UI, Motion Primitives, Cult UI and Animate UI were
reviewed and not used: they are marketing/landing effect catalogues
(animated heroes, gradient text, spotlight cards, marquees). Importing them
into a focused timer would add bundle weight and exactly the gradient/effect
slop the references above warn against. The few motions this app needs
(press feedback, entrance, bar widths) are a few lines of CSS with better
reduced-motion behaviour. If a future screen genuinely needs a component
from one of them, add that single component then, not the catalogue.
