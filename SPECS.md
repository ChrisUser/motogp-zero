# MotoGPZero - Live MotoGP Race Dashboard

> A real-time MotoGP race visualization dashboard that shows results, standings and live timing, records laps live, and replays the races it has recorded during Grand Prix weekends.

## Reference Projects

| Project | What to steal |
|---------|---------------|
| [Vasolix/MotoGP-API](https://github.com/Vasolix/MotoGP-API) | TypeScript wrapper for Pulselive API, full type definitions |
| [robschmitt/MotoGP-API](https://github.com/robschmitt/MotoGP-API) | API endpoint documentation |
| [fabricepipart/mgp-timings](https://github.com/fabricepipart/mgp-timings) | Lap time extraction patterns |
| [bacinger/f1-circuits](https://github.com/bacinger/f1-circuits) | GeoJSON track outlines for shared circuits |
| FormulaZero (our F1 project) | Architecture, canvas track rendering, replay engine |

---

## Tech Stack

| Layer | Technology | Why |
|-------|-----------|-----|
| **Framework** | Next.js 16 (App Router) | SSR, file-based routing, API routes for proxy |
| **Language** | TypeScript | Type safety for complex data models |
| **Styling** | Tailwind CSS 4 | Rapid dark-theme styling, responsive |
| **Track Renderer** | HTML Canvas (2D) | High-perf rendering of 25 riders at real-time updates |
| **State Management** | Zustand | Lightweight, perfect for real-time streams |
| **Data Fetching** | fetch through the app's own proxy, plus one polling hook for live timing | No extra dependency |
| **Storage** | One JSON file per recorded session | No database needed |
| **Package Manager** | npm | Node 24 |
| **Deployment** | Docker (self-host) | Full control, no cold starts |

---

## Data Source: MotoGP Pulselive API

**Base URL:** `https://api.motogp.pulselive.com/motogp/v1/`

Free, no authentication required. Undocumented but well-structured JSON API powering motogp.com. Historical data from 1949 to present.

### Endpoints Used

| Endpoint | Data | Use Case |
|----------|------|----------|
| `GET /results/seasons` | All seasons with UUIDs | Season selector |
| `GET /results/events?seasonUuid=X` | Events per season with circuit, dates, country | Event selector |
| `GET /results/categories?seasonUuid=X` | MotoGP, Moto2, Moto3 category UUIDs | Category filter |
| `GET /results/sessions?eventUuid=X&categoryUuid=X` | FP, Q, SPR, RAC sessions per event | Session selector |
| `GET /results/session/{id}/classification?test=false` | Full results: position, rider, team, time, gap, avg speed, points | Timing tower, results |
| `GET /motogp/v2/results/world-standings?season=X&category=X&type=rider\|team\|constructor` | Championship standings (the v1 endpoint answers 410) | Standings view |
| `GET /results/sessions/{id}` | One session with its event, category and document links | Deep links |
| `GET /timing-gateway/livetiming-lite` | Live timing: positions, lap times, gaps, pit status, team colors | Live timing tower |
| `GET /riders` | Next season's riders | Photos only, matched on `riders_api_uuid` |
| `GET /results/event/{id}/category/{id}/grid` | Starting grid positions | Grid overlay |

### Image CDN

**Base:** `https://photos.motogp.com/`

| Asset | URL Pattern |
|-------|-------------|
| Rider profile | `/riders/{a}/{b}/{uuid}/{year}/profile/main-{hash}.png` |
| Team logo | `/teams/{a}/{b}/{uuid}/main-picture.png` |
| Country flag | `/countries/flags/iso2/{CC}.svg` |

### Live Timing Data Fields

From `/timing-gateway/livetiming-lite`, an object `{ head, rider }`:
- `head`: `category`, `event_shortname`, `session_shortname`, `session_status_id` (`F` = finished), `num_laps`, `remaining`. The feed keeps the last session on air, so it is used only when these match the open session.
- `rider`: riders keyed by order. `rider_number` is a string, colours have no `#`, lap times read `1'29.271`.
- `last_lap` and `last_lap_time` are the latest completed lap. `num_lap` and `lap_time` are the best lap and its number.

### Lap recorder

`src/instrumentation.ts` starts one recorder per server process (`src/lib/server/recorder.ts`). Rules, in `src/lib/laps.ts`:
- A lap is measured when `last_lap` or `last_lap_time` changes. If the count jumps, the laps in between are stored with an unknown time.
- A lap counts as a pit lap when `on_pit` was seen at any point of it.
- When most riders' counts drop, the race was started again: recording starts over.
- The feed is matched to the results session by event short name, category and session name. Until that succeeds, laps are kept in memory.
- After a restart of the app, recording resumes from the file on disk.
- Polling: 60 s idle, 3 s during a session, longer after errors.

`/api/laps/{session id}` returns the recording, or `null`.

### Polling Strategy

The Pulselive API has no documented rate limits, but we should be respectful:

```
Every 5s, only around the scheduled time of the open session and while the tab is visible:
  - /timing-gateway/livetiming-lite
  - /api/laps/{session}

Once per session:
  - everything else
```

### Data Proxy

All requests go through Next.js API routes:
- `/api/motogp/[...endpoint]`: only the endpoints above, with validated parameters (`src/lib/server/allowlist.ts`)
- `/api/laps/[session]`: laps recorded by this server
- Upstream requests have timeouts, retries on network errors, and a bounded in-memory cache shared by all visitors. During an outage, expired answers are served for up to a day, except live timing

---

## UI Layout

From 1024px: timing on the left; on the right the track map with the replay bar, the selected rider, then analysis next to the standings. Analysis offers lap chart, lap times and key moments for recorded sessions, race facts and grid to finish for other races. Below 1024px the same panels sit behind four tabs: Timing, Track, Analysis, Standings.

---

## Behaviour

- **Replay** (`src/lib/replay.ts`): each rider is a series of (time, laps) points, one per recorded lap. Order, gaps and intervals at any moment come from comparing those series. A missed lap is placed by the moment the next one was seen. Riders stop at their last lap when they retire.
- **Estimate**: with less than 80% of the laps recorded, riders run at constant pace from the grid to their published result. The app labels it, rounds the gaps, and shows no lap times.
- **No spoilers**: while replaying, results, records and standings are covered until the finish.
- **Map, outside the replay**: riders are spaced by their gap to the leader, who sits on the finish line. Shown for races only.
- **Key moments** replace a race control feed, which has no public source.
- **Selection** is shared by table, map, standings and charts.

---

## Color Palette & Design System

### Theme: MotoGP Night Mode

```
Background:        #0a0a14 (deep dark)
Surface:           #141420 (card backgrounds)
Surface elevated:  #1e1e2e (hover states, selected items)
Border:            #2a2a3a (subtle dividers)
Text primary:      #f0f0f5 (high contrast white)
Text secondary:    #a3a3b5 (muted labels)
Accent:            #ff4b4b on text, #d40000 behind white text
Comparison:        #3987e5 and #d95926

Lap time colors:
  Purple (overall best):  #c084fc

Team colors: src/lib/teams.ts, or the live feed. Markers only, never text
```

### Typography

```
Headings:     Inter (sans-serif), bold
Body:         Inter (sans-serif), regular
Timing/Data:  JetBrains Mono (monospace) — all numerical/timing data
```

Smallest text: 11px in the interface, 10px for numbers inside map markers.

Motion is limited to the replay itself and state changes, and respects `prefers-reduced-motion`.

---

## Track Outlines

`src/data/tracks.json` is generated by `scripts/build-tracks.mjs`: OpenStreetMap raceway segments are stitched into the closed loop whose length matches the official one (all within 1.3%). Direction follows from the official left and right corner counts. The finish line is an OpenStreetMap node or is read off the official diagram; Termas and Buddh are unverified.

Types live in `src/types/motogp.ts`.

---

## Key Differences from FormulaZero (F1)

| Aspect | FormulaZero (F1) | MotoGPZero |
|--------|-----------------|------------|
| Data API | OpenF1 (3 req/s limit) | Pulselive (no documented limit) |
| Grid size | 20 cars | 25 riders |
| Live timing | Per-endpoint polling | Single live timing endpoint |
| Lap times | API | Recorded from live timing |
| Categories | F1 only | MotoGP, Moto2, Moto3 |
| Tire data | Compound + age | Not available in API |
| Telemetry | Speed, gear, throttle, brake | Not available (no onboard data) |
| Track maps | MultiViewer API | OpenStreetMap, bundled |
| Team radio | Audio clips via API | Not available |
| Pit stops | Dedicated endpoint | `on_pit` boolean in live timing |
| Championship | Separate standings endpoint | Built into API |

---

## Deployment

Self-hosted via Docker. No Vercel, no serverless.

```
Dockerfile          # Multi-stage: build Next.js, serve with node
docker-compose.yml  # Single service, port 3001
```

Port 3001 to avoid conflict with FormulaZero on 3000.

---

## Non-Goals (Out of Scope)

- No user authentication or accounts
- No backend database — all data from Pulselive API
- No betting or prediction features
- No video streams or MotoGP VideoPass integration
- No mobile native app — responsive web only
- No Vercel or serverless deployment
