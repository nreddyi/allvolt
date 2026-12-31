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

## Try it without a key

Set `PRETEND_GOOGLE=yes` in `.env` and start the server. The code that talks to Google then gets its answers from `src/mockGoogle.ts`, in Google's format. All stations and free counts are made up, every name starts with "Demo Charger", and the app shows a "Pretend Google Maps" label. A real key switches it off, and a production server ignores it.

`npm run mock-google` runs the same thing as its own server on port 4100, for trying requests by hand:

```
curl -X POST http://localhost:4100/v1/places:searchText -H "X-Goog-Api-Key: any" -H "X-Goog-FieldMask: places.id,places.displayName,places.evChargeOptions" -H "Content-Type: application/json" -d '{"textQuery": "EV charging station near Hyderabad"}'
```

It covers station search, station details and routes. It does not draw maps, and its routes are straight lines. It follows Google's format as documented, but was not compared with real replies, so still test with a real key before launch.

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

## Operators and OCPI

Operators register in the console and give an OCPI 2.2.1 versions address and a token. `src/ocpi/` reads their locations, tariffs and sessions, sends start and stop commands, and accepts updates at `/ocpi`.

| Supported | Not yet |
|---|---|
| Reading locations, tariffs and sessions | The OCPI credentials handshake: both sides enter tokens by hand |
| Start and stop commands and their results | Updates to locations and tariffs sent to us: they are re-read every 30 seconds |
| Session updates and final records (CDRs) sent to us | Prices with time, parking or fixed fees: those chargers are left out |

An operator can be `pending`, `sandbox` (drivers see it, marked as testing, no money) or `suspended`. `live` is refused until real payments exist: write a class for `Payments` in `src/charging/types.ts` and use it in `src/server.ts`. The server refuses to mix test payments and real networks.

For a network without OCPI, write a class for `ChargingNetwork` in the same file.

## Security

- Operator tokens are encrypted. Passwords, sign-in codes and login tokens are stored only as hashes.
- Operator addresses must use https and cannot point inside your own network.
- Operators can only see and update their own charges.
- What staff do is kept in the activity log.
- `secret.key`, `allvolt.db` and `.env` hold private data. Git ignores them. Losing `secret.key` means operators must enter their tokens again.

`TEST_NETWORK=no` in `.env` turns the test network off. It is off by default when `NODE_ENV=production`.

**Still needed before real charges:** a payment company, an SMS company, PostgreSQL in place of the single database file, refunds, tax invoices, a "forgot password" step in the console, and an outside security review.

## Before putting it online

It only accepts visitors from your own computer, or your Wi-Fi with `ALLOW_PHONE=yes`. With `NODE_ENV=production` it refuses to start without `PUBLIC_URL` (https) and `APP_SECRET`. Behind a proxy, set Express's `trust proxy`, or all visitors share one request limit.

The saved list in `data/stations.json` is © Open Charge Map contributors, CC BY 4.0, simplified.
