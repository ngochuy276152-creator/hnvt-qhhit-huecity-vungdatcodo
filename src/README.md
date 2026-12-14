# Huế City Explorer — `src/` Architecture

3D browser model of central Huế, Vietnam (Three.js + Vite, TypeScript).

## Folder Map

| Folder | Responsibility |
| --- | --- |
| `app/` | Application wiring extracted from `main.ts`: data/Cache API loading (`data-loader.ts`), camera framing & picking (`views.ts`), WebGL/lighting/glow sync (`lighting.ts`), presets & adaptive FPS scaling (`quality.ts`), and pointer/keyboard bindings (`interactions.ts`). |
| `camera/` | Map orbit/fly-to controls (`controls.ts`), walk/drive/fly explore mode (`explore.ts`, `physics.ts`, `collision.ts`, `avatar.ts`, `vehicles.ts`, `explore-hud.ts`), and WebXR entry (`xr.ts`). |
| `env/` | Atmosphere & rendering: time/rain/season mood interpolator (`mood.ts`), sun/moon/stars (`celestial.ts`), sky dome & clouds (`sky.ts`), Perfume River & ponds (`water.ts`, `water-shader.ts`), rain particles (`rain.ts`), shadow cascades (`csm.ts`), IBL (`ibl.ts`), and ink/SSAO/bloom/SMAA post-processing (`post.ts`). |
| `geo/` | City geometry pipeline: binary/JSON codec (`codec.ts`), dynamic indexed buffer builder (`buf.ts`), terrain elevation & hills (`terrain.ts`), chunk LOD culling (`lod.ts`), GPU upload memory release (`release.ts`), roads/buildings/infill/trees (`city.ts`, `city-roads.ts`, `city-buildings.ts`, `city-infill.ts`, `foliage.ts`), and GLTF hero assets (`hero-gltf.ts`, `hero-manifest.ts`). |
| `landmarks/` | Hand-built architectural landmarks orchestrated via `build.ts`, including per-place replicas under `places/`, Imperial City courtyard/Citadel/bridges/boats/lanterns, and living street traffic & pedestrians under `life/`. |
| `ui/` | DOM overlay (`ui.ts`, `style.css`), localized Vietnamese/English stories & camera presets (`content.ts`), 3D-projected HTML place & street labels (`labels.ts`), shareable URL state (`share.ts`), high-res screenshot capture (`capture.ts`), and 2D WebGL fallback (`fallback.ts`). |

## Coordinate System

- **Units**: metres (`x` east, `y` up, `z` south), centered on Cầu Trường Tiền (`(0, 0)`).
- **River surface**: `y = 0`.
- **City ground plane**: `LAND_Y = 2.6` m (`src/config.ts`), with hill elevation added by `rise(x, z)` (`src/geo/terrain.ts`).
- **Stored `places` coordinates**: stored in **decimetres** (`x / 10`, `z / 10` converts to metres).

## Per-Frame Pipeline (`src/main.ts` -> `step(dt)`)

1. Apply deferred canvas/post resize if queued.
2. Update camera rig (`controls.ts`), explore physics (`explore.ts`), or WebXR (`xr.ts`).
3. Interpolate sky/fog/sun/season/rain uniforms (`mood.ts`).
4. Animate dynamic landmarks (bridges, boats, lanterns, traffic, pedestrians, hero GLTFs).
5. Update chunk visibility LOD (`lod.ts`) and texel-snapped shadow cascades (`csm.ts`).
6. Sync night glow scales and post-processing uniforms (`post.ts`), then render.
7. Update 3D-projected HTML place/street labels (`labels.ts`) and compass heading.
