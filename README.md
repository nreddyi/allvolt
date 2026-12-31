# Allvolt

One app. Every EV charger. ("Allvolt" is a working name.)

| Folder | What it is |
|---|---|
| `mobile/` | The app for Android and iPhone (React Native, Expo, TypeScript) |
| `backend/` | The server: stations, charging, accounts, and the web console for operators and admins |
| `prototype/` | The clickable design with all 17 screens. Its charging and payments are simulated |

## Run it on your computer

You need [Node.js](https://nodejs.org) 22 or newer.

**Terminal 1, the server**

```
cd backend
npm install
npm start
```

**Terminal 2, the app**

```
cd mobile
npm install
npm run web
```

The app opens in your browser at http://localhost:8081. The prototype is at http://localhost:3000.

## Run it on your phone

1. Install **Expo Go** from the Play Store or App Store.
2. In `backend`, make a copy of `env.example` named `.env`, set `ALLOW_PHONE=yes` and restart the server.
3. Connect the phone and computer to the same Wi-Fi.
4. In `mobile`, run `npm start` and scan the QR code.

If the phone says the server did not answer, allow Node.js through your computer's firewall.

## The web console

Operators and admins use http://localhost:3000/console. Make yourself an admin (choose your own email):

```
cd backend
npm run admin -- you@example.com
```

It prints a password once. Running it again gives a new one.

**To see an operator join:** you can play both sides with a pretend charging company.

1. In a third terminal: `cd backend`, then `npm run mock-operator`. It prints an address and a token.
2. Open the console in a private window and register a charging network.
3. Under Connection, enter the address and token, save, and run the check.
4. In your admin window, open Operators and approve it.
5. In the app, open Charging. The company's stations are there, and you can charge on them.
6. Back in the admin window, make a settlement.

## Live charger status

Without a Google key the app searches a saved list of about 1,900 real stations, which cannot say what is free right now. To turn on live status, follow [backend/README.md](backend/README.md). To try the same screens without a key, set `PRETEND_GOOGLE=yes`: the stations are then made up and labelled so.

## What works and what does not

| Works now | Not built yet |
|---|---|
| Chargers between two places, near a place or near you | Going live with a real network |
| Free and busy counts, where Google has them | Sign-in and accounts |
| Station details, saved stations and directions | Google and Apple sign-in |
| Vehicles, with fit, battery on arrival and suggested stops | Tax invoices |
| Map of stations (a drawing, not streets) | Street map |
| Time left on busy chargers, where a network shares it, and an alert while the app is open | Scanning a charger's QR code |
| Slot booking and price comparison (booking on the **test network** only) | EV ONE wallet, coupons |
| Start, watch, stop and bill a charge on a **test network** | Payment by UPI or card |
| Phone sign-in, activity totals and help requests | SMS for sign-in codes (codes appear in the server window) |
| Operator portal: connect a network over OCPI 2.2.1 | Push notifications |
| Admin dashboard: operators, charges, settlements, support | PostgreSQL and hosting |

Starting a real charge needs an agreement with at least one charging network. Until then the Charging tab uses a test network. Every screen that shows it is labelled, no electricity is delivered and no money is taken.

**To show it to someone:** open Charging, choose Test Station One, pick the fast charger and start. One second of real time is one minute of charging. Test Station Two shows a charger that refuses and one that never replies.

## Checks

Run `npm run check` and `npm test` in `backend` and in `mobile`. GitHub runs the same checks on every change.

## Data credits

Saved stations: © [Open Charge Map](https://openchargemap.org) contributors, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), simplified. Export of 27 December 2026.

Map drawing: main roads, rivers, lakes and coast from [Natural Earth](https://www.naturalearthdata.com) (public domain), simplified. No borders and no local streets.
