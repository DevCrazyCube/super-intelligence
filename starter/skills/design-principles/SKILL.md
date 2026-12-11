---
name: design-principles
description: UI design craft with real numbers from WCAG, Apple, Material and NN/g - hierarchy, type, colour and contrast, dark mode, spacing, component states, forms, motion, UX laws, accessibility, microcopy and a pre-ship checklist. Use when building, reviewing or fixing a page, component, form or design system, or when a UI looks off, cheap or inconsistent.
---

# Design principles

This is the craft under any visual style: what makes a screen clear, consistent and usable. It does not choose a
style. It makes the style you chose work. The numbers come from published standards and guidelines (WCAG 2.2, Apple
HIG, Android and Material, NN/g, GOV.UK, Baymard), listed with links in
[references/sources.md](references/sources.md). Where a number is only this skill's rule of thumb, it says so.

## The rule under all the rules

State each decision once, then reuse it everywhere: one spacing scale, one type scale, one accent, one set of radii,
one motion curve, one selected style, one empty-state pattern. When something looks off, first check whether a
decision was made again locally instead of taken from the shared tokens and components.

Ask of every element:

- Could I predict this from rules already on screen?
- Is this a decision, or a default the framework handed me? Examples are the browser's `confirm()`, an A-to-Z sort
  where another order matters, a calendar that opens at midnight, and a raw ISO date.

A surprise or an unexamined default is a bug.

## Steps

1. **Read what exists.** Find the project's tokens, theme and shared components before you write any style. Reuse
   them, and extend them when something is missing. A token nobody uses is not a system.
2. **Tokens before screens.** Define type, space, radius, elevation, motion and colour roles. Components use roles
   (`--text-2`, `--danger`), never raw values.
3. **One layer of primitives**: button, surface, page header, list row, field, empty state, confirm dialog. Pages
   compose them and never restyle them inline.
4. **Design every state** before a component counts as done. Controls need default, hover, focus-visible, pressed,
   selected, disabled and loading. Data regions need loading, empty, error, partial and success.
5. **Render it and look.** Check a phone width and a desktop width, light and dark, keyboard only, with real data
   and with thin or empty data. Never hand over a screen you have not rendered and looked at yourself.
6. **Run [references/checklist.md](references/checklist.md)** on the rendered screen. Write down each fail and where
   it is, so the next person can see what was checked.
7. **Get a look that is not anchored on yours.** Give the screenshots to a fresh agent that has not seen your work.
   Ask it what it sees first, what it would press and what looks broken. Test headlines, onboarding and other copy
   with the cold-read skill.

The full rules for each area are in [references/craft.md](references/craft.md). The UX laws, and how they get
misused, are in [references/ux-laws.md](references/ux-laws.md).

## The numbers that matter most

| Area | Rule |
|---|---|
| Contrast | Text 4.5:1. Large text (24 px, or about 18.7 px bold) 3:1. Icons, input borders, focus rings and chart marks 3:1 (WCAG 1.4.3, 1.4.11). Never round: 4.47:1 fails. |
| Targets | At least 24 x 24 CSS px, or spaced so a 24 px circle on each touches no other (WCAG 2.5.8). Aim for 44 x 44 on touch and for primary controls (2.5.5 AAA, Apple 44 pt, Android 48 dp). |
| Text size | Long reading text at the browser default (usually 16 px) or larger. On iOS the default is 17 pt and the minimum 11 pt (Apple). Size in rem or em so 200 % zoom works (1.4.4). |
| Line length | 45-90 characters (Butterick). WCAG 1.4.8 (AAA) asks for 80 at most. `max-width: 65ch` is a safe start. |
| Line spacing | Body text about 1.5 (WCAG 1.4.8, AAA), headings tighter. Layouts survive line-height 1.5, letter-spacing 0.12 em, word-spacing 0.16 em and paragraph spacing 2 em (1.4.12). |
| Spacing | An 8-pt grid, with 4 for tight gaps, for example 4 / 8 / 12 / 16 / 24 / 32 / 48 / 64. |
| Loading | Under about 1 s, show nothing. For 2-10 s, a skeleton in the page's own shapes. Over 10 s, a progress bar (NN/g). |
| Response | About 0.1 s feels instant, 1 s keeps the flow, and at 10 s attention is lost (NN/g). |
| Motion | About 100 ms for small feedback, 200-300 ms for dialogs and panels, up to about 400 ms for large moves. Around 500 ms starts to drag (NN/g). Enter with ease-out, exit with ease-in. |
| Moving content | Anything that moves on its own for over 5 s can be paused (2.2.2). Nothing flashes more than 3 times a second (2.3.1). |
| Reflow | Works at 320 CSS px wide with no sideways scrolling (1.4.10), and at 200 % zoom (1.4.4). |

## Gotchas

- Coloured text on a pale tint of its own colour (warning text on a warning background) often fails contrast.
  Measure it, and use that colour's dark text step.
- Bright yellow and amber measure about 1.5-3.2:1 on white, so they fail as text. Under #111111 text they reach
  about 5.9-12.3:1, so use them as fills behind dark text.
- A border the same colour as its fill is invisible.
- Inline styles beat stylesheet rules, so state painted inline kills `:hover` and `:focus-visible`. Drive state from
  classes or ARIA attributes.
- A hover that fades an element reads as disabled, so darken, lighten or lift it instead. Put hover styles under
  `@media (hover: hover)` so touch screens never stick in hover.
- `outline: none` without a `:focus-visible` replacement removes focus for keyboard users. An ancestor with
  `overflow: hidden` clips focus rings, so inset them with a negative `outline-offset`.
- A `transform` on any ancestor becomes the containing block for `position: fixed` and traps overlays inside it.
  Mount dialogs and toasts at the body.
- Flex and grid children default to `min-width: auto` and will not shrink below their content, so one wide child
  widens the whole page. Give it `min-width: 0`. Tables, code and charts scroll inside their own box.
- `ch` ignores letter-spacing, so a `ch` width cuts tracked text short. Every `clamp()` minimum must fit 320 px.
- Loading is not empty. Never flash "0 / 0 / 0" or "No data" before the data arrives.
- Work that outlives the page (a sync, an upload) needs an indicator that survives navigation, or it looks broken.
- A count must equal what a click shows. A filter badge that disagrees with its list reads as a bug.
- Scaling a bitmap above 1 blurs it. Lay it out at its real size instead.
- Content in view when the page is at rest shows its final state. A scroll-driven reveal must not freeze half-faded.
- The browser's `confirm()` offers only OK and Cancel and cannot be styled. Use an in-app dialog that names the
  object, and offer undo where you can.
- A clickable `<div>` has no role, no tab stop and no focus ring. `<button>` acts and `<a href>` navigates.
- Raw data values on screen (ISO dates, lowercase enums, snake_case, internal IDs) look unfinished. Format them for
  people.

## Before you ship

Run [references/checklist.md](references/checklist.md). With time for only four checks:

1. Every size, gap, radius, shadow, duration and colour is a token. Each view has one primary action, one focal
   element and one selected style.
2. Every control has hover, focus-visible, pressed and disabled. Every data region has loading, empty and error.
3. Contrast passes in both themes. Targets are at least 24 px, and 44 px on touch. Keyboard-only use works. With
   reduced motion turned on, nothing slides, zooms or moves on its own.
4. You rendered it and looked at a phone width and a desktop width, light and dark, with real data and with thin
   data. A view of live data (a chat, a log, a file list) was also fed the worst real input: the largest file, the
   longest unbroken path, the real program instead of a stand-in. You then copied text, scrolled, and restarted the
   process behind it once.
