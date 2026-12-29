# SevaCare website

The website of SevaCare, a hospital ERP for everyone in a hospital, from patients and their attenders to doctors, nurses, every desk, the board and the chairman. Written in Angular 22. It works on phones, tablets and computers, and can be added to a home screen.

- Server: [Seva-care-backend-](https://github.com/Thanmai950/Seva-care-backend-) (Node, PostgreSQL, Firebase)
- Android app: [Seva-care-android-](https://github.com/Thanmai950/Seva-care-android-) (Kotlin, Jetpack Compose)

## Try it

You need Node 24. Clone this repository and the server next to each other.

```sh
cd Seva-care-backend- && npm install && npm run demo          # a sample hospital at http://localhost:4000
cd ../Seva-care-frontend-angular- && npm install && npm start  # the website at http://localhost:4200
```

Press **Sign in** and choose any sample person. Everything in the sample is invented.

`npm run build:preview` makes `dist-preview/site`: the whole website with a sample hospital inside, which needs no server. It can also show how an empty hospital is set up.

## Use it for a hospital

`npm run build` makes `dist/browser`. The server shows it when `WEB_DIR` points to that folder, and the server's Docker image builds it by itself. Notifications, payments and text messages are set up on the server; see its README.

## Who sees what

| Who | What they get |
| --- | --- |
| Chairman | Today, approvals above a limit they set, reports, board votes, salaries, people, spending |
| Board member | Today, reports without patient names, votes |
| Administrator | Setup, staff, rota, leave, salaries, spending, smaller approvals, reports |
| Doctor, nurse | Patients, orders, theatre, tasks, own hours, shifts and leave |
| Front desk, billing, insurance, pharmacy, lab, ward support | Their own desk, tasks, shifts, leave and payslips. The front desk also has bookings and emergency admission; the lab has the blood bank |
| Patient, attender | Journey, bill, saved insurance, health record, help, family access |

Without internet, nurses and doctors can still open the patients they opened in the last 12 hours and save readings, notes, doses and finished tasks. The device sends them once when the internet returns. Signing out clears the device.

## How it is arranged

| Folder | What is in it |
| --- | --- |
| `src/app/core/` | Who is signed in, talking to the server, offline work, notifications |
| `src/app/ui/` | The building blocks of every screen |
| `src/app/features/` | The screens, one folder for each part of the hospital |
| `src/styles.css` | Colours, type and spacing |
| `shared/` | A copy of the server's rules, words and icons, for types and for the preview. Not edited here |
| `e2e/` | 24 journeys through the real website, with several people signed in at once |

```sh
npm run check         # types and templates
npm run test:screens  # in Chrome, against a fresh demo server; BASE says where, PREVIEW_URL also tries setting up a hospital
npm run shared        # after a change in the server: copy its rules again
```
