# Sources

This file lists every external claim in this skill and where it came from. The pages were last checked in December
2026. The wording in the skill is a summary, not a quote, except where marked. Re-check the standards yearly,
because WCAG 3 is moving.

## Accessibility standards

| Claim used | Source |
|---|---|
| WCAG 2.2 is a W3C Recommendation, dated 12 December 2024 (an editorial republication; first published October 2023). All success-criterion numbers, levels and thresholds used: 1.3.5, 1.4.1, 1.4.3 (4.5:1 and 3:1), 1.4.4 (200 %), 1.4.8 (AAA), 1.4.10 (320 CSS px), 1.4.11 (3:1), 1.4.12 (1.5, 2, 0.12 and 0.16), 1.4.13, 2.1.1, 2.1.2, 2.2.2 (5 s), 2.3.1 (3 flashes), 2.4.1, 2.4.3, 2.4.7, 2.4.11, 2.4.13 (2 px and 3:1, AAA), 2.5.3, 2.5.5 (44 px, AAA), 2.5.7, 2.5.8 (24 px and its exceptions), 3.1.1, 3.3.1, 3.3.3, 3.3.7, 3.3.8, 4.1.2 and 4.1.3. Large text is 18 pt, or 14 pt bold. | https://www.w3.org/TR/WCAG22/ |
| The WCAG 2.1 and 2.2 editorial updates were published on 12 December 2024. | https://www.w3.org/WAI/news/2024-12-12/wcag2updates/ |
| WCAG 3.0 is still in development as a Working Draft, not a Recommendation. | https://www.w3.org/WAI/ |
| 1.4.3 exceptions (inactive controls, decoration, logotypes). Placeholder text must meet contrast. Ratios are not rounded, so 4.47 fails. | https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html |
| 1.4.8 (AAA): line spacing at least space-and-a-half within paragraphs, and a width of no more than 80 characters or glyphs (40 for CJK). | https://www.w3.org/WAI/WCAG22/Understanding/visual-presentation.html |
| 2.5.8: why 24 px, why larger is encouraged, the 24 px circle spacing test, the inline-link exception, and aiming for 2.5.5 on important controls. | https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html |
| 2.4.11: sticky headers and footers, non-modal dialogs and cookie banners are the usual causes of hidden focus. | https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html |
| 3.3.8: copy-paste and password managers count as the helping mechanism, so blocking them fails. Typing the characters from a CAPTCHA is a cognitive function test. | https://www.w3.org/WAI/WCAG22/Understanding/accessible-authentication-minimum.html |
| A composite widget (radio group, tab list, grid) has one element in the tab sequence, and arrow keys move focus inside it (roving tabindex or `aria-activedescendant`). | https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/ |

This is arithmetic, not a source: CSS defines 1 pt as 4/3 px, so 18 pt = 24 px and 14 pt = 18.67 px. The yellow and
amber ratios in SKILL.md and craft.md were computed with the WCAG luminance formula (the snippet in `checklist.md`,
which cuts rather than rounds). On white: #FACC15 1.53, #FFC107 1.63, #F59E0B 2.14, #D97706 3.18. Under #111111
text: #FACC15 12.33, #FFC107 11.58, #F59E0B 8.79, #D97706 5.92.

## Platform guidelines

| Claim used | Source |
|---|---|
| Apple: iOS and iPadOS controls default to 44 x 44 pt. Use about 12 pt of padding around bezelled elements and 24 pt around bezel-less ones. iOS text defaults to 17 pt with an 11 pt minimum. Thin weights need larger sizes. | https://developer.apple.com/design/human-interface-guidelines/accessibility (readable through its JSON: https://developer.apple.com/tutorials/data/design/human-interface-guidelines/accessibility.json) |
| Apple Dark Mode: colours are not simple inversions. Base and elevated backgrounds, with elevated brighter. At least 4.5:1, and strive for 7:1 for custom colours in small text. Dim images with white backgrounds. Icons may need a border in dark. Avoid hard-coded colours. | https://developer.apple.com/design/human-interface-guidelines/dark-mode (JSON as above, `dark-mode.json`) |
| Apple Motion: add motion purposefully, and never as the only carrier of information. Avoid motion on interactions that happen often. Do not make people wait for an animation to complete before they can act (quoted in part). | https://developer.apple.com/design/human-interface-guidelines/motion (JSON as above, `motion.json`) |
| Android: touch targets are at least 48 x 48 dp. | https://developer.android.com/guide/topics/ui/accessibility/apps |
| Material 3 easing curves: standard 0.2, 0, 0, 1; emphasized decelerate 0.05, 0.7, 0.1, 1; emphasized accelerate 0.3, 0, 0.8, 0.15. Duration tokens run from short1 (50 ms) to extraLong4 (1000 ms), and duration grows with the area travelled. | https://github.com/material-components/material-components-android/blob/master/docs/theming/Motion.md |
| Material dark theme: dark grey instead of black (better shadows, less eye strain with light text). Elevation is shown by lighter overlays, now tonal surfaces. | https://github.com/material-components/material-components-android/blob/master/docs/theming/Dark.md |

## Research and practice

| Claim used | Source |
|---|---|
| Law definitions and takeaways (Fitts, Hick, Miller, Jakob, Doherty 400 ms, Tesler, Peak-end, Goal-gradient, Zeigarnik, Von Restorff, Serial position, Aesthetic-usability, Postel, Gestalt laws). Misuse notes: Hick, "don't simplify to the point of abstraction"; Miller, "don't use the magical number seven to justify unnecessary design limitations" (short quotes); aesthetics "can mask usability problems"; purposeful delay. | https://lawsofux.com/ and its pages /hicks-law/, /fittss-law/, /millers-law/, /jakobs-law/, /doherty-threshold/, /teslers-law/, /peak-end-rule/, /aesthetic-usability-effect/ |
| Response-time limits of 0.1 s, 1 s and 10 s, and percent-done indicators for long waits. | https://www.nngroup.com/articles/response-times-3-important-limits/ |
| Animation durations of 100-500 ms: about 100 ms for simple feedback, 200-300 ms for larger changes, up to 400 ms for big moves, and 500 ms starts to drag. Ease-out in, ease-in out. Exits shorter. Frequent animations shorter. | https://www.nngroup.com/articles/animation-duration/ |
| Skeleton screens, spinners and progress bars by wait length: none under 1 s, a skeleton for full pages at 2-10 s, a spinner for one module, a progress bar over 10 s. | https://www.nngroup.com/articles/skeleton-screens/ |
| Placeholders as labels harm usability, so use visible labels outside the field. | https://www.nngroup.com/articles/form-design-placeholders/ |
| Error-message guidelines: visible, near the problem, plain language, constructive, keep the input, no blame. | https://www.nngroup.com/articles/error-message-guidelines/ |
| Inline validation: validate on blur, not while typing. Once in error, re-validate on each keystroke so it clears. Validate fixed-length fields when complete. No premature errors. | https://baymard.com/blog/inline-form-validation |
| Error messages: next to the field and in a summary at the top, with the same text in both. Say what went wrong and how to fix it. Avoid "please", "sorry", "valid" and "invalid", "oops" and blame. Keep all answers. | https://design-system.service.gov.uk/components/error-message/ |
| Buttons: sentence case, describing the action ("Save and continue", "Add another address"). One default button per page. Warning buttons only for serious destructive actions, and red not relied on alone. Prevent double submits. | https://design-system.service.gov.uk/components/button/ |
| Line length of 45-90 characters, including spaces. | https://practicaltypography.com/line-length.html |
| Line spacing of 120-145 % of the point size (print). | https://practicaltypography.com/line-spacing.html |
| Modular scale ratios: major second 1.125, minor third 1.2, major third 1.25, perfect fourth 1.333, and others. | https://www.modularscale.com/ |
| A 12-step colour scale and the job of each step. | https://www.radix-ui.com/colors/docs/palette-composition/understanding-the-scale |
| An 8-point grid for dimensions, padding and margins, with a 4-point baseline for text. | https://spec.fm/specifics/8-pt-grid |
| Animate `transform` and `opacity`, avoid properties that trigger layout, and use `will-change` sparingly. | https://web.dev/articles/animations-guide |

## Web platform (MDN)

| Claim used | Source |
|---|---|
| The default browser font size is usually 16px (`1em` with no font-size set on any ancestor). | https://developer.mozilla.org/en-US/docs/Web/CSS/font-size |
| `prefers-reduced-motion`: `reduce` means minimise non-essential motion, and gentler effects such as fades can replace movement. | https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion |
| `hover: hover` and `hover: none`. | https://developer.mozilla.org/en-US/docs/Web/CSS/@media/hover |
| `:focus-visible` against `:focus`, and do not remove focus styles. | https://developer.mozilla.org/en-US/docs/Web/CSS/:focus-visible |
| `font-variant-numeric: tabular-nums`. | https://developer.mozilla.org/en-US/docs/Web/CSS/font-variant-numeric |
| `inputmode` picks the virtual keyboard and enforces no validation. | https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/inputmode |
| `color-scheme: light dark` switches form controls, scrollbars and canvas. | https://developer.mozilla.org/en-US/docs/Web/CSS/color-scheme |

## Checked and left out

- Material's exact dark surface colour and its on-dark text opacities: the Material 2 page is rendered by script and
  could not be read, so only the "dark grey, not black" rule from the Android docs is used.
- Material 3's touch-target page (m3.material.io) is also rendered by script, so the Android 48 dp figure is used
  instead.
- Letter-spacing rules for display and all-caps text, colour-blindness prevalence figures, and the coverage of
  automated accessibility tests are common in practice but were not verified, so they are not stated.
- Body sizes for dense app screens (such as 14 px), line-heights for headings and display text, and counts such as
  how many sizes, weights or durations a product should have are common practice but not from a cited source. The
  skill gives the direction without a number.
- The type-scale ratio advice (1.125-1.2 for dense apps, 1.25-1.333 for marketing) is this skill's guidance, built on
  the modular-scale ratios, not a quoted standard.
- Example scales (spacing 4 / 8 / 12 / 16 / 24 / 32 / 48 / 64 / 80, radii 4 / 8 / 12 / 16, icon sizes 16 / 20 / 24,
  test widths 390 / 768 / 1024 / 1280 / 1440) are illustrations on the 8-point grid and common screen widths, not
  requirements. Only 320 px is a standard (WCAG 1.4.10).
