# Lăng Tự Đức (Khiêm Lăng): replica notes

Builder: `src/landmarks/places/tuduc.ts` (id `tuduc`, about 33k triangles). The older generic tomb in `src/landmarks/tombs.ts` is skipped through the scaffold's `replaced(id)` guard, so tombs.ts was not changed. Its helpers are not exported, so the replica brings its own (`hall`, `gateHouse`, `waterPavilion`, `mandarin`, `elephant`, `horse`, `paving`, `terrace`). Lăng Đồng Khánh, next door, is not drawn here.

## Sources
- https://vi.wikipedia.org/wiki/L%C4%83ng_T%E1%BB%B1_%C4%90%E1%BB%A9c — layout, names, the La Thành, the stele, the Khiêm Thọ and Bồi Lăng descriptions
- https://en.wikipedia.org/wiki/Tomb_of_T%E1%BB%B1_%C4%90%E1%BB%A9c — overview and dates (1864–67)
- baovanhoa.vn (2024, 2026) and Thanh Tra — the 2023–27 restoration: Hòa Khiêm re-roofed in yellow glazed tiles, Minh Khiêm nearly finished, Ôn Khiêm's frame taken down to the workshop
- OpenStreetMap, from the cached raw extract in `data/raw` because Overpass could not be reached:
  - outlines of Khiêm Cung Môn, Hòa Khiêm, Lương Khiêm, Minh Khiêm, Ôn Khiêm, Pháp Khiêm, Lễ Khiêm, the links, Chí Khiêm, Xung Khiêm, Dũ Khiêm, Vụ Khiêm Môn
  - the Bi Đình, the trụ biểu node, the crescent pond, the sepulchre platform, the Khiêm Thọ bửu phong (way 205805278)
  - the Chấp Khiêm buildings and the steps and footways of both axes
  - the site items in `hue.json` (`sites.tuduc`)

## Confirmed facts (sourced)
- La Thành of brick and stone about 2.5 m high and over 1,800 m round. Gates Vụ Khiêm, Thượng Khiêm and Tự Khiêm.
- Lưu Khiêm lake, with the Xung Khiêm and Dũ Khiêm tạ (water pavilions) on its bank.
- Khiêm Cung Môn: a three-bay gate with an upper storey, reached from the lake by three flights of steps.
- The temple axis:
  - Hòa Khiêm điện, double-roofed, between Pháp Khiêm (left) and Lễ Khiêm (right).
  - Lương Khiêm behind it.
  - Minh Khiêm đường, the theatre, on the left; Ôn Khiêm on the right.
  - Chí Khiêm đường further right.
- The tomb axis, to the left of the temple axis:
  - Bái Đình with two rows of mandarins, plus elephants and horses.
  - Bi Đình holding the Khiêm Cung Ký stele (about 20 tonnes). Two trụ biểu stand in front of it.
  - The crescent pond Tiểu Khiêm Trì.
  - The Bửu Thành, with a bửu phong of 2.96 × 1.58 × 2.47 m.
- Khiêm Thọ Lăng (Empress Lệ Thiên Anh): four tiers of courts, an outer wall of 31.5 × 21.3 m, an inner wall of 19 × 14.55 m and a mosaic screen.
- Bồi Lăng (Emperor Kiến Phúc), with his temple Chấp Khiêm.
- Footprints and positions of every mapped building come from OSM.

## Estimates
- **Heights** (both pass check:heights):
  - Hòa Khiêm about 8.5 m and Xung Khiêm about 5.5 m above ground, including ridge ornaments.
  - Other halls, the gate storeys and Vụ Khiêm Môn are scaled from photos.
- **Double halls:** how the roof splits on Hòa Khiêm, Lương Khiêm, Minh Khiêm, Ôn Khiêm and Chấp Khiêm (two parallel hips with a valley gutter).
- **Salutation court:** the statue count and order (12 mandarins, 2 elephants, 2 horses) and the terrace levels.
- **Bi Đình and stele:** the satellite shows the Bi Đình roofed: a yellow glazed two-tier hipped roof about 12 × 12 m over the four arched walls, so it is drawn that way (the earlier "roofless today" note was wrong). The stele is about 4 m on a pedestal; the trụ biểu are 8.2 m, the mapped one mirrored to make the pair.
- **Bửu Thành:** the walls (outer and inner rings, gate, screen) are estimated from photos and the OSM platform.
- **Side tombs:** the Khiêm Thọ tiers are 0.45 m each; the walls and yard of Bồi Lăng are estimated.
- **La Thành:** the north, east, south-east and south runs follow the tracks and Đoàn Như Hải, set by satellite and street views. The wall stands about 4–6 m inside the track edge and about 3.9 m inside the mapped centre of road 7007. The west run is still estimated. The wall is grey rubble stone with a pale lime coping; the coping is a continuous level line about 3 m above the road (the ground is sampled on both faces and smoothed, and each length slopes with that line, so there are no steps). From the car panos on Đoàn Như Hải it hides the interior. It breaks at water, at Vụ Khiêm Môn, and only where a mapped path crosses it at more than 25°. Paths running alongside it no longer cut it away.
- **Roofs:** yellow glazed tiles on Hòa Khiêm (re-roofed in the restoration; an owner decision to keep), Lương Khiêm, and the Xung Khiêm and Dũ Khiêm tạ, which the satellite shows ochre. Minh Khiêm, Pháp Khiêm, Lễ Khiêm and the three Chí Khiêm halls have dark unglazed or dark grey tiles, as the satellite shows.
- **Ôn Khiêm:** its frame is in the workshop (baovanhoa 2024) and the satellite shows a bare plinth, so it is drawn as a raised terrace with its column bases only.
- **Tịnh Khiêm island:** a wooded island about 60 × 65 m in Lưu Khiêm, about 85 m east and 25 m south of Khiêm Cung Môn, traced in outline from the satellite.
- **Trees:** broad-leaved canopy inside the south and south-east La Thành. Street trees between the wall and the carriageway are not added: the wall stands only about 3.9 m from the road centre.

## Satellite alignment (2026-11)
- The hall positions and the axes matched the satellite to within about 1–3 m before this pass, so no hall was moved except as listed here.
- The Bái Đình moved about 3 m west along the tomb axis. The stele platform shrank to 20.5 × 21 m (from 27 × 26) to fit its mapped edge.
- Pháp Khiêm and Lễ Khiêm now face into the court between them.
- **Forecourt:** a paved forecourt lies east of Khiêm Cung Môn, down to the lake, with a low wall on its north-east side. The gate's three flights now land on it; the middle flight pair was removed.

## What changed
- **Temple complex:** built in full on its OSM footprints.
  - Khiêm Cung Môn with its upper storey and three flights down to the lake.
  - The walled, paved compound with front and rear terraces.
  - Hòa Khiêm, Lương Khiêm, Minh Khiêm and Ôn Khiêm as double halls.
  - Pháp Khiêm, Lễ Khiêm, the links, and Chí Khiêm as three halls around a court.
- **Lake:** the Xung Khiêm tạ on piles with a deck, colonnade and landing; the Dũ Khiêm tạ; the Vụ Khiêm Môn gate.
- **Tomb axis:**
  - The paved Bái Đình with its statues and flights.
  - The stele platform, the Bi Đình and the stele.
  - The two trụ biểu and the kerb of the crescent pond.
  - The Bửu Thành walls, screen and walks, the sepulchre platform and the bửu phong.
- **Side tombs:**
  - Khiêm Thọ Lăng: tiers, two walls, the bửu phong and the screen.
  - Bồi Lăng: the Chấp Khiêm hall with wings, and a walled, paved tomb yard.
- **Precinct wall and leftovers:** the La Thành precinct wall. The remaining small mapped buildings (village houses, toilets, booth) are plain halls.
- Every paved court is marked in `S.paved`, so no trees grow on it.

## What is left
- The terrain lies 0.1–0.5 m above the water level over much of Lưu Khiêm and the crescent pond, so the water shows only in blocky patches. This is a terrain or water-data issue, not the replica's. The lake and pond are drawn by the shared water builder.
- The pavilions on the Tịnh Khiêm island and the details of the lake bridges are not modelled.
- The Thượng Khiêm and Tự Khiêm gates are not placed separately because their positions are unconfirmed. The west run of the La Thành is approximate.
- Heights and the statue order should be checked against measured drawings if any turn up.

## Polish
- La Thành body now uses the plain (unpatterned) kind in a mottled dark rubble colour instead of the shared brick-pattern masonry, with a dark groove band under the lime coping, as in the car panos of Đoàn Như Hải. Each 4 m length slopes with the smoothed coping line, so the coping runs level without steps.
