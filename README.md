# Allvolt

One app. Every EV charger. ("Allvolt" is a working name.)

| Folder | What it is |
|---|---|
| `mobile/` | The app for Android and iPhone (React Native, Expo, TypeScript) |
| `backend/` | The server that finds charging stations (Node.js, Express, TypeScript) |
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

## Live charger status

Without a Google key the app searches a saved list of about 1,900 real stations, which cannot say what is free right now. To turn on live status, follow [backend/README.md](backend/README.md).

## What works and what does not

| Works now | Not built yet |
|---|---|
| Chargers between two places, near a place or near you | Starting, stopping and paying for a charge |
| Free and busy counts, where Google has them | Sign-in and accounts |
| Station details, saved stations and directions | Map view |
| Vehicles, with fit and battery on arrival | Activity history and invoices |
| | Admin dashboard and operator portal |

Starting a charge needs an agreement with at least one charging network. The app says this openly and never shows invented charging data.

## Checks

Run `npm run check` and `npm test` in `backend` and in `mobile`. GitHub runs the same checks on every change.

## Data credits

Saved stations: © [Open Charge Map](https://openchargemap.org) contributors, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), simplified. Export of 27 December 2026.
