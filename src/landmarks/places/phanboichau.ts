import { KIND, hex, shade } from '../../geo/buf.ts';
import { groundHeightAt } from '../helpers.ts';
import { LAND_Y } from '../../config.ts';
import type { PlaceBuildContext } from '../../types.ts';

// Công viên Phan Bội Châu: the small park at the south foot of cầu Trường Tiền (OSM leisure=park way 239566225,
// about 4,100 m²) with the bronze Phan Bội Châu monument (OSM node 4555491489). The statue is drawn as a plain standing
// figure on a stepped granite plinth: no likeness and no facing source, so it is a stand-in until a photo is matched.
// Sources and estimates: docs/places/phanboichau.md.

export const id = 'phanboichau';

const STATUE: [number, number] = [101.0, 193.0]; // OSM node 4555491489, scene metres

export function build({ S }: PlaceBuildContext) {
  const [x, z] = STATUE;
  const g = groundHeightAt(x, z);
  const prevKind = S.kind, prevBase = S.base;
  S.base = g - LAND_Y;
  const stone = hex('#9a958a'), step = hex('#b3ada0'), bronze = hex('#4a4034');
  S.kind = KIND.PLAIN;
  S.box(x, z, g - 0.2, g + 0.25, 4.4, 4.4, 0, step, { top: shade(step, 1.05), bottom: true });
  S.box(x, z, g + 0.25, g + 0.55, 3.4, 3.4, 0, step, { top: shade(step, 1.05) });
  S.box(x, z, g + 0.55, g + 2.3, 1.6, 1.6, 0, stone, { top: shade(stone, 1.08), taper: 0.92 });
  // the figure: robe, shoulders, head, headcloth
  S.cyl(x, z, g + 2.3, g + 3.7, 0.5, 0.34, 10, bronze);
  S.cyl(x, z, g + 3.7, g + 4.15, 0.36, 0.3, 10, bronze);
  S.cyl(x, z, g + 4.15, g + 4.5, 0.2, 0.2, 10, bronze);
  S.cyl(x, z, g + 4.5, g + 4.62, 0.24, 0.24, 10, shade(bronze, 0.85));
  S.kind = prevKind;
  S.base = prevBase;
}
