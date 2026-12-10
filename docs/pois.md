# Points of interest (Section 7)

`data/pois.json` lists eateries, cafes and specialty shops as light markers: tier 4 places of kind `poi`, no 3D model, so
they cost nothing per frame. The card text is in `public/data/stories.json` (same ids, `poi-…`).

A POI is placed only when it has coordinates: `osm: ["way" | "node", id]` (read from `data/raw/`) or `lat` and `lon`.
One with neither is skipped by `npm run data:build` with a count in its log, never guessed from the address. Addresses
use the old ward names; match by position.

All 17 entries currently lack coordinates (the OSM extracts in `data/raw/` hold none of these venues). To fill them, run
this in Overpass Turbo over the Huế box (16.38,107.5385,16.53,107.62) and match the ways/nodes by name:

```
[out:json][timeout:60];
(
  nwr["name"~"Mụ|Mệ Kéo|Bà Tuyết|O Phượng|Hoà Đồng|Hòa Đồng|Đập Đá|Bà Đỏ|Hàng Me|Lạc Thiện|Gia Di|Chè Hẻm|Tôn Dịch|Ô Thọ|Thiên Hương|Nam Thuận|Phương Nam|Cà phê Muối|Salt",i]({{bbox}});
  nwr["amenity"~"restaurant|cafe|fast_food"]({{bbox}});
);
out center tags;
```

Left out on purpose: Tây Hồ conical-hat village (outside the map), Thủy Xuân incense and Phường Đúc bronze villages (already
places), and the Thiên Hương / Kinh Đô showroom chains (streets, no single address).
