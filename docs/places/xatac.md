# Đàn Xã Tắc (`xatac`)

Model: `src/landmarks/places/xatac.ts` (new; no older builder drew this place, so no guard was needed).

## Sources
- vi.wikipedia, "Đàn Xã Tắc (Huế)": https://vi.wikipedia.org/wiki/Đàn_Xã_Tắc_(Huế)
- kienthuc.net.vn: https://kienthuc.net.vn/kho-tri-thuc/bi-mat-tam-linh-cua-dan-te-co-quy-tu-dat-dai-cua-ca-nuoc-viet-1722849.html
- tienphong.vn (2022 rite): https://tienphong.vn/ton-nghiem-le-te-xa-tac-tai-hue-post1723792.tpo
- OpenStreetMap, local raw extract `data/raw/hue-osm.json`: node 6533792207; ways 695810888 (upper tier), 695810875
  (walk round its foot), 695810876-79 (upper stairs), 695810884-87 (walks across the lower tier), 695810866 (lawn),
  39415133 / 695810889 (Xã Tắc lane).

## Confirmed
- Built 1806 (Gia Long). Two square open-air tiers. The altar faces north (the citadel's north, the NW in the model).
- Lower tier: about 73 m a side, 1.2-1.23 m high, brick base. Upper tier: 1.6 m high. Wikipedia says about 30 m a side
  and kienthuc says 28 m. OSM measures 30.4 m, which is used. The upper base is laterite (đá gan gà).
- Railings are about 0.9 m: red on the lower tier, yellow on the upper (Wikipedia only).
- Stairs in the middle of each side of the tiers (Wikipedia: four on the first tier; OSM maps four on the upper).
- A low wall with gates on the north, east and west, and none on the south.
- Restored from 2007, with the rite revived in 2008. Today both tiers are lawn (OSM grassland), not the five-colour
  earth of the original.

## Today's site (Google satellite and car Street View, checked 2026-11)
- The upper tier stands where OSM puts it, within about 1 m, its edges about 36 degrees off the grid. Matched views
  from three car panos (Xã Tắc lane west and north of the altar) put its width, height (about 1.6 m of brick plus a
  0.9 m balustrade) and stair positions in the same place as the model.
- It is the only raised part today. The lawn round it is flush with its foot and with the lanes: no 1.2 m lower tier,
  no red railing, no enclosing wall or gate posts. The four grey stone walks run out across the lawn to about 34 m
  from the centre (27 m on the south, where they meet the open ground toward Trần Nguyên Hãn).
- The upper tier's base reads as dark red-brown brick, its balustrade as weathered grey stone with openwork panels.
- A stone incense burner (đỉnh) stands on the lawn north-west of the upper tier (not modelled).
- Note on the captures: the Street View frames fit the model at a horizontal field of view of about 105 degrees, not
  the 80 requested.

## Drawn
- The upper tier with its brick base, grey balustrade with dark openwork panels, and a stone stair in the middle of
  each side; its lawn is kept clear of the scattered city trees (bare on the satellite).
- The lower tier only as its flush lawn square (73 m, cut at 27 m on the south) with the four grey walks to its edges.

## Estimated
- The lower tier's lawn stops at 27 m on the south (satellite); the other three sides are 36.5 m from the centre.
- Step counts: 7 per flight. Stair width 3.8 m (from the OSM walk widths).
- Balustrade detail and the colours.

## Left out / open
- The square pond (minh đường) in front, the 32 stone bases for umbrella poles, and the mù u tree rows. None of
  them are in OSM today. The low wall and gates of the sources are not there today
  (Street View) and are not drawn.
- Owner question: the sources give a 1.2 m brick lower tier with a red railing and a yellow upper railing; today's
  imagery shows neither (flush lawn, grey stone balustrade). The model follows the imagery.
- No night lights; no lighting at the site was found in any source.
- The lawn square and its walks are the place's own ground: `clearings()` in the place file (read by geo/city.ts through
  places/index.ts `placeClearings`) keeps the city's OSM footways (695810875, 695810884-87), paved areas and lawn patch
  (695810866) off it, and keeps generated trees and houses off it, so only one slate walk shows on each axis.
- The stone incense burner (đỉnh) on the lawn north-west of the tier is drawn from the west car pano (about 1 m wide,
  1.8 m to the tops of its ears; size estimated).
- The brick base leans in about 9 cm (estimated from the panos) and reads dark, mottled brown.
