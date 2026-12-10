# Kinh thành Huế: the Citadel rampart

Model: `src/landmarks/places/kinhthanh.ts` (id `kinhthanh`). `src/geo/city.ts` `buildWalls` skips the main wall band
(`data.wall[0]`) when this replica is present. It still draws the other `data.wall` pieces (Trấn Bình Đài / Mang Cá),
which belong to other places.

## Sources
- https://vi.wikipedia.org/wiki/Kinh_thành_Huế: about 10 km round, 6.6 m high, 21 m thick, zigzag plan. Earth at first, brick-faced from the end of Gia Long's reign. 24 bastions (5 a side, 4 at the corners), earth fill faced inside and out with gạch vồ. Hộ Thành Hà over 7 km long.
- https://nghiencuulichsu.com/2015/09/26/cong-cuoc-xay-dung-kinh-thanh-hue/: perimeter 9,949 m (nearly 11 km with Trấn Bình Đài). Earth core, inner and outer faces of brick. A moat 22.8 m wide and 4 m deep, with a 10 m path between the moat and the wall. Hộ Thành Hà about 250 m beyond, 35 m wide, 7 km long. 24 bastions from 1818, each with a powder magazine. Embrasures: 3 on each flank and 5 on each face of a bastion.
- Plan: OSM relation 8541343 (the mapped wall band, already in `data.wall`), which follows the bastions on both edges.

## Confirmed and modelled
- Height 6.6 m to the wall walk (`WALL_H`), band about 21 m, plan and bastions as mapped. Brick on both faces, grassed earth walk on top (trees on it come from the foliage pass; the band is kept out of the landmark cover).
- Embrasures: 5 on each bastion face and 3 on each flank, on the bastions only. Straight outer runs are measured on the unclipped band (segments turning less than 0.14 rad merged); runs under 120 m count as bastion faces or flanks, 60 m and under as flanks. Curtains (130-240 m) get a plain parapet with no notches, as at Thượng Tứ.
- Gate slots are cut exactly as city.ts cuts them (`gateAxis`, `CITADEL_PASSAGE.slot`). The slot sides are left plain for the gate models.

## Google check (2026-11)
- Satellite (z18, 0.573 m/px) at the four corner bastions (E 16.470314,107.585971; N 16.490208,107.574698; S 16.461736,107.570606; W 16.478295,107.557923), overlaid on matched top renders: the mapped band sits on the visible rampart within about 1-3 px (1-2 m) at all four corners, so position, axis and plan are right and were not changed.
- The place's anchor (16.475125, 107.575335) is only the area's label point, in housing inside the walls; nothing of the rampart shows there.
- Street View, car pano on the Cửa Thượng Tứ bridge (16.4693728, 107.5845351, heading 330): height and line of the wall match. In daylight the brick reads a warm, muted red-brown with darker blotches; the base brick was warmed from the grey-black PAL.brick and the dark streaks thinned. The view also shows a stone-faced moat revetment (about 1.5-2 m above the water) and a grassed path, about 10 m wide by the source, between it and the wall foot. The mapped ground gives a 7-8 m path near Thượng Tứ, with a 2.6 m bank down to the water at y 0. This place now grasses that path; the bank's look (shared embankment shader) and the path's width (OSM-derived water in build-data) are shared and were not changed.

## Estimates
- Parapet (nữ tường): 1.1 m above the walk, 1.4 m thick, on the outer edge only. Embrasures 0.9 m wide, with a 0.45 m sill.
- Batter: the outer face leans in 0.75 m over its height, fading to upright within about 8 m of each gate so the gate fronts stay flush. The inner face is upright. The face visibly leans in Street View, but the amount is judged, not measured.
- Cordon: a brick string course with its centre 0.75 m below the top of the outer face, 0.32 m high, projecting 0.22 m, with a shadow strip under it. Street View at Thượng Tứ shows it; the size is judged.
- Weathering: soft dark streaks running down from under the cordon, broken into strips with ragged ends, plus faint relaid blotches. There is no dark damp band at the foot and no solid rectangles, which read as blocked openings in review. Colours are judged from photos.
- Berm: a dry-grass strip up to 6 m wide drawn on the mapped ground between the wall foot and the moat, stopping 1.2 m short of the water, the gates and the bridges.

## Not changed / left
- Moat (22.8 m) and the path beside it: left as the mapped water and ground, which already read right in plan, except the west face, which OSM lacks; the build draws it (width choice in `gate-cua-chanh-tay.md`).
- Ngự Hà: mapped water, not changed.
- Not modelled: powder magazines in the bastions, the ramps up to the walk (mã đạo), and the moat's stone revetment (the bank is the shared land edge). No source gave their positions or sizes.
- Not mine: the gates, Kỳ Đài, Trấn Bình Đài / Mang Cá, Đông Thành Thủy Quan.
- About 22k triangles added.

## Polish
Brick a little lighter and pinker (`#8a6a58` at 0.75); parapet coping now a lighter, flatter stone-brick tone, as in Street View from the Thượng Tứ bridge.
