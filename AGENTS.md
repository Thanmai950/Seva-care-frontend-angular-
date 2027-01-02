# Notes for whoever changes this code

- The server decides every hospital rule. The website only shows and asks.
- `shared/` is a copy of the server's `src/core`. Change it there, then run `npm run shared`. Apart from types, only `brand`, `format`, `groups`, `guide`, `icons`, `initials`, `later`, `qr`, `tests`, `vitals` and `words` may be used in screens. `index`, `kernel`, `seed` and `store` belong to the preview build: they pull in zod, which breaks the page's security policy.
- Standalone components, signals, no zone. A screen reads with `load(...)` and changes things with a `doer()`.
- Money is whole paise, times are milliseconds, days are Indian calendar days.
- Text that patients, attenders or ward support see needs all four languages. Desk screens are in English. Labels match the Android app word for word.
- Colours and sizes come from `src/styles.css` and follow the owner's Stitch design of 31 December: emerald `#0b4f4a`, mint, white cards on `#f7faf9`, pill buttons, a white menu. Emerald cards hold the one thing that matters now, coral is the step being waited for, dark red is what is late, dangerous or unpaid. Do not use either for decoration. No doctor star ratings and no ABHA claims: they are not built.
- `sc-face` shows a person's initials.
- No inline scripts and no outside addresses: the server sends a strict content security policy.
- After a change: `npm run check`, and `npm run test:screens` if a screen changed. It also checks accessibility.
- Security that must stay: nothing from the server goes into a page as HTML, printed papers open in a sandbox, signing out clears everything kept on the computer, and a computer left by staff signs out after 15 minutes (`core/idle.ts`). Drivers and families are left alone.
