# Allvolt backend

Finds charging stations for the app. See the [main README](../README.md) for how to run everything.

It has two sources of stations:

- **Google Maps**, when a key is set. Searches any address and shows how many chargers are free, where Google knows.
- **A saved list** of real stations, when there is no key. It is not live and knows cities and larger towns only.

## Turn on live search

1. In Google Cloud (https://console.cloud.google.com) create a project and add a billing account. Google charges your account if you go over the free amount.
2. Enable these two APIs for the project: **Places API (New)** and **Routes API**.
3. Create an API key and restrict it to those two APIs.
4. In the terminal, make your settings file and open it:
   - Windows: `copy env.example .env` then `notepad .env`
   - Mac: `cp env.example .env` then `open -e .env`

   Paste the key after `GOOGLE_MAPS_API_KEY=` and save.
5. Stop the server and run `npm start` again. The terminal should say "Live search is on".

Keep `.env` private. Do not paste the key into a chat or upload it to GitHub.

## Cost control

- A search near a place, or opening one station, makes 1 paid request. Each saved Google station makes 1 each time the Saved screen loads. A search between two places makes 2 to 5, depending on distance.
- `DAILY_GOOGLE_LIMIT` in `.env` stops the server at that many requests per day (100 to start).
- Also set a budget alert and a request quota in Google Cloud, so there is a second limit.

## Google's rules this follows

- Results are never saved. Every search is fresh.
- Results are shown as a list credited to Google Maps, not drawn on the app's own map. To show them on a map, it must be a Google map.
- Google's wording on credits differs between its pages: some ask for the Google logo when no map is shown. This version uses the text "Google Maps". Check the current policy before launch.
- A public app also needs its own terms of use and privacy policy that refer to Google's.

## What is in here

| File | What it does |
|---|---|
| `src/server.ts` | Starts the server and reads `.env` |
| `src/app.ts` | The web addresses the app calls, and input checks |
| `src/budget.ts` | The daily limit |
| `src/sources/google.ts` | Talks to Google and converts its replies |
| `src/sources/savedList.ts` | Searches the saved list |
| `src/types.ts` | The common station format, and what every data source must provide |
| `data/` | The saved station list and city positions |
| `test/` | Automatic tests. Run with `npm test`. They use a stand-in for Google and cost nothing |

To add a charging network later, write one new file in `src/sources/` that provides the same functions as `google.ts`.

| Address | Returns |
|---|---|
| `/api/health` | Which source is in use, and Google requests left today |
| `/api/stations/near?place=Madhapur, Hyderabad` | Stations near a place |
| `/api/stations/near?lat=17.44&lng=78.38` | Stations near a position |
| `/api/stations/between?from=Hyderabad&to=Vijayawada` | Stations along the way |
| `/api/stations/saved/149524` | One station |

## Charging

The server owns every charge, so closing the app or restarting the server does not lose one.

| Rule | How it is kept |
|---|---|
| One charge per driver, and per charger | The database refuses a second one |
| Tapping start twice does not start twice | Each attempt has its own id |
| No bill when a charger does not start | The hold is released |
| No answer from a charger | The server asks what happened before telling the driver |
| Never more than the driver agreed | It stops at the limit, and the bill is capped |
| Payment trouble at the end | Retried with the same fixed amount, and taken once |

| Address | Does |
|---|---|
| `POST /api/devices` | Registers an app and returns its secret |
| `GET /api/charging/networks` | Networks, stations and chargers |
| `GET /api/charging/quote` | What an amount buys |
| `POST /api/sessions` | Starts a charge |
| `GET /api/sessions`, `GET /api/sessions/ID` | Your charges |
| `POST /api/sessions/ID/stop` | Stops a charge |

**To connect a real network:** write a class with the functions in `ChargingNetwork` (`src/charging/types.ts`) that talks to its OCPI address, and add it in `src/server.ts`. Real networks also need a real `Payments` class. The server refuses to mix test and real.

`TEST_NETWORK=no` in `.env` turns the test network off. It is off by default when `NODE_ENV=production`.

**Still needed before real charges:** sign-in (each installed app now counts as one person), PostgreSQL in place of the single database file, a real payment company, tariffs with time or parking fees, and staff tools for charges that go wrong.

## Before putting it online

It only accepts visitors from your own computer, or your Wi-Fi with `ALLOW_PHONE=yes`. A public version needs sign-in, HTTPS and hosting.

The saved list in `data/stations.json` is © Open Charge Map contributors, CC BY 4.0, simplified.
