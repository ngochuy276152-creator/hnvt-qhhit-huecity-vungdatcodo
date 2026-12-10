# Cầu Dã Viên (place id `bachho`)

Replica: `src/landmarks/places/bachho.ts`. Guards in `src/geo/city.ts` skip the
generic Dã Viên pavilions, the generic piers of the north-channel road spans and
the generic Bạch Hổ / Dã Viên rail bridges.

## What stands here today
The brief said the bridge was "rebuilt 2014-2017, replacing the old Bạch Hổ rail
bridge". That is not what the sources say. Two structures stand side by side:
- **Cầu Dã Viên road bridge**, a concrete girder bridge opened 2 Sept 2012. It
  crosses the river via the Dã Viên islet and carries six yellow-roofed viewing
  pavilions on outboard pier balconies.
- **The 1908 French steel Warren-truss rail bridges** just upstream (west):
  Bạch Hổ over the north channel and the short Dã Viên rail bridge over the
  south channel. Both are still in use and painted white. A motorbike lane is
  cantilevered on their west side.

## Sources
- https://mytour.vn/vi/blog/bai-viet/cau-da-vien.html (opened 2012, six pavilions, lights)
- https://en.vietnamplus.vn/hue-opens-perfume-river-bridge-post38593.vnp (opening, 2012)
- https://dtinews.dantri.com.vn/print/20120902073330080.htm (opening, size)
- https://vietbao.vn/hue-lan-thu-3-dieu-tau-cho-hang-chong-troi-cau-duong-sat-bach-ho-va-da-vien-571694.html (rail bridges still in use)
- Structurae entry (search snippet only: girder bridge)
- Wikimedia Commons: File:Dã_Viên_railway_and_road_bridges.jpg (2018), File:Cầu_Dã_Viên.jpg,
  File:Trên_cầu_Dã_Viên.jpg, File:Cầu_Dã_Viên_về_đêm_2013_(1).jpg, File:Hue_Vietnam_Perfume-River-01.jpg
- OSM (data/raw/hue-osm.json): ways 1431132252 (road bridge, beam), 1431132253 (rail, truss),
  126788031, 1111678123, 316199964, 1111678125/127

## Confirmed
- Road bridge: concrete girder deck, about 24.5 m wide (from the OSM outline and
  photos), opened 2012, six pavilions with yellow roofs and red columns, lit at night.
- Rail bridges: white steel Warren through-trusses, with five spans on Bạch Hổ.
  The bridge lines follow the OSM ways.

## Satellite and Street View alignment (Nov 2026)
Checked against Google satellite (z18-z20) and two Google-car Street View panos on the deck
(captures in scratch/, not in the repo).
- The road deck, the Bạch Hổ truss line and its ends already matched the satellite to about 1 m
  and 1 degree; the Dã Viên trusses stand about 10 m further north-west along their line than the
  OSM bridge way (north portal on the islet, south end at the bank), so the trusses were moved
  and a short plate girder carries the track over the rest of the way.
- The six pavilions are three facing pairs: two pairs over the north channel near its ends
  (55 m and 237 m from the north abutment) and the third where the deck leaves the islet for the
  south channel. None stands in mid-channel. Each sits on a balcony of about 6.4 m square against
  the deck edge, centre about 15.8 m off the bridge axis, which is about 1.8 m east of the line
  between the two OSM carriageways. Both car panos show the far pair at the same bearings as the
  model (within about 1 degree).
- Street View shows the pavilion roofs as dark red-brown/terracotta with ochre ridges; the 2013
  and 2018 Commons photos read as yellow glazed tiles. The model keeps yellow (owner question).
- Street View shows one undivided four-lane deck (double yellow line, no median), raised
  pavements, a white concrete balustrade and white twin-lantern lamp standards along both
  parapets. The model's deck is the generic pair of OSM one-way carriageways (median parapets,
  dark lamps in the middle, about 22 m wide instead of 24.5 m): not changed here.

## Estimates
- North-channel road piers: one under each pavilion pair (from the satellite), five equal
  spans of about 36.4 m between them (the press "five spans"), plus one near the north bank
  (left out where the mapped bank reaches over it).
- Pavilion size (4.4 m square, two-tier hip roof).
- Truss height 6 m, panels about 6 m. Dã Viên rail bridge: 2 truss spans plus a short girder span.
- Motorbike lane width (about 2 m) and its side (west, from the 2018 photo).
- Deck height above the water follows the model's compressed vertical scale.

## What changed
- Pavilions moved out of the carriageway onto outboard pier balconies. They are
  now open two-tier yellow-roofed pavilions with warm night lighting.
- The bowed generic trusses were replaced by straight white Warren trusses with
  portals and overhead bracing on concrete piers, plus a motorbike lane.
- The road bridge got wall piers with caps, a haunched girder soffit and pier floodlights.

## What is left
- The islet and south-channel road sections still use the generic piers.
- Road railings and lamp posts are still generic.
- Exact span lengths and pavilion dimensions are unconfirmed (no drawings found).

## Polish
Pavilion balconies now carry a white concrete balustrade (capped rail, solid base, posts every ~1.2 m) and a projecting white fascia, matching the deck parapet in Street View; the pavilion base has a second plinth step. Roof stays yellow (owner question open).

## Review fixes (Nov 2026)

- **One deck, drawn by the place.** The north-channel carriageways (the two OSM ways named Cầu Dã Viên) are no longer
  drawn as generic slabs with a median and 0.9 m parapets: `ownRoads(data)` in `places/bachho.ts` names them, and
  `geo/city.ts` (slabs, lamp glow) and `landmarks/life.ts` (median lamp posts) skip them while the place is built, as
  they do for Gia Hội. Traffic still rides the same profile. The deck is one 24.5 m slab on the real axis
  (`PAV_AXIS`): a 15.5 m four-lane carriageway (double yellow centre line, dashed lanes, edge lines), raised
  pavements, a white edge beam and a balustrade of square posts and balusters on both edges, open at the balconies.
  The haunched girders are inset 0.6 m under it, so the old saw-tooth edge is gone.
- **Level.** Street View shows the truss's top chord just above the road parapet: the road runs ~2 m above the
  1908 rail deck (LAND_Y + 0.5, which the trains are fixed to). `geo/bridges.ts` gives Cầu Dã Viên a 2.0 m rise
  climbing over the first and last 12 % of each way, so the road lifts, not the rail.
- **Lamps.** Double-armed lamp posts every ~30 m along both kerbs, staggered off the pavilions (Street View).
- **Trusses.** Heavier cream-grey members: built-up laced diagonals and end posts, a vertical at every panel point,
  deeper chords.
- **Still open:** the pavilion roof colour (yellow in 2013–2018 photos, dark red-brown in 2025 imagery) waits for
  the owner.
