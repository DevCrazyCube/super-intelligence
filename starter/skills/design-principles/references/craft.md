# Craft rules by area

These are the detailed rules behind SKILL.md. The names in parentheses point to [sources.md](sources.md), and WCAG
success criteria are given by number. A number marked "rule of thumb" is this skill's guidance, not a standard.

## Hierarchy and grouping

- One dominant element per region: one largest number, one accent, one primary button. Blur the screen or squint,
  and the intended first thing must still win. Build hierarchy with weight and colour first and size second, and use
  only a few sizes in any one view.
- A focal number sits a full step above its neighbours on the type scale. A pixel or two bigger reads as no
  hierarchy at all.
- Gestalt:
  - **Proximity.** Gaps inside a group are visibly smaller than gaps between groups (for example 8 px against
    24 px), and a label sits nearest its own field.
  - **Common region.** One bounded area per group, and no card inside a card.
  - **Similarity.** The same job looks the same, and a different job looks different.
  - **Uniform connectedness.** A value, its unit and its label read as one unit.
- Each fact appears once per page and has one home page. Elsewhere, show a summary and a link.
- One left edge per column. Nudge icons, play triangles and chevrons to their optical centre, not the centre of
  their box.

## Typography

- Use a closed scale of a few sizes built from one ratio (modular scale). Close ratios of about 1.125-1.2 suit dense
  app screens, and wider ones of 1.25-1.333 give marketing pages more contrast (rule of thumb, built on the
  modular-scale ratios). Use no half pixels and no one-off sizes.
- Set long reading text at the browser default (usually 16 px, MDN) or larger. On iOS the default text size is
  17 pt and the minimum 11 pt (Apple).
- Size text in rem or em. Sizes in px ignore the reader's default text size, so a ramp that mixes px and rem
  flattens when someone enlarges text. Everything must still work at 200 % zoom (1.4.4).
- Body line-height is about 1.5 on screen (WCAG 1.4.8, AAA). Print typography uses 1.2-1.45 (Butterick). Tighten the
  line-height as the size grows, since headings and display text need less.
- Layouts must survive the WCAG 1.4.12 overrides: line-height 1.5, letter-spacing 0.12 em, word-spacing 0.16 em and
  paragraph spacing 2 em.
- Keep lines to 45-90 characters (Butterick). WCAG 1.4.8 (AAA) asks for no more than 80. `max-width: 65ch` is a
  sensible start. `ch` ignores letter-spacing, so widen it for tracked text.
- Use a few weights per family, each with a job. Thin weights need larger sizes to stay legible (Apple).
- One family can carry a whole interface. A second family must differ clearly (a serif, or a monospace for code) and
  own a role.
- Use `font-variant-numeric: tabular-nums` for counters, timers, tables and anything that updates (MDN).
  Right-align number columns, group digits and show units. Show relative time with the absolute time on hover.

## Colour

- Components use roles, never hex: background, surface, sunken, text 1-3, border subtle and strong, accent (with
  hover and text variants), focus, success, warning, danger and info (each with a variant safe for text).
- Build each hue as a ramp of about 12 steps, each with a job (Radix). Steps 1-2 are app backgrounds, 3-5 component
  fills (rest, hover, pressed), 6-8 borders and focus rings, 9-10 solid fills and their hover, and 11-12 text.
- Ration the accent to the one thing to notice in a view. Accent on decoration hides the real call to action.
- Status colour has one meaning and one colour, and always comes with text or an icon (1.4.1). Colour values
  through one shared threshold function, so the same value gets the same colour everywhere. Never colour by row
  index.
- Contrast at AA:
  - Text needs 4.5:1 (1.4.3).
  - Large text needs 3:1. Large means 18 pt (24 px), or 14 pt bold (about 18.7 px).
  - Icons, input borders, focus indicators and chart marks need 3:1 (1.4.11).
  - Placeholder text counts. Disabled controls, decoration and logos are exempt. Ratios are never rounded, so 4.47:1
    fails.
- Traps:
  - Coloured text on a pale tint of its own colour (warning text on a warning background) often fails. Measure it,
    and use that colour's dark text step.
  - Bright yellow and amber measure about 1.5-3.2:1 on white but 5.9-12.3:1 under #111111 text, so use them as fills
    behind dark text.
  - A border the colour of its own fill is invisible.

## Dark mode

- Redefine every role instead of inverting colours (Apple). Backgrounds get dimmer, foregrounds brighter, and accents
  usually lighter.
- Show depth with lighter surfaces, not shadows. Elevated layers are brighter than the base (Apple base and elevated
  backgrounds, Material overlays and tonal surfaces).
- Use dark grey rather than black for general UI (Material): shadows stay visible, and light text strains the eyes
  less.
- Check contrast in both themes. For small custom-coloured text, Apple asks you to strive for 7:1.
- Dim images with white backgrounds, and give an outline to icons whose edge vanishes.
- Follow `prefers-color-scheme`, and set `:root { color-scheme: light dark; }` so form controls and scrollbars
  follow the theme (MDN).

## Spacing, layout and depth

- Use an 8-pt grid for sizes, padding and margins, with 4 for tight and icon-adjacent gaps (spec.fm), for example
  4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 / 80. Snap strays to the nearest step: 10 to 8 or 12, 14 to 16, 22 to 24.
- The same component keeps the same density on every screen.
- Take radii from a closed set by role (for example 4 / 8 / 12 / 16 / pill). For nested rounded shapes, the inner
  radius is the outer radius minus the padding between them. An inner element is never rounder than its container.
- Elevation is a ladder with meaning: rest < raised < popover < modal < toast. Raise only what sits above the page,
  or the one thing to notice. When every card floats, none stands out.
- Separate a family of surfaces one way only: with a hairline, a shadow or a tint, not all three.
- Flex and grid children default to `min-width: auto` and refuse to shrink below their content. Give a child that
  holds wide content `min-width: 0`, or it widens the whole page. Tables, code and charts scroll inside their own
  box, and the page never scrolls sideways.

## Components and every state

Controls need default, hover, focus-visible, pressed, selected, disabled and loading. Data regions need loading,
empty, error, partial and success.

- Hover darkens, lightens or lifts, because fading reads as disabled. Put hover styles under `@media (hover: hover)`
  so touch screens never stick in hover (MDN).
- Use one selected style for the whole product, driven by `aria-pressed`, `aria-current` or `aria-selected`. Never
  paint state inline: inline styles beat stylesheet rules and kill `:hover`.
- Keep affordances honest. Whatever presses looks pressable, and nothing static does: no hover-lift or pointer cursor
  on static cards, and no drop zone that does nothing.
- A chip that only labels is not a button. `<button>` acts and `<a href>` navigates. A clickable `<div>` is
  invisible to keyboards and screen readers.
- **Loading.** Under about 1 s, show nothing. For a full page that takes 2-10 s, show a skeleton in the page's own
  shapes, or a spinner for a single module. Over 10 s, show a progress bar with an estimate (NN/g). Never show
  confident zeros while loading. Work that outlives the page keeps a persistent indicator.
- **Empty.** Say why it is empty and offer the one action that fills it ("No invoices yet. Create your first
  invoice"). Zero values say something true: no 0 % bar for something that has not started. Inside a small card, an
  empty state is one quiet line rather than a full illustration. A disabled button is not an empty state.
- **Error.** Use plain words. Say what happened and how to fix it, keep the input, and offer a retry (NN/g). Show no
  error codes and no bare "Something went wrong".
- **Success.** Confirm in place and announce it with `role="status"` (4.1.3), then get out of the way.
- **Destructive.** Use an in-app dialog that names the object and the count. Use the danger colour only on the final
  button, and offer undo where you can. The browser's `confirm()` offers only OK and Cancel and cannot be styled.
- **Dialogs.** Focus moves in and is trapped. Esc and a visible Cancel close the dialog, and focus returns to the
  trigger. A `transform` on any ancestor becomes the containing block for `position: fixed`, so mount overlays at the
  body.
- Counts equal what a click shows. Show no raw data values: ISO dates, lowercase enums, snake_case titles, internal
  IDs or messages like "No payload".

## Forms and validation

- Use one column, with a visible label above each field. Never use a placeholder as the label (NN/g), and keep
  hints outside the field.
- Let a field's width hint at the length of the answer, and mark optional fields. Set `type`, `inputmode` and
  `autocomplete` (1.3.5, MDN).
- Validate on blur, not on every keystroke, and check fixed-length fields once they are complete. Once a field shows
  an error, re-check it on every keystroke so the error clears as soon as the input is right (Baymard). Validate
  everything again on submit.
- Put each error next to its field as text with an icon or a border, never as colour alone (1.4.1, 3.3.1). Say how
  to fix it (3.3.3), in the label's words. On submit, a summary at the top links to each field with an error, using
  the same text (GOV.UK). Keep every answer.
- Write "Enter your email address". Avoid "Invalid", "Please", "Sorry", "Oops" and anything that blames the user
  (GOV.UK).
- Never ask for the same information twice in one flow (3.3.7). Allow paste and password managers at sign-in, and use
  no CAPTCHA that asks people to type characters (3.3.8).
- Have one primary button per form, named for the outcome ("Save changes"). Its busy state blocks a double submit
  (GOV.UK). Leave out the Reset button.

## Motion

This section covers interface motion. Character animation and film follow their own timing rules.

- Animate only to show cause and effect, where something came from or went, or a change of state. Motion never
  carries meaning alone, and interactions people repeat all day get little motion or none (Apple).
- Durations (NN/g): about 100 ms for toggles and small feedback, 200-300 ms for larger changes such as dialogs and
  panels, and up to about 400 ms for big moves. About 500 ms starts to feel slow.
- Larger areas and distances take longer (Material duration tokens run from 50 to 1000 ms). Exits are a little
  shorter than entrances (NN/g).
- Easing: entering elements ease out and exiting elements ease in (NN/g). An element that starts and ends on screen
  uses a curve that speeds up and then slows down.
- Material's curves are standard `cubic-bezier(0.2, 0, 0, 1)`, emphasized decelerate
  `cubic-bezier(0.05, 0.7, 0.1, 1)` and emphasized accelerate `cubic-bezier(0.3, 0, 0.8, 0.15)`. Use linear only for
  progress and loops. Keep a small set of duration and easing tokens.
- Animate `transform` and `opacity`, not `top`, `left`, `width` or `height` (web.dev). Never make anyone wait for an
  animation before they can act (Apple).
- Under `prefers-reduced-motion: reduce`, remove movement, parallax, zoom and autoplay, and keep instant changes or
  short fades (MDN).
- Anything that moves by itself for more than 5 s needs a pause control (2.2.2). Nothing flashes more than 3 times a
  second (2.3.1).
- Content in view when the page is at rest shows its final state.

## Accessibility: WCAG 2.2 AA

WCAG 2.2 (a W3C Recommendation, republished 12 December 2024) is the target. WCAG 3 is still in development.

- **Targets.** At least 24 x 24 CSS px, or spaced so that a 24 px circle centred on each touches no other target
  (2.5.8). Links inside sentences are exempt. Aim for 44 x 44 on touch and for primary controls (2.5.5 AAA, Apple
  44 pt, Android 48 dp).
- **Keyboard.** Everything works by keyboard (2.1.1), with no traps (2.1.2), in an order that follows the meaning
  (2.4.3), and with a skip link to `<main>` (2.4.1). A radio group, tab list or grid is one tab stop, with arrow keys
  moving inside it (ARIA APG).
- **Focus.**
  - Focus is always visible (2.4.7), and never fully hidden under sticky bars or cookie banners (2.4.11).
  - Aim for a 2 px ring at 3:1 (2.4.13). It is AAA, but cheap.
  - Style `:focus-visible`, and never leave a bare `outline: none` (MDN). Inset the ring where an ancestor has
    `overflow: hidden`.
- **Names and states.**
  - Every control's accessible name contains its visible label (2.5.3).
  - Icon-only buttons get an `aria-label`, and decorative icons get `aria-hidden="true"`.
  - Expose state with `aria-pressed`, `aria-expanded`, `aria-current` and `aria-checked` (4.1.2).
  - Never show right and wrong, or any other state, by colour alone (1.4.1).
- **Structure.** One `<h1>`, headings in order, `main` and `nav` landmarks, and `lang` set on the page (3.1.1).
- **Announcements and pop-ups.** Status messages are announced without taking focus (4.1.3). Pop-ups that appear on
  hover or focus close with Esc, can be hovered and stay put (1.4.13).
- **Pointer and zoom.** Dragging has a single-pointer alternative (2.5.7). Text zooms to 200 % (1.4.4), and content
  reflows at 320 CSS px without sideways scrolling (1.4.10).

## Microcopy

- Use one verb per action, everywhere: "Delete" or "Remove", never both. The same action keeps its label, its icon
  and its place.
- Buttons say what happens, in sentence case: "Save changes", "Add another address" (GOV.UK). Dialog buttons repeat
  the verb ("Delete project" and "Cancel") rather than saying "OK" or "Yes".
- State each fact once per screen. A figure repeated in three places will drift apart.
- Use the user's words, not the database's: no IDs, enums, snake_case or jargon. "No messages yet. Invite a
  teammate" beats "No data".
- Keep one casing style and one contraction style.
- The first screen says who the product is for and what it does, in plain words.

## Responsive and touch

- Design mobile first, and set breakpoints where the content breaks rather than at device names.
- Check a range of widths for zero horizontal overflow and no overlap. Start at 320 px (WCAG 1.4.10) and go through
  common phone, tablet and laptop widths, for example 390, 768, 1024, 1280 and 1440 px.
- On touch screens, size targets as in the accessibility section and space them as Apple asks: about 12 pt of
  padding around bezelled controls and 24 pt around bare ones.
- Put main actions in thumb reach near the bottom, clear of the home indicator. Nothing works only on hover.
- Two buttons on a phone sit in equal columns or stack full width, and only one of them is primary.
- Every `clamp()` minimum fits a 320 px screen.
