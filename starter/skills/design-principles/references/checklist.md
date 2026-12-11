# Pre-ship design checklist

Run it on the real, rendered screen, not on the code alone. Every line is a pass or a fail, and one fail is a fail.
Write the result down for each screen, one line per fail with where it is, so the next person can see what was
checked. It is grounded in WCAG 2.2 AA and in the sources in [sources.md](sources.md). The full rules are in
[craft.md](craft.md).

## 0. Quick greps (for code you can read)

Run these from the project root. `src` stands for wherever the UI code lives. Each hit is a question, not always a
bug. They use ripgrep (`rg`). Without it, `grep -rnP '<pattern>' src` works for the same patterns on GNU grep.

```sh
# off-grid spacing in CSS (anything not 0/1/2/4/8/12/16/20/24/32/40/48/56/64/80/96 px)
rg -n --pcre2 '(margin|padding|gap|inset|top|left|right|bottom)[\w-]*:\s*[^;{}]*?\b(?!(?:0|1|2|4|8|12|16|20|24|32|40|48|56|64|80|96)px)\d+(\.\d+)?px' src
# off-grid spacing in inline JSX styles
rg -n --pcre2 '\b(margin|padding|gap)\w*:\s*(?!(?:0|4|8|12|16|20|24|32|40|48|56|64|80|96)\b)\d+\b' -g '*.tsx' -g '*.jsx' src
rg -n '\d+\.5px' src                                   # half pixels
rg -o --no-filename --pcre2 'font-?[sS]ize:\s*[\d.]+(px|rem)?' src | sort | uniq -c   # how many sizes really exist
rg -o --no-filename '\b\d{2,4}ms\b' src | sort | uniq -c | sort -rn                    # how many durations
rg -o --no-filename 'border-radius:\s*[^;]+' src | sort | uniq -c                       # how many radii
rg -n 'outline:\s*(none|0)\b' src                      # focus removed? needs a :focus-visible replacement
rg -n '\bwindow\.confirm\(|\balert\(' src               # browser dialogs instead of in-app ones
rg -n '<(div|span)[^>]*onClick' src                     # clickable non-buttons
```

To get the contrast of two colours without a browser (WCAG relative luminance):

```sh
python3 -c 'import sys
def L(h):
    c=[int(h.lstrip("#")[i:i+2],16)/255 for i in (0,2,4)]
    c=[x/12.92 if x<=0.04045 else ((x+0.055)/1.055)**2.4 for x in c]
    return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2]
a,b=sorted([L(sys.argv[1]),L(sys.argv[2])],reverse=True); print(int((a+0.05)/(b+0.05)*100)/100)' '#d97706' '#ffffff'
```

Give it six-digit hex colours. It prints the ratio cut (not rounded) to two decimals, here 3.18. Text needs 4.5, and
large text and UI parts need 3. A ratio of 4.47 fails.

## 1. System

- [ ] Every size, gap, radius, shadow, duration, easing and colour comes from a named token, and the greps above show
      a short, closed list.
- [ ] Pages compose shared primitives, and no component is restyled inline for one page.
- [ ] The same job looks the same everywhere (all stat tiles, all chips, all list rows), and different jobs look
      different.
- [ ] Predictability: you could guess any element's spacing, colour, radius and motion from rules seen elsewhere.
- [ ] No defaults where decisions belong: the browser's `confirm()`, unsorted or A-to-Z lists where another order
      matters, views that open at an arbitrary point (midnight, page 1 of the past), raw dates and enums.

## 2. Layout and hierarchy

- [ ] With the screen blurred, the intended first element still wins each region.
- [ ] Each view has one primary action and each region one focal element. The accent marks only what to notice.
- [ ] A focal number is a full type step above its neighbours.
- [ ] Gaps inside groups are visibly smaller than gaps between groups, and each label sits nearest its own field or
      value.
- [ ] Left edges are shared, card contents share one padding, and nothing sits a pixel or two out of line.
- [ ] No card sits inside a card. Each family of surfaces uses one separation method, and only what floats above the
      page is raised.
- [ ] Each fact appears once on the page and has one home page.
- [ ] Icons come in a few fixed sizes (for example 16 / 20 / 24 px) with one stroke weight, optically centred next
      to text.

## 3. Type

- [ ] Every size is on one closed scale, with no half pixels and only a few size levels in any one view.
- [ ] Body line-height is about 1.5 and headings are tighter. Text survives line-height 1.5 and letter-spacing
      0.12 em.
- [ ] Reading text runs 45-90 characters per line, and 80 at most for AAA.
- [ ] Numbers that update or line up use tabular figures and are right-aligned in columns, with digits grouped and
      units shown.
- [ ] Text is sized in rem or em, and at 200 % zoom nothing is cut off or overlaps.
- [ ] Long strings truncate with an ellipsis and show the full value on hover or focus. There are no mid-word cuts and
      no overflow.
- [ ] Long unbroken strings inside text that must stay readable (chat, logs, paths) wrap with
      `overflow-wrap: anywhere`. Code scrolls inside its own box. Nothing widens its column.

## 4. Colour and contrast

- [ ] Text is 4.5:1, large text 3:1, and icons, input borders, focus rings and chart marks 3:1. This holds in both
      themes, on the real background (including over images and tints), and for placeholders.
- [ ] Status is never carried by colour alone: every status colour comes with text or an icon.
- [ ] Each meaning has one colour across the product, and values are coloured through one threshold helper.
- [ ] Nothing is coloured by index, and no new hues are introduced inline.
- [ ] In dark mode, roles are remapped (not inverted), depth is shown by lighter surfaces, no hex is hard-coded, and
      borders stay visible.

## 5. States

- [ ] Every interactive element has default, hover (under `@media (hover: hover)`), focus-visible, pressed and
      disabled, plus selected and loading where they apply, all from shared styles.
- [ ] Hover never fades the element, since that reads as disabled. Static things have no hover and no pointer cursor.
- [ ] There is one selected style, exposed with `aria-pressed`, `aria-current` or `aria-selected`.
- [ ] Loading never shows "no data" or confident zeros. Skeletons appear only for waits over about 1 s, in the page's
      own shapes.
- [ ] Empty states say why and offer the one next action, and zero values say something true.
- [ ] Errors say what happened and how to fix it, keep the input and offer a retry, with no codes or stack traces.
- [ ] Background work that outlives the page has a persistent indicator.
- [ ] Destructive actions use an in-app dialog that names the object and the count, with undo where possible.
- [ ] In dialogs, focus moves in and is trapped, Esc and Cancel close them, and focus returns to the trigger.
- [ ] Counts match what a click shows. No raw ISO dates, enums, snake_case or IDs appear on screen.

## 6. Forms

- [ ] One column, visible labels above fields, no placeholder-only labels, and optional fields marked.
- [ ] Every field has the right `type`, `inputmode` and `autocomplete`.
- [ ] Validation happens on blur (not while typing), errors clear as soon as the input is valid, and submit validates
      everything.
- [ ] Each error sits next to its field in text with an icon or border, and a summary on submit links to each field.
- [ ] No "invalid", "please", "sorry", "oops" or blame, and messages reuse the label's words.
- [ ] Paste works in every field, password managers work, there is no text CAPTCHA, and nothing is asked twice in
      one flow.
- [ ] There is one primary button, named for the outcome, which shows a busy state and blocks double submits.

## 7. Motion

- [ ] Every animation explains a change, and none carries information alone.
- [ ] Durations come from a few tokens within about 100-500 ms. Exits are shorter than entrances, with ease-out in
      and ease-in out.
- [ ] Only `transform` and `opacity` animate, and nothing waits on an animation to accept input.
- [ ] `prefers-reduced-motion: reduce` removes movement, parallax, zoom and autoplay. Test it in the browser's
      rendering settings or in the operating system.
- [ ] Anything moving by itself for over 5 s can be paused, and nothing flashes more than 3 times a second.
- [ ] Content visible at rest is in its final state, with no half-played reveals on load.

## 8. Accessibility (WCAG 2.2 AA)

- [ ] With the keyboard only, every action is reachable, the order follows the meaning, there are no traps, and a
      skip link leads to `<main>`.
- [ ] Focus is visible on everything, with about a 2 px ring at 3:1, and never hidden under sticky headers or
      banners.
- [ ] Composite widgets (radio groups, tabs, grids) are one tab stop with arrow keys inside.
- [ ] Targets are at least 24 x 24 CSS px or spaced as 2.5.8 allows, and 44 x 44 on touch and for primary controls.
- [ ] Every control has an accessible name containing its visible label. Icon-only buttons are labelled, decorative
      icons are hidden, and states are exposed (`aria-pressed`, `aria-expanded`, `aria-current`, `aria-checked`).
- [ ] There is one `<h1>`, headings are in order, landmarks are present, and the `lang` attribute is set.
- [ ] Status messages and toasts are announced through `role="status"` or `aria-live`, without moving focus.
- [ ] Hover and focus pop-ups close with Esc, can be hovered and stay put. Dragging has a click alternative.
- [ ] Content reflows at 320 CSS px with no sideways scrolling and works at 200 % zoom.
- [ ] Spot-check with a screen reader: NVDA on Windows, VoiceOver on macOS and iOS, TalkBack on Android, Orca on
      Linux.

## 9. Copy

- [ ] Each action has one verb across the product, and the same action keeps its label, icon and place.
- [ ] Buttons say what happens, in sentence case. Dialog buttons repeat the verb and never say "OK" or "Yes".
- [ ] There is one casing style and one contraction style, no developer words, and numbers and dates are formatted
      for people.
- [ ] The first screen says who it is for and what it does, in plain words.

## 10. Responsive and touch

- [ ] There is no horizontal overflow and no overlap from 320 px up through phone, tablet and desktop widths (for
      example 390, 768, 1024, 1280 and 1440 px). Check a fresh load at each.
- [ ] Wide tables, code and charts scroll inside their own container.
- [ ] Grid and flex children holding wide content have `min-width: 0`.
- [ ] Every `clamp()` minimum fits a 320 px screen.
- [ ] Nothing depends on hover, and main actions sit in thumb reach, clear of the home indicator.
- [ ] Two buttons on a phone sit in equal columns or stack full width, with one primary.

## 11. Verification

- [ ] You rendered it and looked at a phone width and a desktop width, light and dark, with real data and with thin
      or empty data. Screenshots are attached to the hand-off.
- [ ] A view that shows live data (a chat, transcript, log, terminal or file list) was fed the worst real input, not
      samples: the largest real file, the longest unbroken path or URL, and the real program it wraps instead of a
      stand-in. You selected and copied text, scrolled, and restarted the process behind it once. Sample data
      rarely has the long lines, huge files and odd states that real use brings.
- [ ] A fresh agent that had not seen the work judged the screenshots, and the copy got a cold read (the cold-read
      skill) before a person sees it.
- [ ] Heavy checks (builds, headless browsers) ran one at a time (the laptop-safe skill).
