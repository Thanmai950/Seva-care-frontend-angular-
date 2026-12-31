# Notes for whoever changes this code

- The server decides every hospital rule. The website only shows and asks.
- `shared/` is a copy of the server's `src/core`. Change it there, then run `npm run shared`. Apart from types, only `brand`, `format`, `groups`, `guide`, `icons`, `initials`, `later`, `tests`, `vitals` and `words` may be used in screens. `index`, `kernel`, `seed` and `store` belong to the preview build: they pull in zod, which breaks the page's security policy.
- Standalone components, signals, no zone. A screen reads with `load(...)` and changes things with a `doer()`.
- Money is whole paise, times are milliseconds, days are Indian calendar days.
- Text that patients, attenders or ward support see needs all four languages. Desk screens are in English. Labels match the Android app word for word.
- Colours and sizes come from `src/styles.css`: a dark green head with the one number that matters, a white sheet, warm rows with round icons. Lime marks the main button and the next step, coral marks what is late or urgent; do not use either for decoration.
- `sc-face` shows a person's initials.
- No inline scripts and no outside addresses: the server sends a strict content security policy.
- After a change: `npm run check`, and `npm run test:screens` if a screen changed. It also checks accessibility.
