# Cửa Chánh Tây (gate:Cửa Chánh Tây)

The main west gate (正西門) of the Huế Citadel (Kinh thành), on Thái Phiên street. Model:
`src/landmarks/places/gate-cua-chanh-tay.ts`. The generic Citadel gate in `src/landmarks/citadel.ts` skips it through
the gates loop's shared guard `replaced('gate:' + name)`. The rampart, its slot for the gate and the moat stay with
`places/kinhthanh.ts`; this file draws only the gate.

## Sources
- Wikimedia Commons, "File:Cổng Chánh Tây - panoramio.jpg" (photo of 1 May 2014), the outer face seen from below:
  https://commons.wikimedia.org/wiki/File:C%E1%BB%95ng_Ch%C3%A1nh_T%C3%A2y_-_panoramio.jpg
- VietnamPlus, "Khám phá kiến trúc 13 cửa thành của Kinh đô Huế":
  https://special.vietnamplus.vn/2021/12/08/13_cong_kinh_thanh_hue/ — on Thái Phiên; arch 1809 (Gia Long), vọng lâu
  1829; the vọng lâu destroyed in the 1968 fighting; "Nay cửa đã được tu sửa".
- VnExpress, "Dấu tích 13 cửa Kinh thành Huế xưa": https://vnexpress.net/dau-tich-13-cua-kinh-thanh-hue-xua-4300476.html
  — vọng lâu destroyed, since repaired and rebuilt; the gate reopened to traffic in 2004.
- Thanh Niên, "Kinh thành Huế có bao nhiêu cửa thành?": https://thanhnien.vn/kinh-thanh-hue-co-bao-nhieu-cua-thanh-1851072181.htm
- Tạp chí Sông Hương, "Cửa Sập, sập khi nào?": http://tapchisonghuong.com.vn/tap-chi/c283/n11856/Cua-Sap-sap-khi-nao.html
  — argues the arch and tower fell in the 1953 flood, not in 1968.
- vi.wikipedia "Kinh thành Huế": wall 6.6 m high, about 21 m thick (no detail on this gate).
- Footprint: `hue.json` `gates` (from OSM): centre (-2921.5, -633.0) m, 19.6 × 12.8 m, long axis along the wall.
  The rampart faces on the passage axis (from `data.wall`): outer at t = -8.15 m, inner at +9.5 m (+6.4 m at the
  gate's own notch). Overpass could not be reached from this session, so no newer OSM outline was fetched.
- `scripts/build-data.mjs`: OSM has no water polygon for the west-face moat, so the build draws it (issue #62): from
  the wall's outer face out to the far landing of the mapped cầu Chánh Tây (way 39416352), about 70 m off the wall. The
  bridge way now crosses water and is drawn as a bridge.

## Confirmed (photo and articles)
- One round-arched passage through bare red-brown brick, the arch ringed in brick voussoirs; a grey cornice ledge over
  it and the grey stone tablet 正西門 above.
- A grey cornice and a parapet of recessed panels between posts round the gate's flat top.
- The vọng lâu is masonry (lime-plastered brick), two storeys: the lower with a large arched opening in the middle of
  the long face and a smaller brick-rimmed arch either side; the upper a small block with a bare-brick panel; each
  storey under a plaster cornice edged with a row of tiles and corner ornaments.
- The street crosses the moat on cầu Chánh Tây (mapped in OSM) up to the arch.

## Estimated
- Heights: the block's flat top 8.0 m over the ground (about 1.4 m above the rampart), parapet 0.95 m; lower storey
  3.4 m on a 0.3 m plinth, upper storey 2.3 m; low tiled caps 0.55 / 0.7 m. Top about 16 m above the street.
- Tower plans 9.4 × 6.2 m and 4.8 × 3.4 m, centred on the OSM footprint; arch sizes on the tower (2.5 × 2.75 m
  middle, 1.5 × 1.95 m sides, 1.5 × 2.3 m on the ends).
- The passage keeps the shared `CITADEL_PASSAGE` (4.2 m wide, crown 5.4 m) so it matches the rampart's slot.
- The inner (city) face: Street View from the inner road (2024) shows it set back in a notch of the rampart, with an
  open forecourt between brick slot walls ending in two capped piers about 5.5 m high, and a blank panel where the
  outer face carries its name tablet.
- Colours from the single photo: brick #74503f with darker streaks, grey plaster #8f8b80, cream plaster #d3ccb6,
  tiles #8e4f3a.

## What changed
- Before: the generic Citadel gate (grey brick block, crenellated parapet, a timber two-tier pavilion with golden
  roofs). Now: red-brown brick front with brick-ringed arch, ledge and name tablet, panelled grey parapet, and the
  masonry two-storey vọng lâu with arched openings and tile-edged cornices. About 5k triangles.

## Street View alignment (2026-11-22)
- Six car panos and the satellite were used as visual reference only (nothing copied in). Axis 54° into the city
  and the centre match; the wall and roads line up at z19.
- Estimates now drawn: outer face t -8.3, inner face t +3.5 (the satellite flat top spans about t -8.8..+2.6 and
  17 m along the wall; drawn 17.6 m), forecourt t 3.5..9.6. Tower centred at t -4 (satellite about -2.4 after the
  lean correction, pano bearings about -5.7); lower storey 7.7 x 5.4 m, upper 3.9 x 2.8 m, upper arch open,
  corner eaves upswept. Brick #76604f with dark damp bands, grey plaster caps #8a857b.
- Disagreements kept as they were: the passage reads about 29 m long from the outer road (block is 12 m plus the
  forecourt); the forecourt is wider on the SE side than the shared 5.6 m slot; the satellite roof outline reads
  10.6 x 6.8 m (eave overhang and lean); the real rampart's inner side is stepped (about 4 m retaining wall, wall set
  back above) where kinhthanh.ts draws one 6.6 m face.

## Review fixes (2026-11-23)
- Passage in three stages, as the car pano through it shows: an outer vault 5.4 m wide with its crown at 5.7 m,
  t -8.8..-3.8 (the outer face moved out to the satellite's lean-corrected -8.8); the door arch, 4.7 m wide and
  0.8 m deep (seen 5-6 m from the outer mouth, about 635 px at fov 80); then the 4.2 m vault to the inner face at
  +3.5. Lining in red brick (#7e5c4c), mottled per course and lighter towards the mouths, damp at the foot, a stone
  course at the springing. The car pano a (t -9.3) now stands at the outer mouth, inside the opening.
- Still unresolved: from the outer mouth the inner mouth reads 25-30 m away (115 px at fov 80, and a car 15-18 m in
  is still under the vault), where the city-side pano b (inner arch about 16 m from t +19.5) and the satellite hold
  the inner face at about +3.5. The block stays at 12.3 m; the depth is an owner question.
- Vọng lâu resized from pano b (lower roof 270 px and upper 125 px against the 210 px arch, about 21 m away) and
  pano f (lower roof 215 px at about 33 m, 36 degrees off the end): lower storey 6.3 x 4.8 m, 2.1 m tall, roof about
  6.9 x 5.4 m over the eaves; upper 2.7 x 2.2 m, 1.9 m tall, roof about 3.3 m. Moved to t -1.5 and s +2 (NW of the
  axis): the satellite after the lean puts the roof at about t -1.4, s +2.8; pano b's parallax gives s +1.5.
- Roofs now pitched tile hips in orange-tan (#b4774c) with a slight flare and small corner ornaments, instead of
  flat slabs with standing tiles and spike fins; walls weathered grey plaster (#9d988b) with brick-red arch rims.
- Damp streaks on both fronts are tapered and close to the brick's colour; the hard olive bars are gone.
- Left for kinhthanh.ts / build-data (owner questions): stepped inner rampart, the forecourt wider on the SE, the
  moat as lotus field and the causeway width.

## Moat width
- The drawn west moat covers about 61,300 m². VNA (24/07/2026, on the moat-embankment project) gives 56,319 m² for
  this stretch. Matching that would put the outer bank about 50 m off the wall, where the bastion tips cut the moat
  into separate pieces and the bank falls short of the bridge's mapped landing. The 70 m bank was kept: it matches the
  landing and the mapped moat width south of the inlet (owner's call, 2026-11-22). The project figure may count only
  the open water inside revetments.

## Left
- A photo of the inner face and of the tower's ends, and the tower's measured size.
- A tree from the street planting stands just outside the outer arch (outside this place; left as it is).
