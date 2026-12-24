# G1605: LUTHIER RHEOSTAT

A 2D engineering simulation game built with **Phaser 3** and **Vite**. Tune a workshop rheostat to control motor speed, switch room friction modes to manage carriage inertia, and lift soundboards clear of tension gates to calibrate deliveries before time or integrity runs out.

## Gameplay & Controls

| Control | Action |
| --- | --- |
| `←` / `→` or `A` / `D` | Adjust coil resistance by `±1 Ω` (fine step) |
| `Shift + ←` / `→` or `Q` / `E` | Adjust coil resistance by `±5 Ω` (coarse step) |
| `Space` / `↑` / `W` | Trigger **Fret Lift** dampener to shield carriages over tension gates |
| `F` | Toggle room friction mode (`ZERO-FRICTION` vs. `HIGH-FRICTION`) |
| `M` | Toggle audio mute |
| `R` | Restart the current level |
| `Esc` | Return to the title screen |
| `Enter` / `Space` (briefing / title) | Start workshop or dismiss level briefing |

### Levels

- **LV-01 — Resonance Foundry**: Starts in `ZERO-FRICTION` (`30 Ω`), target `48 Ω ±2 Ω`, `5` deliveries in `120s`.
- **LV-02 — Overdrive Dampener Bay**: Unlocks after completing LV-01. Starts in `HIGH-FRICTION` (`42 Ω`), target `82 Ω ±2 Ω`, `6` deliveries in `120s` with widely spaced tension gates.

## Getting Started

```bash
npm install
npm run dev
```

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server on `http://localhost:5173` |
| `npm run build` | Build the production bundle into `dist/` |
| `npm run preview` | Preview the production build on `http://localhost:4173` |
| `npm test` | Run the Node.js unit test suite (`tests/*.test.js`) |

## Project Structure

```text
src/
├── assets/          # Procedural texture keys and workshop graphics
├── config/          # Dimensions, constants, color palette, and Phaser config
├── game/
│   ├── state/       # WorkshopState simulation and ProgressionState persistence
│   └── systems/     # Physics, rheostat telemetry, and AABB collision systems
├── scenes/          # Boot, Title, Workshop, and Result Phaser scenes
├── ui/              # Workshop HUD, MIRA assistant component, and global styles
├── utils/           # EventBus and procedural Web Audio SoundManager
└── main.js          # Application entry point
tests/               # Unit tests for physics, collisions, level 2, and progression
```

## Tech Stack

- **Phaser 3** (`^3.88.2`)
- **Vite** (`^6.2.0`)
- **Node.js built-in test runner** (`node --test`)
- **Web Audio API** (procedural sound effects, no external audio assets)
