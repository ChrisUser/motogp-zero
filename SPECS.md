# MotoGPZero - Live MotoGP Race Dashboard

> A real-time MotoGP race visualization dashboard that displays live timing, rider positions on track, telemetry, and race events during Grand Prix weekends.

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
| **Framework** | Next.js 15 (App Router) | SSR, file-based routing, API routes for proxy |
| **Language** | TypeScript | Type safety for complex data models |
| **Styling** | Tailwind CSS 4 | Rapid dark-theme styling, responsive |
| **Track Renderer** | HTML Canvas (2D) | High-perf rendering of 25 riders at real-time updates |
| **State Management** | Zustand | Lightweight, perfect for real-time streams |
| **Data Fetching** | SWR + custom polling hooks | Auto-refresh, stale-while-revalidate |
| **Package Manager** | npm (via npx) | Available on the system |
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
| `GET /results/standings?seasonUuid=X&categoryUuid=X` | Championship standings with points, wins, podiums | Standings view |
| `GET /timing-gateway/livetiming-lite` | Live timing: positions, lap times, gaps, pit status, team colors | Live timing tower |
| `GET /riders?category=X` | All riders with team, constructor, profile pics | Rider cards |
| `GET /riders/{uuid}` | Full rider detail: bio, stats, photos | Rider hover cards |
| `GET /results/event/{id}/category/{id}/grid` | Starting grid positions | Grid overlay |

### Image CDN

**Base:** `https://photos.motogp.com/`

| Asset | URL Pattern |
|-------|-------------|
| Rider profile | `/riders/{a}/{b}/{uuid}/{year}/profile/main-{hash}.png` |
| Team logo | `/teams/{a}/{b}/{uuid}/main-picture.png` |
| Country flag | `/countries/flags/iso2/{CC}.svg` |

### Live Timing Data Fields

From `/timing-gateway/livetiming-lite`:
- `rider_number`, `rider_name`, `rider_surname`, `rider_nation`
- `pos` — current position (1-25)
- `lap_time` — current/last lap time
- `last_lap_time` — previous lap time
- `gap_first` — gap to leader
- `gap_prev` — gap to rider ahead
- `num_lap` — current lap number
- `team_name`, `bike_name`
- `on_pit` — boolean, rider in pit
- `color`, `text_color` — team colors (hex)
- Session: `num_laps`, `session_status_id`, `remaining`

### Polling Strategy

The Pulselive API has no documented rate limits, but we should be respectful:

```
Every 5s:
  - /timing-gateway/livetiming-lite   (live timing — primary data)

Every 30s:
  - /results/session/{id}/classification  (updated classification)

Every 60s:
  - Weather data (if available from session metadata)

On session change only:
  - /results/events, /results/sessions, /riders
  - Track map data (circuit coordinates)
```

### Data Proxy

All requests go through Next.js API routes:
- `/api/motogp/[...endpoint]` → proxies to `api.motogp.pulselive.com`
- Caching: static data (seasons, events, riders) cached 5min; live timing cached 1s
- No CORS issues through server-side proxy

---

## UI Layout

```
+-------------------------------------------------------------------+
|  MotoGPZero          [Event: Mugello] [Session: Race]     [LIVE]  |
+-------------------------------------------------------------------+
|                          |                                        |
|   TIMING TOWER           |         TRACK MAP                     |
|                          |                                        |
|   P1  MM93  1:46.234     |     +--------------------------+      |
|   P1  JM36  +0.456       |     |                          |      |
|   P3  FB63  +1.234       |     |    [rider dots moving    |      |
|   P4  PA42  +2.567       |     |     on track outline]    |      |
|   P5  MB33  +3.891       |     |                          |      |
|   P6  JZ5   +5.123       |     +--------------------------+      |
|   ...                    |                                        |
|   P25 ...   +1 LAP       |   SELECTED RIDER DETAIL               |
|                          |   Lap: 1:46.234  Gap: +0.456          |
|                          |   Team: Ducati  Bike: Desmosedici      |
+--------------------------+----------------------------------------+
|                                                                   |
|  RACE CONTROL        | CHAMPIONSHIP STANDINGS  | WEATHER          |
|  > Red Flag          | 1. MM93 - 231 pts       | Air: 28°C       |
|  > Track clear       | 2. FB63 - 198 pts       | Track: 42°C     |
|  > Session started   | 3. JM36 - 187 pts       | Humidity: 45%   |
+-------------------------------------------------------------------+
```

### Responsive Breakpoints

| Breakpoint | Layout |
|-----------|--------|
| `>= 1440px` (Desktop XL) | Full 2-column layout as above |
| `>= 1024px` (Desktop) | 2-column, smaller track map |
| `>= 768px` (Tablet) | Stacked: timing tower, then track map, then panels |
| `< 768px` (Mobile) | Single column, tabbed navigation |

---

## Feature Specifications

### 1. Timing Tower (Left Panel)

The core MotoGP experience — a live leaderboard showing all 25 riders.

**Per rider row:**
| Element | Source | Details |
|---------|--------|---------|
| Position | live timing `pos` | P1-P25, animate position swaps |
| Rider number | live timing `rider_number` | #93, #36, etc. |
| Rider name | live timing `rider_surname` | 3-letter code or surname |
| Team color bar | live timing `color` | Left border = team hex color |
| Gap | live timing `gap_first` / `gap_prev` | Toggle between gap-to-leader and interval |
| Last lap time | live timing `last_lap_time` | Color: purple = best, green = PB, yellow = normal |
| Pit status | live timing `on_pit` | Pit lane indicator icon |

**Interactions:**
- Click a rider row to select them (highlights on track, shows detail)
- Smooth CSS transitions on position changes (rows slide up/down)

### 2. Track Map (Right Panel, Top)

A 2D overhead view of the circuit with animated rider positions.

**Track outline:**
- Primary: OpenStreetMap Overpass API for circuit coordinates (GeoJSON)
- Fallback: pre-built SVG outlines from Wikimedia Commons
- Cache per circuit

**Rider dots:**
- 25 colored circles, each = one rider
- Color = team color from live timing
- Rider number label next to dot
- Rider profile photo clipped inside dot
- Position interpolated from lap timing data

**Map controls:**
- Zoom in/out (scroll wheel, 0.5x to 10x)
- Pan (click-drag) with clamping
- Reset view, toggle labels, fullscreen

### 3. Rider Detail Panel (Right Panel, Bottom)

Shows details for the selected rider.

**Display:**
- Rider headshot, full name, number
- Team name, bike manufacturer
- Current lap time, best lap, gap to leader
- Lap count, pit status
- Season stats: championship position, total points, wins, podiums

### 4. Race Control Feed (Bottom Left)

A scrolling log of session events.

**Message types:**
- Red Flag, Yellow Flag, Green Flag
- Track limits warnings
- Penalties, ride-throughs, long lap penalties
- Session start/end
- Rain declaration

### 5. Championship Standings (Bottom Center)

Current championship table.

**Display:**
- Top 10 riders with position, name, points, wins
- Updated per race
- Highlight currently selected rider

### 6. Weather Widget (Bottom Right / Track Overlay)

Current track conditions.

**Display:**
- Air temperature, track temperature
- Humidity, rainfall status
- Wind speed and direction
- Conditions icon (sun/cloud/rain)

---

## Color Palette & Design System

### Theme: MotoGP Night Mode

```
Background:        #0a0a14 (deep dark)
Surface:           #141420 (card backgrounds)
Surface elevated:  #1e1e2e (hover states, selected items)
Border:            #2a2a3a (subtle dividers)
Text primary:      #f0f0f5 (high contrast white)
Text secondary:    #9999aa (muted labels)
Accent:            #ff0000 (MotoGP red)
Accent secondary:  #ff6600 (MotoGP orange)

Lap time colors:
  Purple (overall best):  #a855f7
  Green (personal best):  #22c55e
  Yellow (normal):        #eab308
  Red (slow/penalty):     #ef4444

Team colors: sourced dynamically from live timing (color field)
```

### Typography

```
Headings:     Inter (sans-serif), bold
Body:         Inter (sans-serif), regular
Timing/Data:  JetBrains Mono (monospace) — all numerical/timing data
```

### Animations

- Position swap: 300ms ease-in-out CSS transform
- Rider dots on track: 100ms time-based interpolation between updates
- New race control message: 200ms slide-in
- Live indicator: pulsing green dot
- Respect `prefers-reduced-motion`

---

## Data Types

```typescript
// Season
interface Season {
  id: string;       // UUID
  name: string;     // "2026"
  year: number;
  current: boolean;
}

// Event (Grand Prix)
interface Event {
  id: string;       // UUID
  name: string;     // "Gran Premio d'Italia Oakley"
  short_name: string;
  circuit: {
    id: string;
    name: string;
    place: string;
    nation: string;
  };
  country: {
    iso: string;
    name: string;
  };
  date_start: string;
  date_end: string;
  status: string;   // "FINISHED", "UPCOMING", etc.
}

// Category
interface Category {
  id: string;       // UUID
  name: string;     // "MotoGP", "Moto2", "Moto3"
}

// Session
interface Session {
  id: string;       // UUID
  type: string;     // "FP1", "FP2", "Q1", "Q2", "SPR", "RAC"
  number: number;
  status: string;   // "OFFICIAL", "LIVE", etc.
  date: string;
  condition: {
    air_temperature: number;
    track_temperature: number;
    humidity: number;
    track_condition: string;  // "Dry", "Wet"
    weather: string;          // "Sunny", "Cloudy", "Rain"
  };
}

// Classification (race results per rider)
interface Classification {
  position: number;
  rider: {
    id: string;
    full_name: string;
    number: number;
    country: { iso: string; name: string };
  };
  team: {
    id: string;
    name: string;
  };
  constructor: {
    id: string;
    name: string;   // "Ducati", "Honda", "Yamaha", etc.
  };
  time: string;        // "42:15.432" or null
  gap: {
    first: string;     // "+1.234" or "1 LAP"
    prev: string;
  };
  average_speed: number;
  status: string;      // "CLASSIFIED", "NOT_CLASSIFIED", "NOT_FINISHED"
  total_laps: number;
  points: number;
}

// Live Timing Entry
interface LiveTimingEntry {
  rider_number: number;
  rider_name: string;
  rider_surname: string;
  rider_nation: string;
  pos: number;
  lap_time: string;
  last_lap_time: string;
  gap_first: string;
  gap_prev: string;
  num_lap: number;
  team_name: string;
  bike_name: string;
  on_pit: boolean;
  color: string;       // team hex color
  text_color: string;  // text color for team
}

// Rider (full detail)
interface Rider {
  id: string;
  name: string;
  surname: string;
  nickname: string;
  number: number;
  country: {
    iso: string;
    name: string;
  };
  birth_date: string;
  birth_city: string;
  height: number;      // cm
  weight: number;      // kg
  team: {
    id: string;
    name: string;
    color: string;
  };
  constructor: {
    id: string;
    name: string;
  };
  profile_picture: string;  // CDN URL
  career_stats: {
    championships: number;
    wins: number;
    podiums: number;
    poles: number;
    fastest_laps: number;
  };
}

// Championship Standing
interface Standing {
  position: number;
  rider: {
    id: string;
    full_name: string;
    number: number;
    country: { iso: string };
  };
  team: {
    id: string;
    name: string;
  };
  constructor: {
    id: string;
    name: string;
  };
  points: number;
  wins: number;
  podiums: number;
}
```

---

## Track Map Data Sources

### Primary: OpenStreetMap Overpass API

**Endpoint:** `https://overpass-api.de/api/interpreter`

**Query template:**
```
[out:json];
way["highway"="raceway"](around:3000,{lat},{lon});
out geom;
```

Returns GeoJSON-like lat/lon coordinate arrays for the track outline.

**Circuit coordinates** (for Overpass queries):

| Circuit | Lat | Lon |
|---------|-----|-----|
| Mugello | 43.9975 | 11.3714 |
| Catalunya | 41.5700 | 2.2611 |
| Sachsenring | 50.7911 | 12.6872 |
| Assen | 52.9619 | 6.5228 |
| Silverstone | 52.0786 | -1.0169 |
| Red Bull Ring | 47.2197 | 14.7647 |
| Misano | 43.9616 | 12.6849 |
| Sepang | 2.7603 | 101.7383 |
| Motegi | 36.5322 | 140.2272 |
| Phillip Island | -38.4994 | 145.2319 |
| Valencia | 39.4873 | -0.6312 |
| Losail | 25.4876 | 51.4523 |
| COTA | 30.1328 | -97.6411 |
| Le Mans | 47.9567 | 0.2074 |
| Jerez | 36.7083 | -6.0344 |
| Portimao | 37.2289 | -8.6267 |
| Mandalika | -8.8958 | 116.3339 |
| Buriram | 14.9508 | 103.0856 |
| Aragon | 40.9822 | -0.3456 |

### Fallback: Wikimedia Commons SVGs

Category: `Maps of Grand Prix motorcycle racing circuits`

---

## Project Structure

```
motogpZero/
  Dockerfile
  docker-compose.yml
  src/
    app/
      layout.tsx
      page.tsx
      api/
        motogp/
          [...endpoint]/
            route.ts          # Proxy to Pulselive API
        tracks/
          [circuit]/
            route.ts          # Proxy for OpenStreetMap Overpass
    components/
      timing-tower/
        TimingTower.tsx
        RiderRow.tsx
      track-map/
        TrackMap.tsx
        trackRenderer.ts
      rider-detail/
        RiderDetailPanel.tsx
      race-control/
        RaceControlFeed.tsx
      standings/
        ChampionshipStandings.tsx
      weather/
        WeatherWidget.tsx
      session/
        SessionPickerModal.tsx
    hooks/
      useLiveData.ts
      useLiveTiming.ts
    stores/
      raceStore.ts
      sessionStore.ts
      uiStore.ts
    lib/
      motogp.ts             # Pulselive API client
      constants.ts
      trackUtils.ts
      formatters.ts
    types/
      motogp.ts
  public/
  tailwind.config.ts
  next.config.ts
  package.json
  tsconfig.json
```

---

## Implementation Phases

### Phase 1 - Foundation
- Project scaffolding (Next.js + TypeScript + Tailwind)
- TypeScript type definitions for all MotoGP data models
- Pulselive API client library
- API proxy route with caching
- Zustand stores
- Dashboard layout shell
- Session/event picker modal

### Phase 2 - Timing Tower
- Live timing data fetching
- Rider data with profile photos
- Position + gap display
- Lap times with sector colors
- Animated position swaps
- Rider selection interaction

### Phase 3 - Track Map
- OpenStreetMap track outline fetching
- Canvas rendering with rotation/scaling
- Rider dot rendering with team colors + photos
- Position interpolation from lap timing
- Zoom/pan controls + fullscreen

### Phase 4 - Live Panels
- Rider detail panel (selected rider stats)
- Race control message feed
- Championship standings table
- Weather widget (compact overlay + full panel)

### Phase 5 - Replay & Polish
- Replay engine for completed sessions (same approach as FormulaZero)
- Loading states and error handling
- Responsive layout (tablet + mobile tabs)
- Keyboard shortcuts
- Sound notifications for critical events

---

## Key Differences from FormulaZero (F1)

| Aspect | FormulaZero (F1) | MotoGPZero |
|--------|-----------------|------------|
| Data API | OpenF1 (3 req/s limit) | Pulselive (no documented limit) |
| Grid size | 20 cars | 25 riders |
| Live timing | Per-endpoint polling | Single live timing endpoint |
| Categories | F1 only | MotoGP, Moto2, Moto3 |
| Tire data | Compound + age | Not available in API |
| Telemetry | Speed, gear, throttle, brake, DRS | Not available (no onboard data) |
| Track maps | MultiViewer API | OpenStreetMap + Wikimedia |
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
