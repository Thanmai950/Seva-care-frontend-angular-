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

Press **Sign in** and choose any sample person, or type a number from the list below.

`npm run build:preview` makes `dist-preview/site`: the whole website with a sample hospital inside, which needs no server. It can also show how an empty hospital is set up.

The same sample is online at **https://thanmai950.github.io/Seva-care-frontend-angular-/** (GitHub Pages). Every push to `main` that passes the checks replaces it. It has no server: what a visitor types stays in their browser and is forgotten when the page is reloaded. It is not for real patients.

## Sample logins

Everyone in the sample hospital is invented. Sign in with a number below and the OTP **123456**, or choose Password and use **Seva@123**. Both work only when the server runs as the sample hospital, never at a real one.

**Showing it to someone:** open your account and press **Switch person** to go on as another sample person without signing out. What was done so far stays, so one patient can be followed from desk to desk. **Start the sample again**, at the end of the same list, puts everything back.

| Who | Name | Mobile number |
| --- | --- | --- |
| Chairman | Raghunath Pai | 90000 00001 |
| Board member | Sudha Raman | 90000 00002 |
| Administrator | Imran Sheikh | 90000 00003 |
| Doctor, surgery | Dr Meera Nair | 90000 00004 |
| Nurse | Lakshmi Prasad | 90000 00005 |
| Front desk | Kavya Reddy | 90000 00006 |
| Billing desk | Joseph Mathew | 90000 00007 |
| Insurance desk | Neha Kulkarni | 90000 00008 |
| Pharmacy | Ravi Teja | 90000 00009 |
| Lab and blood bank | Anita Das | 90000 00010 |
| Ward support | Manju Gowda | 90000 00011 |
| Patient, admitted, with insurance | Suresh Kumar | 90000 00012 |
| Attender, health and bills | Divya Suresh | 90000 00013 |
| Attender, bills only | Arun Suresh | 90000 00014 |
| Patient, seeing a doctor today | Asha Menon | 90000 00015 |
| Doctor, general medicine | Dr Arjun Rao | 90000 00016 |
| Doctor, children | Dr Fathima Begum | 90000 00017 |
| Doctor, heart | Dr Vikram Shetty | 90000 00018 |
| Board member | Zubeda Merchant | 90000 00019 |
| Board member | Thomas Kurian | 90000 00020 |
| X-ray and scan room | Salim Pasha | 90000 00021 |
| Radiologist, signs X-ray and scan reports | Dr Kiran Joshi | 90000 00022 |
| Pathologist, signs blood reports | Dr Leela Thomas | 90000 00023 |
| Ambulance driver, free now | Basava Naik | 90000 00024 |
| Ambulance driver, out on a trip | Yogesh Kumar | 90000 00025 |
| Insurance company, sample of Star Health | Farida Contractor | 90000 00026 |
| Insurance company, sample of HDFC ERGO | Mohit Bansal | 90000 00027 |

The insurance companies carry real names so a demonstration feels familiar. They are not connected and decide nothing here, and no real money moves.

Any other number signs in as a new patient.

## Blood reports, X-rays and scans

A doctor orders a test. The lab or the ward takes the sample and types the values, and high, low and dangerous ones are marked while typing. The scan room gives a time, asks the safety questions and adds the pictures. A pathologist or radiologist signs the report, and the patient follows each step on the phone and reads the report in plain words. The full flow is in the backend's README. The ranges are starting values for adults: each lab confirms its own under **Test ranges**.

## Ambulances and emergencies

**Emergency help** is on the first page, before signing in. It calls 108, which is an ordinary phone call and not a link, shows first aid and lists the nearest connected hospitals. Signed in, two presses send a request to the nearest one with a free ambulance. The front desk sends it, the driver has one screen with one big button, the emergency team sees who is coming and says where it waits, and the family follows every step. An ambulance can also be booked for a day and time. The full flow is in the backend's README.

## Use it for a hospital

`npm run build` makes `dist/browser`. The server shows it when `WEB_DIR` points to that folder, and the server's Docker image builds it by itself. Notifications, payments and text messages are set up on the server; see its README.

## Who sees what

| Who | What they get |
| --- | --- |
| Chairman | Today, approvals above a limit they set, reports, board votes, salaries, people, spending |
| Board member | Today, reports without patient names, votes |
| Administrator | Setup, staff, rota, leave, salaries, spending, smaller approvals, reports |
| Doctor, nurse | Patients, orders, theatre, tasks, own hours, shifts and leave |
| Front desk, billing, insurance, pharmacy, lab, ward support | Their own desk, tasks, shifts, leave and payslips. The front desk also has bookings the ambulances and emergency admission; the lab has the blood bank |
| Insurance company, sample hospital only | Claims to approve, question or refuse, and payments, one by one or together |
| Patient, attender | Journey, bill, saved insurance, health now and since birth, sharing the record with another hospital, help, family access |
| Ambulance driver | Trips: where to go, the next step, how the patient is; shifts, leave and payslips |
| Doctor at another hospital | One patient’s record at `/record`, with the code that the patient gives them, until the time the patient chose |

Without internet, nurses and doctors can still open the patients they opened in the last 12 hours and save readings, notes, doses and finished tasks. The device sends them once when the internet returns. Signing out clears the device.

## Security

- **Signed-in devices**, in the account, lists every phone and computer where the account is open, and signs out any of them.
- A computer where staff are signed in signs out by itself after 15 minutes without a touch, with a minute's warning. Work that was not sent stays saved. Families' phones and ambulance drivers are left alone.
- Printed papers open in a sandbox where no script can run. The sample on GitHub Pages carries its own content policy; at a hospital the server sends one.
- Signing out removes everything that was kept for offline use.

What the server does is described in the backend's README. To report a problem, see [SECURITY.md](SECURITY.md).

## How it is arranged

| Folder | What is in it |
| --- | --- |
| `src/app/core/` | Who is signed in, talking to the server, offline work, notifications |
| `src/app/ui/` | The building blocks of every screen |
| `src/app/features/` | The screens, one folder for each part of the hospital |
| `src/styles.css` | Colours, type and spacing |
| `shared/` | A copy of the server's rules, words and icons, for types and for the preview. Not edited here |
| `e2e/` | 33 journeys through the real website, with several people signed in at once |

```sh
npm run check         # types and templates
npm run test:screens  # in Chrome, against a fresh demo server; BASE says where, PREVIEW_URL also tries setting up a hospital
npm run test:money    # insurance and salaries, step by step for each role, against another fresh demo server
npm run shared        # after a change in the server: copy its rules again
```
