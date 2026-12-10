# UBND thành phố Huế, 16 Lê Lợi

The civic building is modeled by `buildCityHall` in `src/landmarks/central-buildings.ts`; its named place entry is in `public/data/stories.json`.

## Sources

- OSM way 695770476 (`amenity=townhall`, `building=office`, `building:levels=4`, address 16 Lê Lợi), in `data/raw/hue-osm.json`.
- [Google Maps place listing](https://www.google.com/maps/search/?api=1&query=UBND+Th%C3%A0nh+ph%E1%BB%91+Hu%E1%BA%BF%2C+16+L%C3%AA+L%E1%BB%A3i), checked 9 Dec 2026.
- [Google Maps street-level panorama](https://streetviewpixels-pa.googleapis.com/v1/thumbnail?panoid=PeHWbWSZ1HM69_I5TKtw5g&cb_client=search.gws-prod.grass&yaw=146.90436&pitch=0&thumbfov=100&w=1000&h=750), visual reference only.
- Google Maps showed 4.2/5 from 45 reviews when checked. The score is feedback about the place/service, not an architectural rating; no geometry is inferred from it.

## Visible features

- A broad, symmetrical cream facade with a taller central entrance block and a triangular pediment with a red-and-gold emblem.
- Lower, long side wings with repeated arched openings and dark red roofs.
- A central balcony, entrance steps and a row of flags in front of the building.

The model adds the visible pediment, raises the central roof above the side wings, darkens the roof and window accents, and places the flags in the forecourt. The exact material, height and concealed elevations are not established by this single street view; the OSM footprint and level count remain the plan/height references.
