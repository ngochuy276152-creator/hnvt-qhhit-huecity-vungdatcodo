# Huế City Explorer — Architecture & Navigation Guide

A human-friendly map of the codebase so you can find any feature, landmark, shader, or check in seconds.

---

## High-Level Directory Map

```text
hue_city_explorer/
├── src/                        # Browser app (TypeScript + Three.js + Vite, zero runtime backend)
│   ├── main.ts                 # App bootstrap, WebGL renderer, tile streaming & frame loop
│   ├── types.ts                # Shared core TypeScript interfaces (HueData, PlaceModule, Vec2, RgbColor)
│   ├── env.d.ts                # Ambient Vite, build-define, and polygon-clipping type declarations
│   ├── config.ts               # Global constants (LAND_Y, road widths, palettes, mood presets)
│   ├── camera/
│   │   └── controls.ts         # OrbitControls, smooth flyTo(), keyboard & touch navigation
│   ├── env/                    # Atmosphere, lighting, water & post-processing
│   │   ├── sky.ts              # Procedural sky dome & clouds
│   │   ├── water.ts            # Perfume River planar reflection, flow current & wavelets
│   │   ├── mood.ts             # Time-of-day (morning/afternoon/night) & rain transitions
│   │   ├── csm.ts              # Cascaded directional shadow maps
│   │   ├── ibl.ts              # Procedural sky environment map (IBL)
│   │   ├── rain.ts             # Falling rain particles
│   │   └── post.ts             # 12-tap SSAO, color grading, tilt-shift DOF & ink-look pass
│   ├── geo/                    # Core 3D geometry & material engine
│   │   ├── buf.ts              # Static triangle-soup builder (Buf), KIND constants & roof joining
│   │   ├── materials.ts        # PBR material factories (cityMaterial, landMaterial, foliageDepth)
│   │   ├── shaders/
│   │   │   ├── city-surface.ts # Procedural GLSL (facades, roof tiles, masonry, grass, hero sheen)
│   │   │   └── lights.ts       # Additive night-lighting strips & distance-clamped lamp halos
│   │   ├── city.ts             # Land slab, roads, junctions, OSM buildings, infill houses & trees
│   │   ├── terrain.ts          # Elevation raster lookup (rise, groundY, waterY, pondY)
│   │   ├── bridges.ts          # Bridge deck elevation profiles & lamp helpers
│   │   ├── foliage.ts          # Instanced trees & crowns (broadleaf, palm, pine, phượng, bằng lăng)
│   │   ├── hero-gltf.ts        # Lazy-loading GLTF loader + LRU eviction for 83 hero .glb models
│   │   └── hero-manifest.ts    # World positions, rotations & load radii for all 83 hero GLBs
│   ├── landmarks/              # Hand-crafted architectural models & living city elements
│   │   ├── build.ts            # Single ordered build sequence shared by browser & CI checks
│   │   ├── places/             # 83 per-place replica models (one file per landmark, auto-loaded)
│   │   │   └── index.ts        # Auto-discovery contract (id, build, ownsMapped, clearings, etc.)
│   │   ├── life.ts             # Barrel re-exporting living-city modules below
│   │   ├── life/
│   │   │   ├── paths.ts        # Shared deterministic PRNG & polyline-following utilities
│   │   │   ├── lotus.ts        # Lotus pads & blossoms in Citadel moats and ponds
│   │   │   ├── traffic.ts      # Animated cars & motorbikes along city roads
│   │   │   └── street-life.ts  # Street lamp posts, animated pedestrians & railway train
│   │   ├── citadel.ts          # Shared pavilion() helper + Citadel ramparts/moats/generic halls
│   │   ├── tombs.ts            # Shared royal-tomb architectural kit (used by places/minhmang.ts)
│   │   ├── civic.ts            # Remaining Imperial City temple enclosure walls
│   │   ├── truongtien.ts       # Cầu Trường Tiền 6-span steel truss bridge
│   │   ├── thuytien.ts         # Hồ Thủy Tiên coiled concrete dragon & waterpark
│   │   ├── boats.ts            # Perfume River dragon boats, sampans & drifting river lanterns
│   │   ├── props.ts            # Reusable statues (mandarins, horses, elephants, cannons, vạc, đỉnh)
│   │   └── enclosure.ts        # Fences, courtyards, street/building clearance tests
│   └── ui/                     # Minimal HUD, search, place cards, 2D fallback & share links
│       ├── ui.ts               # Main HUD & toolbar controls
│       ├── content.ts          # Curated camera VIEWS & guided tour presets
│       ├── search.ts           # Bilingual search & category filters
│       ├── labels.ts           # 3D-projected landmark pins & collision layout
│       ├── share.ts            # URL hash camera & mood state sharing
│       └── fallback.ts         # 2D map fallback when WebGL is unavailable
│
├── scripts/                    # Offline data pipeline, hero builders, checks & screenshot tools
│   ├── build-data.mjs          # Compiles raw OSM + DEM + height data → public/data/hue.json & tiles
│   ├── build-hero-glb.mjs      # Exports all 83 sculptural hero .glb assets → public/data/models/
│   ├── build-label-tops.mjs    # Recomputes 3D model top heights → public/data/places.json
│   ├── shot.mjs                # Headless Chrome screenshot tool (per-place or named view)
│   ├── compare.mjs             # Before/after visual diff against origin/main
│   ├── checks/                 # All 14 CI geometry, data, hero, roof, tree & boat checks
│   ├── fetch/                  # Raw OSM, DEM, LiDAR & GIS data downloaders
│   ├── heroes/                 # Modular hero .glb builders (primitives, imperial, tombs-sacred, civic-bridges)
│   ├── lib/                    # Shared headless scene builder (scene.mjs, data.mjs, label-tops.mjs)
│   └── fixtures/               # Regression test fixtures
│
├── public/data/                # Generated runtime data (never hand-edit; rebuild via scripts/)
│   ├── hue.json                # Core city geometry, terrain, roads & first-frame trees
│   ├── places.json             # Lightweight 83-place index for instant search & cards
│   ├── stories.json            # Hand-written bilingual stories for place cards
│   ├── tiles/                  # Streamed infill house & tree tiles
│   └── models/                 # 83 compressed self-hosted hero .glb models
│
└── docs/                       # Research notes per landmark, height references & dev guides
```

---

## Common Developer Tasks

| Goal | Where to look | Command to verify |
| --- | --- | --- |
| Add or edit a landmark | `src/landmarks/places/<slug>.ts` | `npm run check && npm run build` |
| Edit a landmark's sculptural `.glb` crest | `scripts/heroes/*.mjs` + `src/geo/hero-manifest.ts` | `node scripts/build-hero-glb.mjs && npm run check:heroes` |
| Tune shaders, weathering, or glass | `src/geo/shaders/city-surface.ts` & `src/geo/materials.ts` | `npm run build && node scripts/shot.mjs <id>` |
| Tune lighting, SSAO, or water | `src/config.ts`, `src/env/post.ts`, `src/env/water.ts` | `npm run build && node scripts/shot.mjs --view truong-tien-river-level` |
| Edit animated traffic, pedestrians, or lotus | `src/landmarks/life/{traffic,street-life,lotus}.ts` | `npm run check && npm run build` |
| Update label pin heights after changing a roof | `scripts/build-label-tops.mjs` | `node scripts/build-label-tops.mjs && npm run check:labels` |

---

## Naming & Code Conventions

- **Use shared helpers instead of duplicating boilerplate** — import from `src/landmarks/helpers.ts`:
  - `groundHeightAt(x, z)` instead of inline `const gY = (x, z) => LAND_Y + rise(x, z)`
  - `createLocalFrame(ox, oz, angle)` for local `(u, v) → [x, z]` transforms and oriented `box` / `cyl` placement
  - `isFootprintClearOfStreets(...)` for oriented street-clearance checks
  - `addEmissiveStripMesh(group, buf, hex, boost, id)` and `addGlowPointCloud(group, pos, col, size, id)` for night lighting
  - `addIntercityBus(S, cx, cz, groundY, headingRad, bodyColor, opts)` for parked intercity coaches
  - `hash2D(a, b)` and `createPrng(seed)` for deterministic procedural variation (never `Math.random()`)
  - In `scripts/heroes/primitives.mjs`: use `dragonPearlCrest(...)` and `fourCornerScrolls(...)` instead of hand-assembling ridge finials and four-corner scroll sets
- **Prefer descriptive identifiers over single-letter abbreviations** in module APIs and exports:
  - Constants: `UPPER_SNAKE_CASE` (e.g. `LAND_Y`, `ROAD_BRIDGE_DECK_Y`, `PALETTE`)
  - Functions & builders: `camelCase` verb phrases (`buildLotus`, `createLocalFrame`, `groundHeightAt`)
  - Files: `kebab-case.ts` (`street-life.ts`, `city-surface.ts`, `hero-manifest.ts`); place files match their `hue.json` slug (`places/<id>.ts`).
- **Erasable TypeScript (`erasableSyntaxOnly: true`)**: all `src/**/*.ts` files use native Node-strippable TypeScript so both Vite and `node scripts/checks/*.mjs` execute `src/` directly with zero extra runtime. Verify types anytime with `npm run check:types` (`tsc --noEmit`).
- **One place, one file**: every landmark replica lives in `src/landmarks/places/<slug>.ts` and exports `id` + `build({ data, S, group, place, THREE })`. Shared geometry kits live in `src/landmarks/` (`helpers.ts`, `props.ts`, `enclosure.ts`, `tombs.ts`, `citadel.ts`).
- **Keep `S.kind` and `S.base` clean**: always reset `S.kind = KIND.PLAIN; S.base = 0;` at the end of a builder (or restore the previous `S.kind` inside helper functions).

