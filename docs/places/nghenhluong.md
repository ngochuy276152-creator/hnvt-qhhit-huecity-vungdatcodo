# Nghênh Lương Đình (`nghenhluong`)

Riverside pavilion on the Hương River bank in front of Phu Văn Lâu, on the Kỳ Đài axis.
Replica: `src/landmarks/places/nghenhluong.ts` (old code in `citadel.ts` skipped via `replaced('nghenhluong')`).

## Sources
- https://vi.wikipedia.org/wiki/Nghênh_Lương_Đình
- https://vietnammonpaysnatal.fr/nghinh-luong-dinh-pavillon-de-lembarcadere-royale
- https://mia.vn (Nghênh Lương Đình article), https://vov.vn (Nghênh Lương Đình article)
- https://www.gpsmycity.com (Nghenh Luong Dinh entry: 16 columns)
- OpenStreetMap way 239568224 (pavilion outline), way 618267890 (landing / jetty)
- `docs/heights-reference.json` (h 7–8 m, estimated)

## Confirmed
- Built 1852 (Tự Đức), restored 1903, rebuilt 1918; restored again in modern times; still standing.
- Plan: phương đình, 1 gian 4 chái, open on all four sides, with vỏ cua porches at front and back.
- Roof: two tiers with a chồng diêm band; yellow glazed tiles (tubular on the main roof, flat on the porches); two dragons facing the sun on the ridge (lưỡng long chầu nhật).
- 16 columns; red lacquer with gold fretwork (liên ba).
- Platform about 0.9 m high with brick face and bluestone kerbs; 13 steps down to a corridor at the water's edge.
- OSM outline 14.7 × 11.1 m; long axis points to the river, matching the Kỳ Đài direction.

## Estimated
- Column grid (±1.6 / ±4.0 m), column heights (outer 3.1 m, inner 5.0 m), porch depth 2.4 m.
- Roof heights: lower tier 1.35 m, upper tier 1.85 m; total ≈ 8.3 m (inside the 7–8 m ±25% reference).
- Step flights from platform (5 risers, 3.4 m wide), apron width 8.4 m.
- Bank compromise: the model's land polygon reaches past where the real flight drops to the water, so the 13 steps are laid down the model's bank face; landing and jetty are kept where OSM puts them, but centred on the pavilion axis (OSM has it ~2.5 m off, likely imagery parallax).

## What changed
- Open 16-column colonnade instead of a closed core box.
- Correct roof form: two-tier hip with chồng diêm band, separate porch roofs, ridge sun disc and dragons.
- Platform with kerbs and steps, paved apron, 13-step river flight, water-level corridor and jetty from OSM.
- Night lighting: eave light strips on both tiers and the porches, plus six lantern posts (warm glow).

## Left
- Fretwork and ridge ornament are simplified at model scale; tile colour is from photos, not a measured value.
- Real dimensions of the column grid and roof heights are not published; confirm if a survey drawing turns up.
- Note for the coordinator: `scripts/shot.mjs` leaves its vite preview server running after each run (kill it by port).

## Satellite and Street View alignment (2026-11)
Compared against Google satellite (z17–z20) and three car Street View panos from Lê Duẩn (visual reference only,
captures kept out of the repo).
- Position: the OSM outline centre sits 1.8 m south-west of the pavilion (across the axis) and 0.4 m short of it
  toward the river; terrace and roof agree, so `C0` is re-framed to (-794.62, 452.46). Axis 145.4° matches within 1°.
- Terrace: the pavilion (roof 15.0 × 11.9 m on the satellite, OSM 14.7 × 11.1 m) stands on a square terrace about
  17.7 × 18 m, not on a platform the size of the OSM outline. Street View from the plaza shows its face and the low
  parapets either side of the front flight in a weathered ochre with a dark coping, and the flight about 8 m wide.
- Before the terrace a brick-paved apron (about 9 m deep, 28 m wide) joins the plaza (satellite).
- The porch fronts: the side bays close in round-headed carved arches either side of the wide square middle opening
  (Street View).
- Not visible, kept as estimated: column grid and heights, roof tiers, the river-side flight width (3.4 m).
- The landing: bank 18.0 m from the re-framed centre; the satellite shows only a modest paved strip and a short
  jetty about 21 m out, so the flight is 3.6 m wide and the jetty about 3.5 m long (OSM's 35.7 m jetty end is not
  borne out by the imagery).

## Roof form and front detail from Street View (review fixes, 2026-11)
From the car pano on Lê Duẩn facing the axis, scaled by the satellite's lower eave width:
- The upper eave is about 55% as wide as the lower one and sits almost directly on it: only about 0.4 m of dark
  chồng diêm band shows. Upper tier 4.0 × 3.4 m walls with 0.85 m overhang; band dark, no gilt panel.
- Eaves are nearly straight (flare 0.12, small corner stubs; `tip` option of `Buf.hip`), the silhouette carried by a
  heavy dark crest with tall end ornaments, two dragons and a central finial.
- Tiles read weathered ochre-brown (Street View) and tan (satellite): `#a98252`, ridges near charcoal.
- Porch fronts: solid red piers with yellow panels, round-headed side openings, a wide plain middle opening, and a
  deep dark-red lintel band up to the eave; the porch eave stands just under the lower eave (3.0 vs 3.2 m).
- Terrace parapets on all four sides (satellite rim), with sunk panels on both faces and a dark coping.
- Trees: the pavilion is closely flanked by big trees. geo/foliage.ts now lets a place give its own open court
  (`data.courts[id]`); this one keeps only the terrace, landing and the plaza corridor bare instead of a 46 m circle,
  and two trees are added against the terrace's flanks where the satellite shows the densest crowns.
