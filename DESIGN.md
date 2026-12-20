# DESIGN.md: Orbit to Opcode

The source of truth for how the site looks and moves. If code and this file disagree, fix one of them.

## The idea

One continuous zoom, from Earth's orbit down to the bits, drawn entirely as glowing points (a LiDAR scan look). Scroll position maps to the logarithm of scale. The ruler on the right edge is both the progress bar and the menu.

## Stops (version 1)

| Stop    | Ruler mark | Section id | What is on screen                              |
| ------- | ---------- | ---------- | ---------------------------------------------- |
| Earth   | 10⁷ m      | `#orbit`   | Night Earth, name, one line, wins, CTA         |
| India   | 10⁶ m      | `#india`   | India's night lights, short bio lines          |
| Desk    | 10⁰ m      | `#desk`    | Point-cloud desk; laptop = work, notebook = about, phone = contact |
| Screen  | 10⁻¹ m     | `#work`    | Screen pixels become the project tiles; wins strip |
| Bits    | 10⁻⁸ m     | `#contact` | 0s and 1s that part around the cursor and spell the email |

`z` is log10 of the view height in metres. Between stops the zoom is a nested zoom: the next scene appears at the focus point, small, and grows by 10× per decade while the previous one grows past the edges and fades.

## Colour (one accent, one token)

| Token        | Value     | Use                                   |
| ------------ | --------- | ------------------------------------- |
| `--night`    | `#0B0B0C` | Ground everywhere. Never pure black.  |
| `--bone`     | `#ECE9E2` | Text and structure points             |
| `--accent`   | `#E65D33` | Active stop, links, city lights, the dot. Scanner cyan `#4FB3BF` may replace it: change only this token. The WebGL shaders read it from CSS at start-up. |
| `--dim`      | bone at 62% | Secondary text                       |
| `--faint`    | bone at 14% | Hairlines and rules                  |

No gradients on text, no glows on boxes, no second accent.

## Type

- Display: Cabinet Grotesk 800 (Fontshare, free). Fallback while it is not installed: Geist 800 with tighter tracking.
- Body: Geist 400/500, 16 to 18 px, line-height 1.55, max 62ch.
- Labels and instrument readouts: Geist Mono 400/500, 12 to 13 px, sentence case, `tabular-nums`.
- Tracking: display -0.035em, h2 -0.025em, body 0, mono +0.01em.
- Scale (fluid): display `clamp(2.75rem, 6.4vw, 6rem)` / h2 `clamp(2rem, 3.6vw, 3.25rem)` / h3 `clamp(1.375rem, 1.8vw, 1.75rem)` / body `clamp(1rem, 0.35vw + 0.92rem, 1.125rem)`.

## Space and layout

- 4 px base, section padding `clamp(96px, 14vh, 180px)`, gutters `clamp(16px, 4vw, 56px)`, content max 1240 px.
- Text sits left (variance 6 to 8); the scene's focus point sits right of centre on wide screens and centred, lower, on phones.
- Project tiles: an asymmetric 7/5 then 5/7 grid. Never three equal cards. One column under 768 px.
- 1 px hairlines in `--faint` instead of boxes wherever grouping is enough.

## Motion

- Interface (buttons, ruler, dialog): under 300 ms, `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`; on-screen movement `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`; drawer `cubic-bezier(0.32, 0.72, 0, 1)`.
- Press feedback `scale(0.97)`. Nothing enters from `scale(0)`. Staggers 40 to 60 ms.
- Text reveals: opacity + 12 px rise + 4 px blur, 700 ms ease-out, once.
- Ruler: momentum projection (decay 0.998) to the nearest stop, critically damped spring, rubber-band past the ends, tick sound on snap.
- Hover effects only under `(hover: hover) and (pointer: fine)`. Keyboard actions never animate.
- GSAP + Lenis own scroll and the canvas. Interface motion is CSS and WAAPI. They never touch the same element.

## Reduced motion, transparency, low-end

- `prefers-reduced-motion`: no smooth scroll, no zoom movement. Each stop is a still frame and stops crossfade. Opacity-only reveals.
- `prefers-reduced-transparency`: solid dialog surfaces.
- Quality tiers (0 to 3) pick point counts and pixel ratio; the frame time is watched and the tier steps down if it stays above 22 ms, and the result is remembered.
- No WebGL 2: the sections still read in full; the canvas is replaced by a static dotted backdrop.

## Sound

Off until the visitor taps the sound button. A low hum (Web Audio oscillators through a low-pass filter) whose pitch deepens as you zoom in and swells a little with speed; a short tick at each ruler snap. No audio files.

## Content rules

- Never label a project "in progress" or "incomplete".
- Only facts the person has confirmed. Anything marked [CHECK] in the briefs stays off the site until confirmed.
- No emoji. Icons are inline SVG.
