# MotoGPZero

Real-time MotoGP race visualization dashboard with live timing, track map, and rider positions.

![Dashboard](ui-dashboard.png)

## Features

- **Timing Tower** — live leaderboard with rider photos, team colors, gap/interval toggle, and lap time highlighting
- **Track Map** — 2D canvas rendering of circuit outlines (via OpenStreetMap) with animated rider dots, zoom/pan, and fullscreen
- **Replay Engine** — scrub through completed races with play/pause, speed control (1x–10x), and animated rider positions
- **Rider Detail Panel** — telemetry view with position, gap, best lap, speeds, race time, and championship stats
- **Race Control Feed** — scrolling log of session events (flags, penalties, session status)
- **Championship Standings** — current points table with wins and podiums
- **Session Picker** — browse seasons (2020+), events, and sessions across MotoGP, Moto2, and Moto3
- **Official Broadcast Colors** — team colors sourced from the MotoGP live timing feed

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 15 (App Router) |
| Language | TypeScript |
| Styling | Tailwind CSS 4 |
| Track Renderer | HTML Canvas (2D) |
| State | Zustand |
| Data Fetching | SWR + custom polling hooks |
| Deployment | Docker (self-hosted, port 3001) |

## Quick Start

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), pick a season/event/session, and explore.

### Docker

```bash
docker compose up --build
```

Runs on port 3001.

## Data Source

All data comes from the MotoGP Pulselive API, proxied through Next.js API routes at `/api/motogp/[...endpoint]`. No authentication required.

## Full Specification

See [SPECS.md](SPECS.md) for the complete technical specification including API endpoints, data types, UI layout, color palette, and implementation phases.
