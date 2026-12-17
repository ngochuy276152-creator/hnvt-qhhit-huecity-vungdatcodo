import * as THREE from 'three';

/**
 * High-detail procedural 3D monument for young Nguyễn Tất Thành (Hồ Chí Minh)
 * in the central ceremonial circle of Trường THPT Chuyên Quốc Học Huế.
 *
 * Built from scratch using multi-part composite THREE.Group meshes, smooth
 * parametric/lathe/tube/extruded geometries, procedural PBR textures, and
 * dynamic 3-point artistic monument lighting.
 */

export interface StatueMonumentOptions {
  threeLib?: typeof THREE;
  center: [number, number];
  groundY: number;
  facingAngle: number;
  landmarkId?: string;
}

export interface StatueMonumentHandle {
  root: THREE.Group;
  lampGlowPositions: number[];
  lampGlowColors: number[];
  update: (time: number, glow: number, rain: number) => void;
}

interface MonumentMaterials {
  terracotta: THREE.MeshStandardMaterial;
  creamStone: THREE.MeshStandardMaterial;
  graniteHoned: THREE.MeshStandardMaterial;
  granitePolished: THREE.MeshPhysicalMaterial;
  bronzeBody: THREE.MeshPhysicalMaterial;
  bronzeBurnished: THREE.MeshPhysicalMaterial;
  bronzeCrevice: THREE.MeshPhysicalMaterial;
  bronzeGold: THREE.MeshPhysicalMaterial;
  bookPages: THREE.MeshStandardMaterial;
  plaqueFace: THREE.MeshStandardMaterial;
  fixtureLens: THREE.MeshStandardMaterial;
}

function makeCanvas(w: number, h: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D | null;
} {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
  return { canvas, ctx };
}

function pseudoNoise(x: number, y: number, seed = 13.7): number {
  const s = Math.sin(x * 12.9898 + y * 78.233 + seed) * 43758.5453;
  return s - Math.floor(s);
}

function createBronzeMaps(): {
  albedoMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const albedo = makeCanvas(size, size);
  const rough = makeCanvas(size, size);
  const bump = makeCanvas(size, size);

  if (albedo.ctx && rough.ctx && bump.ctx) {
    // Rich warm cast-bronze base with subtle foundry oxidation bands
    const grad = albedo.ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#b5843c');
    grad.addColorStop(0.45, '#9d6e2c');
    grad.addColorStop(1, '#7e5620');
    albedo.ctx.fillStyle = grad;
    albedo.ctx.fillRect(0, 0, size, size);

    rough.ctx.fillStyle = '#5a5a5a';
    rough.ctx.fillRect(0, 0, size, size);

    bump.ctx.fillStyle = '#808080';
    bump.ctx.fillRect(0, 0, size, size);

    // Fine cast grain, subtle green-umber patina flecks, and brushed sheen streaks
    for (let i = 0; i < 1600; i++) {
      const px = pseudoNoise(i, 1.3) * size;
      const py = pseudoNoise(i, 7.9) * size;
      const r = 0.8 + pseudoNoise(i, 3.1) * 2.2;
      const warm = pseudoNoise(i, 5.7) > 0.42;

      albedo.ctx.fillStyle = warm ? 'rgba(218, 170, 88, 0.08)' : 'rgba(62, 46, 22, 0.10)';
      albedo.ctx.beginPath();
      albedo.ctx.arc(px, py, r, 0, Math.PI * 2);
      albedo.ctx.fill();

      rough.ctx.fillStyle = warm ? 'rgba(68, 68, 68, 0.18)' : 'rgba(138, 138, 138, 0.16)';
      rough.ctx.beginPath();
      rough.ctx.arc(px, py, r * 1.1, 0, Math.PI * 2);
      rough.ctx.fill();

      bump.ctx.fillStyle = warm ? 'rgba(155, 155, 155, 0.16)' : 'rgba(98, 98, 98, 0.18)';
      bump.ctx.beginPath();
      bump.ctx.arc(px, py, r, 0, Math.PI * 2);
      bump.ctx.fill();
    }

    // Fine vertical foundry polishing striations
    for (let s = 0; s < 140; s++) {
      const sx = pseudoNoise(s, 11.4) * size;
      const sy = pseudoNoise(s, 19.2) * size;
      const len = 14 + pseudoNoise(s, 23.8) * 32;
      albedo.ctx.strokeStyle = 'rgba(225, 182, 102, 0.055)';
      albedo.ctx.lineWidth = 1;
      albedo.ctx.beginPath();
      albedo.ctx.moveTo(sx, sy);
      albedo.ctx.lineTo(sx + (pseudoNoise(s, 2.7) - 0.5) * 4, sy + len);
      albedo.ctx.stroke();
    }
  }

  const albedoMap = new THREE.CanvasTexture(albedo.canvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.wrapS = THREE.RepeatWrapping;
  albedoMap.wrapT = THREE.RepeatWrapping;
  albedoMap.repeat.set(2, 3);
  albedoMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(rough.canvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 3);
  roughnessMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bump.canvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 4);
  bumpMap.needsUpdate = true;

  return { albedoMap, roughnessMap, bumpMap };
}

function createGraniteMaps(): {
  albedoMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const albedo = makeCanvas(size, size);
  const rough = makeCanvas(size, size);

  if (albedo.ctx && rough.ctx) {
    albedo.ctx.fillStyle = '#18191c';
    albedo.ctx.fillRect(0, 0, size, size);

    rough.ctx.fillStyle = '#242424';
    rough.ctx.fillRect(0, 0, size, size);

    // Vietnamese Kim Sa black granite crystalline quartz & golden mica flecks
    for (let i = 0; i < 2200; i++) {
      const px = pseudoNoise(i, 4.1) * size;
      const py = pseudoNoise(i, 9.3) * size;
      const r = 0.5 + pseudoNoise(i, 6.4) * 1.4;
      const pick = pseudoNoise(i, 15.2);
      if (pick > 0.94) {
        albedo.ctx.fillStyle = 'rgba(218, 188, 122, 0.34)'; // subtle golden mica fleck
        rough.ctx.fillStyle = 'rgba(18, 18, 18, 0.5)';
      } else if (pick > 0.65) {
        albedo.ctx.fillStyle = 'rgba(84, 88, 96, 0.25)';
        rough.ctx.fillStyle = 'rgba(54, 54, 54, 0.3)';
      } else {
        albedo.ctx.fillStyle = 'rgba(12, 13, 15, 0.32)';
        rough.ctx.fillStyle = 'rgba(30, 30, 30, 0.3)';
      }
      albedo.ctx.fillRect(px, py, r, r);
      rough.ctx.fillRect(px, py, r, r);
    }
  }

  const albedoMap = new THREE.CanvasTexture(albedo.canvas);
  albedoMap.colorSpace = THREE.SRGBColorSpace;
  albedoMap.wrapS = THREE.RepeatWrapping;
  albedoMap.wrapT = THREE.RepeatWrapping;
  albedoMap.repeat.set(2, 2);
  albedoMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(rough.canvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);
  roughnessMap.needsUpdate = true;

  return { albedoMap, roughnessMap };
}

function createStoneGrainTexture(baseHex: string, tintHex: string, repeat = 4): THREE.CanvasTexture {
  const size = 128;
  const { canvas, ctx } = makeCanvas(size, size);
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 650; i++) {
      const px = pseudoNoise(i, 2.1) * size;
      const py = pseudoNoise(i, 8.7) * size;
      const r = 0.7 + pseudoNoise(i, 5.1) * 1.6;
      ctx.fillStyle = tintHex;
      ctx.globalAlpha = 0.08 + pseudoNoise(i, 11.1) * 0.14;
      ctx.fillRect(px, py, r, r);
    }
    ctx.globalAlpha = 1;
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.needsUpdate = true;
  return tex;
}

function createBookPagesTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const { canvas, ctx } = makeCanvas(w, h);
  if (ctx) {
    ctx.fillStyle = '#c49b56';
    ctx.fillRect(0, 0, w, h);
    for (let x = 4; x < w; x += 6) {
      ctx.fillStyle = x % 12 === 0 ? 'rgba(68, 44, 16, 0.42)' : 'rgba(232, 198, 128, 0.35)';
      ctx.fillRect(x, 0, 2, h);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createDetailedPlaqueTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const { canvas, ctx } = makeCanvas(w, h);
  if (ctx) {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#2a2621');
    bg.addColorStop(0.5, '#1b1916');
    bg.addColorStop(1, '#27231e');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Double ornamental gilded frame & corner brackets
    ctx.strokeStyle = '#d4a644';
    ctx.lineWidth = 6;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.strokeStyle = '#8b6a27';
    ctx.lineWidth = 2;
    ctx.strokeRect(26, 26, w - 52, h - 52);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Embossed drop shadow + crisp metallic gold lettering
    ctx.font = '700 68px "Be Vietnam Pro", "Times New Roman", Georgia, serif';
    ctx.fillStyle = '#0c0a08';
    ctx.fillText('NGUYỄN TẤT THÀNH', w / 2 + 3, 108);
    const goldGrad = ctx.createLinearGradient(0, 62, 0, 142);
    goldGrad.addColorStop(0, '#ffe38e');
    goldGrad.addColorStop(0.55, '#e8b948');
    goldGrad.addColorStop(1, '#b88424');
    ctx.fillStyle = goldGrad;
    ctx.fillText('NGUYỄN TẤT THÀNH', w / 2, 104);

    // Subtle engraved historical subtitle
    ctx.font = '600 28px "Be Vietnam Pro", Arial, sans-serif';
    ctx.fillStyle = '#c8a65a';
    ctx.fillText('HỌC SINH TRƯỜNG QUỐC HỌC (1907 – 1909)', w / 2, 182);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createMaterials(): MonumentMaterials {
  const bronzeMaps = createBronzeMaps();
  const graniteMaps = createGraniteMaps();
  const brickTex = createStoneGrainTexture('#9a4332', '#5b2117', 5);
  const creamTex = createStoneGrainTexture('#dfd4be', '#b8aa8f', 4);
  const pagesTex = createBookPagesTexture();
  const plaqueTex = createDetailedPlaqueTexture();

  return {
    terracotta: new THREE.MeshStandardMaterial({
      map: brickTex,
      roughness: 0.84,
      metalness: 0.02,
    }),
    creamStone: new THREE.MeshStandardMaterial({
      map: creamTex,
      roughness: 0.70,
      metalness: 0.04,
    }),
    graniteHoned: new THREE.MeshStandardMaterial({
      map: graniteMaps.albedoMap,
      roughness: 0.44,
      metalness: 0.08,
    }),
    granitePolished: new THREE.MeshPhysicalMaterial({
      map: graniteMaps.albedoMap,
      roughnessMap: graniteMaps.roughnessMap,
      roughness: 0.16,
      metalness: 0.08,
      clearcoat: 0.90,
      clearcoatRoughness: 0.10,
      reflectivity: 0.92,
      envMapIntensity: 1.25,
    }),
    bronzeBody: new THREE.MeshPhysicalMaterial({
      map: bronzeMaps.albedoMap,
      roughnessMap: bronzeMaps.roughnessMap,
      bumpMap: bronzeMaps.bumpMap,
      bumpScale: 0.008,
      color: 0xdab06a,
      metalness: 0.90,
      roughness: 0.34,
      clearcoat: 0.18,
      clearcoatRoughness: 0.36,
      anisotropy: 0.32,
      envMapIntensity: 1.38,
    }),
    bronzeBurnished: new THREE.MeshPhysicalMaterial({
      map: bronzeMaps.albedoMap,
      roughnessMap: bronzeMaps.roughnessMap,
      color: 0xf2cb7c,
      metalness: 0.93,
      roughness: 0.24,
      clearcoat: 0.24,
      clearcoatRoughness: 0.26,
      anisotropy: 0.4,
      envMapIntensity: 1.48,
    }),
    bronzeCrevice: new THREE.MeshPhysicalMaterial({
      map: bronzeMaps.albedoMap,
      bumpMap: bronzeMaps.bumpMap,
      bumpScale: 0.01,
      color: 0x6f5129,
      metalness: 0.82,
      roughness: 0.50,
      clearcoat: 0.08,
      clearcoatRoughness: 0.5,
      envMapIntensity: 1.15,
    }),
    bronzeGold: new THREE.MeshPhysicalMaterial({
      color: 0xf0c14b,
      metalness: 0.95,
      roughness: 0.22,
      clearcoat: 0.25,
      clearcoatRoughness: 0.22,
      envMapIntensity: 1.5,
    }),
    bookPages: new THREE.MeshStandardMaterial({
      map: pagesTex,
      color: 0xe6c884,
      metalness: 0.72,
      roughness: 0.42,
      envMapIntensity: 1.1,
    }),
    plaqueFace: new THREE.MeshStandardMaterial({
      map: plaqueTex,
      roughness: 0.34,
      metalness: 0.55,
      envMapIntensity: 1.25,
    }),
    fixtureLens: new THREE.MeshStandardMaterial({
      color: 0xfff0cc,
      emissive: 0xffb854,
      emissiveIntensity: 0.25,
      roughness: 0.2,
      metalness: 0.1,
    }),
  };
}

function makeChamferedSquareShape(size: number, chamfer: number): THREE.Shape {
  const h = size * 0.5;
  const c = Math.min(chamfer, h * 0.45);
  const shape = new THREE.Shape();
  shape.moveTo(-h + c, -h);
  shape.lineTo(h - c, -h);
  shape.lineTo(h, -h + c);
  shape.lineTo(h, h - c);
  shape.lineTo(h - c, h);
  shape.lineTo(-h + c, h);
  shape.lineTo(-h, h - c);
  shape.lineTo(-h, -h + c);
  shape.closePath();
  return shape;
}

function makeExtrudedSlab(
  size: number,
  height: number,
  chamfer: number,
  bevelSize = 0.02,
  bevelThickness = 0.02,
): THREE.ExtrudeGeometry {
  const shape = makeChamferedSquareShape(size - bevelSize * 2, chamfer);
  const depth = Math.max(0.01, height - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, bevelThickness, 0);
  geo.computeVertexNormals();
  return geo;
}

function makeTaperedChamferedPrism(
  bottomSize: number,
  topSize: number,
  height: number,
  chamferRatio = 0.08,
): THREE.BufferGeometry {
  const ringPts = (sz: number): [number, number][] => {
    const h = sz * 0.5;
    const c = sz * chamferRatio;
    return [
      [-h + c, -h], [h - c, -h],
      [h, -h + c], [h, h - c],
      [h - c, h], [-h + c, h],
      [-h, h - c], [-h, -h + c],
    ];
  };
  const bRing = ringPts(bottomSize);
  const tRing = ringPts(topSize);
  const positions: number[] = [];
  const uvs: number[] = [];

  const pushTri = (a: [number, number, number], b: [number, number, number], c: [number, number, number], u0 = 0, v0 = 0, u1 = 1, v1 = 1) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    uvs.push(u0, v0, u1, v0, u1, v1);
  };

  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    const b0 = bRing[i], b1 = bRing[j];
    const t0 = tRing[i], t1 = tRing[j];
    const u0 = i / 8, u1 = (i + 1) / 8;
    // Counter-clockwise winding facing outward
    pushTri([b0[0], 0, b0[1]], [t1[0], height, t1[1]], [b1[0], 0, b1[1]], u0, 0, u1, 1);
    pushTri([b0[0], 0, b0[1]], [t0[0], height, t0[1]], [t1[0], height, t1[1]], u0, 0, u1, 1);
  }
  // Top cap
  for (let i = 1; i < 7; i++) {
    const t0 = tRing[0], t1 = tRing[i], t2 = tRing[i + 1];
    pushTri([t0[0], height, t0[1]], [t2[0], height, t2[1]], [t1[0], height, t1[1]]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

function buildPedestalAndDais(mats: MonumentMaterials): {
  pedestalGroup: THREE.Group;
  plinthTopY: number;
  fixtureGlowPoints: [number, number, number][];
} {
  const group = new THREE.Group();
  group.name = 'quochoc-statue-pedestal';

  // 4-step ceremonial dais starting slightly below brick court (y = -0.04) so it sits flush with zero gap
  const steps: { size: number; y0: number; h: number; chamfer: number; mat: THREE.Material }[] = [
    { size: 5.80, y0: -0.04, h: 0.22, chamfer: 0.42, mat: mats.terracotta },
    { size: 5.04, y0: 0.18, h: 0.18, chamfer: 0.36, mat: mats.creamStone },
    { size: 4.30, y0: 0.36, h: 0.18, chamfer: 0.30, mat: mats.terracotta },
    { size: 3.52, y0: 0.54, h: 0.16, chamfer: 0.24, mat: mats.graniteHoned },
  ];
  for (const s of steps) {
    const mesh = new THREE.Mesh(makeExtrudedSlab(s.size, s.h, s.chamfer, 0.02, 0.02), s.mat);
    mesh.position.y = s.y0;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // Polished black granite lower plinth & torus collar
  const pedBase = new THREE.Mesh(makeExtrudedSlab(2.34, 0.24, 0.18, 0.03, 0.03), mats.granitePolished);
  pedBase.position.y = 0.70;
  pedBase.castShadow = true;
  pedBase.receiveShadow = true;
  group.add(pedBase);

  const pedCollar = new THREE.Mesh(makeExtrudedSlab(2.12, 0.12, 0.16, 0.02, 0.02), mats.granitePolished);
  pedCollar.position.y = 0.94;
  pedCollar.castShadow = true;
  pedCollar.receiveShadow = true;
  group.add(pedCollar);

  // Tapered polished granite monument shaft
  const shaftY = 1.06;
  const shaftH = 1.66;
  const shaft = new THREE.Mesh(makeTaperedChamferedPrism(1.94, 1.74, shaftH, 0.075), mats.granitePolished);
  shaft.position.y = shaftY;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  group.add(shaft);

  // Upper granite cornice & gilded bronze lotus molding
  const neck = new THREE.Mesh(makeExtrudedSlab(1.88, 0.08, 0.14, 0.015, 0.015), mats.granitePolished);
  neck.position.y = 2.72;
  neck.castShadow = true;
  neck.receiveShadow = true;
  group.add(neck);

  const cap = new THREE.Mesh(makeExtrudedSlab(2.18, 0.16, 0.16, 0.028, 0.025), mats.granitePolished);
  cap.position.y = 2.80;
  cap.castShadow = true;
  cap.receiveShadow = true;
  group.add(cap);

  const goldMolding = new THREE.Mesh(makeExtrudedSlab(1.74, 0.07, 0.12, 0.018, 0.018), mats.bronzeGold);
  goldMolding.position.y = 2.96;
  goldMolding.castShadow = true;
  goldMolding.receiveShadow = true;
  group.add(goldMolding);

  // Cast bronze statue foot-plinth
  const bronzePlinth = new THREE.Mesh(makeExtrudedSlab(1.40, 0.19, 0.10, 0.025, 0.025), mats.bronzeBody);
  bronzePlinth.position.y = 3.03;
  bronzePlinth.castShadow = true;
  bronzePlinth.receiveShadow = true;
  group.add(bronzePlinth);

  // Front engraved gilded bronze plaque ("NGUYỄN TẤT THÀNH") on +Z face
  const plaqueFrame = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.47, 0.05), mats.bronzeGold);
  plaqueFrame.position.set(0, 2.06, 0.905);
  plaqueFrame.rotation.x = -0.058;
  group.add(plaqueFrame);

  const plaqueFace = new THREE.Mesh(new THREE.PlaneGeometry(1.64, 0.41), mats.plaqueFace);
  plaqueFace.position.set(0, 2.06, 0.932);
  plaqueFace.rotation.x = -0.058;
  group.add(plaqueFace);

  const studGeo = new THREE.SphereGeometry(0.018, 8, 6);
  for (const sx of [-0.79, 0.79]) {
    for (const sy of [-0.18, 0.18]) {
      const stud = new THREE.Mesh(studGeo, mats.bronzeGold);
      stud.position.set(sx, 2.06 + sy, 0.935 - sy * 0.058);
      group.add(stud);
    }
  }

  // Rear ceremonial lotus medallion on -Z face
  const medBase = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.32, 0.04, 24), mats.bronzeBody);
  medBase.rotation.x = Math.PI / 2 - 0.058;
  medBase.position.set(0, 2.06, -0.905);
  group.add(medBase);

  const petalGeo = new THREE.SphereGeometry(0.085, 8, 6);
  petalGeo.scale(0.65, 1.45, 0.35);
  for (let p = 0; p < 10; p++) {
    const a = (p / 10) * Math.PI * 2;
    const petal = new THREE.Mesh(petalGeo, mats.bronzeGold);
    petal.position.set(Math.sin(a) * 0.17, 2.06 + Math.cos(a) * 0.17, -0.925);
    petal.rotation.z = -a;
    group.add(petal);
  }
  const medBoss = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8), mats.bronzeGold);
  medBoss.scale.set(1, 1, 0.5);
  medBoss.position.set(0, 2.06, -0.928);
  group.add(medBoss);

  // 4 Recessed Brass Ground Uplight Fixtures at the 4 corners of the granite apron
  const fixtureGlowPoints: [number, number, number][] = [];
  const casingGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.09, 14);
  const lensGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.02, 14);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const fx = sx * 1.38;
      const fz = sz * 1.38;
      const housing = new THREE.Group();
      housing.position.set(fx, 0.70, fz);
      housing.lookAt(0, 4.6, 0);
      housing.rotateX(Math.PI / 2);

      const casing = new THREE.Mesh(casingGeo, mats.bronzeCrevice);
      const lens = new THREE.Mesh(lensGeo, mats.fixtureLens);
      lens.position.y = 0.045;
      housing.add(casing, lens);
      group.add(housing);
      fixtureGlowPoints.push([fx, 0.77, fz]);
    }
  }

  return { pedestalGroup: group, plinthTopY: 3.22, fixtureGlowPoints };
}

function buildSculptedAoDaiGeometry(): THREE.BufferGeometry {
  // Smooth continuous parametric robe (48 radial x 44 height rings) with natural
  // contrapposto lean, shoulder taper, chest/waist shaping, and vertical cloth pleats.
  const radSegs = 48;
  const hSegs = 44;
  const hMin = 0.34;
  const hMax = 2.15;

  // [h, rx, rz, uShift, vShift]
  const profile: [number, number, number, number, number][] = [
    [0.34, 0.43, 0.27, 0.00, 0.01],
    [0.52, 0.44, 0.27, 0.00, 0.01],
    [0.76, 0.41, 0.255, 0.00, 0.005],
    [1.04, 0.37, 0.235, 0.005, 0.00],
    [1.30, 0.325, 0.215, 0.01, 0.00],
    [1.50, 0.315, 0.205, 0.01, 0.00],
    [1.68, 0.345, 0.215, 0.005, 0.01],
    [1.86, 0.41, 0.225, 0.00, 0.015],
    [1.99, 0.425, 0.22, 0.00, 0.01],
    [2.08, 0.32, 0.175, 0.00, 0.005],
    [2.15, 0.165, 0.135, 0.00, 0.00],
  ];

  const sampleProfile = (h: number): [number, number, number, number] => {
    for (let i = 1; i < profile.length; i++) {
      if (h <= profile[i][0] || i === profile.length - 1) {
        const p0 = profile[i - 1], p1 = profile[i];
        const t = Math.max(0, Math.min(1, (h - p0[0]) / (p1[0] - p0[0] || 1)));
        const st = t * t * (3 - 2 * t);
        return [
          p0[1] + (p1[1] - p0[1]) * st,
          p0[2] + (p1[2] - p0[2]) * st,
          p0[3] + (p1[3] - p0[3]) * st,
          p0[4] + (p1[4] - p0[4]) * st,
        ];
      }
    }
    return [0.2, 0.15, 0, 0];
  };

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= hSegs; iy++) {
    const vFrac = iy / hSegs;
    const h = hMin + (hMax - hMin) * vFrac;
    const [rx, rz, uOff, vOff] = sampleProfile(h);
    const foldAmp = Math.max(0, 1 - (h - hMin) / 1.35) * 0.026;

    for (let ix = 0; ix <= radSegs; ix++) {
      const uFrac = ix / radSegs;
      const theta = uFrac * Math.PI * 2;
      const c = Math.cos(theta);
      const s = Math.sin(theta);

      // Asymmetric cloth folds (gentle sinusoidal drape along skirt + subtle back spine groove)
      const drape =
        Math.sin(theta * 5 + vFrac * 1.4) * foldAmp * 0.65 +
        Math.cos(theta * 3 - vFrac * 1.1) * foldAmp * 0.55;
      // Subtle chest contour on front (+z) and back shoulder blades (-z)
      const chestBulge = s > 0 ? Math.exp(-Math.pow((h - 1.82) / 0.22, 2)) * s * 0.024 : 0;
      const spineGroove = s < -0.5 ? Math.exp(-Math.pow(c / 0.25, 2)) * (1 - Math.abs(vFrac - 0.72)) * -0.018 : 0;

      const x = uOff + (rx + drape) * c;
      const z = vOff + (rz + drape + chestBulge + spineGroove) * s;
      positions.push(x, h, z);
      uvs.push(uFrac, vFrac);
    }
  }

  const stride = radSegs + 1;
  for (let iy = 0; iy < hSegs; iy++) {
    for (let ix = 0; ix < radSegs; ix++) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      // Outward-facing triangles
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  // Bottom hem cap so underside looks solid when viewed from dais below
  const centerIdx = positions.length / 3;
  positions.push(0, hMin + 0.06, 0);
  uvs.push(0.5, 0);
  for (let ix = 0; ix < radSegs; ix++) {
    indices.push(centerIdx, ix, ix + 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildFrontOverlapFlapGeometry(): THREE.BufferGeometry {
  // Sculpted asymmetric overlapping áo dài front panel sweeping from right shoulder/collar
  // across the chest and flowing gracefully down past the knees (proud of main robe by 14–22mm).
  const uSegs = 14;
  const vSegs = 28;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= vSegs; iv++) {
    const t = iv / vSegs; // 0 = hem (h=0.38), 1 = chest/collar (h=2.04)
    const h = 0.38 + t * 1.66;
    // Left edge (viewer's right, x ~ -0.18..+0.02) and right edge (button placket sweeping toward -0.28)
    const uLeft = -0.22 + Math.sin(t * 2.1) * 0.05 + t * 0.14;
    const uRight = 0.25 - t * 0.12 - Math.pow(t, 3) * 0.08;
    const bodyRx = 0.34 + (1 - t) * 0.09;
    const bodyRz = 0.215 + (1 - t) * 0.055;

    for (let iu = 0; iu <= uSegs; iu++) {
      const s = iu / uSegs;
      const u = uLeft + (uRight - uLeft) * s;
      const across = Math.max(-0.96, Math.min(0.96, u / bodyRx));
      const lift = 0.018 + (1 - t) * 0.015 + Math.sin(s * Math.PI) * 0.008;
      const v = bodyRz * Math.sqrt(1 - across * across) + lift;
      positions.push(u, h, v);
      uvs.push(s, t);
    }
  }

  const stride = uSegs + 1;
  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildSculptedHeadGeometry(): THREE.BufferGeometry {
  // Parametric portrait head mesh (40 x 32 sphere sculpted to young Nguyễn Tất Thành's portrait):
  // high intellectual forehead, defined brow ridge, recessed orbits, straight nose bridge,
  // high cheekbones, gentle resolute lips, and lean jaw.
  const geo = new THREE.SphereGeometry(1, 44, 34);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    // Base cranial proportions (radius ~0.125 width, 0.175 half-height, 0.135 depth)
    let x = v.x * 0.118;
    let y = v.y * 0.172;
    let z = v.z * 0.132;

    const nx = v.x;
    const ny = v.y;
    const nz = v.z;

    // Taper lower face toward lean jawline and chin
    if (ny < 0.05) {
      const jawT = Math.min(1, (0.05 - ny) / 0.95);
      x *= 1 - jawT * 0.34;
      z *= 1 - jawT * 0.14;
      // Forward chin prominence
      if (nz > 0.35 && ny < -0.42 && ny > -0.92) {
        const chin = Math.exp(-Math.pow((ny + 0.72) / 0.16, 2)) * Math.exp(-Math.pow(nx / 0.28, 2));
        z += chin * 0.022;
      }
    }

    // Broad, high intellectual forehead & slight temporal hollow
    if (ny > 0.15 && nz > 0) {
      const forehead = Math.exp(-Math.pow((ny - 0.45) / 0.32, 2)) * Math.max(0, nz);
      z += forehead * 0.014;
      x *= 1 + forehead * 0.05;
    }

    // Cranium occiput fullness (back of head)
    if (nz < -0.1) {
      z += Math.exp(-Math.pow((ny - 0.05) / 0.55, 2)) * nz * 0.018;
    }

    // Facial features strictly on the anterior (+z) face
    if (nz > 0.25) {
      // Brow ridge
      const brow = Math.exp(-Math.pow((ny - 0.20) / 0.09, 2)) * Math.exp(-Math.pow(nx / 0.45, 2));
      z += brow * 0.012;

      // Eye orbits (gentle concave sockets flanking nose bridge)
      const eyeSocket =
        Math.exp(-Math.pow((ny - 0.06) / 0.09, 2)) *
        (Math.exp(-Math.pow((nx - 0.31) / 0.14, 2)) + Math.exp(-Math.pow((nx + 0.31) / 0.14, 2)));
      z -= eyeSocket * 0.017;

      // Upper eyelid & eyeball convexity inside orbit
      const eyeBall =
        Math.exp(-Math.pow((ny - 0.055) / 0.042, 2)) *
        (Math.exp(-Math.pow((nx - 0.30) / 0.075, 2)) + Math.exp(-Math.pow((nx + 0.30) / 0.075, 2)));
      z += eyeBall * 0.008;

      // Straight, refined nose bridge + nasal tip
      const noseProfile =
        ny > -0.28 && ny < 0.20
          ? Math.exp(-Math.pow(nx / 0.125, 2)) * Math.max(0, 1 - (ny - -0.22) * 0.7)
          : 0;
      const noseTip = Math.exp(-Math.pow((ny + 0.20) / 0.08, 2)) * Math.exp(-Math.pow(nx / 0.14, 2));
      z += noseProfile * 0.025 + noseTip * 0.016;

      // High, gentle East-Asian cheekbones
      const cheek =
        Math.exp(-Math.pow((ny + 0.08) / 0.13, 2)) *
        (Math.exp(-Math.pow((nx - 0.48) / 0.18, 2)) + Math.exp(-Math.pow((nx + 0.48) / 0.18, 2)));
      z += cheek * 0.012;
      x += Math.sign(nx) * cheek * 0.006;

      // Calm, dignified lips & subtle mouth crease
      const upperLip = Math.exp(-Math.pow((ny + 0.40) / 0.045, 2)) * Math.exp(-Math.pow(nx / 0.22, 2));
      const mouthLine = Math.exp(-Math.pow((ny + 0.455) / 0.018, 2)) * Math.exp(-Math.pow(nx / 0.23, 2));
      const lowerLip = Math.exp(-Math.pow((ny + 0.505) / 0.045, 2)) * Math.exp(-Math.pow(nx / 0.19, 2));
      z += upperLip * 0.010 - mouthLine * 0.007 + lowerLip * 0.009;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildSweptHairGeometry(): THREE.BufferGeometry {
  // Layered swept-back young scholar hair cap hugging cranium with clean forehead hairline
  const geo = new THREE.SphereGeometry(1, 36, 26);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const nx = v.x;
    const ny = v.y;
    const nz = v.z;

    let x = nx * 0.125;
    let y = ny * 0.175;
    let z = nz * 0.138;

    // Pull front hair back above the forehead (no hair covering face!)
    const frontMask = Math.max(0, nz);
    const sideMask = Math.abs(nx);
    // Hairline arches higher in center forehead and drops softly at temples
    const hairlineY = 0.24 - sideMask * 0.16;
    if (nz > -0.15 && ny < hairlineY) {
      const pull = Math.min(1, (hairlineY - ny) / 0.9);
      // Tuck front/lower vertices smoothly behind face or up to hairline
      y = THREE.MathUtils.lerp(y, hairlineY * 0.172, frontMask * 0.92 + (1 - frontMask) * 0.35 * pull);
      z -= frontMask * 0.028 * pull;
    }

    // Swept-back wave texture & crown volume
    if (ny > 0.1) {
      const waves = Math.sin(nx * 14 + nz * 4) * 0.0045;
      const crownLift = Math.exp(-Math.pow((ny - 0.65) / 0.4, 2)) * 0.014;
      y += crownLift + waves * 0.4;
      z -= crownLift * 0.4;
      x += Math.sign(nx) * waves * 0.35;
    }

    // Nape taper at back of neck
    if (nz < -0.2 && ny < -0.1) {
      const nape = Math.min(1, (-0.1 - ny) / 0.8);
      y = THREE.MathUtils.lerp(y, -0.055, nape * 0.65);
      z *= 1 - nape * 0.18;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildTaperedArmMesh(
  points: THREE.Vector3[],
  radii: number[],
  mat: THREE.Material,
  tubularSegs = 24,
  radialSegs = 14,
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, pt);

    // Smoothly interpolate radius along curve
    const rPos = t * (radii.length - 1);
    const rIdx = Math.min(radii.length - 2, Math.floor(rPos));
    const rFrac = rPos - rIdx;
    const rad = THREE.MathUtils.lerp(radii[rIdx], radii[rIdx + 1], rFrac);

    const N = frames.normals[i];
    const B = frames.binormals[i];
    for (let j = 0; j <= radialSegs; j++) {
      const ang = (j / radialSegs) * Math.PI * 2;
      const c = Math.cos(ang);
      const s = Math.sin(ang);
      v.copy(pt).addScaledVector(N, rad * c).addScaledVector(B, rad * s);
      positions.push(v.x, v.y, v.z);
      uvs.push(j / radialSegs, t);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = a + stride;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildFigureGroup(mats: MonumentMaterials): THREE.Group {
  const fig = new THREE.Group();
  fig.name = 'quochoc-statue-figure';

  // 1. Shoes & Flowing Trousers emerging cleanly below áo dài hem
  const shoeGeo = new THREE.SphereGeometry(0.11, 16, 12);
  shoeGeo.scale(0.88, 0.56, 1.85);
  const soleGeo = new THREE.BoxGeometry(0.18, 0.032, 0.36);

  const footPlacements: { u: number; v: number; yaw: number }[] = [
    { u: -0.145, v: 0.075, yaw: 0.09 },  // Right foot slightly forward (contrapposto)
    { u: 0.145, v: -0.025, yaw: -0.08 }, // Left foot supporting stance
  ];
  for (const fp of footPlacements) {
    const footGroup = new THREE.Group();
    footGroup.position.set(fp.u, 0, fp.v);
    footGroup.rotation.y = fp.yaw;

    const sole = new THREE.Mesh(soleGeo, mats.bronzeCrevice);
    sole.position.set(0, 0.016, 0.03);
    const upperShoe = new THREE.Mesh(shoeGeo, mats.bronzeCrevice);
    upperShoe.position.set(0, 0.058, 0.04);
    upperShoe.castShadow = true;

    // Flowing trouser leg draped down to ankle
    const trouser = new THREE.Mesh(
      new THREE.CylinderGeometry(0.125, 0.105, 0.54, 16),
      mats.bronzeCrevice,
    );
    trouser.position.set(0, 0.31, -0.01);
    trouser.castShadow = true;
    trouser.receiveShadow = true;

    footGroup.add(sole, upperShoe, trouser);
    fig.add(footGroup);
  }

  // 2. Sculpted Traditional Áo Dài Body + Overlapping Front Flap + Buttons + Mandarin Collar
  const robeMesh = new THREE.Mesh(buildSculptedAoDaiGeometry(), mats.bronzeBody);
  robeMesh.castShadow = true;
  robeMesh.receiveShadow = true;
  fig.add(robeMesh);

  const flapMesh = new THREE.Mesh(buildFrontOverlapFlapGeometry(), mats.bronzeBurnished);
  flapMesh.castShadow = true;
  flapMesh.receiveShadow = true;
  fig.add(flapMesh);

  // Diagonal lapel piping seam (TubeGeometry along front overlap edge)
  const lapelCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.02, 2.13, 0.135),
    new THREE.Vector3(-0.08, 2.02, 0.195),
    new THREE.Vector3(-0.21, 1.88, 0.215),
    new THREE.Vector3(-0.23, 1.52, 0.215),
    new THREE.Vector3(-0.25, 0.96, 0.245),
    new THREE.Vector3(-0.26, 0.39, 0.265),
  ]);
  const lapelTrim = new THREE.Mesh(new THREE.TubeGeometry(lapelCurve, 26, 0.012, 8, false), mats.bronzeCrevice);
  fig.add(lapelTrim);

  // 5 Traditional Áo Dài side-placket bronze buttons
  const btnGeo = new THREE.SphereGeometry(0.015, 10, 8);
  btnGeo.scale(1, 1, 0.55);
  const buttonCoords: [number, number, number][] = [
    [-0.04, 2.08, 0.185],
    [-0.14, 1.98, 0.215],
    [-0.22, 1.86, 0.225],
    [-0.23, 1.68, 0.220],
    [-0.235, 1.49, 0.215],
  ];
  for (const [bx, by, bz] of buttonCoords) {
    const btn = new THREE.Mesh(btnGeo, mats.bronzeBurnished);
    btn.position.set(bx, by, bz);
    fig.add(btn);
  }

  // High Mandarin Collar wrapping smoothly around neck
  const collarPts = [
    new THREE.Vector2(0.116, 2.12),
    new THREE.Vector2(0.118, 2.17),
    new THREE.Vector2(0.105, 2.22),
    new THREE.Vector2(0.094, 2.23),
    new THREE.Vector2(0.088, 2.18),
  ];
  const collar = new THREE.Mesh(new THREE.LatheGeometry(collarPts, 28), mats.bronzeBurnished);
  collar.scale.set(0.95, 1, 1.05);
  collar.castShadow = true;
  fig.add(collar);

  // 3. Natural Hanging Right Arm (-X) + Sleeve Cuff + Sculpted Hand & Fingers
  const rightArmMesh = buildTaperedArmMesh(
    [
      new THREE.Vector3(-0.31, 2.01, 0.01),
      new THREE.Vector3(-0.37, 1.74, -0.01),
      new THREE.Vector3(-0.38, 1.46, -0.025),
      new THREE.Vector3(-0.36, 1.24, 0.02),
      new THREE.Vector3(-0.34, 1.05, 0.065),
    ],
    [0.102, 0.092, 0.084, 0.074, 0.056],
    mats.bronzeBody,
    24,
    14,
  );
  fig.add(rightArmMesh);

  // Sleeve cuff ring
  const rightCuff = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.012, 8, 18), mats.bronzeCrevice);
  rightCuff.position.set(-0.34, 1.05, 0.065);
  rightCuff.rotation.set(Math.PI / 2 - 0.18, 0, -0.08);
  fig.add(rightCuff);

  // Right wrist & sculpted hand with thumb + 4 curled fingers
  const rightHandGroup = new THREE.Group();
  rightHandGroup.position.set(-0.335, 0.99, 0.078);
  rightHandGroup.rotation.set(0.14, 0.12, -0.10);
  const rPalmGeo = new THREE.SphereGeometry(0.052, 12, 10);
  rPalmGeo.scale(0.55, 1.25, 0.85);
  rightHandGroup.add(new THREE.Mesh(rPalmGeo, mats.bronzeBurnished));

  for (let f = 0; f < 4; f++) {
    const fz = -0.032 + f * 0.021;
    const finger = buildTaperedArmMesh(
      [
        new THREE.Vector3(0, -0.05, fz),
        new THREE.Vector3(0.014, -0.095, fz),
        new THREE.Vector3(0.028, -0.132, fz * 0.9),
      ],
      [0.011, 0.009, 0.007],
      mats.bronzeBurnished,
      6,
      8,
    );
    rightHandGroup.add(finger);
  }
  const rThumb = buildTaperedArmMesh(
    [new THREE.Vector3(0.018, -0.015, 0.036), new THREE.Vector3(0.032, -0.065, 0.052)],
    [0.013, 0.009],
    mats.bronzeBurnished,
    5,
    8,
  );
  rightHandGroup.add(rThumb);
  fig.add(rightHandGroup);

  // 4. Left Arm (+X) Cradling the Book Across Chest/Hip
  const leftArmMesh = buildTaperedArmMesh(
    [
      new THREE.Vector3(0.31, 2.01, 0.01),
      new THREE.Vector3(0.39, 1.75, 0.01),
      new THREE.Vector3(0.42, 1.52, 0.045),
      new THREE.Vector3(0.31, 1.38, 0.185),
      new THREE.Vector3(0.19, 1.34, 0.275),
    ],
    [0.102, 0.094, 0.088, 0.078, 0.058],
    mats.bronzeBody,
    26,
    14,
  );
  fig.add(leftArmMesh);

  const leftCuff = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.012, 8, 18), mats.bronzeCrevice);
  leftCuff.position.set(0.19, 1.34, 0.275);
  leftCuff.rotation.set(0.25, 0.85, Math.PI / 2);
  fig.add(leftCuff);

  // Left hand gripping the book's lower spine & cover
  const leftHandGroup = new THREE.Group();
  leftHandGroup.position.set(0.15, 1.33, 0.305);
  leftHandGroup.rotation.set(-0.2, 0.35, 0.18);
  const lPalmGeo = new THREE.SphereGeometry(0.054, 12, 10);
  lPalmGeo.scale(0.95, 0.65, 1.15);
  leftHandGroup.add(new THREE.Mesh(lPalmGeo, mats.bronzeBurnished));
  for (let f = 0; f < 4; f++) {
    const fx = -0.028 + f * 0.020;
    const finger = buildTaperedArmMesh(
      [
        new THREE.Vector3(fx, -0.005, 0.045),
        new THREE.Vector3(fx * 0.95, 0.028, 0.072),
        new THREE.Vector3(fx * 0.9, 0.072, 0.068),
      ],
      [0.011, 0.009, 0.0075],
      mats.bronzeBurnished,
      6,
      8,
    );
    leftHandGroup.add(finger);
  }
  const lThumb = buildTaperedArmMesh(
    [new THREE.Vector3(-0.045, 0.02, 0.02), new THREE.Vector3(-0.068, 0.078, 0.035)],
    [0.013, 0.009],
    mats.bronzeBurnished,
    5,
    8,
  );
  leftHandGroup.add(lThumb);
  fig.add(leftHandGroup);

  // 5. Detailed Hardcover Book (angled naturally under left arm against chest/ribcage)
  const bookGroup = new THREE.Group();
  bookGroup.name = 'quochoc-statue-book';
  bookGroup.position.set(0.165, 1.48, 0.29);
  bookGroup.rotation.set(-0.14, 0.24, -0.18);

  const coverGeo = new THREE.BoxGeometry(0.285, 0.39, 0.015);
  const frontCover = new THREE.Mesh(coverGeo, mats.bronzeCrevice);
  frontCover.position.set(0, 0, 0.036);
  frontCover.castShadow = true;
  const backCover = new THREE.Mesh(coverGeo, mats.bronzeCrevice);
  backCover.position.set(0, 0, -0.036);

  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.39, 14), mats.bronzeBody);
  spine.scale.set(0.65, 1, 1);
  spine.position.set(0.14, 0, 0);

  // Raised binding bands on spine
  for (const bandY of [-0.14, -0.05, 0.05, 0.14]) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.014, 14), mats.bronzeBurnished);
    band.scale.set(0.66, 1, 1);
    band.position.set(0.14, bandY, 0);
    bookGroup.add(band);
  }

  const pageBlock = new THREE.Mesh(new THREE.BoxGeometry(0.265, 0.365, 0.056), mats.bookPages);
  pageBlock.position.set(-0.006, 0, 0);

  // Subtle ribbon bookmark draping out the bottom edge
  const ribbonCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.04, -0.17, 0.005),
    new THREE.Vector3(-0.05, -0.22, 0.012),
    new THREE.Vector3(-0.035, -0.265, 0.008),
  ]);
  const ribbon = new THREE.Mesh(new THREE.TubeGeometry(ribbonCurve, 10, 0.007, 6, false), mats.bronzeGold);

  bookGroup.add(frontCover, backCover, spine, pageBlock, ribbon);
  fig.add(bookGroup);

  // 6. Neck, Sculpted Portrait Head, Ears & Swept-Back Scholar Hair
  const headGroup = new THREE.Group();
  headGroup.name = 'quochoc-statue-head';
  headGroup.position.set(0, 2.22, 0.005);
  // Subtle dignified gaze slightly toward gate & horizon (+Z)
  headGroup.rotation.set(-0.04, 0.03, 0);

  const neckPts = [
    new THREE.Vector2(0.088, -0.06),
    new THREE.Vector2(0.076, 0.02),
    new THREE.Vector2(0.072, 0.09),
    new THREE.Vector2(0.080, 0.15),
  ];
  const neck = new THREE.Mesh(new THREE.LatheGeometry(neckPts, 24), mats.bronzeBody);
  neck.castShadow = true;
  headGroup.add(neck);

  const headMesh = new THREE.Mesh(buildSculptedHeadGeometry(), mats.bronzeBurnished);
  headMesh.position.set(0, 0.255, 0.012);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headGroup.add(headMesh);

  const hairMesh = new THREE.Mesh(buildSweptHairGeometry(), mats.bronzeCrevice);
  hairMesh.position.set(0, 0.262, 0.006);
  hairMesh.castShadow = true;
  headGroup.add(hairMesh);

  // Sculpted ears (outer helix + earlobe) flanking the head
  const earHelixGeo = new THREE.TorusGeometry(0.030, 0.010, 8, 14, Math.PI * 1.45);
  const earLobeGeo = new THREE.SphereGeometry(0.015, 8, 6);
  for (const side of [-1, 1]) {
    const ear = new THREE.Group();
    ear.position.set(side * 0.118, 0.24, -0.005);
    ear.rotation.y = side * 0.24;

    const helix = new THREE.Mesh(earHelixGeo, mats.bronzeBurnished);
    helix.scale.set(0.65, 1.35, 0.8);
    helix.rotation.y = Math.PI / 2;
    helix.rotation.x = side > 0 ? -0.45 : 0.45;

    const lobe = new THREE.Mesh(earLobeGeo, mats.bronzeBurnished);
    lobe.position.set(0, -0.034, 0.004);
    ear.add(helix, lobe);
    headGroup.add(ear);
  }

  fig.add(headGroup);
  return fig;
}

export function buildQuocHocStatueMonument({
  threeLib = THREE,
  center,
  groundY,
  facingAngle,
  landmarkId = 'quochoc',
}: StatueMonumentOptions): StatueMonumentHandle {
  const root = new threeLib.Group();
  root.name = 'quochoc-statue-monument';
  root.position.set(center[0], groundY, center[1]);
  root.rotation.y = -facingAngle;
  root.userData.landmark = landmarkId;

  const mats = createMaterials();
  const { pedestalGroup, plinthTopY, fixtureGlowPoints } = buildPedestalAndDais(mats);
  const figureGroup = buildFigureGroup(mats);
  figureGroup.position.y = plinthTopY;

  root.add(pedestalGroup, figureGroup);

  // 3-Point Artistic Monument Lighting Rig (local to statue root so transforms follow facingAngle)
  const keySpot = new threeLib.SpotLight(0xffcf88, 0, 15, 0.56, 0.78, 1.35);
  keySpot.position.set(-1.38, 0.80, 1.38);
  keySpot.target.position.set(0, 4.95, 0.12);
  keySpot.castShadow = false;
  root.add(keySpot, keySpot.target);

  const fillSpot = new threeLib.SpotLight(0xffe1b0, 0, 14, 0.62, 0.84, 1.35);
  fillSpot.position.set(1.38, 0.80, 1.38);
  fillSpot.target.position.set(0.08, 4.60, 0.18);
  fillSpot.castShadow = false;
  root.add(fillSpot, fillSpot.target);

  const rimSpot = new threeLib.SpotLight(0x9bc4ff, 0, 13, 0.65, 0.85, 1.3);
  rimSpot.position.set(-1.35, 5.75, -2.15);
  rimSpot.target.position.set(0, 5.15, 0);
  rimSpot.castShadow = false;
  root.add(rimSpot, rimSpot.target);

  const plaqueWash = new threeLib.PointLight(0xffc36a, 0, 4.6, 1.7);
  plaqueWash.position.set(0, 2.25, 1.85);
  root.add(plaqueWash);

  // World-space coordinates for the 4 recessed dais uplight glow halos
  const lampGlowPositions: number[] = [];
  const lampGlowColors: number[] = [];
  const cosA = Math.cos(facingAngle);
  const sinA = Math.sin(facingAngle);
  for (const [lx, ly, lz] of fixtureGlowPoints) {
    const wx = center[0] + lx * cosA - lz * sinA;
    const wz = center[1] + lx * sinA + lz * cosA;
    lampGlowPositions.push(wx, groundY + ly, wz);
    lampGlowColors.push(1.0, 0.78, 0.44);
  }

  let lastGlow = -1;
  let lastRain = -1;

  function update(time: number, glow: number, rain: number) {
    // Subtle breathing shimmer in dusk uplights (~±4%) so monument illumination feels alive
    const shimmer = glow > 0.02 ? 1 + Math.sin(time * 1.4) * 0.035 : 1;
    const g = THREE.MathUtils.clamp(glow, 0, 1);

    if (Math.abs(g - lastGlow) > 0.005 || glow > 0.02) {
      lastGlow = g;
      // Subtle daytime sculpting warmth + dramatic golden museum uplighting at dusk/night
      const dayWarmth = 0.8;
      keySpot.intensity = (dayWarmth + g * 24.0) * shimmer;
      fillSpot.intensity = (dayWarmth * 0.6 + g * 16.5) * shimmer;
      rimSpot.intensity = 0.5 + g * 14.0;
      plaqueWash.intensity = g * 5.2 * shimmer;
      mats.fixtureLens.emissiveIntensity = 0.15 + g * 2.4 * shimmer;
    }

    const r = THREE.MathUtils.clamp(rain, 0, 1);
    if (Math.abs(r - lastRain) > 0.02) {
      lastRain = r;
      // Rain wets bronze & polished granite for authentic specular sheen
      mats.bronzeBody.roughness = THREE.MathUtils.lerp(0.34, 0.21, r);
      mats.bronzeBurnished.roughness = THREE.MathUtils.lerp(0.24, 0.14, r);
      mats.granitePolished.roughness = THREE.MathUtils.lerp(0.16, 0.08, r);
    }
  }

  // Initialize daytime sculpted fill right away
  update(0, 0, 0);

  return { root, lampGlowPositions, lampGlowColors, update };
}
