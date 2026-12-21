# ROOM-FORGE

ROOM-FORGE is an offline-first conceptual floor-planning and interior-layout studio. The initial foundation provides an interactive 2D room canvas, exact millimeter room entry, polygon area calculations, local IndexedDB persistence, and portable JSON export.

## Stack

- Svelte 5 and pure ES modules
- Vite
- JavaScript geometry engine using integer millimeters
- IndexedDB with five object stores
- Vercel static deployment

TypeScript is prohibited. The product is a planning aid, not certified architectural, surveying, structural-engineering, or building-code software.

## Development

```sh
npm install
npm run dev
npm run check
npm run build
```

## Current scope

The first delivery establishes the project shell and the first usable room workflow. Furniture, openings, advanced editing, print sheets, Android packaging, and optional synchronization are subsequent implementation phases. The UI does not represent those features as completed.

## Data

Room geometry is saved locally in the browser's IndexedDB database named `room-forge`. No account or server is required. Export creates a portable JSON snapshot.
