# MotoGPZero

MotoGP, Moto2 and Moto3 results, standings and race replays on a map of the circuit. It records laps live from the public timing feed, so every race it has followed can be replayed as it really went.

![Dashboard](ui-dashboard.png)

## Features

- **Live timing**: order, gaps, last laps and pit stops while a session runs
- **Recorder**: runs in the server and stores the laps of every live session, with no browser open
- **Replay**: recorded races play back from the measured laps, with overtakes and gaps, at 1× to 20×. Other races play a clearly marked estimate
- **Track map**: zoom, pan, full screen; select a rider from the map
- **Lap chart, lap times, key moments**: for recorded sessions, with a two-rider comparison as a chart or a table
- **Race facts and grid to finish**: for every race, from the published results
- **Rider details**: result, best lap where known, average or top speed, championship position
- **Standings**: riders, teams, constructors
- **Links**: `/?session=<id>` opens a session directly

Keyboard: `Space` play or pause, `↑` `↓` rider, `1`–`0` rider by position, `G` gap or interval, `L` names, `?` help.

## Run it

Needs Node 20.19 or later; 24 is recommended (`nvm use` reads `.nvmrc`).

```bash
npm install
npm run dev
```

Open [http://localhost:3001](http://localhost:3001). With Docker: `docker compose up --build`, same address.

| Command | What it does |
|---------|--------------|
| `npm run dev` / `build` / `start` | Development server, production build, production server (port 3001) |
| `npm run lint` / `typecheck` / `test` | ESLint, TypeScript, Vitest |
| `npm run tracks` | Rebuild `src/data/tracks.json` from OpenStreetMap |

| Variable | Default | |
|----------|---------|--|
| `MOTOGP_API_BASE_URL` | the public MotoGP API | Must end in `/v1` |
| `RECORD_LIVE` | on | `off` disables the recorder |
| `DNS_FALLBACK` | on | When the system cannot resolve the data services, the server asks an encrypted public resolver (Cloudflare, then Google) for those few host names. `off` disables it |
| `DATA_DIR` | `./data` | Where recorded laps are kept, one small JSON file per session |

Docker Compose keeps recordings in the `laps` volume.

## Recording races

Leave the server running during a race weekend. It checks the feed once a minute, and every three seconds while a session is running. If it is down for part of a race, the missing laps are shown as "not recorded" and are never made up. At least 80% of a race must be recorded for it to replay from measured laps.

Races held before you started the app cannot be recorded. Run a single instance: two would record the same session twice.

## Where the data comes from

| Data | Source |
|------|--------|
| Calendar, results, grid, records, standings, live timing | MotoGP API (Pulselive), the one motogp.com uses without login. Undocumented: it can change without notice |
| Lap times | Recorded by this app from live timing |
| Circuit outlines | © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, ODbL |

The official timing PDFs are deliberately not used, because their notice forbids reproduction.

### Limits worth knowing

- No positions on track are published. Within a lap the replay interpolates, and during a live race the map shows gaps to the leader.
- The estimate runs every rider at constant pace from the grid to the final result. Its overtakes are not real, and the app says so.
- Sector times, tyres and race direction messages are not in the feed.
- Standings are always the latest of the season, even when you open an earlier race.
- Finish-line positions come from OpenStreetMap or from the official circuit diagrams. Those of Termas de Río Hondo and Buddh are unverified.

MotoGPZero is an unofficial project, not associated with MotoGP or Dorna Sports.

See [SPECS.md](SPECS.md) for the design notes.
