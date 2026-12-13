import * as THREE from 'three';
import {
  LANE_X_POSITIONS,
  type CharacterId,
  type CollectibleKind,
  type MonumentKind,
  type ObstacleKind,
  type OutfitId,
  type PowerUpKind,
  type RegionId,
  type SkateboardSkinId,
} from './types';
import { getRegionSignTexture, type ProceduralTexturePack } from './textures';

export interface CharacterRig {
  root: THREE.Group;
  visual: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  leftAntenna?: THREE.Group;
  rightAntenna?: THREE.Group;
  auraMesh: THREE.Mesh;
  shieldMesh: THREE.Mesh;
  magnetRing: THREE.Mesh;
  skateboard: THREE.Group;
  skateboardWheels: THREE.Mesh[];
  applyOutfit: (outfitId: OutfitId) => void;
  applySkateboardSkin: (skinId: SkateboardSkinId) => void;
}

function normalizeBoxUVs(
  geo: THREE.BufferGeometry,
  mapTopToUpperColor = false,
): void {
  geo.computeBoundingBox();
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const box = geo.boundingBox;
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  let uv = geo.attributes.uv;
  if (!box || !pos || !norm) return;
  if (!uv) {
    uv = new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2);
    geo.setAttribute('uv', uv);
  }
  const sx = Math.max(0.0001, box.max.x - box.min.x);
  const sy = Math.max(0.0001, box.max.y - box.min.y);
  const sz = Math.max(0.0001, box.max.z - box.min.z);

  for (let i = 0; i < pos.count; i++) {
    const x = (pos.getX(i) - box.min.x) / sx;
    const y = (pos.getY(i) - box.min.y) / sy;
    const z = (pos.getZ(i) - box.min.z) / sz;
    const nx = norm.getX(i);
    const ny = norm.getY(i);
    const nz = norm.getZ(i);
    const ax = Math.abs(nx);
    const ay = Math.abs(ny);
    const az = Math.abs(nz);

    let u = x;
    let v = y;
    if (ax >= ay && ax >= az) {
      u = nx >= 0 ? 1 - z : z;
      v = y;
    } else if (ay >= ax && ay >= az) {
      u = x;
      v = mapTopToUpperColor ? (ny >= 0 ? 0.88 : 0.12) : z;
    } else {
      u = nz >= 0 ? x : 1 - x;
      v = y;
    }
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}

function createBeveledBoxGeo(bevel = 0.07): THREE.ExtrudeGeometry {
  const s = 0.5 - bevel;
  const shape = new THREE.Shape();
  shape.moveTo(-s, -s);
  shape.lineTo(s, -s);
  shape.lineTo(s, s);
  shape.lineTo(-s, s);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 1 - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  });
  geo.center();
  normalizeBoxUVs(geo, false);
  return geo;
}

function createDolmusHullGeo(): THREE.ExtrudeGeometry {
  // Side profile in XY (X = Z length after Y-rotation, Y = height), extruded along width
  const shape = new THREE.Shape();
  shape.moveTo(-2.12, 0.28);
  shape.lineTo(2.1, 0.28);
  shape.quadraticCurveTo(2.24, 0.3, 2.24, 0.62);
  shape.lineTo(2.14, 1.15);
  shape.quadraticCurveTo(2.02, 1.88, 1.48, 2.08);
  shape.quadraticCurveTo(0.2, 2.16, -1.78, 2.08);
  shape.quadraticCurveTo(-2.14, 2.04, -2.16, 1.52);
  shape.lineTo(-2.18, 0.45);
  shape.quadraticCurveTo(-2.18, 0.28, -2.12, 0.28);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 1.72,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.1,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.center();
  geo.rotateY(-Math.PI / 2);
  normalizeBoxUVs(geo, true);
  return geo;
}

const SHARED_GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  roundedBox: createBeveledBoxGeo(0.07),
  dolmusHull: createDolmusHullGeo(),
  cylinder: new THREE.CylinderGeometry(1, 1, 1, 18),
  octaCylinder: new THREE.CylinderGeometry(1, 1, 1, 8),
  capsule: new THREE.CapsuleGeometry(0.5, 1.0, 6, 14),
  sphere: new THREE.SphereGeometry(1, 20, 14),
  icosahedron: new THREE.IcosahedronGeometry(1, 1),
  hemiSphere: new THREE.SphereGeometry(
    1,
    18,
    12,
    0,
    Math.PI * 2,
    0,
    Math.PI / 2,
  ),
  // Curved front face patch facing -Z (positioned cleanly below hairline/cap)
  facePatch: new THREE.SphereGeometry(
    1.022,
    18,
    14,
    1.5 * Math.PI - 0.52,
    1.04,
    0.96,
    1.48,
  ),
  torus: new THREE.TorusGeometry(1, 0.14, 10, 24),
  cone: new THREE.ConeGeometry(1, 1, 16),
  pyramidRoof: new THREE.ConeGeometry(1, 1, 4),
  circle: new THREE.CircleGeometry(1, 24),
  plane: new THREE.PlaneGeometry(1, 1),
};

const SHARED_COLOR_MATS = new Map<string, THREE.MeshStandardMaterial>();
const SHARED_BASIC_MATS = new Map<string, THREE.MeshBasicMaterial>();
const SHARED_TEX_MATS = new WeakMap<
  ProceduralTexturePack,
  Map<string, THREE.MeshStandardMaterial>
>();

function makeMat(
  color: number,
  roughness = 0.6,
  metalness = 0.1,
  extra?: Partial<THREE.MeshStandardMaterialParameters>,
): THREE.MeshStandardMaterial {
  const key = `${color}|${roughness}|${metalness}|${extra?.emissive ?? ''}|${extra?.emissiveIntensity ?? ''}|${extra?.transparent ?? ''}|${extra?.opacity ?? ''}|${extra?.side ?? ''}|${extra?.depthWrite ?? ''}`;
  let cached = SHARED_COLOR_MATS.get(key);
  if (!cached) {
    cached = new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness,
      ...extra,
    });
    SHARED_COLOR_MATS.set(key, cached);
  }
  return cached;
}

function getBasicMat(
  color: number,
  transparent = false,
  opacity = 1,
): THREE.MeshBasicMaterial {
  const key = `${color}|${transparent}|${opacity}`;
  let cached = SHARED_BASIC_MATS.get(key);
  if (!cached) {
    cached = new THREE.MeshBasicMaterial({ color, transparent, opacity });
    SHARED_BASIC_MATS.set(key, cached);
  }
  return cached;
}

function getTexMat(
  textures: ProceduralTexturePack,
  key: string,
  factory: () => THREE.MeshStandardMaterial,
): THREE.MeshStandardMaterial {
  let map = SHARED_TEX_MATS.get(textures);
  if (!map) {
    map = new Map();
    SHARED_TEX_MATS.set(textures, map);
  }
  let cached = map.get(key);
  if (!cached) {
    cached = factory();
    map.set(key, cached);
  }
  return cached;
}

function enableShadows(obj: THREE.Object3D, cast = true, receive = true): void {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
}

function buildSkateboardModel(textures: ProceduralTexturePack): {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  applySkin: (skinId: SkateboardSkinId) => void;
} {
  const group = new THREE.Group();
  const deckMat = new THREE.MeshStandardMaterial({
    map: textures.skateboardDeckTextures.classic,
    color: 0xffffff,
    roughness: 0.42,
    metalness: 0.14,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x9b30ff,
    roughness: 0.25,
    metalness: 0.35,
    emissive: 0x7e22ce,
    emissiveIntensity: 0.65,
  });
  const truckMat = makeMat(0xcbd5e1, 0.24, 0.86);
  const wheelMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.26,
    metalness: 0.18,
    emissive: 0x0284c7,
    emissiveIntensity: 0.48,
  });
  const hubMat = makeMat(0x1e1b4b, 0.35, 0.5);

  // Main curved skate deck (positioned at y = 0.105 so wheels sit flush on y = 0)
  const deckCenter = new THREE.Mesh(SHARED_GEO.roundedBox, deckMat);
  deckCenter.scale.set(0.42, 0.036, 0.94);
  deckCenter.position.set(0, 0.105, 0);
  group.add(deckCenter);

  // Upturned nose (-Z) & tail (+Z) kicktails
  const nose = new THREE.Mesh(SHARED_GEO.roundedBox, deckMat);
  nose.scale.set(0.4, 0.034, 0.24);
  nose.position.set(0, 0.138, -0.54);
  nose.rotation.x = 0.32;
  group.add(nose);

  const tail = new THREE.Mesh(SHARED_GEO.roundedBox, deckMat);
  tail.scale.set(0.4, 0.034, 0.24);
  tail.position.set(0, 0.138, 0.54);
  tail.rotation.x = -0.32;
  group.add(tail);

  // Purple glowing under-deck accent rails
  for (const sx of [-0.195, 0.195]) {
    const rail = new THREE.Mesh(SHARED_GEO.box, railMat);
    rail.scale.set(0.028, 0.022, 0.9);
    rail.position.set(sx, 0.092, 0);
    group.add(rail);
  }

  // Front & rear aluminum trucks + 4 spinning urethane wheels
  const wheels: THREE.Mesh[] = [];
  for (const tz of [-0.34, 0.34]) {
    const baseplate = new THREE.Mesh(SHARED_GEO.box, truckMat);
    baseplate.scale.set(0.16, 0.024, 0.12);
    baseplate.position.set(0, 0.078, tz);
    group.add(baseplate);

    const axle = new THREE.Mesh(SHARED_GEO.cylinder, truckMat);
    axle.rotation.z = Math.PI / 2;
    axle.scale.set(0.022, 0.42, 0.022);
    axle.position.set(0, 0.056, tz);
    group.add(axle);

    for (const wx of [-0.19, 0.19]) {
      const wheel = new THREE.Mesh(SHARED_GEO.cylinder, wheelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.scale.set(0.054, 0.052, 0.054);
      wheel.position.set(wx, 0.056, tz);
      group.add(wheel);

      const hub = new THREE.Mesh(SHARED_GEO.cylinder, hubMat);
      hub.rotation.z = Math.PI / 2;
      hub.scale.set(0.028, 0.056, 0.028);
      hub.position.set(wx, 0.056, tz);
      group.add(hub);

      wheels.push(wheel);
    }
  }

  enableShadows(group, true, false);

  const SKATEBOARD_VISUALS: Record<
    SkateboardSkinId,
    { rail: number; railEmissive: number; wheel: number; wheelEmissive: number }
  > = {
    classic: { rail: 0x9b30ff, railEmissive: 0x7e22ce, wheel: 0x38bdf8, wheelEmissive: 0x0284c7 },
    flame: { rail: 0xf97316, railEmissive: 0xea580c, wheel: 0xfacc15, wheelEmissive: 0xd97706 },
    frost: { rail: 0x38bdf8, railEmissive: 0x0284c7, wheel: 0xe0f2fe, wheelEmissive: 0x38bdf8 },
    royal: { rail: 0xfacc15, railEmissive: 0xca8a04, wheel: 0xa855f7, wheelEmissive: 0x7e22ce },
    emerald_dash: { rail: 0x34d399, railEmissive: 0x059669, wheel: 0xa7f3d0, wheelEmissive: 0x10b981 },
    sunset_wave: { rail: 0xfb7185, railEmissive: 0xe11d48, wheel: 0xfde047, wheelEmissive: 0xf59e0b },
    neon_cyber: { rail: 0xe879f9, railEmissive: 0xc026d3, wheel: 0x22d3ee, wheelEmissive: 0x0891b2 },
    copper_kunefe: { rail: 0xfbbf24, railEmissive: 0xd97706, wheel: 0xf97316, wheelEmissive: 0xc2410c },
    marine_turbo: { rail: 0x0ea5e9, railEmissive: 0x0369a1, wheel: 0xf8fafc, wheelEmissive: 0x38bdf8 },
    crimson_hawk: { rail: 0xef4444, railEmissive: 0xb91c1c, wheel: 0xfca5a5, wheelEmissive: 0xdc2626 },
    obsidian_pro: { rail: 0xe2e8f0, railEmissive: 0x64748b, wheel: 0x94a3b8, wheelEmissive: 0x475569 },
    hatay_legend: { rail: 0xfde047, railEmissive: 0xeab308, wheel: 0xc084fc, wheelEmissive: 0x9333ea },
  };

  const applySkin = (skinId: SkateboardSkinId) => {
    deckMat.map = textures.skateboardDeckTextures[skinId] ?? textures.skateboardDeckTex;
    deckMat.needsUpdate = true;

    const vis = SKATEBOARD_VISUALS[skinId] ?? SKATEBOARD_VISUALS.classic;
    railMat.color.setHex(vis.rail);
    railMat.emissive.setHex(vis.railEmissive);
    wheelMat.color.setHex(vis.wheel);
    wheelMat.emissive.setHex(vis.wheelEmissive);
  };

  return { group, wheels, applySkin };
}

const OUTFIT_ACCENT_STYLES: Record<
  Exclude<OutfitId, 'holiday_knit'>,
  { accent: number; scarf: number }
> = {
  winter_parka: { accent: 0x38bdf8, scarf: 0xbae6fd },
  street_track: { accent: 0x2dd4bf, scarf: 0x06b6d4 },
  royal_gold: { accent: 0xfacc15, scarf: 0xf59e0b },
  antakya_velvet: { accent: 0xfb7185, scarf: 0xfef3c7 },
  harbiye_emerald: { accent: 0x34d399, scarf: 0xa7f3d0 },
  iskenderun_navy: { accent: 0x0ea5e9, scarf: 0xf8fafc },
  kunefe_amber: { accent: 0xfb923c, scarf: 0xfde047 },
  amanos_carbon: { accent: 0xef4444, scarf: 0xf87171 },
  snow_crystal: { accent: 0x7dd3fc, scarf: 0xf0f9ff },
  asi_sunset: { accent: 0xf43f5e, scarf: 0xfcd34d },
  midnight_neon: { accent: 0xc084fc, scarf: 0xfacc15 },
};

interface HumanCharSpec {
  accentColor: number;
  shoulderScale: number;
  hairColor: number;
  torsoStyle: 'scarf' | 'coat_fur' | 'hoodie' | 'zip_sweater' | 'vest' | 'royal_trim';
  headStyle:
    | 'santa_cap'
    | 'beanie'
    | 'fur_band'
    | 'sailor_driver_cap'
    | 'visor_neon'
    | 'hood'
    | 'royal_crown'
    | 'ribbon_band';
  capHex?: number;
  capTrimHex?: number;
  hairStyle: 'short' | 'ponytail' | 'long_hair';
  hasBeard?: boolean;
  hasGlasses?: boolean;
  mittColor?: number;
}

const HUMAN_CHAR_SPECS: Record<Exclude<CharacterId, 'hamdi'>, HumanCharSpec> = {
  furkan: {
    accentColor: 0xf8fafc,
    shoulderScale: 1.0,
    hairColor: 0x1f1916,
    torsoStyle: 'scarf',
    headStyle: 'santa_cap',
    capHex: 0xdc2626,
    hairStyle: 'short',
    hasBeard: true,
  },
  ahmet: {
    accentColor: 0xdc2626,
    shoulderScale: 1.0,
    hairColor: 0x261c15,
    torsoStyle: 'hoodie',
    headStyle: 'beanie',
    capHex: 0x15803d,
    capTrimHex: 0xdc2626,
    hairStyle: 'short',
    mittColor: 0xdc2626,
  },
  busra: {
    accentColor: 0xfff1f2,
    shoulderScale: 0.9,
    hairColor: 0x3b2316,
    torsoStyle: 'scarf',
    headStyle: 'santa_cap',
    capHex: 0xe11d48,
    hairStyle: 'ponytail',
  },
  mustafa: {
    accentColor: 0x9f1239,
    shoulderScale: 1.12,
    hairColor: 0x1c1613,
    torsoStyle: 'coat_fur',
    headStyle: 'fur_band',
    hairStyle: 'short',
  },
  rumeysa: {
    accentColor: 0x2dd4bf,
    shoulderScale: 0.9,
    hairColor: 0x4a2c18,
    torsoStyle: 'coat_fur',
    headStyle: 'fur_band',
    hairStyle: 'ponytail',
    mittColor: 0xf0fdfa,
  },
  zeynep: {
    accentColor: 0xe2e8f0,
    shoulderScale: 0.9,
    hairColor: 0x1e1612,
    torsoStyle: 'royal_trim',
    headStyle: 'ribbon_band',
    capHex: 0x7e22ce,
    capTrimHex: 0xe2e8f0,
    hairStyle: 'long_hair',
    mittColor: 0xe2e8f0,
  },
  hatice: {
    accentColor: 0xfdf2f8,
    shoulderScale: 0.9,
    hairColor: 0x5c3317,
    torsoStyle: 'royal_trim',
    headStyle: 'santa_cap',
    capHex: 0xec4899,
    hairStyle: 'ponytail',
    mittColor: 0xf9a8d4,
  },
  emre: {
    accentColor: 0xfacc15,
    shoulderScale: 1.0,
    hairColor: 0x1f1916,
    torsoStyle: 'zip_sweater',
    headStyle: 'santa_cap',
    capHex: 0x15803d,
    capTrimHex: 0xfacc15,
    hairStyle: 'short',
    hasGlasses: true,
    mittColor: 0x15803d,
  },
  elif: {
    accentColor: 0xfacc15,
    shoulderScale: 0.9,
    hairColor: 0x6b3e26,
    torsoStyle: 'zip_sweater',
    headStyle: 'beanie',
    capHex: 0x1e3a8a,
    capTrimHex: 0xfacc15,
    hairStyle: 'ponytail',
    mittColor: 0xfacc15,
  },
  burak: {
    accentColor: 0xf8fafc,
    shoulderScale: 1.04,
    hairColor: 0x271e18,
    torsoStyle: 'vest',
    headStyle: 'sailor_driver_cap',
    capHex: 0x1e3a8a,
    capTrimHex: 0xf8fafc,
    hairStyle: 'short',
    mittColor: 0x1d4ed8,
  },
  melis: {
    accentColor: 0xfde047,
    shoulderScale: 0.9,
    hairColor: 0x3d2214,
    torsoStyle: 'royal_trim',
    headStyle: 'ribbon_band',
    capHex: 0xea580c,
    capTrimHex: 0xfde047,
    hairStyle: 'long_hair',
    mittColor: 0xfde047,
  },
  kerem: {
    accentColor: 0xef4444,
    shoulderScale: 1.04,
    hairColor: 0x171311,
    torsoStyle: 'hoodie',
    headStyle: 'beanie',
    capHex: 0x18181b,
    capTrimHex: 0xef4444,
    hairStyle: 'short',
    mittColor: 0xef4444,
  },
  esra: {
    accentColor: 0xbae6fd,
    shoulderScale: 0.9,
    hairColor: 0x784e2e,
    torsoStyle: 'coat_fur',
    headStyle: 'fur_band',
    hairStyle: 'long_hair',
    mittColor: 0xe0f2fe,
  },
  can: {
    accentColor: 0xf8fafc,
    shoulderScale: 1.02,
    hairColor: 0x241b16,
    torsoStyle: 'vest',
    headStyle: 'sailor_driver_cap',
    capHex: 0x0369a1,
    capTrimHex: 0xe2e8f0,
    hairStyle: 'short',
    mittColor: 0x0284c7,
  },
  ece: {
    accentColor: 0xc084fc,
    shoulderScale: 0.9,
    hairColor: 0x1e1b4b,
    torsoStyle: 'zip_sweater',
    headStyle: 'visor_neon',
    capHex: 0x9333ea,
    capTrimHex: 0xe879f9,
    hairStyle: 'long_hair',
    mittColor: 0xa855f7,
  },
  oguz: {
    accentColor: 0xfef3c7,
    shoulderScale: 1.06,
    hairColor: 0x2e1d12,
    torsoStyle: 'scarf',
    headStyle: 'ribbon_band',
    capHex: 0x78350f,
    capTrimHex: 0xfef3c7,
    hairStyle: 'short',
    mittColor: 0x92400e,
  },
  derya: {
    accentColor: 0xfcd34d,
    shoulderScale: 0.9,
    hairColor: 0x4c2614,
    torsoStyle: 'zip_sweater',
    headStyle: 'ribbon_band',
    capHex: 0xf43f5e,
    capTrimHex: 0xfcd34d,
    hairStyle: 'ponytail',
    mittColor: 0xfb7185,
  },
  kaan: {
    accentColor: 0xdc2626,
    shoulderScale: 1.02,
    hairColor: 0x111827,
    torsoStyle: 'hoodie',
    headStyle: 'hood',
    capHex: 0x27272a,
    capTrimHex: 0xdc2626,
    hairStyle: 'short',
    mittColor: 0x27272a,
  },
  arda: {
    accentColor: 0xfacc15,
    shoulderScale: 1.08,
    hairColor: 0x1c1410,
    torsoStyle: 'royal_trim',
    headStyle: 'royal_crown',
    capHex: 0x581c87,
    capTrimHex: 0xfacc15,
    hairStyle: 'short',
    mittColor: 0xfacc15,
  },
};

function smoothLatheSeamNormals(
  geo: THREE.BufferGeometry,
  radialSegments: number,
  heightSegments: number,
): void {
  geo.computeVertexNormals();
  const norm = geo.attributes.normal;
  if (!norm) return;
  const stride = heightSegments + 1;
  for (let iy = 0; iy < stride; iy++) {
    const i0 = iy;
    const i1 = radialSegments * stride + iy;
    if (i1 >= norm.count) continue;
    const nx = norm.getX(i0) + norm.getX(i1);
    const ny = norm.getY(i0) + norm.getY(i1);
    const nz = norm.getZ(i0) + norm.getZ(i1);
    const len = Math.hypot(nx, ny, nz) || 1;
    norm.setXYZ(i0, nx / len, ny / len, nz / len);
    norm.setXYZ(i1, nx / len, ny / len, nz / len);
  }
  norm.needsUpdate = true;
}

function createVariableTubeGeo(
  curve: THREE.Curve<THREE.Vector3>,
  tubularSegments: number,
  radialSegments: number,
  radiusAt: (t: number, theta: number) => number,
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    const p = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const theta = u * Math.PI * 2;
      const r = Math.max(0.001, radiusAt(t, theta));
      const sin = Math.sin(theta);
      const cos = -Math.cos(theta);
      const vx = p.x + r * (cos * N.x + sin * B.x);
      const vy = p.y + r * (cos * N.y + sin * B.y);
      const vz = p.z + r * (cos * N.z + sin * B.z);
      positions.push(vx, vy, vz);
      uvs.push(u, t);
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * (radialSegments + 1) + j;
      const b = (i + 1) * (radialSegments + 1) + j;
      const c = (i + 1) * (radialSegments + 1) + (j + 1);
      const d = i * (radialSegments + 1) + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createSculptedTorsoGeo(female: boolean): THREE.BufferGeometry {
  const profile: [number, number][] = female
    ? [
        [0.015, -0.025],
        [0.145, -0.015],
        [0.168, 0.02], // subtle jacket flare
        [0.146, 0.085], // tapered waist
        [0.138, 0.16],
        [0.158, 0.25],
        [0.178, 0.35], // chest contour
        [0.19, 0.445], // shoulder curve
        [0.168, 0.515],
        [0.118, 0.562], // trapezius slope
        [0.088, 0.585], // collar neck opening
        [0.015, 0.588],
      ]
    : [
        [0.015, -0.025],
        [0.152, -0.015],
        [0.168, 0.02], // hem rib
        [0.16, 0.11], // waist
        [0.172, 0.22],
        [0.196, 0.34], // ribcage
        [0.214, 0.44], // broad athletic chest/shoulders
        [0.192, 0.515],
        [0.132, 0.564],
        [0.095, 0.588], // collar opening
        [0.015, 0.59],
      ];

  const radialSegments = 24;
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, radialSegments);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);

    const t = THREE.MathUtils.clamp(y / 0.58, 0, 1);
    const widthScale = female
      ? THREE.MathUtils.lerp(1.06, 1.02, t)
      : THREE.MathUtils.lerp(1.06, 1.12, t);
    const depthScale = female ? 0.68 : 0.66;

    x *= widthScale;
    z *= depthScale;

    // Anatomical front chest fullness (-Z) & subtle upper back arch (+Z)
    if (z < 0) {
      const chestCurve = Math.exp(-Math.pow((t - 0.58) / 0.24, 2));
      const bustCurve = female ? Math.exp(-Math.pow((t - 0.52) / 0.16, 2)) : 0;
      const frontAmt = Math.abs(z) / 0.15;
      z -= (chestCurve * 0.026 + bustCurve * 0.028) * Math.min(1, frontAmt);
    } else {
      const backCurve = Math.exp(-Math.pow((t - 0.66) / 0.24, 2));
      const backAmt = z / 0.15;
      z += backCurve * 0.014 * Math.min(1, backAmt);
    }

    // Subtle cinched side waist curve
    const waistCincher =
      Math.exp(-Math.pow((t - 0.24) / 0.15, 2)) * (female ? 0.09 : 0.04);
    x *= 1 - waistCincher;

    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  smoothLatheSeamNormals(geo, radialSegments, profile.length - 1);
  return geo;
}

function createSculptedPelvisGeo(female: boolean): THREE.BufferGeometry {
  const profile: [number, number][] = [
    [0.015, -0.092],
    [0.132, -0.078],
    [0.168, -0.025],
    [0.162, 0.035],
    [0.136, 0.078],
    [0.015, 0.086],
  ];
  const radialSegments = 22;
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, radialSegments);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) * (female ? 1.12 : 1.08);
    const y = pos.getY(i);
    const z = pos.getZ(i) * 0.72;
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  smoothLatheSeamNormals(geo, radialSegments, profile.length - 1);
  return geo;
}

function createSculptedLimbSegmentGeo(
  profile: [number, number][],
  radialSegments = 18,
  scaleX = 1,
  scaleZ = 1,
  calfBulgeZ = 0,
): THREE.BufferGeometry {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, radialSegments);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) * scaleX;
    const y = pos.getY(i);
    let z = pos.getZ(i) * scaleZ;
    if (calfBulgeZ !== 0 && z > 0) {
      const calfEnv = Math.exp(-Math.pow((y + 0.14) / 0.085, 2));
      z += calfEnv * calfBulgeZ;
    }
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  smoothLatheSeamNormals(geo, radialSegments, profile.length - 1);
  return geo;
}

function createSculptedHandGeo(side: -1 | 1): THREE.BufferGeometry {
  // Stylized sculpted 3D mitten/glove with distinct curved palm & inner thumb
  const shape = new THREE.Shape();
  shape.moveTo(-0.028, 0.012);
  shape.quadraticCurveTo(-0.038, -0.026, -0.026, -0.068);
  shape.quadraticCurveTo(0, -0.086, 0.028, -0.064);
  shape.quadraticCurveTo(0.044, -0.042, 0.048, -0.024);
  shape.quadraticCurveTo(0.046, -0.008, 0.03, -0.012);
  shape.quadraticCurveTo(0.032, 0.002, 0.024, 0.014);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.012,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.translate(0, 0, -0.018);
  // Rotate so palm faces slightly inward & forward (-Z) with thumb tucked naturally forward-inward
  if (side === 1) {
    geo.rotateY(Math.PI);
  }
  geo.rotateY(side * -0.45);
  geo.computeVertexNormals();
  return geo;
}

function createSculptedSneakerGeo(isSole: boolean): THREE.BufferGeometry {
  // 2D side silhouette: -x = toe (-0.175), +x = heel (+0.075); extruded along Z then rotated -90° Y so toe points -Z
  const shape = new THREE.Shape();
  if (isSole) {
    shape.moveTo(-0.178, -0.445);
    shape.quadraticCurveTo(-0.184, -0.464, -0.145, -0.465);
    shape.lineTo(0.068, -0.465);
    shape.quadraticCurveTo(0.088, -0.462, 0.085, -0.436);
    shape.lineTo(0.076, -0.415);
    shape.lineTo(-0.168, -0.415);
    shape.quadraticCurveTo(-0.178, -0.422, -0.178, -0.445);
  } else {
    shape.moveTo(-0.17, -0.418);
    shape.quadraticCurveTo(-0.174, -0.376, -0.12, -0.365); // sleek curved toe box
    shape.quadraticCurveTo(-0.072, -0.352, -0.032, -0.305); // laced instep slope
    shape.quadraticCurveTo(-0.01, -0.285, 0.018, -0.292); // high-top tongue rim
    shape.lineTo(0.065, -0.312); // padded ankle collar
    shape.quadraticCurveTo(0.084, -0.365, 0.076, -0.418); // contoured heel counter
    shape.closePath();
  }

  const width = isSole ? 0.118 : 0.106;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: isSole ? 0.014 : 0.018,
    bevelSize: isSole ? 0.01 : 0.012,
    bevelSegments: 3,
    curveSegments: 10,
  });
  geo.translate(0, 0, -width / 2);
  geo.rotateY(-Math.PI / 2); // -x toe -> -Z forward!
  normalizeBoxUVs(geo, false);
  return geo;
}

function createSculptedHeadGeo(female: boolean): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.185, 28, 22);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const ny = y / 0.185; // -1 chin .. +1 crown
    const nx = x / 0.185;
    const nz = z / 0.185;

    // Slightly taller stylized oval proportions
    y *= 1.08;

    // Taper lower jawline & chin gently (soft oval for female, firmer jaw for male)
    if (ny < 0.05) {
      const jawFactor = Math.min(1, (0.05 - ny) / 1.05);
      x *= 1 - jawFactor * (female ? 0.25 : 0.16);
      if (nz < 0) {
        // Taper front chin forward subtly
        z -= Math.pow(jawFactor, 1.5) * 0.012;
      } else {
        // Taper underside back jaw toward neck
        z *= 1 - jawFactor * 0.22;
      }
    }

    // Subtle cheekbone fullness & gentle eye-socket recesses on front face (-Z)
    if (nz < -0.25) {
      const cheekMask =
        Math.exp(-Math.pow((Math.abs(nx) - 0.5) / 0.28, 2)) *
        Math.exp(-Math.pow((ny + 0.18) / 0.26, 2));
      z -= cheekMask * 0.011;

      const eyeSocketMask =
        Math.exp(-Math.pow((Math.abs(nx) - 0.37) / 0.22, 2)) *
        Math.exp(-Math.pow((ny - 0.11) / 0.2, 2));
      z += eyeSocketMask * 0.014; // recessed into -Z (push toward +Z)

      const browMask =
        Math.exp(-Math.pow((ny - 0.34) / 0.14, 2)) *
        Math.exp(-Math.pow(nx / 0.68, 2));
      z -= browMask * 0.008;
    }

    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function createSculptedHairCrownGeo(): THREE.BufferGeometry {
  // Smooth organic hair shell hugging top & back of sculpted head with swept front hairline
  const geo = new THREE.SphereGeometry(0.197, 26, 20, 0, Math.PI * 2, 0, Math.PI * 0.72);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    y *= 1.07;

    // Lift front hairline above forehead/eyebrows while draping lower down the back (+Z)
    if (z < 0.02) {
      const frontWeight = THREE.MathUtils.clamp((-z + 0.02) / 0.21, 0, 1);
      const sidePartDip = Math.exp(-Math.pow((x - 0.055) / 0.07, 2)) * 0.024;
      const minFrontY = THREE.MathUtils.lerp(0.01, 0.072 - sidePartDip, frontWeight);
      if (y < minFrontY) {
        y = minFrontY;
      }
      z -= frontWeight * 0.006;
    } else {
      z += 0.012;
    }

    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function createSculptedCapeGeo(): THREE.BufferGeometry {
  // Flowing beveled royal cape curved cleanly along Z (no BoxGeometry!)
  const shape = new THREE.Shape();
  shape.moveTo(-0.14, 0.56);
  shape.lineTo(0.14, 0.56);
  shape.quadraticCurveTo(0.24, 0.34, 0.29, 0.04);
  shape.quadraticCurveTo(0, -0.01, -0.29, 0.04);
  shape.quadraticCurveTo(-0.24, 0.34, -0.14, 0.56);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
    curveSegments: 8,
  });
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);
    const drop = 1 - THREE.MathUtils.clamp(y / 0.56, 0, 1);
    // Gentle wrap around shoulders + flowing wind ripple toward bottom hem
    z += 0.125 + drop * 0.085 + Math.cos(x * 11) * drop * 0.018;
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function createSculptedVestOrHoodiePocketGeo(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.085, 0.052);
  shape.lineTo(0.085, 0.052);
  shape.quadraticCurveTo(0.125, -0.01, 0.105, -0.055);
  shape.lineTo(-0.105, -0.055);
  shape.quadraticCurveTo(-0.125, -0.01, -0.085, 0.052);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  // Curve slightly to hug lower torso front (-Z)
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i) + x * x * 1.4;
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function createSculptedBeetleShellGeo(): THREE.BufferGeometry {
  // Smooth organic armored dorsal elytra shell hugging +Z back of Böcek Hamdi
  const geo = new THREE.SphereGeometry(0.32, 26, 20, 0, Math.PI, 0, Math.PI);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) * 1.04;
    const y = pos.getY(i) * 1.28;
    let z = pos.getZ(i) * 0.86;
    // Crisp subtle central wing seam indentation along x ≈ 0 on rear dome
    const seamPinch = Math.exp(-Math.pow(x / 0.022, 2)) * 0.016;
    z = Math.max(0, z - seamPinch);
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function createSculptedBeetleBodyGeo(): THREE.BufferGeometry {
  const profile: [number, number][] = [
    [0.02, -0.085],
    [0.195, -0.06],
    [0.255, 0.04],
    [0.245, 0.22],
    [0.23, 0.4],
    [0.185, 0.54],
    [0.125, 0.6],
    [0.02, 0.605],
  ];
  const radialSegments = 22;
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const geo = new THREE.LatheGeometry(pts, radialSegments);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) * 1.05;
    const y = pos.getY(i);
    const z = pos.getZ(i) * 0.84;
    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  smoothLatheSeamNormals(geo, radialSegments, profile.length - 1);
  return geo;
}

let SCULPTED_CHAR_GEO: {
  torsoMale: THREE.BufferGeometry;
  torsoFemale: THREE.BufferGeometry;
  pelvisMale: THREE.BufferGeometry;
  pelvisFemale: THREE.BufferGeometry;
  upperArmMale: THREE.BufferGeometry;
  upperArmFemale: THREE.BufferGeometry;
  forearm: THREE.BufferGeometry;
  handLeft: THREE.BufferGeometry;
  handRight: THREE.BufferGeometry;
  thighMale: THREE.BufferGeometry;
  thighFemale: THREE.BufferGeometry;
  shin: THREE.BufferGeometry;
  sneakerUpper: THREE.BufferGeometry;
  sneakerSole: THREE.BufferGeometry;
  headMale: THREE.BufferGeometry;
  headFemale: THREE.BufferGeometry;
  neck: THREE.BufferGeometry;
  nose: THREE.BufferGeometry;
  smileArc: THREE.BufferGeometry;
  eyebrowArc: THREE.BufferGeometry;
  lashArc: THREE.BufferGeometry;
  hairCrown: THREE.BufferGeometry;
  ponytail: THREE.BufferGeometry;
  longHairLockL: THREE.BufferGeometry;
  longHairLockR: THREE.BufferGeometry;
  longHairBack: THREE.BufferGeometry;
  santaCone: THREE.BufferGeometry;
  beanieDome: THREE.BufferGeometry;
  driverBrim: THREE.BufferGeometry;
  neonVisor: THREE.BufferGeometry;
  hoodCowl: THREE.BufferGeometry;
  scarfTail: THREE.BufferGeometry;
  hoodiePocket: THREE.BufferGeometry;
  royalCape: THREE.BufferGeometry;
  beardShell: THREE.BufferGeometry;
  glassesFrame: THREE.BufferGeometry;
  beetleBody: THREE.BufferGeometry;
  beetleShell: THREE.BufferGeometry;
  beetleAntennaL: THREE.BufferGeometry;
  beetleAntennaR: THREE.BufferGeometry;
  beetleUpperArm: THREE.BufferGeometry;
  beetleForearm: THREE.BufferGeometry;
  beetleThigh: THREE.BufferGeometry;
  beetleShin: THREE.BufferGeometry;
} | null = null;

function getSculptedCharGeo() {
  if (SCULPTED_CHAR_GEO) return SCULPTED_CHAR_GEO;

  const ponytailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.24, 0.165),
    new THREE.Vector3(0, 0.21, 0.265),
    new THREE.Vector3(0.01, 0.11, 0.305),
    new THREE.Vector3(0.02, -0.02, 0.275),
  ]);
  const ponytail = createVariableTubeGeo(ponytailCurve, 16, 12, (t) =>
    Math.sin(t * Math.PI) * 0.056 + (1 - t) * 0.026,
  );

  const makeSideLock = (side: -1 | 1) =>
    createVariableTubeGeo(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.165, 0.25, 0.015),
        new THREE.Vector3(side * 0.188, 0.14, 0.022),
        new THREE.Vector3(side * 0.175, 0.01, 0.03),
        new THREE.Vector3(side * 0.145, -0.085, 0.018),
      ]),
      14,
      10,
      (t) => 0.044 * Math.sin((1 - t * 0.72) * Math.PI * 0.5) + 0.012,
    );

  const longHairBack = createVariableTubeGeo(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.24, 0.135),
      new THREE.Vector3(0, 0.12, 0.195),
      new THREE.Vector3(0, -0.03, 0.19),
    ]),
    12,
    14,
    (t, theta) => {
      const base = THREE.MathUtils.lerp(0.145, 0.115, t);
      return base * (1 + 0.34 * Math.abs(Math.cos(theta)));
    },
  );

  const santaCone = createVariableTubeGeo(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.0, 0),
      new THREE.Vector3(0.01, 0.13, 0.01),
      new THREE.Vector3(0.065, 0.23, 0.045),
      new THREE.Vector3(0.14, 0.26, 0.085),
    ]),
    14,
    16,
    (t) => THREE.MathUtils.lerp(0.186, 0.036, Math.pow(t, 0.82)),
  );

  const beanieDome = createSculptedLimbSegmentGeo(
    [
      [0.015, 0.0],
      [0.205, 0.01],
      [0.202, 0.08],
      [0.165, 0.155],
      [0.09, 0.202],
      [0.015, 0.215],
    ],
    22,
  );

  const driverBrimShape = new THREE.Shape();
  driverBrimShape.moveTo(-0.145, 0);
  driverBrimShape.quadraticCurveTo(0, -0.155, 0.145, 0);
  driverBrimShape.quadraticCurveTo(0, -0.035, -0.145, 0);
  const driverBrim = new THREE.ExtrudeGeometry(driverBrimShape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 2,
  });
  driverBrim.rotateX(Math.PI / 2 + 0.16);
  driverBrim.computeVertexNormals();

  const neonVisorCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.175, 0.205, -0.045),
    new THREE.Vector3(-0.115, 0.208, -0.168),
    new THREE.Vector3(0, 0.206, -0.198),
    new THREE.Vector3(0.115, 0.208, -0.168),
    new THREE.Vector3(0.175, 0.205, -0.045),
  ]);
  const neonVisor = createVariableTubeGeo(neonVisorCurve, 18, 10, (_t, theta) =>
    0.016 * (1 + 1.5 * Math.abs(Math.sin(theta))),
  );

  // Open-front sculpted hood cowl covering back & sides so face remains visible
  const hoodCowl = new THREE.SphereGeometry(
    0.222,
    22,
    18,
    -Math.PI * 0.28,
    Math.PI * 1.56,
    0.08,
    Math.PI * 0.72,
  );
  hoodCowl.computeVertexNormals();

  const scarfTail = createVariableTubeGeo(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.03, 0.56, -0.11),
      new THREE.Vector3(0.082, 0.48, -0.145),
      new THREE.Vector3(0.095, 0.37, -0.152),
      new THREE.Vector3(0.072, 0.29, -0.145),
    ]),
    12,
    10,
    (t, theta) => {
      const w = THREE.MathUtils.lerp(0.042, 0.05, t);
      return w * (1 - 0.42 * Math.abs(Math.sin(theta)));
    },
  );

  // Sculpted 3D Glasses curved bridge + twin temples hugging nose & ears
  const glassesCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.182, 0.214, 0.01),
    new THREE.Vector3(-0.15, 0.214, -0.15),
    new THREE.Vector3(-0.045, 0.214, -0.195),
    new THREE.Vector3(0, 0.22, -0.198),
    new THREE.Vector3(0.045, 0.214, -0.195),
    new THREE.Vector3(0.15, 0.214, -0.15),
    new THREE.Vector3(0.182, 0.214, 0.01),
  ]);
  const glassesFrame = createVariableTubeGeo(glassesCurve, 22, 8, () => 0.0085);

  const smileArc = createVariableTubeGeo(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.042, 0.118, -0.166),
      new THREE.Vector3(0, 0.105, -0.178),
      new THREE.Vector3(0.042, 0.118, -0.166),
    ]),
    10,
    6,
    (t) => 0.0055 + Math.sin(t * Math.PI) * 0.003,
  );

  const eyebrowArc = createVariableTubeGeo(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.034, 0.003, 0.004),
      new THREE.Vector3(0, 0.012, -0.006),
      new THREE.Vector3(0.034, 0.002, 0.004),
    ]),
    8,
    6,
    (t) => 0.0065 + Math.sin(t * Math.PI) * 0.004,
  );

  const lashArc = createVariableTubeGeo(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.028, 0.004, 0.008),
      new THREE.Vector3(0, 0.016, -0.004),
      new THREE.Vector3(0.028, 0.004, 0.008),
    ]),
    8,
    6,
    (t) => 0.0042 + Math.sin(t * Math.PI) * 0.0025,
  );

  const nose = createSculptedLimbSegmentGeo(
    [
      [0.004, -0.018],
      [0.017, -0.012],
      [0.015, 0.004],
      [0.009, 0.024],
      [0.003, 0.032],
    ],
    12,
    0.92,
    1.18,
  );

  // Sculpted wrap-around lower-jaw beard for Furkan
  const beardShell = new THREE.SphereGeometry(
    0.189,
    20,
    14,
    Math.PI * 1.15,
    Math.PI * 0.7,
    Math.PI * 0.58,
    Math.PI * 0.36,
  );
  beardShell.computeVertexNormals();

  const makeAntennaGeo = (side: -1 | 1) =>
    createVariableTubeGeo(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * 0.022, 0.13, -0.01),
        new THREE.Vector3(side * 0.068, 0.27, -0.045),
        new THREE.Vector3(side * 0.11, 0.38, -0.085),
      ]),
      14,
      8,
      (t) => THREE.MathUtils.lerp(0.018, 0.01, t),
    );

  SCULPTED_CHAR_GEO = {
    torsoMale: createSculptedTorsoGeo(false),
    torsoFemale: createSculptedTorsoGeo(true),
    pelvisMale: createSculptedPelvisGeo(false),
    pelvisFemale: createSculptedPelvisGeo(true),
    upperArmMale: createSculptedLimbSegmentGeo(
      [
        [0.008, -0.268],
        [0.056, -0.256], // rounded elbow sphere built cleanly into bottom
        [0.064, -0.17],
        [0.072, -0.075], // deltoid/bicep sleeve fullness
        [0.068, 0.005],
        [0.055, 0.042], // tucked inside torso shoulder socket
        [0.008, 0.052],
      ],
      18,
      1.04,
      0.96,
    ),
    upperArmFemale: createSculptedLimbSegmentGeo(
      [
        [0.008, -0.265],
        [0.05, -0.254],
        [0.057, -0.17],
        [0.063, -0.075],
        [0.06, 0.005],
        [0.049, 0.04],
        [0.008, 0.05],
      ],
      18,
      1.02,
      0.96,
    ),
    forearm: createSculptedLimbSegmentGeo(
      [
        [0.008, -0.228],
        [0.048, -0.224],
        [0.056, -0.208], // knit sleeve cuff lip
        [0.05, -0.188],
        [0.058, -0.095],
        [0.062, -0.01],
        [0.056, 0.025], // internal elbow cup nesting with upper arm
        [0.008, 0.036],
      ],
      18,
      1.02,
      0.96,
    ),
    handLeft: createSculptedHandGeo(-1),
    handRight: createSculptedHandGeo(1),
    thighMale: createSculptedLimbSegmentGeo(
      [
        [0.008, -0.398],
        [0.074, -0.386], // internal knee radius
        [0.088, -0.25],
        [0.098, -0.1], // athletic thigh contour
        [0.092, 0.015],
        [0.074, 0.055], // hidden hip dome inside pelvis
        [0.008, 0.068],
      ],
      18,
      1.0,
      1.02,
    ),
    thighFemale: createSculptedLimbSegmentGeo(
      [
        [0.008, -0.398],
        [0.068, -0.386],
        [0.082, -0.25],
        [0.094, -0.09],
        [0.09, 0.015],
        [0.072, 0.055],
        [0.008, 0.068],
      ],
      18,
      1.0,
      1.02,
    ),
    shin: createSculptedLimbSegmentGeo(
      [
        [0.008, -0.355],
        [0.056, -0.348],
        [0.068, -0.332], // jogger ankle cuff
        [0.062, -0.305],
        [0.076, -0.155],
        [0.078, -0.015],
        [0.072, 0.025],
        [0.008, 0.038],
      ],
      18,
      0.98,
      1.02,
      0.014,
    ),
    sneakerUpper: createSculptedSneakerGeo(false),
    sneakerSole: createSculptedSneakerGeo(true),
    headMale: createSculptedHeadGeo(false),
    headFemale: createSculptedHeadGeo(true),
    neck: createSculptedLimbSegmentGeo(
      [
        [0.01, -0.062],
        [0.078, -0.056],
        [0.07, 0.0],
        [0.066, 0.054],
        [0.01, 0.06],
      ],
      16,
      1.0,
      0.96,
    ),
    nose,
    smileArc,
    eyebrowArc,
    lashArc,
    hairCrown: createSculptedHairCrownGeo(),
    ponytail,
    longHairLockL: makeSideLock(-1),
    longHairLockR: makeSideLock(1),
    longHairBack,
    santaCone,
    beanieDome,
    driverBrim,
    neonVisor,
    hoodCowl,
    scarfTail,
    hoodiePocket: createSculptedVestOrHoodiePocketGeo(),
    royalCape: createSculptedCapeGeo(),
    beardShell,
    glassesFrame,
    beetleBody: createSculptedBeetleBodyGeo(),
    beetleShell: createSculptedBeetleShellGeo(),
    beetleAntennaL: makeAntennaGeo(-1),
    beetleAntennaR: makeAntennaGeo(1),
    beetleUpperArm: createSculptedLimbSegmentGeo(
      [
        [0.008, -0.262],
        [0.052, -0.252],
        [0.062, -0.14],
        [0.064, 0.0],
        [0.048, 0.042],
        [0.008, 0.05],
      ],
      16,
    ),
    beetleForearm: createSculptedLimbSegmentGeo(
      [
        [0.008, -0.228],
        [0.048, -0.222],
        [0.056, -0.12],
        [0.056, -0.005],
        [0.048, 0.025],
        [0.008, 0.036],
      ],
      16,
    ),
    beetleThigh: createSculptedLimbSegmentGeo(
      [
        [0.008, -0.398],
        [0.074, -0.386],
        [0.088, -0.21],
        [0.094, -0.05],
        [0.078, 0.048],
        [0.008, 0.06],
      ],
      16,
    ),
    beetleShin: createSculptedLimbSegmentGeo(
      [
        [0.008, -0.355],
        [0.064, -0.348],
        [0.078, -0.17],
        [0.078, -0.01],
        [0.068, 0.028],
        [0.008, 0.04],
      ],
      16,
      0.98,
      1.02,
      0.012,
    ),
  };

  return SCULPTED_CHAR_GEO;
}

const CHAR_EYE_IRIS_COLORS: Partial<Record<CharacterId, number>> = {
  busra: 0x4c1d95,
  rumeysa: 0x0f766e,
  zeynep: 0x6b21a8,
  hatice: 0x9d174d,
  elif: 0x1e3a8a,
  melis: 0xb45309,
  esra: 0x0369a1,
  ece: 0x7e22ce,
  derya: 0xbe123c,
};

export function buildCharacterRig(
  characterId: CharacterId,
  textures: ProceduralTexturePack,
): CharacterRig {
  if (characterId === 'hamdi') {
    return buildBeetleCharacterRig(textures);
  }

  const root = new THREE.Group();
  const visual = new THREE.Group();
  root.add(visual);

  const spec = HUMAN_CHAR_SPECS[characterId] ?? HUMAN_CHAR_SPECS.furkan;
  const isFemale = spec.shoulderScale < 0.96;
  const charTex = textures.characterTextures[characterId];
  const geo = getSculptedCharGeo();

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: 0xf2c39d,
    roughness: 0.56,
    metalness: 0.02,
    sheen: 0.25,
    sheenColor: new THREE.Color(0xffd9c7),
    sheenRoughness: 0.75,
  });
  const hairMat = new THREE.MeshPhysicalMaterial({
    color: spec.hairColor,
    roughness: 0.54,
    metalness: 0.06,
    sheen: 0.35,
    sheenColor: new THREE.Color(spec.hairColor).lerp(new THREE.Color(0xffffff), 0.25),
  });
  const soleMat = makeMat(0xf8fafc, 0.44, 0.06);
  const midsoleMat = makeMat(0xe2e8f0, 0.4, 0.1);
  const furMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.88,
    metalness: 0.02,
    sheen: 0.75,
    sheenColor: new THREE.Color(0xffffff),
  });
  const scarfMat = new THREE.MeshPhysicalMaterial({
    map: textures.scarfStripeTex,
    color: 0xffffff,
    roughness: 0.74,
    metalness: 0.04,
    sheen: 0.65,
    sheenColor: new THREE.Color(0xffffff),
  });

  const accentColor = spec.accentColor;
  const shoulderScale = spec.shoulderScale;

  const topMat = new THREE.MeshPhysicalMaterial({
    map: charTex.fabricTex,
    bumpMap: textures.fabricBump,
    bumpScale: 0.022,
    color: 0xffffff,
    roughness: 0.58,
    metalness: 0.06,
    sheen: 0.55,
    sheenRoughness: 0.72,
    sheenColor: new THREE.Color(0xffffff),
  });
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: accentColor,
    roughness: 0.38,
    metalness: 0.14,
    clearcoat: 0.18,
  });
  const pantsMat = new THREE.MeshPhysicalMaterial({
    map: charTex.pantsTex,
    bumpMap: textures.fabricBump,
    bumpScale: 0.02,
    color: 0xffffff,
    roughness: 0.72,
    metalness: 0.04,
    sheen: 0.3,
  });
  const shoeMat = new THREE.MeshPhysicalMaterial({
    map: charTex.shoeTex,
    color: 0xffffff,
    roughness: 0.34,
    metalness: 0.14,
    clearcoat: 0.48,
    clearcoatRoughness: 0.26,
  });

  // Sculpted Anatomical Pelvis & Hip Block (no protruding spheres)
  const pelvis = new THREE.Mesh(
    isFemale ? geo.pelvisFemale : geo.pelvisMale,
    pantsMat,
  );
  pelvis.scale.set(shoulderScale * (isFemale ? 1.04 : 0.98), 1, 1);
  pelvis.position.set(0, 0.85, 0);
  visual.add(pelvis);

  // Continuous Sculpted Upper Body & Jacket Torso pivoted at waist (y = 0.86)
  const torso = new THREE.Group();
  torso.position.set(0, 0.86, 0);
  visual.add(torso);

  const torsoMesh = new THREE.Mesh(
    isFemale ? geo.torsoFemale : geo.torsoMale,
    topMat,
  );
  torsoMesh.scale.set(isFemale ? 0.96 : shoulderScale * 0.98, 1, 1);
  torso.add(torsoMesh);

  // Subtle ribbed hem & collar trim
  const waistHem = new THREE.Mesh(SHARED_GEO.torus, accentMat);
  waistHem.rotation.x = Math.PI / 2;
  waistHem.scale.set(
    (isFemale ? 0.148 : 0.16 * shoulderScale),
    0.108,
    0.18,
  );
  waistHem.position.set(0, 0.022, 0);
  torso.add(waistHem);

  // Tailored 3D Garment Layering (sculpted pockets, collars, zippers, capes — ZERO BoxGeometry)
  if (spec.torsoStyle === 'coat_fur' || spec.torsoStyle === 'vest') {
    const vestOverlay = new THREE.Mesh(
      isFemale ? geo.torsoFemale : geo.torsoMale,
      accentMat,
    );
    vestOverlay.scale.set(
      (isFemale ? 0.99 : shoulderScale * 1.01),
      0.86,
      1.05,
    );
    vestOverlay.position.set(0, 0.05, 0);
    torso.add(vestOverlay);

    const collarMat = spec.torsoStyle === 'coat_fur' ? furMat : accentMat;
    const furCollar = new THREE.Mesh(SHARED_GEO.torus, collarMat);
    furCollar.rotation.x = Math.PI / 2 + 0.12;
    furCollar.scale.set(0.118, 0.11, 0.16);
    furCollar.position.set(0, 0.585, 0.005);
    torso.add(furCollar);
  } else if (spec.torsoStyle === 'hoodie') {
    const hoodCollar = new THREE.Mesh(SHARED_GEO.torus, accentMat);
    hoodCollar.rotation.x = Math.PI / 2 + 0.22;
    hoodCollar.scale.set(0.126, 0.122, 0.175);
    hoodCollar.position.set(0, 0.578, 0.015);
    torso.add(hoodCollar);

    const pocket = new THREE.Mesh(geo.hoodiePocket, accentMat);
    pocket.position.set(0, 0.125, -0.115);
    torso.add(pocket);
  } else if (spec.torsoStyle === 'zip_sweater') {
    const chestBand = new THREE.Mesh(SHARED_GEO.torus, accentMat);
    chestBand.rotation.x = Math.PI / 2;
    chestBand.scale.set(
      (isFemale ? 0.166 : 0.184 * shoulderScale),
      0.118,
      0.14,
    );
    chestBand.position.set(0, 0.36, -0.005);
    torso.add(chestBand);

    const zipTrack = new THREE.Mesh(SHARED_GEO.cylinder, accentMat);
    zipTrack.scale.set(0.012, 0.46, 0.012);
    zipTrack.position.set(0, 0.31, -0.115);
    torso.add(zipTrack);
  } else if (spec.torsoStyle === 'royal_trim') {
    const sash = new THREE.Mesh(SHARED_GEO.torus, accentMat);
    sash.rotation.x = Math.PI / 2 + 0.1;
    sash.scale.set(0.132, 0.125, 0.16);
    sash.position.set(0, 0.575, 0.005);
    torso.add(sash);

    if (characterId === 'arda') {
      const cape = new THREE.Mesh(geo.royalCape, accentMat);
      torso.add(cape);
    }
  } else {
    const scarfRing = new THREE.Mesh(SHARED_GEO.torus, scarfMat);
    scarfRing.rotation.x = Math.PI / 2 + 0.08;
    scarfRing.scale.set(0.124, 0.12, 0.185);
    scarfRing.position.set(0, 0.585, 0);
    torso.add(scarfRing);

    const scarfTail = new THREE.Mesh(geo.scarfTail, scarfMat);
    if (spec.hairStyle === 'ponytail') {
      scarfTail.rotation.y = 0.28;
    }
    torso.add(scarfTail);
  }

  // Tapered Sculpted Neck connecting collar to head base
  const neck = new THREE.Mesh(geo.neck, skinMat);
  neck.position.set(0, 0.625, 0);
  torso.add(neck);

  // Expressive Sculpted 3D Head Group
  const head = new THREE.Group();
  head.position.set(0, 0.67, 0);
  torso.add(head);

  const cranium = new THREE.Mesh(
    isFemale ? geo.headFemale : geo.headMale,
    skinMat,
  );
  cranium.position.set(0, 0.185, 0);
  head.add(cranium);

  // Sculpted 3D Eyes inside eye sockets + Expressive Brows, Blush & Smile
  const scleraMat = makeMat(0xffffff, 0.16, 0.04);
  const irisHex = CHAR_EYE_IRIS_COLORS[characterId] ?? 0x3b2316;
  const irisMat = new THREE.MeshPhysicalMaterial({
    color: irisHex,
    roughness: 0.18,
    metalness: 0.1,
    clearcoat: 0.85,
  });
  const pupilMat = makeMat(0x0f172a, 0.1, 0.25);
  const lashMat = makeMat(0x18181b, 0.45, 0.08);
  const blushMat = makeMat(0xf472b6, 0.72, 0.02, {
    transparent: true,
    opacity: isFemale ? 0.34 : 0.2,
  });
  const lipMat = makeMat(isFemale ? 0xbe185d : 0xa14d36, 0.48, 0.04);
  const innerEarMat = makeMat(0xdc9e78, 0.7, 0.02);

  for (const side of [-1, 1] as const) {
    const sclera = new THREE.Mesh(SHARED_GEO.sphere, scleraMat);
    sclera.scale.set(0.029, 0.025, 0.016);
    sclera.position.set(side * 0.065, 0.205, -0.156);
    sclera.rotation.y = side * -0.22;
    head.add(sclera);

    const iris = new THREE.Mesh(SHARED_GEO.sphere, irisMat);
    iris.scale.set(0.0155, 0.0165, 0.009);
    iris.position.set(side * 0.064, 0.204, -0.167);
    head.add(iris);

    const pupil = new THREE.Mesh(SHARED_GEO.sphere, pupilMat);
    pupil.scale.set(0.0085, 0.0095, 0.0055);
    pupil.position.set(side * 0.064, 0.204, -0.172);
    head.add(pupil);

    const catchlight = new THREE.Mesh(SHARED_GEO.sphere, scleraMat);
    catchlight.scale.setScalar(0.0042);
    catchlight.position.set(side * 0.069, 0.21, -0.175);
    head.add(catchlight);

    const lash = new THREE.Mesh(geo.lashArc, lashMat);
    lash.position.set(side * 0.065, 0.212, -0.165);
    lash.scale.set(1, isFemale ? 1.25 : 0.85, 1);
    lash.rotation.y = side * -0.18;
    head.add(lash);

    const brow = new THREE.Mesh(geo.eyebrowArc, hairMat);
    brow.position.set(side * 0.066, 0.242, -0.164);
    brow.rotation.y = side * -0.16;
    brow.rotation.z = side * (isFemale ? -0.07 : 0.05);
    head.add(brow);

    const cheek = new THREE.Mesh(SHARED_GEO.sphere, blushMat);
    cheek.scale.set(0.026, 0.015, 0.008);
    cheek.position.set(side * 0.095, 0.15, -0.15);
    cheek.rotation.y = side * -0.45;
    head.add(cheek);

    const ear = new THREE.Mesh(SHARED_GEO.sphere, skinMat);
    ear.scale.set(0.022, 0.042, 0.028);
    ear.position.set(side * 0.178, 0.184, 0.012);
    head.add(ear);

    const earInner = new THREE.Mesh(SHARED_GEO.sphere, innerEarMat);
    earInner.scale.set(0.012, 0.024, 0.016);
    earInner.position.set(side * 0.182, 0.184, 0.004);
    head.add(earInner);
  }

  const nose = new THREE.Mesh(geo.nose, skinMat);
  nose.position.set(0, 0.172, -0.178);
  nose.rotation.x = -0.22;
  head.add(nose);

  const smile = new THREE.Mesh(geo.smileArc, lipMat);
  head.add(smile);

  // Sculpted 3D Hair Crown + Layered Hairstyles
  const hairCap = new THREE.Mesh(geo.hairCrown, hairMat);
  hairCap.position.set(0, 0.194, 0.004);
  head.add(hairCap);

  if (spec.hairStyle === 'ponytail') {
    const tie = new THREE.Mesh(SHARED_GEO.torus, accentMat);
    tie.rotation.x = Math.PI / 2 - 0.55;
    tie.scale.set(0.042, 0.042, 0.05);
    tie.position.set(0, 0.242, 0.182);
    head.add(tie);

    const ponytail = new THREE.Mesh(geo.ponytail, hairMat);
    head.add(ponytail);
  } else if (spec.hairStyle === 'long_hair') {
    const lockL = new THREE.Mesh(geo.longHairLockL, hairMat);
    const lockR = new THREE.Mesh(geo.longHairLockR, hairMat);
    const backFlow = new THREE.Mesh(geo.longHairBack, hairMat);
    head.add(lockL, lockR, backFlow);
  }

  if (spec.hasBeard) {
    const beard = new THREE.Mesh(geo.beardShell, hairMat);
    beard.position.set(0, 0.182, -0.008);
    head.add(beard);
  }

  if (spec.hasGlasses) {
    const frameMat = makeMat(0x111827, 0.2, 0.78);
    const lensMat = makeMat(0xbae6fd, 0.12, 0.2, {
      transparent: true,
      opacity: 0.22,
    });
    const glassesFrame = new THREE.Mesh(geo.glassesFrame, frameMat);
    head.add(glassesFrame);

    for (const side of [-1, 1]) {
      const lensRim = new THREE.Mesh(SHARED_GEO.torus, frameMat);
      lensRim.scale.set(0.044, 0.038, 0.036);
      lensRim.position.set(side * 0.065, 0.208, -0.193);
      head.add(lensRim);

      const lens = new THREE.Mesh(SHARED_GEO.circle, lensMat);
      lens.scale.set(0.041, 0.035, 1);
      lens.position.set(side * 0.065, 0.208, -0.194);
      lens.rotation.y = Math.PI;
      head.add(lens);
    }
  }

  // Sculpted 3D Headwear
  if (spec.headStyle === 'santa_cap') {
    const trimMat = spec.capTrimHex ? makeMat(spec.capTrimHex, 0.25, 0.8) : furMat;
    const capMat = new THREE.MeshPhysicalMaterial({
      color: spec.capHex ?? 0xdc2626,
      roughness: 0.62,
      metalness: 0.04,
      sheen: 0.55,
    });
    const hatGroup = new THREE.Group();
    hatGroup.position.set(0, 0.285, 0.01);
    hatGroup.rotation.z = spec.hairStyle === 'ponytail' ? 0.14 : -0.12;
    hatGroup.rotation.x = 0.08;

    const brim = new THREE.Mesh(SHARED_GEO.torus, trimMat);
    brim.rotation.x = Math.PI / 2;
    brim.scale.set(0.196, 0.196, 0.19);
    hatGroup.add(brim);

    const cone = new THREE.Mesh(geo.santaCone, capMat);
    hatGroup.add(cone);

    const pom = new THREE.Mesh(SHARED_GEO.sphere, trimMat);
    pom.scale.setScalar(0.052);
    pom.position.set(0.145, 0.26, 0.09);
    hatGroup.add(pom);
    head.add(hatGroup);
  } else if (spec.headStyle === 'beanie') {
    const beanieMat = new THREE.MeshPhysicalMaterial({
      color: spec.capHex ?? 0x15803d,
      roughness: 0.72,
      sheen: 0.6,
    });
    const cuffMat = makeMat(spec.capTrimHex ?? 0xdc2626, 0.52, 0.08);
    const dome = new THREE.Mesh(geo.beanieDome, beanieMat);
    dome.position.set(0, 0.24, 0.008);
    head.add(dome);

    const cuff = new THREE.Mesh(SHARED_GEO.torus, cuffMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.scale.set(0.198, 0.198, 0.19);
    cuff.position.set(0, 0.258, 0.008);
    head.add(cuff);

    const pom = new THREE.Mesh(SHARED_GEO.sphere, furMat);
    pom.scale.setScalar(0.056);
    pom.position.set(0, 0.455, 0.008);
    head.add(pom);
  } else if (spec.headStyle === 'fur_band') {
    const band = new THREE.Mesh(SHARED_GEO.torus, accentMat);
    band.rotation.x = Math.PI / 2;
    band.scale.set(0.196, 0.196, 0.16);
    band.position.set(0, 0.265, 0.008);
    head.add(band);

    if (characterId === 'esra' || characterId === 'rumeysa') {
      for (const side of [-1, 1]) {
        const muff = new THREE.Mesh(SHARED_GEO.sphere, furMat);
        muff.scale.set(0.044, 0.062, 0.052);
        muff.position.set(side * 0.2, 0.19, 0.008);
        head.add(muff);
      }
    }
  } else if (spec.headStyle === 'sailor_driver_cap') {
    const capMat = makeMat(spec.capHex ?? 0x1e3a8a, 0.52, 0.15);
    const trimMat = makeMat(spec.capTrimHex ?? 0xf8fafc, 0.35, 0.25);
    const crown = new THREE.Mesh(geo.beanieDome, capMat);
    crown.scale.set(1.02, 0.55, 1.02);
    crown.position.set(0, 0.275, 0.008);
    head.add(crown);

    const capBand = new THREE.Mesh(SHARED_GEO.torus, trimMat);
    capBand.rotation.x = Math.PI / 2;
    capBand.scale.set(0.202, 0.202, 0.14);
    capBand.position.set(0, 0.28, 0.008);
    head.add(capBand);

    const visor = new THREE.Mesh(geo.driverBrim, makeMat(0x0f172a, 0.26, 0.45));
    visor.position.set(0, 0.27, -0.145);
    head.add(visor);
  } else if (spec.headStyle === 'visor_neon') {
    const visorMat = new THREE.MeshPhysicalMaterial({
      color: spec.capTrimHex ?? 0xe879f9,
      roughness: 0.16,
      metalness: 0.42,
      clearcoat: 0.85,
      emissive: 0xa855f7,
      emissiveIntensity: 0.65,
    });
    const visor = new THREE.Mesh(geo.neonVisor, visorMat);
    head.add(visor);
  } else if (spec.headStyle === 'hood') {
    const hoodMat = new THREE.MeshPhysicalMaterial({
      color: spec.capHex ?? 0x27272a,
      roughness: 0.68,
      sheen: 0.55,
      side: THREE.DoubleSide,
    });
    const cowl = new THREE.Mesh(geo.hoodCowl, hoodMat);
    cowl.position.set(0, 0.198, 0.015);
    head.add(cowl);
  } else if (spec.headStyle === 'royal_crown') {
    const crownMat = new THREE.MeshPhysicalMaterial({
      color: 0xfacc15,
      roughness: 0.2,
      metalness: 0.86,
      clearcoat: 0.55,
      emissive: 0xca8a04,
      emissiveIntensity: 0.3,
    });
    const crownRing = new THREE.Mesh(SHARED_GEO.torus, crownMat);
    crownRing.rotation.x = Math.PI / 2;
    crownRing.scale.set(0.188, 0.188, 0.16);
    crownRing.position.set(0, 0.305, 0.008);
    head.add(crownRing);

    const jewelMat = makeMat(0xe11d48, 0.16, 0.25, {
      emissive: 0xbe123c,
      emissiveIntensity: 0.45,
    });
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      const px = Math.sin(ang) * 0.172;
      const pz = Math.cos(ang) * 0.172 + 0.008;
      const spike = new THREE.Mesh(SHARED_GEO.cone, crownMat);
      spike.scale.set(0.032, 0.08, 0.032);
      spike.position.set(px, 0.348, pz);
      head.add(spike);

      const jewel = new THREE.Mesh(SHARED_GEO.sphere, jewelMat);
      jewel.scale.setScalar(0.014);
      jewel.position.set(px, 0.39, pz);
      head.add(jewel);
    }
  } else if (spec.headStyle === 'ribbon_band') {
    const bandMat = makeMat(spec.capTrimHex ?? 0xfacc15, 0.32, 0.38);
    const band = new THREE.Mesh(SHARED_GEO.torus, bandMat);
    band.rotation.x = Math.PI / 2;
    band.scale.set(0.196, 0.196, 0.14);
    band.position.set(0, 0.27, 0.008);
    head.add(band);
  }

  // Seamless Sculpted Arms with Internal Socket Overlap (zero exposed hinge balls!)
  const mittMat = spec.mittColor
    ? makeMat(spec.mittColor, 0.52, 0.08)
    : furMat;

  const buildArm = (side: -1 | 1): [THREE.Group, THREE.Group] => {
    const shoulder = new THREE.Group();
    shoulder.position.set(
      side * (isFemale ? 0.188 : 0.205 * shoulderScale),
      0.492,
      0,
    );
    torso.add(shoulder);

    const upper = new THREE.Mesh(
      isFemale ? geo.upperArmFemale : geo.upperArmMale,
      topMat,
    );
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.256, 0);
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(geo.forearm, topMat);
    elbow.add(forearm);

    const cuff = new THREE.Mesh(SHARED_GEO.torus, furMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.scale.set(0.052, 0.05, 0.085);
    cuff.position.set(0, -0.208, 0);
    elbow.add(cuff);

    const hand = new THREE.Mesh(
      side === -1 ? geo.handLeft : geo.handRight,
      mittMat,
    );
    hand.position.set(0, -0.228, -0.004);
    elbow.add(hand);

    if (spec.torsoStyle === 'coat_fur' || spec.torsoStyle === 'royal_trim') {
      const band = new THREE.Mesh(SHARED_GEO.torus, accentMat);
      band.rotation.x = Math.PI / 2;
      band.scale.set(0.055, 0.053, 0.075);
      band.position.set(0, -0.175, 0);
      elbow.add(band);
    }

    return [shoulder, elbow];
  };

  const [leftArm, leftElbow] = buildArm(-1);
  const [rightArm, rightElbow] = buildArm(1);

  // Seamless Sculpted Legs + Molded High-Top Sneakers
  const buildLeg = (side: -1 | 1): [THREE.Group, THREE.Group] => {
    const hip = new THREE.Group();
    hip.position.set(side * (isFemale ? 0.098 : 0.108), 0.848, 0);
    visual.add(hip);

    const thigh = new THREE.Mesh(
      isFemale ? geo.thighFemale : geo.thighMale,
      pantsMat,
    );
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.386, 0);
    hip.add(knee);

    const shin = new THREE.Mesh(geo.shin, pantsMat);
    knee.add(shin);

    const shoeUpper = new THREE.Mesh(geo.sneakerUpper, shoeMat);
    knee.add(shoeUpper);

    const sole = new THREE.Mesh(geo.sneakerSole, soleMat);
    knee.add(sole);

    const soleBand = new THREE.Mesh(SHARED_GEO.torus, midsoleMat);
    soleBand.rotation.x = Math.PI / 2;
    soleBand.scale.set(0.068, 0.136, 0.045);
    soleBand.position.set(0, -0.415, -0.048);
    knee.add(soleBand);

    return [hip, knee];
  };

  const [leftLeg, leftKnee] = buildLeg(-1);
  const [rightLeg, rightKnee] = buildLeg(1);

  const auraMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0.34,
    wireframe: true,
    depthWrite: false,
  });
  const auraMesh = new THREE.Mesh(SHARED_GEO.sphere, auraMat);
  auraMesh.scale.set(0.92, 1.15, 0.92);
  auraMesh.position.set(0, 1.0, 0);
  auraMesh.visible = false;
  root.add(auraMesh);

  const magnetMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });
  const magnetRing = new THREE.Mesh(SHARED_GEO.torus, magnetMat);
  magnetRing.rotation.x = Math.PI / 2;
  magnetRing.scale.set(0.95, 0.95, 0.95);
  magnetRing.position.set(0, 0.15, 0);
  magnetRing.visible = false;
  root.add(magnetRing);

  const shieldMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.28,
    wireframe: true,
    depthWrite: false,
  });
  const shieldMesh = new THREE.Mesh(SHARED_GEO.sphere, shieldMat);
  shieldMesh.scale.set(0.98, 1.22, 0.98);
  shieldMesh.position.set(0, 1.0, 0);
  shieldMesh.visible = false;
  root.add(shieldMesh);

  const skate = buildSkateboardModel(textures);
  skate.group.visible = false;
  root.add(skate.group);

  const applyOutfit = (outfitId: OutfitId) => {
    if (outfitId === 'holiday_knit') {
      topMat.map = charTex.fabricTex;
      pantsMat.map = charTex.pantsTex;
      accentMat.color.setHex(accentColor);
      scarfMat.map = textures.scarfStripeTex;
      scarfMat.color.setHex(0xffffff);
    } else {
      const pair = textures.outfitTextures[outfitId];
      topMat.map = pair.fabricTex;
      pantsMat.map = pair.pantsTex;
      scarfMat.map = null;
      const st = OUTFIT_ACCENT_STYLES[outfitId] ?? OUTFIT_ACCENT_STYLES.winter_parka;
      accentMat.color.setHex(st.accent);
      scarfMat.color.setHex(st.scarf);
    }
    topMat.needsUpdate = true;
    pantsMat.needsUpdate = true;
    scarfMat.needsUpdate = true;
  };

  enableShadows(visual, true, false);
  return {
    root,
    visual,
    torso,
    head,
    leftArm,
    rightArm,
    leftElbow,
    rightElbow,
    leftLeg,
    rightLeg,
    leftKnee,
    rightKnee,
    auraMesh,
    shieldMesh,
    magnetRing,
    skateboard: skate.group,
    skateboardWheels: skate.wheels,
    applyOutfit,
    applySkateboardSkin: skate.applySkin,
  };
}

function buildBeetleCharacterRig(textures: ProceduralTexturePack): CharacterRig {
  const root = new THREE.Group();
  const visual = new THREE.Group();
  root.add(visual);

  const charTex = textures.characterTextures.hamdi;
  const geo = getSculptedCharGeo();

  const shellMat = new THREE.MeshPhysicalMaterial({
    map: textures.beetleShellTex,
    color: 0xffffff,
    roughness: 0.22,
    metalness: 0.26,
    clearcoat: 0.85,
    clearcoatRoughness: 0.16,
  });
  const bodyMat = new THREE.MeshPhysicalMaterial({
    map: charTex.fabricTex,
    color: 0xffffff,
    roughness: 0.34,
    metalness: 0.16,
    sheen: 0.35,
  });
  const limbMat = makeMat(0x4a210c, 0.34, 0.16);
  const pawMat = makeMat(0xfde68a, 0.45, 0.08);
  const shoeMat = new THREE.MeshPhysicalMaterial({
    map: charTex.shoeTex,
    color: 0xffffff,
    roughness: 0.36,
    metalness: 0.14,
    clearcoat: 0.45,
  });
  const soleMat = makeMat(0xf8fafc, 0.48, 0.05);
  const furMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.86,
    sheen: 0.72,
  });
  const scarfMat = new THREE.MeshPhysicalMaterial({
    map: textures.scarfStripeTex,
    color: 0xffffff,
    roughness: 0.72,
    metalness: 0.04,
    sheen: 0.65,
  });
  const scleraMat = makeMat(0xffffff, 0.14, 0.05);
  const irisMat = new THREE.MeshPhysicalMaterial({
    color: 0x7c2d12,
    roughness: 0.18,
    clearcoat: 0.85,
  });
  const pupilMat = makeMat(0x0f172a, 0.1, 0.25);

  // Torso pivoted at waist (seamless lower abdomen sculpted into body mesh)
  const torso = new THREE.Group();
  torso.position.set(0, 0.88, 0);
  visual.add(torso);

  const thorax = new THREE.Mesh(geo.beetleBody, bodyMat);
  torso.add(thorax);

  // Sculpted Clearcoat Dorsal Elytra Carapace on back (+Z)
  const shellDome = new THREE.Mesh(geo.beetleShell, shellMat);
  shellDome.position.set(0, 0.29, 0.02);
  shellDome.rotation.x = 0.14;
  torso.add(shellDome);

  // Sculpted Segmented Caramel Belly Plate (-Z)
  const bellyMat = new THREE.MeshPhysicalMaterial({
    color: 0x9a5832,
    roughness: 0.42,
    metalness: 0.1,
    sheen: 0.3,
  });
  for (let i = 0; i < 3; i++) {
    const seg = new THREE.Mesh(SHARED_GEO.sphere, bellyMat);
    seg.scale.set(0.18 - i * 0.014, 0.095, 0.078);
    seg.position.set(0, 0.16 + i * 0.125, -0.155 - (i === 1 ? 0.01 : 0));
    torso.add(seg);
  }

  // Dynamic Wrapped Striped Scarf
  const scarfRing = new THREE.Mesh(SHARED_GEO.torus, scarfMat);
  scarfRing.rotation.x = Math.PI / 2 + 0.08;
  scarfRing.scale.set(0.168, 0.16, 0.2);
  scarfRing.position.set(0, 0.59, 0.01);
  torso.add(scarfRing);

  const scarfTail = new THREE.Mesh(geo.scarfTail, scarfMat);
  scarfTail.position.set(0.055, 0.02, -0.045);
  torso.add(scarfTail);

  // Sculpted Expressive Beetle Head
  const head = new THREE.Group();
  head.position.set(0, 0.67, -0.02);
  torso.add(head);

  const cranium = new THREE.Mesh(geo.headMale, shellMat);
  cranium.scale.set(1.24, 1.04, 1.18);
  cranium.position.set(0, 0.188, 0);
  head.add(cranium);

  const cheekBlushMat = makeMat(0xf87171, 0.68, 0.02, {
    transparent: true,
    opacity: 0.36,
  });
  for (const side of [-1, 1] as const) {
    const eyeball = new THREE.Mesh(SHARED_GEO.sphere, scleraMat);
    eyeball.scale.set(0.064, 0.072, 0.045);
    eyeball.position.set(side * 0.084, 0.224, -0.188);
    eyeball.rotation.y = side * -0.18;
    head.add(eyeball);

    const iris = new THREE.Mesh(SHARED_GEO.sphere, irisMat);
    iris.scale.set(0.044, 0.05, 0.028);
    iris.position.set(side * 0.082, 0.222, -0.215);
    head.add(iris);

    const pupil = new THREE.Mesh(SHARED_GEO.sphere, pupilMat);
    pupil.scale.set(0.028, 0.034, 0.018);
    pupil.position.set(side * 0.081, 0.222, -0.23);
    head.add(pupil);

    const glint = new THREE.Mesh(SHARED_GEO.sphere, scleraMat);
    glint.scale.setScalar(0.013);
    glint.position.set(side * 0.074, 0.242, -0.244);
    head.add(glint);

    const cheek = new THREE.Mesh(SHARED_GEO.sphere, cheekBlushMat);
    cheek.scale.set(0.036, 0.02, 0.012);
    cheek.position.set(side * 0.118, 0.155, -0.182);
    cheek.rotation.y = side * -0.45;
    head.add(cheek);
  }

  const smile = new THREE.Mesh(geo.smileArc, pawMat);
  smile.position.set(0, 0.022, -0.04);
  smile.scale.set(1.25, 1, 1);
  head.add(smile);

  // Sculpted Curved Mini Santa Hat
  const hatGroup = new THREE.Group();
  hatGroup.position.set(0, 0.345, 0.03);
  hatGroup.rotation.z = -0.14;
  hatGroup.rotation.x = 0.1;
  const brim = new THREE.Mesh(SHARED_GEO.torus, furMat);
  brim.rotation.x = Math.PI / 2;
  brim.scale.set(0.135, 0.135, 0.14);
  hatGroup.add(brim);
  const cone = new THREE.Mesh(
    geo.santaCone,
    new THREE.MeshPhysicalMaterial({
      color: 0xdc2626,
      roughness: 0.58,
      sheen: 0.5,
    }),
  );
  cone.scale.setScalar(0.72);
  hatGroup.add(cone);
  const pom = new THREE.Mesh(SHARED_GEO.sphere, furMat);
  pom.scale.setScalar(0.042);
  pom.position.set(0.102, 0.188, 0.062);
  hatGroup.add(pom);
  head.add(hatGroup);

  // Curved Organic Multi-Segment Beetle Antennae with Glowing Amber Bulbs
  const bulbMat = makeMat(0xfbbf24, 0.24, 0.22, {
    emissive: 0xd97706,
    emissiveIntensity: 0.4,
  });
  const buildAntenna = (side: -1 | 1): THREE.Group => {
    const antPivot = new THREE.Group();
    antPivot.position.set(side * 0.105, 0.365, -0.05);
    const stalk = new THREE.Mesh(
      side === -1 ? geo.beetleAntennaL : geo.beetleAntennaR,
      limbMat,
    );
    antPivot.add(stalk);

    const tipBulb = new THREE.Mesh(SHARED_GEO.sphere, bulbMat);
    tipBulb.scale.setScalar(0.032);
    tipBulb.position.set(side * 0.112, 0.382, -0.086);
    antPivot.add(tipBulb);

    head.add(antPivot);
    return antPivot;
  };
  const leftAntenna = buildAntenna(-1);
  const rightAntenna = buildAntenna(1);

  // Seamless Sculpted Beetle Arms & Mitten Paws
  const buildArm = (side: -1 | 1): [THREE.Group, THREE.Group] => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.235, 0.495, -0.015);
    torso.add(shoulder);

    const upper = new THREE.Mesh(geo.beetleUpperArm, limbMat);
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.252, 0);
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(geo.beetleForearm, limbMat);
    elbow.add(forearm);

    const hand = new THREE.Mesh(
      side === -1 ? geo.handLeft : geo.handRight,
      pawMat,
    );
    hand.position.set(0, -0.224, -0.004);
    elbow.add(hand);

    return [shoulder, elbow];
  };
  const [leftArm, leftElbow] = buildArm(-1);
  const [rightArm, rightElbow] = buildArm(1);

  // Seamless Sculpted Beetle Legs & Cozy Holiday Boots
  const buildLeg = (side: -1 | 1): [THREE.Group, THREE.Group] => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.132, 0.84, 0);
    visual.add(hip);

    const thigh = new THREE.Mesh(geo.beetleThigh, limbMat);
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.386, 0);
    hip.add(knee);

    const shin = new THREE.Mesh(geo.beetleShin, limbMat);
    knee.add(shin);

    const shoeUpper = new THREE.Mesh(geo.sneakerUpper, shoeMat);
    shoeUpper.scale.set(1.06, 1, 1.02);
    knee.add(shoeUpper);

    const sole = new THREE.Mesh(geo.sneakerSole, soleMat);
    sole.scale.set(1.06, 1, 1.02);
    knee.add(sole);

    return [hip, knee];
  };
  const [leftLeg, leftKnee] = buildLeg(-1);
  const [rightLeg, rightKnee] = buildLeg(1);

  const auraMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0.34,
    wireframe: true,
    depthWrite: false,
  });
  const auraMesh = new THREE.Mesh(SHARED_GEO.sphere, auraMat);
  auraMesh.scale.set(0.95, 1.15, 0.95);
  auraMesh.position.set(0, 1.0, 0);
  auraMesh.visible = false;
  root.add(auraMesh);

  const magnetMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });
  const magnetRing = new THREE.Mesh(SHARED_GEO.torus, magnetMat);
  magnetRing.rotation.x = Math.PI / 2;
  magnetRing.scale.set(0.95, 0.95, 0.95);
  magnetRing.position.set(0, 0.15, 0);
  magnetRing.visible = false;
  root.add(magnetRing);

  const shieldMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.28,
    wireframe: true,
    depthWrite: false,
  });
  const shieldMesh = new THREE.Mesh(SHARED_GEO.sphere, shieldMat);
  shieldMesh.scale.set(1.02, 1.22, 1.02);
  shieldMesh.position.set(0, 1.0, 0);
  shieldMesh.visible = false;
  root.add(shieldMesh);

  const skate = buildSkateboardModel(textures);
  skate.group.visible = false;
  root.add(skate.group);

  const applyOutfit = (outfitId: OutfitId) => {
    if (outfitId === 'holiday_knit') {
      bodyMat.map = charTex.fabricTex;
      shellMat.map = textures.beetleShellTex;
      bellyMat.color.setHex(0x9a5832);
      scarfMat.map = textures.scarfStripeTex;
      scarfMat.color.setHex(0xffffff);
    } else {
      const pair = textures.outfitTextures[outfitId];
      bodyMat.map = pair.fabricTex;
      shellMat.map = pair.fabricTex;
      scarfMat.map = null;
      const st = OUTFIT_ACCENT_STYLES[outfitId] ?? OUTFIT_ACCENT_STYLES.winter_parka;
      bellyMat.color.setHex(st.accent);
      scarfMat.color.setHex(st.scarf);
    }
    bodyMat.needsUpdate = true;
    shellMat.needsUpdate = true;
    scarfMat.needsUpdate = true;
  };

  enableShadows(visual, true, false);
  return {
    root,
    visual,
    torso,
    head,
    leftArm,
    rightArm,
    leftElbow,
    rightElbow,
    leftLeg,
    rightLeg,
    leftKnee,
    rightKnee,
    leftAntenna,
    rightAntenna,
    auraMesh,
    shieldMesh,
    magnetRing,
    skateboard: skate.group,
    skateboardWheels: skate.wheels,
    applyOutfit,
    applySkateboardSkin: skate.applySkin,
  };
}

export function buildObstacleModel(
  kind: ObstacleKind,
  textures: ProceduralTexturePack,
  region: RegionId,
): THREE.Group {
  const group = new THREE.Group();

  if (kind === 'wooden_barrier') {
    // Striped Red-White Bazaar Awning & Timber Barrier with Rounded Posts
    const awningMat = getTexMat(
      textures,
      'barrier_awning',
      () =>
        new THREE.MeshStandardMaterial({
          map: textures.stripedAwningTex,
          bumpMap: textures.fabricBump,
          bumpScale: 0.02,
          color: 0xffffff,
          roughness: 0.72,
          metalness: 0.04,
        }),
    );
    const plainWoodMat = getTexMat(
      textures,
      'barrier_wood',
      () =>
        new THREE.MeshStandardMaterial({
          map: textures.oliveBarkTex,
          bumpMap: textures.woodBarrierBump,
          bumpScale: 0.03,
          color: 0xffffff,
          roughness: 0.82,
          metalness: 0.04,
        }),
    );
    const ironMat = getTexMat(
      textures,
      'barrier_iron',
      () =>
        new THREE.MeshStandardMaterial({
          map: textures.steelTex,
          color: 0x94a3b8,
          roughness: 0.3,
          metalness: 0.85,
        }),
    );

    for (const sx of [-0.76, 0.76]) {
      const leg1 = new THREE.Mesh(SHARED_GEO.cylinder, plainWoodMat);
      leg1.scale.set(0.065, 1.06, 0.065);
      leg1.position.set(sx, 0.5, 0.17);
      leg1.rotation.x = -0.26;
      group.add(leg1);

      const leg2 = new THREE.Mesh(SHARED_GEO.cylinder, plainWoodMat);
      leg2.scale.set(0.065, 1.06, 0.065);
      leg2.position.set(sx, 0.5, -0.17);
      leg2.rotation.x = 0.26;
      group.add(leg2);

      const cap = new THREE.Mesh(SHARED_GEO.sphere, ironMat);
      cap.scale.set(0.085, 0.085, 0.085);
      cap.position.set(sx, 1.02, 0);
      group.add(cap);
    }

    // Rounded top cross-cylinder & sloped red-white striped bazaar awning
    const topBar = new THREE.Mesh(SHARED_GEO.cylinder, plainWoodMat);
    topBar.rotation.z = Math.PI / 2;
    topBar.scale.set(0.07, 1.88, 0.07);
    topBar.position.set(0, 0.98, 0);
    group.add(topBar);

    const signFaceMat = getTexMat(
      textures,
      'bazaar_sign_face',
      () =>
        new THREE.MeshStandardMaterial({
          map: textures.bazaarSignTex,
          color: 0xffffff,
          roughness: 0.42,
          metalness: 0.14,
        }),
    );
    const canopy = new THREE.Mesh(SHARED_GEO.roundedBox, awningMat);
    canopy.scale.set(1.88, 0.48, 0.34);
    canopy.position.set(0, 0.78, 0.02);
    canopy.rotation.x = 0.28;
    group.add(canopy);

    // Prominent "UZUN ÇARŞI" plaque mounted cleanly on top/front of the red-white striped barrier
    const signFrame = new THREE.Mesh(SHARED_GEO.roundedBox, plainWoodMat);
    signFrame.scale.set(1.56, 0.34, 0.12);
    signFrame.position.set(0, 0.94, 0.14);
    group.add(signFrame);

    const signFront = new THREE.Mesh(SHARED_GEO.plane, signFaceMat);
    signFront.scale.set(1.48, 0.28, 1);
    signFront.position.set(0, 0.94, 0.21);
    group.add(signFront);

    const signBack = new THREE.Mesh(SHARED_GEO.plane, signFaceMat);
    signBack.scale.set(1.48, 0.28, 1);
    signBack.rotation.y = Math.PI;
    signBack.position.set(0, 0.94, 0.07);
    group.add(signBack);

    const lowerBeam = new THREE.Mesh(SHARED_GEO.cylinder, plainWoodMat);
    lowerBeam.rotation.z = Math.PI / 2;
    lowerBeam.scale.set(0.055, 1.68, 0.055);
    lowerBeam.position.set(0, 0.38, 0);
    group.add(lowerBeam);
  } else if (kind === 'kunefe_stall') {
    // Rounded Cut-Brick & Copper Hatay Künefe Fırını (Oven Cart)
    const brickMat = getTexMat(
      textures,
      'oven_brick',
      () =>
        new THREE.MeshStandardMaterial({
          map: textures.brickOvenTex,
          bumpMap: textures.stoneWallBump,
          bumpScale: 0.04,
          color: 0xffffff,
          roughness: 0.82,
          metalness: 0.04,
        }),
    );
    const copperMat = getTexMat(
      textures,
      'copper_shiny',
      () =>
        new THREE.MeshStandardMaterial({
          map: textures.copperTex,
          color: 0xffffff,
          roughness: 0.24,
          metalness: 0.86,
        }),
    );
    const steelMat = getTexMat(
      textures,
      'steel_shiny',
      () =>
        new THREE.MeshStandardMaterial({
          map: textures.steelTex,
          color: 0xffffff,
          roughness: 0.22,
          metalness: 0.9,
        }),
    );
    const emberMat = getTexMat(
      textures,
      'oven_ember',
      () =>
        new THREE.MeshStandardMaterial({
          map: textures.ovenFireTex,
          color: 0xffffff,
          emissive: 0xff4500,
          emissiveMap: textures.ovenFireTex,
          emissiveIntensity: 1.3,
          roughness: 0.35,
          metalness: 0.08,
        }),
    );
    const archBrickMat = makeMat(0x451a03, 0.86, 0.06);
    const kunefeMat = getTexMat(
      textures,
      'kunefe_pastry_matte',
      () =>
        new THREE.MeshStandardMaterial({
          map: textures.kunefeTex,
          color: 0xffffff,
          roughness: 0.58,
          metalness: 0.06,
        }),
    );
    const pistachioMat = makeMat(0x65a30d, 0.78, 0.02);
    const wheelMat = makeMat(0x1f2937, 0.85, 0.1);

    const body = new THREE.Mesh(SHARED_GEO.roundedBox, brickMat);
    body.scale.set(1.76, 0.72, 1.06);
    body.position.set(0, 0.52, 0);
    group.add(body);

    const trim = new THREE.Mesh(SHARED_GEO.roundedBox, steelMat);
    trim.scale.set(1.82, 0.09, 1.1);
    trim.position.set(0, 0.22, 0);
    group.add(trim);

    const counterTop = new THREE.Mesh(SHARED_GEO.roundedBox, copperMat);
    counterTop.scale.set(1.9, 0.1, 1.18);
    counterTop.position.set(0, 0.91, 0);
    group.add(counterTop);

    // Prominent glowing orange/crimson fire mouth directly on front (+Z, facing player) & rear (-Z)
    for (const fz of [0.54, -0.54]) {
      const archFrame = new THREE.Mesh(SHARED_GEO.roundedBox, archBrickMat);
      archFrame.scale.set(0.96, 0.52, 0.08);
      archFrame.position.set(0, 0.54, fz);
      group.add(archFrame);

      const firePlane = new THREE.Mesh(SHARED_GEO.plane, emberMat);
      firePlane.scale.set(0.8, 0.4, 1);
      firePlane.position.set(0, 0.54, fz + (fz > 0 ? 0.048 : -0.048));
      if (fz < 0) firePlane.rotation.y = Math.PI;
      group.add(firePlane);

      const hearthLip = new THREE.Mesh(SHARED_GEO.roundedBox, steelMat);
      hearthLip.scale.set(1.02, 0.07, 0.14);
      hearthLip.position.set(0, 0.3, fz + (fz > 0 ? 0.03 : -0.03));
      group.add(hearthLip);
    }

    const tray = new THREE.Mesh(SHARED_GEO.cylinder, copperMat);
    tray.scale.set(0.48, 0.06, 0.48);
    tray.position.set(0, 0.98, 0);
    group.add(tray);

    const pastry = new THREE.Mesh(SHARED_GEO.cylinder, kunefeMat);
    pastry.scale.set(0.42, 0.07, 0.42);
    pastry.position.set(0, 1.03, 0);
    group.add(pastry);

    const pistachio = new THREE.Mesh(SHARED_GEO.sphere, pistachioMat);
    pistachio.scale.set(0.2, 0.045, 0.18);
    pistachio.position.set(0, 1.07, 0);
    group.add(pistachio);

    for (const wx of [-0.72, 0.72]) {
      for (const wz of [-0.42, 0.42]) {
        const wheel = new THREE.Mesh(SHARED_GEO.cylinder, wheelMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.scale.set(0.19, 0.09, 0.19);
        wheel.position.set(wx, 0.19, wz);
        group.add(wheel);

        const hub = new THREE.Mesh(SHARED_GEO.sphere, copperMat);
        hub.scale.set(0.06, 0.07, 0.07);
        hub.position.set(wx < 0 ? wx - 0.04 : wx + 0.04, 0.19, wz);
        group.add(hub);
      }
    }
  } else if (kind === 'hanging_sign') {
    const stoneMat = getTexMat(
      textures,
      'habibi_stone',
      () =>
        new THREE.MeshStandardMaterial({
          map: textures.habibiStoneTex,
          bumpMap: textures.stoneWallBump,
          bumpScale: 0.04,
          color: 0xffffff,
          roughness: 0.85,
          metalness: 0.04,
        }),
    );
    const woodMat = getTexMat(
      textures,
      'barrier_wood',
      () =>
        new THREE.MeshStandardMaterial({
          map: textures.oliveBarkTex,
          bumpMap: textures.woodBarrierBump,
          bumpScale: 0.03,
          color: 0xffffff,
          roughness: 0.74,
          metalness: 0.08,
        }),
    );
    const awningMat = getTexMat(
      textures,
      'barrier_awning',
      () =>
        new THREE.MeshStandardMaterial({
          map: textures.stripedAwningTex,
          color: 0xffffff,
          roughness: 0.68,
          metalness: 0.04,
        }),
    );
    const signFaceMat = getTexMat(
      textures,
      'bazaar_sign_face',
      () =>
        new THREE.MeshStandardMaterial({
          map: textures.bazaarSignTex,
          color: 0xffffff,
          roughness: 0.42,
          metalness: 0.16,
        }),
    );
    const brassMat = getTexMat(
      textures,
      'copper_shiny',
      () =>
        new THREE.MeshStandardMaterial({
          map: textures.copperTex,
          color: 0xffffff,
          roughness: 0.26,
          metalness: 0.84,
        }),
    );

    for (const sx of [-1.08, 1.08]) {
      const base = new THREE.Mesh(SHARED_GEO.octaCylinder, stoneMat);
      base.scale.set(0.2, 0.38, 0.2);
      base.position.set(sx, 0.19, 0);
      group.add(base);

      const post = new THREE.Mesh(SHARED_GEO.cylinder, woodMat);
      post.scale.set(0.09, 2.35, 0.09);
      post.position.set(sx, 1.35, 0);
      group.add(post);

      const collar = new THREE.Mesh(SHARED_GEO.torus, brassMat);
      collar.rotation.x = Math.PI / 2;
      collar.scale.set(0.11, 0.11, 0.14);
      collar.position.set(sx, 2.24, 0);
      group.add(collar);

      const lantern = new THREE.Mesh(SHARED_GEO.sphere, brassMat);
      lantern.scale.set(0.13, 0.16, 0.13);
      lantern.position.set(sx, 2.58, 0);
      group.add(lantern);
    }

    const signBoard = new THREE.Mesh(SHARED_GEO.roundedBox, signFaceMat);
    signBoard.scale.set(2.06, 0.82, 0.18);
    signBoard.position.set(0, 1.72, 0);
    group.add(signBoard);

    const topBeam = new THREE.Mesh(SHARED_GEO.cylinder, woodMat);
    topBeam.rotation.z = Math.PI / 2;
    topBeam.scale.set(0.12, 2.48, 0.12);
    topBeam.position.set(0, 2.24, 0);
    group.add(topBeam);

    // Curved red-white bazaar canopy roof over hanging sign
    const roof = new THREE.Mesh(SHARED_GEO.roundedBox, awningMat);
    roof.scale.set(2.44, 0.14, 0.44);
    roof.position.set(0, 2.35, 0);
    group.add(roof);

    const beamSnow = new THREE.Mesh(
      SHARED_GEO.roundedBox,
      makeMat(0xf8fafc, 0.55, 0.04),
    );
    beamSnow.scale.set(2.46, 0.07, 0.42);
    beamSnow.position.set(0, 2.44, 0);
    group.add(beamSnow);

    const bottomTrim = new THREE.Mesh(SHARED_GEO.cylinder, brassMat);
    bottomTrim.rotation.z = Math.PI / 2;
    bottomTrim.scale.set(0.055, 2.12, 0.055);
    bottomTrim.position.set(0, 1.28, 0);
    group.add(bottomTrim);
  } else if (kind === 'green_block') {
    // Low/Medium Stacked Green Market Crate / Block Obstacle ("Yeşil İstif Bloğu")
    const greenMat = getTexMat(
      textures,
      'green_block',
      () =>
        new THREE.MeshStandardMaterial({
          map: textures.greenBlockTex,
          bumpMap: textures.greenBlockBump,
          bumpScale: 0.04,
          color: 0xffffff,
          roughness: 0.62,
          metalness: 0.06,
        }),
    );
    const darkGreenMat = makeMat(0x14532d, 0.55, 0.15);
    const palletMat = getTexMat(
      textures,
      'green_pallet',
      () =>
        new THREE.MeshStandardMaterial({
          map: textures.oliveBarkTex,
          color: 0xd6b892,
          roughness: 0.85,
          metalness: 0.03,
        }),
    );
    const snowMat = makeMat(0xf8fafc, 0.52, 0.04);

    // Grounded timber pallet base
    const pallet = new THREE.Mesh(SHARED_GEO.roundedBox, palletMat);
    pallet.scale.set(1.82, 0.12, 1.08);
    pallet.position.set(0, 0.06, 0);
    group.add(pallet);

    // Lower stacked green crate block
    const lowerBlock = new THREE.Mesh(SHARED_GEO.roundedBox, greenMat);
    lowerBlock.scale.set(1.74, 0.46, 1.0);
    lowerBlock.position.set(0, 0.35, 0);
    group.add(lowerBlock);

    // Upper stacked green crate block (stepped silhouette for clear 3D depth)
    const upperBlock = new THREE.Mesh(SHARED_GEO.roundedBox, greenMat);
    upperBlock.scale.set(1.52, 0.42, 0.9);
    upperBlock.position.set(0, 0.78, 0);
    group.add(upperBlock);

    // Dark green corner reinforcement bands
    for (const cx of [-0.74, 0.74]) {
      const strap = new THREE.Mesh(SHARED_GEO.roundedBox, darkGreenMat);
      strap.scale.set(0.1, 0.86, 0.96);
      strap.position.set(cx, 0.56, 0);
      group.add(strap);
    }

    // Light winter frost rim on top
    const topSnow = new THREE.Mesh(SHARED_GEO.roundedBox, snowMat);
    topSnow.scale.set(1.48, 0.06, 0.86);
    topSnow.position.set(0, 1.01, 0);
    group.add(topSnow);
  } else {
    // Sculpted Curved Hatay Dolmuş / Minibus (Balanced PBR roughness/metalness, zero white glare)
    const bodyTex =
      region === 'antakya'
        ? textures.dolmusBodyAntakyaTex
        : textures.dolmusBodyIskenderunTex;
    bodyTex.needsUpdate = true;

    const bodyMat = new THREE.MeshStandardMaterial({
      map: bodyTex,
      color: 0xffffff,
      roughness: 0.64,
      metalness: 0.16,
    });
    bodyMat.needsUpdate = true;

    const roofAccentMat = makeMat(
      region === 'antakya' ? 0xc2410c : 0x0369a1,
      0.66,
      0.16,
    );
    const glassMat = makeMat(0x1e293b, 0.44, 0.2);
    const tireMat = makeMat(0x18181b, 0.86, 0.05);
    const hubMat = new THREE.MeshStandardMaterial({
      map: textures.steelTex,
      color: 0xcbd5e1,
      roughness: 0.56,
      metalness: 0.24,
    });
    hubMat.needsUpdate = true;

    const bumperMat = makeMat(0x27303f, 0.68, 0.18);
    const grilleMat = new THREE.MeshStandardMaterial({
      map: textures.dolmusGrilleTex,
      color: 0xffffff,
      roughness: 0.68,
      metalness: 0.2,
    });
    grilleMat.needsUpdate = true;

    const plateMat = new THREE.MeshStandardMaterial({
      map: textures.dolmusPlateTex,
      color: 0xffffff,
      roughness: 0.68,
      metalness: 0.1,
    });
    plateMat.needsUpdate = true;

    const headlightMat = makeMat(0xfde68a, 0.36, 0.1, {
      emissive: 0xf59e0b,
      emissiveIntensity: 0.28,
    });
    const taillightMat = makeMat(0xdc2626, 0.45, 0.12, {
      emissive: 0x991b1b,
      emissiveIntensity: 0.25,
    });
    const signMat = new THREE.MeshStandardMaterial({
      map: getRegionSignTexture(textures, region),
      color: 0xffffff,
      roughness: 0.58,
      metalness: 0.12,
    });
    signMat.needsUpdate = true;

    const hull = new THREE.Mesh(SHARED_GEO.dolmusHull, bodyMat);
    hull.position.set(0, 1.22, 0);
    group.add(hull);

    // Painted lower rocker skirt accent along the bottom chassis
    const lowerSkirtMat = makeMat(
      region === 'antakya' ? 0x9a3412 : 0x0c4a6e,
      0.66,
      0.16,
    );
    const lowerSkirt = new THREE.Mesh(SHARED_GEO.roundedBox, lowerSkirtMat);
    lowerSkirt.scale.set(2.02, 0.26, 4.38);
    lowerSkirt.position.set(0, 0.44, 0);
    group.add(lowerSkirt);

    // Distinct roof accent panel & trim so top silhouette reads clearly in chase view
    const roofCap = new THREE.Mesh(SHARED_GEO.roundedBox, roofAccentMat);
    roofCap.scale.set(1.36, 0.1, 3.1);
    roofCap.position.set(0, 2.24, -0.25);
    group.add(roofCap);

    // Dark tinted wrap-around side windows + sloped front windshield
    const sideWindows = new THREE.Mesh(SHARED_GEO.roundedBox, glassMat);
    sideWindows.scale.set(2.02, 0.48, 3.42);
    sideWindows.position.set(0, 1.58, -0.14);
    group.add(sideWindows);

    const frontWindshield = new THREE.Mesh(SHARED_GEO.roundedBox, glassMat);
    frontWindshield.scale.set(1.68, 0.56, 0.2);
    frontWindshield.position.set(0, 1.62, 1.98);
    frontWindshield.rotation.x = -0.34;
    group.add(frontWindshield);

    // Front radiator grille, Turkish license plate & rear plate
    const frontGrille = new THREE.Mesh(SHARED_GEO.roundedBox, grilleMat);
    frontGrille.scale.set(0.96, 0.4, 0.14);
    frontGrille.position.set(0, 0.74, 2.24);
    group.add(frontGrille);

    const frontPlate = new THREE.Mesh(SHARED_GEO.roundedBox, plateMat);
    frontPlate.scale.set(0.68, 0.17, 0.08);
    frontPlate.position.set(0, 0.47, 2.27);
    group.add(frontPlate);

    const rearPlate = new THREE.Mesh(SHARED_GEO.roundedBox, plateMat);
    rearPlate.scale.set(0.68, 0.17, 0.08);
    rearPlate.position.set(0, 0.5, -2.26);
    group.add(rearPlate);

    // Roof route destination boards (front & rear)
    const frontSign = new THREE.Mesh(SHARED_GEO.roundedBox, signMat);
    frontSign.scale.set(1.34, 0.28, 0.12);
    frontSign.position.set(0, 2.28, 1.56);
    group.add(frontSign);

    const rearSign = new THREE.Mesh(SHARED_GEO.roundedBox, signMat);
    rearSign.scale.set(1.34, 0.28, 0.12);
    rearSign.position.set(0, 2.28, -1.88);
    group.add(rearSign);

    // Dark matte front & rear bumpers (capsule unscaled length is 2.0, so 0.94 => 1.88m width flush with hull)
    const frontBumper = new THREE.Mesh(SHARED_GEO.capsule, bumperMat);
    frontBumper.rotation.z = Math.PI / 2;
    frontBumper.scale.set(0.11, 0.94, 0.13);
    frontBumper.position.set(0, 0.34, 2.3);
    group.add(frontBumper);

    const rearBumper = new THREE.Mesh(SHARED_GEO.capsule, bumperMat);
    rearBumper.rotation.z = Math.PI / 2;
    rearBumper.scale.set(0.11, 0.94, 0.13);
    rearBumper.position.set(0, 0.34, -2.27);
    group.add(rearBumper);

    // Warm headlights (front) & red taillights (rear)
    for (const hx of [-0.68, 0.68]) {
      const light = new THREE.Mesh(SHARED_GEO.sphere, headlightMat);
      light.scale.set(0.15, 0.11, 0.1);
      light.position.set(hx, 0.74, 2.24);
      group.add(light);

      const tail = new THREE.Mesh(SHARED_GEO.roundedBox, taillightMat);
      tail.scale.set(0.24, 0.14, 0.1);
      tail.position.set(hx, 0.76, -2.24);
      group.add(tail);
    }

    for (const wx of [-0.96, 0.96]) {
      for (const wz of [-1.35, 1.35]) {
        const tire = new THREE.Mesh(SHARED_GEO.cylinder, tireMat);
        tire.rotation.z = Math.PI / 2;
        tire.scale.set(0.37, 0.22, 0.37);
        tire.position.set(wx, 0.37, wz);
        group.add(tire);

        const hub = new THREE.Mesh(SHARED_GEO.cylinder, hubMat);
        hub.rotation.z = Math.PI / 2;
        hub.scale.set(0.2, 0.24, 0.2);
        hub.position.set(wx, 0.37, wz);
        group.add(hub);
      }
    }
  }

  enableShadows(group, true, true);
  return group;
}

export function buildCollectibleModel(
  kind: CollectibleKind,
  textures: ProceduralTexturePack,
): THREE.Group {
  const group = new THREE.Group();

  if (kind === 'gold_coin') {
    const faceMat = getTexMat(
      textures,
      'coin_face',
      () =>
        new THREE.MeshStandardMaterial({
          map: textures.coinTex,
          bumpMap: textures.coinBump,
          bumpScale: 0.035,
          color: 0xffffff,
          roughness: 0.2,
          metalness: 0.88,
          emissive: 0xb45309,
          emissiveIntensity: 0.22,
        }),
    );
    const rimMat = makeMat(0xfef08a, 0.15, 0.94);

    const rim = new THREE.Mesh(SHARED_GEO.cylinder, rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.scale.set(0.34, 0.068, 0.34);
    group.add(rim);

    const frontFace = new THREE.Mesh(SHARED_GEO.circle, faceMat);
    frontFace.scale.setScalar(0.33);
    frontFace.position.z = 0.036;
    group.add(frontFace);

    const backFace = new THREE.Mesh(SHARED_GEO.circle, faceMat);
    backFace.scale.setScalar(0.33);
    backFace.rotation.y = Math.PI;
    backFace.position.z = -0.036;
    group.add(backFace);

    const ring = new THREE.Mesh(SHARED_GEO.torus, rimMat);
    ring.scale.set(0.32, 0.32, 0.24);
    group.add(ring);
  } else if (kind === 'kebab_meat') {
    // Organic Rounded Grilled Meat / Şiş Kebap Skewer Collectible
    const steelMat = getTexMat(
      textures,
      'steel_shiny',
      () =>
        new THREE.MeshStandardMaterial({
          map: textures.steelTex,
          color: 0xffffff,
          roughness: 0.18,
          metalness: 0.92,
        }),
    );
    const meatMat = getTexMat(
      textures,
      'kebab_meat',
      () =>
        new THREE.MeshStandardMaterial({
          map: textures.meatTex,
          bumpMap: textures.meatBump,
          bumpScale: 0.04,
          color: 0xffffff,
          roughness: 0.52,
          metalness: 0.06,
          emissive: 0x7c2d12,
          emissiveIntensity: 0.24,
        }),
    );
    const pepperMat = makeMat(0xdc2626, 0.35, 0.05);
    const onionMat = makeMat(0xfef3c7, 0.45, 0.04);
    const ringMat = getBasicMat(0xf97316, true, 0.72);

    const skewerPivot = new THREE.Group();
    skewerPivot.rotation.z = -0.45;

    const rod = new THREE.Mesh(SHARED_GEO.cylinder, steelMat);
    rod.scale.set(0.025, 0.94, 0.025);
    skewerPivot.add(rod);

    for (const [cy, sx, sy, sz, rot] of [
      [-0.22, 0.135, 0.105, 0.125, 0.2],
      [0.02, 0.15, 0.115, 0.135, -0.3],
      [0.25, 0.13, 0.105, 0.12, 0.4],
    ] as const) {
      const chunk = new THREE.Mesh(SHARED_GEO.sphere, meatMat);
      chunk.scale.set(sx, sy, sz);
      chunk.position.y = cy;
      chunk.rotation.y = rot;
      skewerPivot.add(chunk);
    }

    const pepper = new THREE.Mesh(SHARED_GEO.sphere, pepperMat);
    pepper.scale.set(0.11, 0.06, 0.11);
    pepper.position.y = -0.1;
    skewerPivot.add(pepper);

    const onion = new THREE.Mesh(SHARED_GEO.cylinder, onionMat);
    onion.scale.set(0.12, 0.055, 0.12);
    onion.position.y = 0.14;
    skewerPivot.add(onion);

    group.add(skewerPivot);

    const halo = new THREE.Mesh(SHARED_GEO.torus, ringMat);
    halo.rotation.x = Math.PI / 2;
    halo.scale.set(0.36, 0.36, 0.36);
    halo.position.y = -0.32;
    group.add(halo);
  } else {
    // Golden Künefe / Dessert Tray Collectible
    const copperMat = getTexMat(
      textures,
      'copper_shiny',
      () =>
        new THREE.MeshStandardMaterial({
          map: textures.copperTex,
          color: 0xffffff,
          roughness: 0.22,
          metalness: 0.88,
        }),
    );
    const pastryMat = getTexMat(
      textures,
      'kunefe_pastry',
      () =>
        new THREE.MeshStandardMaterial({
          map: textures.kunefeTex,
          color: 0xffffff,
          roughness: 0.52,
          metalness: 0.08,
          emissive: 0xd97706,
          emissiveIntensity: 0.24,
        }),
    );
    const pistachioMat = makeMat(0x65a30d, 0.72, 0.04);
    const ringMat = getBasicMat(0x34d399, true, 0.75);

    const trayPivot = new THREE.Group();
    trayPivot.rotation.x = 0.48;

    const tray = new THREE.Mesh(SHARED_GEO.cylinder, copperMat);
    tray.scale.set(0.36, 0.065, 0.36);
    trayPivot.add(tray);

    const pastry = new THREE.Mesh(SHARED_GEO.cylinder, pastryMat);
    pastry.scale.set(0.3, 0.08, 0.3);
    pastry.position.y = 0.045;
    trayPivot.add(pastry);

    const pistachio = new THREE.Mesh(SHARED_GEO.sphere, pistachioMat);
    pistachio.scale.set(0.11, 0.045, 0.11);
    pistachio.position.y = 0.09;
    trayPivot.add(pistachio);

    group.add(trayPivot);

    const halo = new THREE.Mesh(SHARED_GEO.torus, ringMat);
    halo.rotation.x = Math.PI / 2;
    halo.scale.set(0.38, 0.38, 0.38);
    halo.position.y = -0.26;
    group.add(halo);
  }

  return group;
}

export function buildCoinModel(textures: ProceduralTexturePack): THREE.Group {
  return buildCollectibleModel('gold_coin', textures);
}

export function buildPowerUpModel(
  kind: PowerUpKind,
  textures: ProceduralTexturePack,
): THREE.Group {
  const group = new THREE.Group();

  // Translucent hovering energy capsule + glow rings
  const capsuleColor =
    kind === 'doner'
      ? 0xf97316
      : kind === 'kunefe_magnet'
        ? 0xfacc15
        : 0xf43f5e;
  const capsuleMat = makeMat(capsuleColor, 0.1, 0.2, {
    emissive: capsuleColor,
    emissiveIntensity: 0.35,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
  });
  const capsuleShell = new THREE.Mesh(SHARED_GEO.capsule, capsuleMat);
  capsuleShell.scale.set(1.18, 0.72, 1.18);
  capsuleShell.position.set(0, 0.62, 0);
  capsuleShell.renderOrder = 5;
  group.add(capsuleShell);

  const capMat = makeMat(capsuleColor, 0.2, 0.85, {
    emissive: capsuleColor,
    emissiveIntensity: 0.4,
  });
  for (const cy of [0.06, 1.18]) {
    const cap = new THREE.Mesh(SHARED_GEO.cylinder, capMat);
    cap.scale.set(0.32, 0.06, 0.32);
    cap.position.set(0, cy, 0);
    group.add(cap);
  }

  if (kind === 'doner') {
    const steelMat = getTexMat(
      textures,
      'steel_shiny',
      () =>
        new THREE.MeshStandardMaterial({
          map: textures.steelTex,
          color: 0xffffff,
          roughness: 0.2,
          metalness: 0.92,
        }),
    );
    const meatMat = getTexMat(
      textures,
      'kebab_meat',
      () =>
        new THREE.MeshStandardMaterial({
          map: textures.meatTex,
          bumpMap: textures.meatBump,
          bumpScale: 0.04,
          color: 0xffffff,
          roughness: 0.55,
          metalness: 0.08,
          emissive: 0x7c2d12,
          emissiveIntensity: 0.28,
        }),
    );
    const searMat = makeMat(0xd97706, 0.45, 0.12);
    const tomatoMat = makeMat(0xef4444, 0.35, 0.05);
    const auraRingMat = getBasicMat(0xf97316, true, 0.82);

    const rod = new THREE.Mesh(SHARED_GEO.cylinder, steelMat);
    rod.scale.set(0.035, 0.94, 0.035);
    rod.position.set(0, 0.62, 0);
    group.add(rod);

    const dripPlate = new THREE.Mesh(SHARED_GEO.cylinder, steelMat);
    dripPlate.scale.set(0.3, 0.045, 0.3);
    dripPlate.position.set(0, 0.26, 0);
    group.add(dripPlate);

    // Sculpted layered tapered döner meat stack (5 roasted discs)
    const layers = [
      { y: 0.38, r: 0.16, h: 0.11, sear: false },
      { y: 0.49, r: 0.21, h: 0.11, sear: true },
      { y: 0.6, r: 0.25, h: 0.12, sear: false },
      { y: 0.72, r: 0.28, h: 0.12, sear: true },
      { y: 0.83, r: 0.24, h: 0.1, sear: false },
    ];
    for (const l of layers) {
      const disc = new THREE.Mesh(
        SHARED_GEO.cylinder,
        l.sear ? searMat : meatMat,
      );
      disc.scale.set(l.r, l.h, l.r);
      disc.position.set(0, l.y, 0);
      group.add(disc);
    }

    const tomato = new THREE.Mesh(SHARED_GEO.sphere, tomatoMat);
    tomato.scale.set(0.14, 0.075, 0.14);
    tomato.position.set(0, 0.93, 0);
    group.add(tomato);

    const halo = new THREE.Mesh(SHARED_GEO.torus, auraRingMat);
    halo.rotation.x = Math.PI / 2;
    halo.scale.set(0.65, 0.65, 0.65);
    halo.position.set(0, 0.62, 0);
    group.add(halo);
  } else if (kind === 'kunefe_magnet') {
    const copperMat = getTexMat(
      textures,
      'copper_shiny',
      () =>
        new THREE.MeshStandardMaterial({
          map: textures.copperTex,
          color: 0xffffff,
          roughness: 0.22,
          metalness: 0.88,
        }),
    );
    const pastryMat = getTexMat(
      textures,
      'kunefe_pastry',
      () =>
        new THREE.MeshStandardMaterial({
          map: textures.kunefeTex,
          color: 0xffffff,
          roughness: 0.55,
          metalness: 0.08,
          emissive: 0xca8a04,
          emissiveIntensity: 0.22,
        }),
    );
    const pistachioMat = makeMat(0x65a30d, 0.75, 0.02);
    const magMat = getBasicMat(0x38bdf8, true, 0.85);

    const tray = new THREE.Mesh(SHARED_GEO.cylinder, copperMat);
    tray.scale.set(0.38, 0.07, 0.38);
    tray.position.set(0, 0.6, 0);
    tray.rotation.x = 0.35;
    group.add(tray);

    const cheesePastry = new THREE.Mesh(SHARED_GEO.cylinder, pastryMat);
    cheesePastry.scale.set(0.32, 0.08, 0.32);
    cheesePastry.position.set(0, 0.64, 0.01);
    cheesePastry.rotation.x = 0.35;
    group.add(cheesePastry);

    const nut = new THREE.Mesh(SHARED_GEO.sphere, pistachioMat);
    nut.scale.set(0.1, 0.045, 0.1);
    nut.position.set(0, 0.68, 0.02);
    group.add(nut);

    const magRing = new THREE.Mesh(SHARED_GEO.torus, magMat);
    magRing.scale.set(0.64, 0.64, 0.64);
    magRing.position.set(0, 0.62, 0);
    group.add(magRing);
  } else {
    const glassMat = makeMat(0xe11d48, 0.12, 0.25, {
      emissive: 0xbe123c,
      emissiveIntensity: 0.5,
    });
    const corkMat = makeMat(0xb45309, 0.85, 0.02);
    const labelMat = makeMat(0xfef08a, 0.45, 0.2);
    const ringMat = getBasicMat(0xf43f5e, true, 0.82);

    const flask = new THREE.Mesh(SHARED_GEO.sphere, glassMat);
    flask.scale.set(0.25, 0.28, 0.25);
    flask.position.set(0, 0.54, 0);
    group.add(flask);

    const neck = new THREE.Mesh(SHARED_GEO.cylinder, glassMat);
    neck.scale.set(0.09, 0.22, 0.09);
    neck.position.set(0, 0.82, 0);
    group.add(neck);

    const cork = new THREE.Mesh(SHARED_GEO.cylinder, corkMat);
    cork.scale.set(0.1, 0.1, 0.1);
    cork.position.set(0, 0.95, 0);
    group.add(cork);

    const band = new THREE.Mesh(SHARED_GEO.cylinder, labelMat);
    band.scale.set(0.26, 0.12, 0.26);
    band.position.set(0, 0.54, 0);
    group.add(band);

    const ring = new THREE.Mesh(SHARED_GEO.torus, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.scale.set(0.62, 0.62, 0.62);
    ring.position.set(0, 0.62, 0);
    group.add(ring);
  }

  return group;
}

export function buildSpeedPadModel(textures: ProceduralTexturePack): THREE.Group {
  const group = new THREE.Group();
  const padGeo = new THREE.PlaneGeometry(2.0, 4.2);
  padGeo.rotateX(-Math.PI / 2);
  const padMat = getTexMat(
    textures,
    'speed_pad',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.speedPadTex,
        emissive: 0x0284c7,
        emissiveMap: textures.speedPadTex,
        emissiveIntensity: 0.8,
        roughness: 0.25,
        metalness: 0.3,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
  );
  const pad = new THREE.Mesh(padGeo, padMat);
  pad.position.y = 0.025;
  group.add(pad);

  const stripMat = getBasicMat(0x38bdf8);
  for (const sx of [-1.02, 1.02]) {
    const rail = new THREE.Mesh(SHARED_GEO.box, stripMat);
    rail.scale.set(0.08, 0.06, 4.2);
    rail.position.set(sx, 0.03, 0);
    group.add(rail);
  }
  return group;
}

// ---------- HATAY MONUMENTS & 3D NAMEPLATES ----------

function attachBuildingFacadeSign(
  group: THREE.Group,
  signTex: THREE.CanvasTexture,
  textures: ProceduralTexturePack,
  x: number,
  y: number,
  z: number,
  width = 4.6,
  height = 1.04,
): void {
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    color: 0xffffff,
    roughness: 0.38,
    metalness: 0.12,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    map: textures.copperTex,
    color: 0xffffff,
    roughness: 0.26,
    metalness: 0.84,
  });

  const rig = new THREE.Group();
  rig.position.set(x, y, z);
  // Facing local -X (always pointing directly toward the road!)
  rig.rotation.y = -Math.PI / 2;

  const backing = new THREE.Mesh(SHARED_GEO.box, brassMat);
  backing.scale.set(width + 0.16, height + 0.14, 0.1);
  rig.add(backing);

  const face = new THREE.Mesh(SHARED_GEO.plane, signMat);
  face.scale.set(width, height, 1);
  face.position.z = 0.06;
  rig.add(face);

  group.add(rig);
}

function attachDualMonumentSign(
  group: THREE.Group,
  signTex: THREE.CanvasTexture,
  textures: ProceduralTexturePack,
  x: number,
  y: number,
  z: number,
): void {
  const postMat = new THREE.MeshStandardMaterial({
    map: textures.oliveBarkTex,
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.08,
  });
  const signMat = new THREE.MeshStandardMaterial({
    map: signTex,
    color: 0xffffff,
    roughness: 0.4,
    metalness: 0.14,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    map: textures.copperTex,
    color: 0xffffff,
    roughness: 0.26,
    metalness: 0.84,
  });

  const signRig = new THREE.Group();
  signRig.position.set(x, y, z);

  for (const sx of [-1.6, 1.6]) {
    const post = new THREE.Mesh(SHARED_GEO.cylinder, postMat);
    post.scale.set(0.09, y + 0.4, 0.09);
    post.position.set(sx, -(y * 0.5) + 0.1, 0);
    signRig.add(post);

    const finial = new THREE.Mesh(SHARED_GEO.sphere, brassMat);
    finial.scale.setScalar(0.11);
    finial.position.set(sx, 0.58, 0);
    signRig.add(finial);
  }

  const frame = new THREE.Mesh(SHARED_GEO.box, brassMat);
  frame.scale.set(3.96, 0.98, 0.12);
  signRig.add(frame);

  // Separate crisp upright front (+Z) & back (-Z) planes so text is never mirrored or stretched
  const frontFace = new THREE.Mesh(SHARED_GEO.plane, signMat);
  frontFace.scale.set(3.8, 0.86, 1);
  frontFace.position.z = 0.07;
  signRig.add(frontFace);

  const backFace = new THREE.Mesh(SHARED_GEO.plane, signMat);
  backFace.scale.set(3.8, 0.86, 1);
  backFace.rotation.y = Math.PI;
  backFace.position.z = -0.07;
  signRig.add(backFace);

  group.add(signRig);
}

export function buildMonumentModel(
  kind: MonumentKind,
  textures: ProceduralTexturePack,
): THREE.Group {
  if (kind === 'habibi_neccar') return buildHabibiNeccarMosque(textures);
  if (kind === 'ulu_camii') return buildAntakyaUluCamii(textures);
  if (kind === 'kaptan_pasa') return buildKaptanMehmetPasaCamii(textures);
  if (kind === 'meclis_binasi') return buildHatayParliament(textures);
  if (kind === 'ataturk_aniti') return buildAtaturkMonument(textures);
  return buildUzunCarsiBridge(textures);
}

function buildHabibiNeccarMosque(textures: ProceduralTexturePack): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.habibiStoneTex,
    bumpMap: textures.stoneWallBump,
    bumpScale: 0.045,
    color: 0xffffff,
    roughness: 0.85,
    metalness: 0.04,
  });
  const marbleMat = new THREE.MeshStandardMaterial({
    map: textures.marbleTex,
    color: 0xffffff,
    roughness: 0.52,
    metalness: 0.08,
  });
  const domeMat = new THREE.MeshStandardMaterial({
    map: textures.leadDomeTex,
    color: 0xffffff,
    roughness: 0.38,
    metalness: 0.45,
  });
  const brassMat = makeMat(0xfbbf24, 0.2, 0.9);
  const archVoidMat = makeMat(0x3b2618, 0.9, 0.0);

  const base = new THREE.Mesh(SHARED_GEO.roundedBox, marbleMat);
  base.scale.set(11.5, 0.45, 11.5);
  base.position.set(0, 0.225, 0);
  group.add(base);

  const hall = new THREE.Mesh(SHARED_GEO.roundedBox, stoneMat);
  hall.scale.set(8.8, 5.2, 8.8);
  hall.position.set(0, 3.05, 0);
  group.add(hall);

  const drum = new THREE.Mesh(SHARED_GEO.cylinder, stoneMat);
  drum.scale.set(2.9, 1.2, 2.9);
  drum.position.set(0, 6.2, 0);
  group.add(drum);

  const mainDome = new THREE.Mesh(SHARED_GEO.hemiSphere, domeMat);
  mainDome.scale.set(3.0, 2.5, 3.0);
  mainDome.position.set(0, 6.75, 0);
  group.add(mainDome);

  const spire = new THREE.Mesh(SHARED_GEO.cylinder, brassMat);
  spire.scale.set(0.08, 1.0, 0.08);
  spire.position.set(0, 9.6, 0);
  group.add(spire);

  const crescent = new THREE.Mesh(SHARED_GEO.torus, brassMat);
  crescent.scale.set(0.28, 0.28, 0.2);
  crescent.position.set(0, 10.15, 0);
  group.add(crescent);

  for (const sz of [-2.8, 2.8]) {
    const sideDome = new THREE.Mesh(SHARED_GEO.hemiSphere, domeMat);
    sideDome.scale.set(1.65, 1.35, 1.65);
    sideDome.position.set(0, 5.65, sz);
    group.add(sideDome);
  }

  for (const pz of [-2.8, -0.95, 0.95, 2.8]) {
    const col = new THREE.Mesh(SHARED_GEO.cylinder, marbleMat);
    col.scale.set(0.24, 3.6, 0.24);
    col.position.set(-5.05, 2.25, pz);
    group.add(col);
  }
  const revakRoof = new THREE.Mesh(SHARED_GEO.roundedBox, stoneMat);
  revakRoof.scale.set(1.5, 0.55, 7.6);
  revakRoof.position.set(-4.85, 4.25, 0);
  group.add(revakRoof);

  for (const rz of [-1.85, 0, 1.85]) {
    const archDark = new THREE.Mesh(SHARED_GEO.capsule, archVoidMat);
    archDark.scale.set(0.42, 1.3, 0.72);
    archDark.position.set(-4.42, 2.1, rz);
    group.add(archDark);
  }

  // Tall stone Minaret with şerefe balcony & conical lead külah
  const minaretBase = new THREE.Mesh(SHARED_GEO.roundedBox, stoneMat);
  minaretBase.scale.set(1.75, 4.5, 1.75);
  minaretBase.position.set(-3.4, 2.7, -4.6);
  group.add(minaretBase);

  const shaft = new THREE.Mesh(SHARED_GEO.cylinder, stoneMat);
  shaft.scale.set(0.65, 7.8, 0.65);
  shaft.position.set(-3.4, 8.8, -4.6);
  group.add(shaft);

  const serefe = new THREE.Mesh(SHARED_GEO.cylinder, marbleMat);
  serefe.scale.set(1.02, 0.45, 1.02);
  serefe.position.set(-3.4, 11.4, -4.6);
  group.add(serefe);

  const kulah = new THREE.Mesh(SHARED_GEO.cone, domeMat);
  kulah.scale.set(0.68, 2.8, 0.68);
  kulah.position.set(-3.4, 14.0, -4.6);
  group.add(kulah);

  const minaretFinial = new THREE.Mesh(SHARED_GEO.cylinder, brassMat);
  minaretFinial.scale.set(0.05, 0.85, 0.05);
  minaretFinial.position.set(-3.4, 15.65, -4.6);
  group.add(minaretFinial);

  // Subtle winter snow dusting on revak cornice & dome cap
  const snowMat = makeMat(0xf8fafc, 0.54, 0.04);
  const revakSnow = new THREE.Mesh(SHARED_GEO.box, snowMat);
  revakSnow.scale.set(1.56, 0.12, 7.66);
  revakSnow.position.set(-4.85, 4.56, 0);
  group.add(revakSnow);

  attachBuildingFacadeSign(
    group,
    textures.monumentSigns.habibi_neccar,
    textures,
    -5.72,
    4.65,
    0,
    5.0,
    1.12,
  );
  attachDualMonumentSign(
    group,
    textures.monumentSigns.habibi_neccar,
    textures,
    -6.1,
    2.25,
    0,
  );

  enableShadows(group, false, true);
  return group;
}

function buildAntakyaUluCamii(textures: ProceduralTexturePack): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.habibiStoneTex,
    bumpMap: textures.stoneWallBump,
    bumpScale: 0.045,
    color: 0xffffff,
    roughness: 0.86,
    metalness: 0.03,
  });
  const marbleMat = new THREE.MeshStandardMaterial({
    map: textures.marbleTex,
    color: 0xffffff,
    roughness: 0.5,
    metalness: 0.08,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    map: textures.roofTileTex,
    bumpMap: textures.roofTileBump,
    bumpScale: 0.04,
    color: 0xffffff,
    roughness: 0.72,
    metalness: 0.05,
  });
  const domeMat = new THREE.MeshStandardMaterial({
    map: textures.leadDomeTex,
    color: 0xffffff,
    roughness: 0.38,
    metalness: 0.45,
  });
  const brassMat = makeMat(0xfbbf24, 0.2, 0.9);
  const waterMat = new THREE.MeshStandardMaterial({
    map: textures.seaWaterTex,
    color: 0xffffff,
    roughness: 0.18,
    metalness: 0.25,
  });

  // Broad historic courtyard plinth
  const courtyard = new THREE.Mesh(SHARED_GEO.roundedBox, marbleMat);
  courtyard.scale.set(12.2, 0.42, 13.4);
  courtyard.position.set(0, 0.21, 0);
  group.add(courtyard);

  // Sanctuary hall with pitched terracotta roof & central dome (typical of Antakya Ulu Camii)
  const hall = new THREE.Mesh(SHARED_GEO.roundedBox, stoneMat);
  hall.scale.set(6.4, 4.6, 11.6);
  hall.position.set(1.4, 2.7, 0);
  group.add(hall);

  const pitchedRoof = new THREE.Mesh(SHARED_GEO.cone, roofMat);
  pitchedRoof.rotation.y = Math.PI / 4;
  pitchedRoof.scale.set(5.4, 2.0, 9.2);
  pitchedRoof.position.set(1.4, 6.0, 0);
  group.add(pitchedRoof);

  const mainDome = new THREE.Mesh(SHARED_GEO.hemiSphere, domeMat);
  mainDome.scale.set(2.3, 1.9, 2.3);
  mainDome.position.set(1.4, 6.1, 0);
  group.add(mainDome);

  const spire = new THREE.Mesh(SHARED_GEO.cylinder, brassMat);
  spire.scale.set(0.07, 0.9, 0.07);
  spire.position.set(1.4, 8.35, 0);
  group.add(spire);

  // Courtyard şadırvan fountain facing the street
  const fountainBase = new THREE.Mesh(SHARED_GEO.cylinder, marbleMat);
  fountainBase.scale.set(1.45, 0.55, 1.45);
  fountainBase.position.set(-3.4, 0.7, 0);
  group.add(fountainBase);

  const fountainWater = new THREE.Mesh(SHARED_GEO.cylinder, waterMat);
  fountainWater.scale.set(1.2, 0.1, 1.2);
  fountainWater.position.set(-3.4, 0.98, 0);
  group.add(fountainWater);

  const fountainCanopy = new THREE.Mesh(SHARED_GEO.cone, roofMat);
  fountainCanopy.scale.set(1.65, 1.15, 1.65);
  fountainCanopy.position.set(-3.4, 2.75, 0);
  group.add(fountainCanopy);

  for (const fz of [-0.95, 0.95]) {
    const col = new THREE.Mesh(SHARED_GEO.cylinder, marbleMat);
    col.scale.set(0.11, 1.4, 0.11);
    col.position.set(-3.4, 1.5, fz);
    group.add(col);
  }

  // Historic thick square-to-octagonal stone minaret
  const mBase = new THREE.Mesh(SHARED_GEO.box, stoneMat);
  mBase.scale.set(1.9, 5.4, 1.9);
  mBase.position.set(-3.2, 2.9, -4.9);
  group.add(mBase);

  const mShaft = new THREE.Mesh(SHARED_GEO.cylinder, stoneMat);
  mShaft.scale.set(0.72, 6.4, 0.72);
  mShaft.position.set(-3.2, 8.7, -4.9);
  group.add(mShaft);

  const serefe = new THREE.Mesh(SHARED_GEO.cylinder, marbleMat);
  serefe.scale.set(1.06, 0.42, 1.06);
  serefe.position.set(-3.2, 10.6, -4.9);
  group.add(serefe);

  const kulah = new THREE.Mesh(SHARED_GEO.cone, domeMat);
  kulah.scale.set(0.72, 2.3, 0.72);
  kulah.position.set(-3.2, 12.9, -4.9);
  group.add(kulah);

  const snowMat = makeMat(0xf8fafc, 0.54, 0.04);
  const canopySnow = new THREE.Mesh(SHARED_GEO.cone, snowMat);
  canopySnow.scale.set(1.42, 0.62, 1.42);
  canopySnow.position.set(-3.4, 3.08, 0);
  group.add(canopySnow);

  attachBuildingFacadeSign(
    group,
    textures.monumentSigns.ulu_camii,
    textures,
    -1.92,
    4.1,
    0,
    5.2,
    1.15,
  );
  attachDualMonumentSign(
    group,
    textures.monumentSigns.ulu_camii,
    textures,
    -6.1,
    2.25,
    0,
  );

  enableShadows(group, false, true);
  return group;
}

function buildKaptanMehmetPasaCamii(
  textures: ProceduralTexturePack,
): THREE.Group {
  const group = new THREE.Group();
  const brightStoneMat = new THREE.MeshStandardMaterial({
    map: textures.marbleTex,
    bumpMap: textures.stoneWallBump,
    bumpScale: 0.025,
    color: 0xfffaf0,
    roughness: 0.62,
    metalness: 0.06,
  });
  const coastalDomeMat = new THREE.MeshStandardMaterial({
    map: textures.leadDomeTex,
    color: 0x38bdf8,
    roughness: 0.34,
    metalness: 0.38,
  });
  const trimMat = makeMat(0x0284c7, 0.38, 0.25);
  const brassMat = makeMat(0xfbbf24, 0.2, 0.9);
  const glassMat = makeMat(0x0f172a, 0.14, 0.75);

  const plinth = new THREE.Mesh(SHARED_GEO.roundedBox, brightStoneMat);
  plinth.scale.set(10.8, 0.5, 11.2);
  plinth.position.set(0, 0.25, 0);
  group.add(plinth);

  const hall = new THREE.Mesh(SHARED_GEO.roundedBox, brightStoneMat);
  hall.scale.set(8.2, 5.4, 8.6);
  hall.position.set(0.2, 3.2, 0);
  group.add(hall);

  const cornice = new THREE.Mesh(SHARED_GEO.roundedBox, trimMat);
  cornice.scale.set(8.5, 0.32, 8.9);
  cornice.position.set(0.2, 5.95, 0);
  group.add(cornice);

  const mainDome = new THREE.Mesh(SHARED_GEO.hemiSphere, coastalDomeMat);
  mainDome.scale.set(2.9, 2.4, 2.9);
  mainDome.position.set(0.2, 6.1, 0);
  group.add(mainDome);

  const spire = new THREE.Mesh(SHARED_GEO.cylinder, brassMat);
  spire.scale.set(0.08, 1.0, 0.08);
  spire.position.set(0.2, 8.95, 0);
  group.add(spire);

  // Coastal arched seaside windows facing street (-X)
  for (const wz of [-2.4, 0, 2.4]) {
    const win = new THREE.Mesh(SHARED_GEO.capsule, glassMat);
    win.scale.set(0.24, 1.0, 0.55);
    win.position.set(-3.9, 3.0, wz);
    group.add(win);
  }

  // Slender coastal minaret with turquoise dome cap
  const mBase = new THREE.Mesh(SHARED_GEO.box, brightStoneMat);
  mBase.scale.set(1.5, 4.2, 1.5);
  mBase.position.set(-3.2, 2.6, -4.5);
  group.add(mBase);

  const shaft = new THREE.Mesh(SHARED_GEO.cylinder, brightStoneMat);
  shaft.scale.set(0.55, 8.2, 0.55);
  shaft.position.set(-3.2, 8.8, -4.5);
  group.add(shaft);

  const serefe = new THREE.Mesh(SHARED_GEO.cylinder, trimMat);
  serefe.scale.set(0.92, 0.36, 0.92);
  serefe.position.set(-3.2, 11.4, -4.5);
  group.add(serefe);

  const kulah = new THREE.Mesh(SHARED_GEO.cone, coastalDomeMat);
  kulah.scale.set(0.6, 2.7, 0.6);
  kulah.position.set(-3.2, 14.0, -4.5);
  group.add(kulah);

  const finial = new THREE.Mesh(SHARED_GEO.cylinder, brassMat);
  finial.scale.set(0.05, 0.85, 0.05);
  finial.position.set(-3.2, 15.65, -4.5);
  group.add(finial);

  const snowMat = makeMat(0xf8fafc, 0.54, 0.04);
  const corniceSnow = new THREE.Mesh(SHARED_GEO.box, snowMat);
  corniceSnow.scale.set(8.56, 0.1, 8.96);
  corniceSnow.position.set(0.2, 6.14, 0);
  group.add(corniceSnow);

  attachBuildingFacadeSign(
    group,
    textures.monumentSigns.kaptan_pasa,
    textures,
    -4.12,
    5.25,
    0,
    5.4,
    1.18,
  );
  attachDualMonumentSign(
    group,
    textures.monumentSigns.kaptan_pasa,
    textures,
    -5.9,
    2.25,
    0,
  );

  enableShadows(group, false, true);
  return group;
}

function buildHatayParliament(textures: ProceduralTexturePack): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.habibiStoneTex,
    bumpMap: textures.stoneWallBump,
    bumpScale: 0.04,
    color: 0xffffff,
    roughness: 0.82,
    metalness: 0.03,
  });
  const marbleMat = new THREE.MeshStandardMaterial({
    map: textures.marbleTex,
    color: 0xffffff,
    roughness: 0.5,
    metalness: 0.08,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    map: textures.roofTileTex,
    bumpMap: textures.roofTileBump,
    bumpScale: 0.04,
    color: 0xffffff,
    roughness: 0.72,
    metalness: 0.05,
  });
  const flagMat = new THREE.MeshStandardMaterial({
    map: textures.turkishFlagTex,
    color: 0xffffff,
    roughness: 0.65,
    side: THREE.DoubleSide,
  });
  const glassMat = makeMat(0x1e293b, 0.2, 0.6);

  const steps = new THREE.Mesh(SHARED_GEO.roundedBox, marbleMat);
  steps.scale.set(9.2, 0.6, 13.5);
  steps.position.set(0, 0.3, 0);
  group.add(steps);

  const body = new THREE.Mesh(SHARED_GEO.roundedBox, stoneMat);
  body.scale.set(7.4, 6.8, 12.2);
  body.position.set(0.5, 4.0, 0);
  group.add(body);

  const roof = new THREE.Mesh(SHARED_GEO.cone, roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(7.2, 2.6, 9.6);
  roof.position.set(0.5, 8.7, 0);
  group.add(roof);

  // Rooftop flag
  const mast = new THREE.Mesh(SHARED_GEO.cylinder, marbleMat);
  mast.scale.set(0.06, 2.6, 0.06);
  mast.position.set(0.5, 11.1, 0);
  group.add(mast);

  const flag = new THREE.Mesh(SHARED_GEO.box, flagMat);
  flag.scale.set(0.04, 0.95, 1.5);
  flag.position.set(0.5, 11.8, 0.8);
  group.add(flag);

  for (const cz of [-3.2, -1.1, 1.1, 3.2]) {
    const col = new THREE.Mesh(SHARED_GEO.cylinder, marbleMat);
    col.scale.set(0.32, 6.2, 0.32);
    col.position.set(-4.0, 3.7, cz);
    group.add(col);
  }
  const porticoTop = new THREE.Mesh(SHARED_GEO.box, marbleMat);
  porticoTop.scale.set(1.6, 0.8, 7.6);
  porticoTop.position.set(-3.6, 7.1, 0);
  group.add(porticoTop);

  for (const wz of [-4.6, -2.2, 2.2, 4.6]) {
    for (const wy of [2.4, 5.1]) {
      const win = new THREE.Mesh(SHARED_GEO.capsule, glassMat);
      win.scale.set(0.25, 0.75, 0.55);
      win.position.set(-3.18, wy, wz);
      group.add(win);
    }
  }

  const snowMat = makeMat(0xf8fafc, 0.54, 0.04);
  const porticoSnow = new THREE.Mesh(SHARED_GEO.box, snowMat);
  porticoSnow.scale.set(1.66, 0.12, 7.66);
  porticoSnow.position.set(-3.6, 7.54, 0);
  group.add(porticoSnow);

  attachBuildingFacadeSign(
    group,
    textures.monumentSigns.meclis_binasi,
    textures,
    -4.52,
    7.05,
    0,
    5.4,
    1.2,
  );
  attachDualMonumentSign(
    group,
    textures.monumentSigns.meclis_binasi,
    textures,
    -5.8,
    2.25,
    0,
  );

  enableShadows(group, false, true);
  return group;
}

function buildAtaturkMonument(textures: ProceduralTexturePack): THREE.Group {
  const group = new THREE.Group();
  const marbleMat = new THREE.MeshStandardMaterial({
    map: textures.marbleTex,
    color: 0xffffff,
    roughness: 0.45,
    metalness: 0.1,
  });
  const bronzeMat = makeMat(0xb48a3e, 0.28, 0.85);
  const poleMat = new THREE.MeshStandardMaterial({
    map: textures.steelTex,
    color: 0xffffff,
    roughness: 0.22,
    metalness: 0.9,
  });
  const flagMat = new THREE.MeshStandardMaterial({
    map: textures.turkishFlagTex,
    color: 0xffffff,
    roughness: 0.65,
    side: THREE.DoubleSide,
  });
  const flowerStoneMat = new THREE.MeshStandardMaterial({
    map: textures.habibiStoneTex,
    bumpMap: textures.stoneWallBump,
    bumpScale: 0.03,
    color: 0xffffff,
    roughness: 0.85,
  });
  const bushMat = makeMat(0x2e7d32, 0.8, 0.02);
  const blossomRed = makeMat(0xef4444, 0.65, 0.05);
  const blossomGold = makeMat(0xfbbf24, 0.65, 0.05);

  const plaza = new THREE.Mesh(SHARED_GEO.cylinder, marbleMat);
  plaza.scale.set(4.8, 0.35, 4.8);
  plaza.position.set(0, 0.175, 0);
  group.add(plaza);

  const plinth1 = new THREE.Mesh(SHARED_GEO.roundedBox, marbleMat);
  plinth1.scale.set(2.8, 1.2, 2.8);
  plinth1.position.set(0, 0.95, 0);
  group.add(plinth1);

  const plinth2 = new THREE.Mesh(SHARED_GEO.roundedBox, marbleMat);
  plinth2.scale.set(1.9, 2.6, 1.9);
  plinth2.position.set(0, 2.85, 0);
  group.add(plinth2);

  const statueLegs = new THREE.Mesh(SHARED_GEO.cylinder, bronzeMat);
  statueLegs.scale.set(0.38, 1.4, 0.32);
  statueLegs.position.set(0, 4.85, 0);
  group.add(statueLegs);

  const statueTorso = new THREE.Mesh(SHARED_GEO.capsule, bronzeMat);
  statueTorso.scale.set(0.45, 0.9, 0.32);
  statueTorso.position.set(0, 5.95, 0);
  group.add(statueTorso);

  const statueCape = new THREE.Mesh(SHARED_GEO.cone, bronzeMat);
  statueCape.scale.set(0.65, 1.9, 0.42);
  statueCape.position.set(0.15, 5.15, 0);
  group.add(statueCape);

  const statueHead = new THREE.Mesh(SHARED_GEO.sphere, bronzeMat);
  statueHead.scale.set(0.28, 0.32, 0.28);
  statueHead.position.set(0, 6.85, 0);
  group.add(statueHead);

  for (const fz of [-3.4, 3.4]) {
    const pole = new THREE.Mesh(SHARED_GEO.cylinder, poleMat);
    pole.scale.set(0.08, 8.2, 0.08);
    pole.position.set(-1.2, 4.2, fz);
    group.add(pole);

    const flag = new THREE.Mesh(SHARED_GEO.box, flagMat);
    flag.scale.set(0.04, 1.35, 2.1);
    flag.position.set(-1.2, 7.5, fz + 1.1);
    flag.rotation.y = 0.22;
    group.add(flag);
  }

  for (const bz of [-2.4, 2.4]) {
    const bed = new THREE.Mesh(SHARED_GEO.box, flowerStoneMat);
    bed.scale.set(1.4, 0.55, 1.8);
    bed.position.set(-2.9, 0.275, bz);
    group.add(bed);

    const leaves = new THREE.Mesh(SHARED_GEO.sphere, bushMat);
    leaves.scale.set(0.75, 0.4, 0.85);
    leaves.position.set(-2.9, 0.65, bz);
    group.add(leaves);

    for (let i = 0; i < 4; i++) {
      const fl = new THREE.Mesh(
        SHARED_GEO.sphere,
        i % 2 === 0 ? blossomRed : blossomGold,
      );
      fl.scale.set(0.16, 0.16, 0.16);
      fl.position.set(-3.1 + (i % 2) * 0.4, 0.92, bz - 0.35 + i * 0.22);
      group.add(fl);
    }
  }

  const snowMat = makeMat(0xf8fafc, 0.54, 0.04);
  const plinthSnow = new THREE.Mesh(SHARED_GEO.box, snowMat);
  plinthSnow.scale.set(2.86, 0.08, 2.86);
  plinthSnow.position.set(0, 1.56, 0);
  group.add(plinthSnow);

  attachBuildingFacadeSign(
    group,
    textures.monumentSigns.ataturk_aniti,
    textures,
    -1.08,
    2.7,
    0,
    2.4,
    0.64,
  );
  attachDualMonumentSign(
    group,
    textures.monumentSigns.ataturk_aniti,
    textures,
    -4.9,
    2.1,
    0,
  );

  enableShadows(group, false, true);
  return group;
}

function buildUzunCarsiBridge(textures: ProceduralTexturePack): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.habibiStoneTex,
    bumpMap: textures.stoneWallBump,
    bumpScale: 0.045,
    color: 0xffffff,
    roughness: 0.86,
    metalness: 0.04,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    map: textures.roofTileTex,
    bumpMap: textures.roofTileBump,
    bumpScale: 0.04,
    color: 0xffffff,
    roughness: 0.72,
    metalness: 0.04,
  });
  const copperMat = new THREE.MeshStandardMaterial({
    map: textures.copperTex,
    color: 0xffffff,
    roughness: 0.24,
    metalness: 0.88,
  });
  const signMat = new THREE.MeshStandardMaterial({
    map: textures.monumentSigns.uzun_carsi,
    color: 0xffffff,
    roughness: 0.4,
    metalness: 0.12,
  });
  const awningMat1 = makeMat(0xd97706, 0.68, 0.05);
  const awningMat2 = makeMat(0x0f766e, 0.68, 0.05);
  const lanternMat = makeMat(0xfbbf24, 0.2, 0.4, {
    emissive: 0xf59e0b,
    emissiveIntensity: 0.95,
  });

  const spiceColors = [0xdc2626, 0xeab308, 0x991b1b, 0x65a30d, 0xea580c];

  // Left and Right massive stone piers + awnings + spice sacks + hanging copper trays
  for (const sx of [-5.4, 5.4]) {
    const pier = new THREE.Mesh(SHARED_GEO.roundedBox, stoneMat);
    pier.scale.set(1.9, 5.9, 2.2);
    pier.position.set(sx, 2.95, 0);
    group.add(pier);

    const pierCap = new THREE.Mesh(SHARED_GEO.roundedBox, stoneMat);
    pierCap.scale.set(2.15, 0.4, 2.45);
    pierCap.position.set(sx, 5.95, 0);
    group.add(pierCap);

    const awning = new THREE.Mesh(
      SHARED_GEO.roundedBox,
      sx < 0 ? awningMat1 : awningMat2,
    );
    awning.scale.set(1.5, 0.16, 3.8);
    awning.position.set(sx < 0 ? sx + 1.25 : sx - 1.25, 2.85, 0);
    awning.rotation.z = sx < 0 ? -0.32 : 0.32;
    group.add(awning);

    // Spice sacks & hanging copper trays flanking the bazaar entrance
    const innerX = sx < 0 ? sx + 1.15 : sx - 1.15;
    for (let k = 0; k < 3; k++) {
      const sackMat = makeMat(spiceColors[(k + (sx < 0 ? 0 : 2)) % 5], 0.88, 0.02);
      const sack = new THREE.Mesh(SHARED_GEO.cylinder, sackMat);
      sack.scale.set(0.32, 0.72, 0.32);
      sack.position.set(innerX, 0.38, -1.1 + k * 1.1);
      group.add(sack);

      const copperTray = new THREE.Mesh(SHARED_GEO.cylinder, copperMat);
      copperTray.rotation.z = Math.PI / 2;
      copperTray.scale.set(0.36, 0.06, 0.36);
      copperTray.position.set(
        sx < 0 ? sx + 1.0 : sx - 1.0,
        2.15,
        -0.95 + k * 0.95,
      );
      group.add(copperTray);
    }
  }

  // Curved Stone Arch Ring spanning cleanly over all 3 lanes (clear height y = 0..4.95m)
  const archSegments = 13;
  const radius = 5.05;
  for (let i = 0; i < archSegments; i++) {
    const t = i / (archSegments - 1);
    const angle = Math.PI * 0.12 + t * (Math.PI * 0.76);
    const ax = Math.cos(angle) * radius;
    const ay = 2.7 + Math.sin(angle) * 2.75;
    const stone = new THREE.Mesh(SHARED_GEO.roundedBox, stoneMat);
    stone.scale.set(1.15, 0.92, 1.95);
    stone.position.set(ax, ay, 0);
    stone.rotation.z = angle - Math.PI / 2;
    group.add(stone);
  }

  // Upper stone bridge lintel + tiled eaves + bold "UZUN ÇARŞI" Nameplate right in sightline
  const deck = new THREE.Mesh(SHARED_GEO.roundedBox, stoneMat);
  deck.scale.set(12.8, 1.48, 2.2);
  deck.position.set(0, 5.75, 0);
  group.add(deck);

  const eaves = new THREE.Mesh(SHARED_GEO.roundedBox, roofMat);
  eaves.scale.set(13.2, 0.38, 2.55);
  eaves.position.set(0, 6.62, 0);
  group.add(eaves);

  const eavesSnow = new THREE.Mesh(
    SHARED_GEO.box,
    makeMat(0xf8fafc, 0.52, 0.04),
  );
  eavesSnow.scale.set(13.3, 0.14, 2.6);
  eavesSnow.position.set(0, 6.86, 0);
  group.add(eavesSnow);

  const signBacking = new THREE.Mesh(SHARED_GEO.roundedBox, copperMat);
  signBacking.scale.set(6.0, 1.46, 2.38);
  signBacking.position.set(0, 5.75, 0);
  group.add(signBacking);

  const centerBoard = new THREE.Mesh(SHARED_GEO.plane, signMat);
  centerBoard.scale.set(5.8, 1.32, 1);
  centerBoard.position.set(0, 5.75, 1.22);
  group.add(centerBoard);

  const backCenterBoard = new THREE.Mesh(SHARED_GEO.plane, signMat);
  backCenterBoard.scale.set(5.8, 1.32, 1);
  backCenterBoard.rotation.y = Math.PI;
  backCenterBoard.position.set(0, 5.75, -1.22);
  group.add(backCenterBoard);

  // Hanging bazaar lanterns tucked along inner arch shoulders
  for (const lx of [-2.85, 2.85]) {
    const lamp = new THREE.Mesh(SHARED_GEO.sphere, lanternMat);
    lamp.scale.set(0.24, 0.3, 0.24);
    lamp.position.set(lx, 4.75, 0);
    group.add(lamp);
  }

  enableShadows(group, false, true);
  return group;
}

export function buildWaterfrontTerrace(
  textures: ProceduralTexturePack,
  width = 6.2,
  depth = 9.0,
): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = getTexMat(
    textures,
    'habibi_stone',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.habibiStoneTex,
        bumpMap: textures.stoneWallBump,
        bumpScale: 0.04,
        color: 0xffffff,
        roughness: 0.85,
        metalness: 0.03,
      }),
  );
  const tileMat = getTexMat(
    textures,
    'sidewalk_tile',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.sidewalkTex,
        bumpMap: textures.sidewalkBump,
        bumpScale: 0.03,
        color: 0xffffff,
        roughness: 0.82,
        metalness: 0.03,
      }),
  );

  // Stone quay terrace deck flush with sidewalk (y = 0.16) supported by piers into the river
  const deck = new THREE.Mesh(SHARED_GEO.roundedBox, tileMat);
  deck.scale.set(width, 0.45, depth);
  deck.position.set(0, -0.06, 0);
  group.add(deck);

  const rim = new THREE.Mesh(SHARED_GEO.roundedBox, stoneMat);
  rim.scale.set(width + 0.3, 0.22, depth + 0.3);
  rim.position.set(0, -0.26, 0);
  group.add(rim);

  for (const px of [-width * 0.34, width * 0.34]) {
    for (const pz of [-depth * 0.34, depth * 0.34]) {
      const pier = new THREE.Mesh(SHARED_GEO.octaCylinder, stoneMat);
      pier.scale.set(0.45, 0.9, 0.45);
      pier.position.set(px, -0.68, pz);
      group.add(pier);
    }
  }

  enableShadows(group, false, true);
  return group;
}

// ---------- FOLIAGE, TRADITIONAL HOUSES & SKY ----------

export function buildPalmTree(textures: ProceduralTexturePack): THREE.Group {
  const group = new THREE.Group();
  const trunkMat = getTexMat(
    textures,
    'palm_bark',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.palmBarkTex,
        bumpMap: textures.palmBarkBump,
        bumpScale: 0.06,
        color: 0xffffff,
        roughness: 0.9,
        metalness: 0.02,
      }),
  );
  const frondMat = getTexMat(
    textures,
    'palm_leaf',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.palmLeafTex,
        color: 0xffffff,
        roughness: 0.62,
        metalness: 0.04,
      }),
  );
  const snowMat = makeMat(0xf8fafc, 0.48, 0.04);
  const coconutMat = makeMat(0x5c3a21, 0.82, 0.05);

  let cx = 0;
  let cy = 0;
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(SHARED_GEO.cylinder, trunkMat);
    const r = 0.26 - i * 0.024;
    const tilt = 0.055 * (i + 1);
    seg.scale.set(r, 0.96, r);
    cx += Math.sin(tilt) * 0.28;
    cy += 0.88;
    seg.position.set(cx, cy - 0.42, 0);
    seg.rotation.z = -tilt;
    group.add(seg);
  }

  const crownY = cy + 0.1;
  const crownX = cx + 0.06;

  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const nut = new THREE.Mesh(SHARED_GEO.sphere, coconutMat);
    nut.scale.set(0.15, 0.18, 0.15);
    nut.position.set(
      crownX + Math.cos(a) * 0.22,
      crownY - 0.18,
      Math.sin(a) * 0.22,
    );
    group.add(nut);
  }

  // Organic arched palm fronds made from tapered curved blade capsules (zero flat boxes)
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const frondPivot = new THREE.Group();
    frondPivot.position.set(crownX, crownY, 0);
    frondPivot.rotation.y = angle;

    const innerBlade = new THREE.Mesh(SHARED_GEO.capsule, frondMat);
    innerBlade.scale.set(0.32, 0.62, 0.06);
    innerBlade.position.set(0, 0.18, 0.68);
    innerBlade.rotation.x = Math.PI / 2 - 0.18;
    frondPivot.add(innerBlade);

    const frostArc = new THREE.Mesh(SHARED_GEO.capsule, snowMat);
    frostArc.scale.set(0.22, 0.44, 0.035);
    frostArc.position.set(0, 0.23, 0.64);
    frostArc.rotation.x = Math.PI / 2 - 0.18;
    frondPivot.add(frostArc);

    const outerBlade = new THREE.Mesh(SHARED_GEO.capsule, frondMat);
    outerBlade.scale.set(0.24, 0.56, 0.05);
    outerBlade.position.set(0, -0.02, 1.62);
    outerBlade.rotation.x = Math.PI / 2 + 0.42;
    frondPivot.add(outerBlade);

    group.add(frondPivot);
  }

  enableShadows(group, false, true);
  return group;
}

export function buildOliveTree(textures: ProceduralTexturePack): THREE.Group {
  const group = new THREE.Group();
  const trunkMat = getTexMat(
    textures,
    'olive_bark',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.oliveBarkTex,
        bumpMap: textures.stoneWallBump,
        bumpScale: 0.035,
        color: 0xffffff,
        roughness: 0.92,
        metalness: 0.02,
      }),
  );
  const foliageMat1 = makeMat(0x5f8543, 0.84, 0.02);
  const foliageMat2 = makeMat(0x7fa361, 0.8, 0.02);
  const snowMat = makeMat(0xf8fafc, 0.55, 0.04);

  // Curved multi-segment gnarled olive trunk
  const baseTrunk = new THREE.Mesh(SHARED_GEO.cylinder, trunkMat);
  baseTrunk.scale.set(0.32, 1.05, 0.32);
  baseTrunk.position.set(0, 0.52, 0);
  baseTrunk.rotation.z = 0.08;
  group.add(baseTrunk);

  const upperTrunk = new THREE.Mesh(SHARED_GEO.cylinder, trunkMat);
  upperTrunk.scale.set(0.24, 1.15, 0.24);
  upperTrunk.position.set(-0.08, 1.48, 0.03);
  upperTrunk.rotation.z = -0.14;
  group.add(upperTrunk);

  for (const [bx, bz, rz] of [
    [-0.45, 0.12, 0.58],
    [0.45, -0.1, -0.52],
    [0.12, 0.38, -0.25],
  ] as const) {
    const branch = new THREE.Mesh(SHARED_GEO.cylinder, trunkMat);
    branch.scale.set(0.13, 1.25, 0.13);
    branch.position.set(bx * 0.55, 2.05, bz * 0.55);
    branch.rotation.z = rz;
    branch.rotation.x = bz * 0.6;
    group.add(branch);
  }

  // Faceted multi-cluster olive foliage crowns (IcosahedronGeometry + rounded snow caps)
  const blobs: Array<[number, number, number, number, boolean]> = [
    [0, 2.88, 0, 1.18, true],
    [-0.78, 2.55, 0.35, 0.88, false],
    [0.8, 2.62, -0.25, 0.9, true],
    [0.15, 3.48, 0.15, 0.85, false],
    [-0.36, 3.18, -0.55, 0.74, true],
    [0.46, 2.98, 0.62, 0.76, false],
  ];
  for (const [x, y, z, r, alt] of blobs) {
    const leaf = new THREE.Mesh(
      SHARED_GEO.icosahedron,
      alt ? foliageMat1 : foliageMat2,
    );
    leaf.scale.set(r, r * 0.78, r);
    leaf.position.set(x, y, z);
    leaf.rotation.y = x * 1.3;
    group.add(leaf);

    const snowCap = new THREE.Mesh(SHARED_GEO.hemiSphere, snowMat);
    snowCap.scale.set(r * 0.82, r * 0.3, r * 0.82);
    snowCap.position.set(x, y + r * 0.48, z);
    group.add(snowCap);
  }

  enableShadows(group, false, true);
  return group;
}

function attachProducerMural(
  group: THREE.Group,
  textures: ProceduralTexturePack,
  x: number,
  y: number,
  z: number,
  rotY: number,
  width = 3.8,
  height = 0.96,
): void {
  const muralMat = getTexMat(
    textures,
    'producer_purple_mural',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.producerPurpleTex,
        color: 0xffffff,
        roughness: 0.48,
        metalness: 0.05,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
  );
  const borderMat = makeMat(0x4c1d95, 0.45, 0.25);

  const rig = new THREE.Group();
  rig.position.set(x, y, z);
  rig.rotation.y = rotY;

  const backing = new THREE.Mesh(SHARED_GEO.box, borderMat);
  backing.scale.set(width + 0.12, height + 0.12, 0.05);
  rig.add(backing);

  const face = new THREE.Mesh(SHARED_GEO.plane, muralMat);
  face.scale.set(width, height, 1);
  face.position.z = 0.032;
  rig.add(face);

  group.add(rig);
}

export function buildBougainvilleaWall(
  textures: ProceduralTexturePack,
): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = getTexMat(
    textures,
    'habibi_stone',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.habibiStoneTex,
        bumpMap: textures.stoneWallBump,
        bumpScale: 0.045,
        color: 0xffffff,
        roughness: 0.88,
        metalness: 0.02,
      }),
  );
  const vineMat = makeMat(0x2e7d32, 0.8, 0.02);
  const flowerMat1 = makeMat(0xdb2777, 0.6, 0.05);
  const flowerMat2 = makeMat(0xf472b6, 0.6, 0.05);
  const snowMat = makeMat(0xf8fafc, 0.52, 0.04);

  const wall = new THREE.Mesh(SHARED_GEO.roundedBox, stoneMat);
  wall.scale.set(0.76, 1.78, 6.4);
  wall.position.set(0, 0.89, 0);
  group.add(wall);

  const cap = new THREE.Mesh(SHARED_GEO.roundedBox, stoneMat);
  cap.scale.set(0.92, 0.18, 6.56);
  cap.position.set(0, 1.84, 0);
  group.add(cap);

  const wallSnow = new THREE.Mesh(SHARED_GEO.roundedBox, snowMat);
  wallSnow.scale.set(0.94, 0.1, 6.58);
  wallSnow.position.set(0, 1.96, 0);
  group.add(wallSnow);

  // Crisp purple "Yapımcı HAKAN GÜL" mural facing the street (-X)
  attachProducerMural(group, textures, -0.4, 0.98, 0, -Math.PI / 2, 4.4, 1.12);

  for (let i = 0; i < 4; i++) {
    const bz = -2.2 + i * 1.45;
    const vine = new THREE.Mesh(SHARED_GEO.icosahedron, vineMat);
    vine.scale.set(0.68, 0.58, 0.94);
    vine.position.set(0, 2.1, bz);
    group.add(vine);

    const vineSnow = new THREE.Mesh(SHARED_GEO.hemiSphere, snowMat);
    vineSnow.scale.set(0.56, 0.24, 0.78);
    vineSnow.position.set(0, 2.42, bz);
    group.add(vineSnow);

    for (let f = 0; f < 3; f++) {
      const blossom = new THREE.Mesh(
        SHARED_GEO.sphere,
        (i + f) % 2 === 0 ? flowerMat1 : flowerMat2,
      );
      blossom.scale.set(0.28, 0.25, 0.3);
      blossom.position.set(
        f % 2 === 0 ? 0.36 : -0.25,
        2.0 + f * 0.2,
        bz + (f - 1) * 0.28,
      );
      group.add(blossom);
    }
  }

  enableShadows(group, false, true);
  return group;
}

export function buildAntakyaBuilding(
  textures: ProceduralTexturePack,
  variant: number,
): THREE.Group {
  const group = new THREE.Group();
  const isEven = variant % 2 === 0;
  const houseMat = getTexMat(
    textures,
    isEven ? 'antakya_house_a' : 'antakya_house_b',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.antakyaHouseTex,
        bumpMap: textures.stoneWallBump,
        bumpScale: 0.035,
        color: isEven ? 0xffffff : 0xfcefd9,
        roughness: 0.84,
        metalness: 0.02,
      }),
  );
  const stoneQuoinMat = getTexMat(
    textures,
    'habibi_stone',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.habibiStoneTex,
        bumpMap: textures.stoneWallBump,
        bumpScale: 0.045,
        color: 0xffffff,
        roughness: 0.86,
        metalness: 0.03,
      }),
  );
  const roofMat = getTexMat(
    textures,
    'roof_tile',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.roofTileTex,
        bumpMap: textures.roofTileBump,
        bumpScale: 0.045,
        color: 0xffffff,
        roughness: 0.7,
        metalness: 0.04,
      }),
  );
  const awningMat = getTexMat(
    textures,
    isEven ? 'barrier_awning' : 'wood_barrier_awning',
    () =>
      new THREE.MeshStandardMaterial({
        map: isEven ? textures.stripedAwningTex : textures.woodBarrierTex,
        color: 0xffffff,
        roughness: 0.7,
        metalness: 0.04,
      }),
  );
  const snowMat = makeMat(0xf8fafc, 0.52, 0.04);

  const height = 7.4 + (variant % 3) * 1.8;
  const width = 5.4;
  const depth = 6.2;

  const plinth = new THREE.Mesh(SHARED_GEO.roundedBox, stoneQuoinMat);
  plinth.scale.set(width + 0.35, 0.5, depth + 0.35);
  plinth.position.set(0, 0.25, 0);
  group.add(plinth);

  const body = new THREE.Mesh(SHARED_GEO.roundedBox, houseMat);
  body.scale.set(width, height, depth);
  body.position.set(0, height / 2 + 0.2, 0);
  group.add(body);

  // Stone corner pilasters for authentic depth instead of flat facade
  for (const sx of [-width * 0.48, width * 0.48]) {
    for (const sz of [-depth * 0.48, depth * 0.48]) {
      const pilaster = new THREE.Mesh(SHARED_GEO.octaCylinder, stoneQuoinMat);
      pilaster.scale.set(0.32, height + 0.1, 0.32);
      pilaster.position.set(sx, height / 2 + 0.2, sz);
      group.add(pilaster);
    }
  }

  // Projecting upper cumba bay + sloped pitched terracotta roof
  const cumba = new THREE.Mesh(SHARED_GEO.roundedBox, houseMat);
  cumba.scale.set(width + 0.65, height * 0.42, depth * 0.64);
  cumba.position.set(0, height * 0.72 + 0.15, 0);
  group.add(cumba);

  const roof = new THREE.Mesh(SHARED_GEO.pyramidRoof, roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(width * 0.82, 1.9, depth * 0.82);
  roof.position.set(0, height + 1.05, 0);
  group.add(roof);

  const roofSnow = new THREE.Mesh(SHARED_GEO.pyramidRoof, snowMat);
  roofSnow.rotation.y = Math.PI / 4;
  roofSnow.scale.set(width * 0.64, 1.25, depth * 0.64);
  roofSnow.position.set(0, height + 1.48, 0);
  group.add(roofSnow);

  // Sloped ground-floor striped bazaar awning facing the street (-X)
  const awning = new THREE.Mesh(SHARED_GEO.roundedBox, awningMat);
  awning.scale.set(1.5, 0.16, depth * 0.8);
  awning.position.set(-width * 0.54, 2.85, 0);
  awning.rotation.z = 0.28;
  group.add(awning);

  const awningSnow = new THREE.Mesh(SHARED_GEO.roundedBox, snowMat);
  awningSnow.scale.set(1.52, 0.08, depth * 0.82);
  awningSnow.position.set(-width * 0.54, 2.95, 0);
  awningSnow.rotation.z = 0.28;
  group.add(awningSnow);

  // Crisp purple "Yapımcı HAKAN GÜL" mural on street-facing lower stone facade
  attachProducerMural(
    group,
    textures,
    -width * 0.5 - 0.03,
    1.62,
    0,
    -Math.PI / 2,
    4.2,
    1.04,
  );

  enableShadows(group, false, true);
  return group;
}

export function buildStoneClockTower(
  textures: ProceduralTexturePack,
): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = getTexMat(
    textures,
    'habibi_stone',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.habibiStoneTex,
        bumpMap: textures.stoneWallBump,
        bumpScale: 0.05,
        color: 0xffffff,
        roughness: 0.82,
        metalness: 0.04,
      }),
  );
  const brickMat = getTexMat(
    textures,
    'oven_brick',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.brickOvenTex,
        bumpMap: textures.stoneWallBump,
        bumpScale: 0.04,
        color: 0xffffff,
        roughness: 0.78,
        metalness: 0.04,
      }),
  );
  const roofMat = getTexMat(
    textures,
    'roof_tile',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.roofTileTex,
        bumpMap: textures.roofTileBump,
        bumpScale: 0.045,
        color: 0xffffff,
        roughness: 0.72,
        metalness: 0.05,
      }),
  );
  const clockMat = getTexMat(
    textures,
    'clock_dial',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.clockDialTex,
        color: 0xffffff,
        roughness: 0.3,
        metalness: 0.1,
      }),
  );
  const brassMat = makeMat(0xd97706, 0.25, 0.88);
  const snowMat = makeMat(0xf8fafc, 0.52, 0.04);

  // Stepped octagonal cut-stone plinth
  const base = new THREE.Mesh(SHARED_GEO.octaCylinder, stoneMat);
  base.scale.set(2.35, 0.9, 2.35);
  base.position.set(0, 0.45, 0);
  group.add(base);

  const shaft = new THREE.Mesh(SHARED_GEO.roundedBox, stoneMat);
  shaft.scale.set(2.9, 5.4, 2.9);
  shaft.position.set(0, 3.6, 0);
  group.add(shaft);

  for (const sx of [-1.36, 1.36]) {
    for (const sz of [-1.36, 1.36]) {
      const quoin = new THREE.Mesh(SHARED_GEO.octaCylinder, brickMat);
      quoin.scale.set(0.26, 5.6, 0.26);
      quoin.position.set(sx, 3.6, sz);
      group.add(quoin);
    }
  }

  const cornice = new THREE.Mesh(SHARED_GEO.octaCylinder, brickMat);
  cornice.scale.set(2.2, 0.42, 2.2);
  cornice.position.set(0, 6.45, 0);
  group.add(cornice);

  // Clock Chamber + Roman/Numeric Clock Dials
  const clockBox = new THREE.Mesh(SHARED_GEO.roundedBox, stoneMat);
  clockBox.scale.set(2.55, 2.2, 2.55);
  clockBox.position.set(0, 7.75, 0);
  group.add(clockBox);

  const dialAngles: Array<[number, number, number]> = [
    [-1.32, 7.75, -Math.PI / 2],
    [1.32, 7.75, Math.PI / 2],
    [0, 7.75, 0],
  ];
  for (const [dx, dy, ry] of dialAngles) {
    const rim = new THREE.Mesh(SHARED_GEO.torus, brassMat);
    rim.scale.set(0.74, 0.74, 0.22);
    rim.rotation.y = ry;
    rim.position.set(dx === 0 ? 0 : dx, dy, dx === 0 ? 1.32 : 0);
    group.add(rim);

    const dial = new THREE.Mesh(SHARED_GEO.circle, clockMat);
    dial.scale.setScalar(0.7);
    dial.rotation.y = ry;
    dial.position.set(
      dx === 0 ? 0 : dx + (dx < 0 ? -0.02 : 0.02),
      dy,
      dx === 0 ? 1.34 : 0,
    );
    group.add(dial);
  }

  // Conical tiled spire + snow dusting + golden finial
  const spire = new THREE.Mesh(SHARED_GEO.cone, roofMat);
  spire.scale.set(2.0, 2.5, 2.0);
  spire.position.set(0, 10.1, 0);
  group.add(spire);

  const spireSnow = new THREE.Mesh(SHARED_GEO.cone, snowMat);
  spireSnow.scale.set(1.38, 1.5, 1.38);
  spireSnow.position.set(0, 10.68, 0);
  group.add(spireSnow);

  const finial = new THREE.Mesh(SHARED_GEO.sphere, brassMat);
  finial.scale.setScalar(0.22);
  finial.position.set(0, 11.45, 0);
  group.add(finial);

  enableShadows(group, false, true);
  return group;
}

export function buildIskenderunBuilding(
  textures: ProceduralTexturePack,
  variant: number,
): THREE.Group {
  const group = new THREE.Group();
  const isEven = variant % 2 === 0;
  const wallMat = getTexMat(
    textures,
    isEven ? 'iskenderun_facade_a' : 'iskenderun_facade_b',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.iskenderunFacadeTex,
        color: isEven ? 0xffffff : 0xe0f2fe,
        roughness: 0.52,
        metalness: 0.08,
      }),
  );
  const trimMat = makeMat(0x0284c7, 0.38, 0.24);
  const awningMat = getTexMat(
    textures,
    'barrier_awning',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.stripedAwningTex,
        color: 0xffffff,
        roughness: 0.68,
        metalness: 0.04,
      }),
  );
  const snowMat = makeMat(0xf8fafc, 0.52, 0.04);

  const height = 8.0 + (variant % 3) * 2.2;
  const width = 5.2;
  const depth = 6.0;

  const body = new THREE.Mesh(SHARED_GEO.roundedBox, wallMat);
  body.scale.set(width, height, depth);
  body.position.set(0, height / 2, 0);
  group.add(body);

  const crown = new THREE.Mesh(SHARED_GEO.roundedBox, trimMat);
  crown.scale.set(width + 0.35, 0.42, depth + 0.35);
  crown.position.set(0, height + 0.2, 0);
  group.add(crown);

  const crownSnow = new THREE.Mesh(SHARED_GEO.roundedBox, snowMat);
  crownSnow.scale.set(width + 0.44, 0.22, depth + 0.44);
  crownSnow.position.set(0, height + 0.44, 0);
  group.add(crownSnow);

  const awning = new THREE.Mesh(SHARED_GEO.roundedBox, awningMat);
  awning.scale.set(1.4, 0.14, depth * 0.78);
  awning.position.set(-width * 0.54, 2.75, 0);
  awning.rotation.z = 0.26;
  group.add(awning);

  attachProducerMural(
    group,
    textures,
    -width * 0.5 - 0.03,
    1.58,
    0,
    -Math.PI / 2,
    4.0,
    1.0,
  );

  enableShadows(group, false, true);
  return group;
}

export function buildRiverRailing(
  textures: ProceduralTexturePack,
  length: number,
): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = getTexMat(
    textures,
    'habibi_stone',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.habibiStoneTex,
        bumpMap: textures.stoneWallBump,
        bumpScale: 0.04,
        color: 0xffffff,
        roughness: 0.84,
        metalness: 0.04,
      }),
  );
  const ironMat = makeMat(0x1e293b, 0.38, 0.75);
  const brassMat = makeMat(0xd97706, 0.28, 0.85);

  // Low cut-stone river parapet curb
  const curb = new THREE.Mesh(SHARED_GEO.roundedBox, stoneMat);
  curb.scale.set(0.42, 0.34, length);
  curb.position.set(0, 0.17, 0);
  group.add(curb);

  // Top & mid cylindrical wrought-iron handrails
  for (const ry of [0.68, 1.05]) {
    const rail = new THREE.Mesh(SHARED_GEO.cylinder, ironMat);
    rail.rotation.x = Math.PI / 2;
    rail.scale.set(0.045, length, 0.045);
    rail.position.set(0, ry, 0);
    group.add(rail);
  }

  // Stone balustrade posts & brass finials along chunk
  const postCount = 5;
  for (let i = 0; i < postCount; i++) {
    const pz = -length * 0.44 + (i / (postCount - 1)) * length * 0.88;
    const post = new THREE.Mesh(SHARED_GEO.octaCylinder, stoneMat);
    post.scale.set(0.18, 1.12, 0.18);
    post.position.set(0, 0.56, pz);
    group.add(post);

    const ball = new THREE.Mesh(SHARED_GEO.sphere, brassMat);
    ball.scale.setScalar(0.1);
    ball.position.set(0, 1.18, pz);
    group.add(ball);
  }

  enableShadows(group, false, true);
  return group;
}

export function buildDistantShoreline(
  textures: ProceduralTexturePack,
  chunkLength: number,
  seed: number,
): THREE.Group {
  const group = new THREE.Group();
  const shoreStoneMat = getTexMat(
    textures,
    'shore_stone',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.habibiStoneTex,
        color: 0xd6c3a8,
        roughness: 0.9,
        metalness: 0.02,
      }),
  );
  const hillMat = makeMat(0x6e846a, 0.94, 0.0);
  const midMountainMat = makeMat(0x687b8f, 0.96, 0.0);
  const distantMountainMat = makeMat(0x8295ab, 0.96, 0.0);
  const houseMat = getTexMat(
    textures,
    'shore_house',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.antakyaHouseTex,
        color: 0xf7ead8,
        roughness: 0.88,
      }),
  );
  const roofMat = getTexMat(
    textures,
    'roof_tile',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.roofTileTex,
        color: 0xffffff,
        roughness: 0.78,
      }),
  );
  const snowMat = makeMat(0xf1f5f9, 0.65, 0.02);

  // Opposite embankment wall & lush rolling bank rooted below water surface (y = -0.22)
  const bankWall = new THREE.Mesh(SHARED_GEO.roundedBox, shoreStoneMat);
  bankWall.scale.set(2.4, 1.6, chunkLength + 0.6);
  bankWall.position.set(-28, 0.35, 0);
  group.add(bankWall);

  const bankHill = new THREE.Mesh(SHARED_GEO.sphere, hillMat);
  bankHill.scale.set(10.5, 4.2, chunkLength * 0.56);
  bankHill.position.set(-37.5, -0.1, 0);
  group.add(bankHill);

  // Organic multi-lobe Amanos mountain range along far left horizon (no sharp cone hats)
  const ridgeBase = new THREE.Mesh(SHARED_GEO.icosahedron, midMountainMat);
  ridgeBase.scale.set(18, 9.5 + (seed % 3) * 2.5, 16);
  ridgeBase.rotation.set(0.2, seed * 0.8, 0.15);
  ridgeBase.position.set(-54 - (seed % 2) * 5, 1.8, (seed % 3 - 1) * 3);
  group.add(ridgeBase);

  const ridgePeak = new THREE.Mesh(SHARED_GEO.icosahedron, distantMountainMat);
  ridgePeak.scale.set(14, 11.5 + (seed % 4) * 2.4, 14);
  ridgePeak.rotation.set(0.15, seed * 1.3 + 0.6, -0.12);
  ridgePeak.position.set(-64 - (seed % 2) * 4, 3.2, -seed % 4);
  group.add(ridgePeak);

  const snowCap = new THREE.Mesh(SHARED_GEO.icosahedron, snowMat);
  snowCap.scale.set(8.2, 3.4, 8.2);
  snowCap.rotation.set(0.12, seed * 1.3 + 0.6, -0.1);
  snowCap.position.set(-64 - (seed % 2) * 4, 9.6 + (seed % 4) * 1.2, -seed % 4);
  group.add(snowCap);

  // Distant riverside houses on opposite bank for rich depth
  for (let h = 0; h < 2; h++) {
    const hz = -7 + h * 13;
    const hBody = new THREE.Mesh(SHARED_GEO.roundedBox, houseMat);
    hBody.scale.set(3.4, 3.6 + ((seed + h) % 2) * 1.2, 4.2);
    hBody.position.set(-32.5, 2.2, hz);
    group.add(hBody);

    const hRoof = new THREE.Mesh(SHARED_GEO.pyramidRoof, roofMat);
    hRoof.rotation.y = Math.PI / 4;
    hRoof.scale.set(3.0, 1.4, 3.6);
    hRoof.position.set(-32.5, 4.6 + ((seed + h) % 2) * 0.6, hz);
    group.add(hRoof);
  }

  // Far right horizon hills & distant town silhouettes so the right side melts naturally into mountains
  const rightFoothill = new THREE.Mesh(SHARED_GEO.sphere, hillMat);
  rightFoothill.scale.set(12.5, 4.4, chunkLength * 0.56);
  rightFoothill.position.set(39, -0.6, 0);
  group.add(rightFoothill);

  const rightHill = new THREE.Mesh(SHARED_GEO.icosahedron, midMountainMat);
  rightHill.scale.set(22, 9.6 + (seed % 3) * 2.0, 20);
  rightHill.rotation.set(0.18, seed * 0.9, 0.1);
  rightHill.position.set(58 + (seed % 2) * 5, 0.8, (seed % 2) * 4);
  group.add(rightHill);

  const rightSnow = new THREE.Mesh(SHARED_GEO.icosahedron, snowMat);
  rightSnow.scale.set(11.0, 3.3, 10.5);
  rightSnow.rotation.set(0.14, seed * 0.9, 0.08);
  rightSnow.position.set(58 + (seed % 2) * 5, 8.2 + (seed % 3) * 1.1, (seed % 2) * 4);
  group.add(rightSnow);

  for (let b = 0; b < 2; b++) {
    const bz = -6 + b * 12;
    const bh = 4.8 + ((seed + b) % 3) * 1.4;
    const bBody = new THREE.Mesh(SHARED_GEO.roundedBox, houseMat);
    bBody.scale.set(4.2, bh, 4.6);
    bBody.position.set(29 + (b % 2) * 3.5, bh * 0.5, bz);
    group.add(bBody);

    const bRoof = new THREE.Mesh(SHARED_GEO.pyramidRoof, roofMat);
    bRoof.rotation.y = Math.PI / 4;
    bRoof.scale.set(3.6, 1.5, 3.8);
    bRoof.position.set(29 + (b % 2) * 3.5, bh + 0.72, bz);
    group.add(bRoof);
  }

  return group;
}

export function buildCoastalLamp(): THREE.Group {
  const group = new THREE.Group();
  const poleMat = makeMat(0x1e293b, 0.4, 0.75);
  const bulbMat = makeMat(0xfef9c3, 0.2, 0.1, {
    emissive: 0xfde047,
    emissiveIntensity: 0.85,
  });

  const base = new THREE.Mesh(SHARED_GEO.cylinder, poleMat);
  base.scale.set(0.2, 0.48, 0.2);
  base.position.set(0, 0.24, 0);
  group.add(base);

  const pole = new THREE.Mesh(SHARED_GEO.cylinder, poleMat);
  pole.scale.set(0.07, 4.6, 0.07);
  pole.position.set(0, 2.5, 0);
  group.add(pole);

  const arm = new THREE.Mesh(SHARED_GEO.capsule, poleMat);
  arm.rotation.z = Math.PI / 2;
  arm.scale.set(0.045, 0.46, 0.045);
  arm.position.set(0.35, 4.75, 0);
  group.add(arm);

  const globe = new THREE.Mesh(SHARED_GEO.sphere, bulbMat);
  globe.scale.set(0.22, 0.22, 0.22);
  globe.position.set(0.7, 4.6, 0);
  group.add(globe);

  enableShadows(group, false, false);
  return group;
}

export function buildSkyDome(): {
  mesh: THREE.Mesh;
  material: THREE.ShaderMaterial;
} {
  const geo = new THREE.SphereGeometry(185, 24, 16);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x3b4d7a) },
      horizonColor: { value: new THREE.Color(0xf4a261) },
    },
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      varying vec3 vWorldPosition;
      void main() {
        float h = clamp(normalize(vWorldPosition).y, 0.0, 1.0);
        vec3 col = mix(horizonColor, topColor, pow(h, 0.55));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  return { mesh, material };
}

export function buildCloudCluster(): THREE.Group {
  const group = new THREE.Group();
  const cloudMat = makeMat(0xfffaf2, 0.95, 0.0, {
    transparent: true,
    opacity: 0.82,
    fog: false,
  });
  const puffs: Array<[number, number, number, number]> = [
    [0, 0, 0, 2.2],
    [-2.0, -0.3, 0.2, 1.55],
    [2.1, -0.25, -0.2, 1.65],
    [0.8, 0.65, 0.3, 1.45],
  ];
  for (const [x, y, z, r] of puffs) {
    const puff = new THREE.Mesh(SHARED_GEO.sphere, cloudMat);
    puff.scale.set(r * 1.35, r * 0.72, r);
    puff.position.set(x, y, z);
    group.add(puff);
  }
  return group;
}

export function buildFestivePineTree(): THREE.Group {
  const group = new THREE.Group();
  const trunkMat = makeMat(0x5c3a21, 0.86, 0.04);
  const pineMat = makeMat(0x166534, 0.78, 0.04);
  const snowMat = makeMat(0xf8fafc, 0.45, 0.04);
  const starMat = makeMat(0xfde047, 0.25, 0.6, {
    emissive: 0xfacc15,
    emissiveIntensity: 0.65,
  });
  const bulbMats = [
    makeMat(0xef4444, 0.25, 0.3, { emissive: 0xdc2626, emissiveIntensity: 0.65 }),
    makeMat(0xfacc15, 0.25, 0.3, { emissive: 0xeab308, emissiveIntensity: 0.65 }),
    makeMat(0x38bdf8, 0.25, 0.3, { emissive: 0x0284c7, emissiveIntensity: 0.65 }),
  ];

  const trunk = new THREE.Mesh(SHARED_GEO.cylinder, trunkMat);
  trunk.scale.set(0.22, 0.9, 0.22);
  trunk.position.set(0, 0.45, 0);
  group.add(trunk);

  const tiers = [
    { y: 1.45, r: 1.15, h: 1.35 },
    { y: 2.35, r: 0.9, h: 1.15 },
    { y: 3.15, r: 0.64, h: 0.95 },
  ];
  tiers.forEach((t, ti) => {
    const cone = new THREE.Mesh(SHARED_GEO.cone, pineMat);
    cone.scale.set(t.r, t.h, t.r);
    cone.position.set(0, t.y, 0);
    group.add(cone);

    const snowCone = new THREE.Mesh(SHARED_GEO.cone, snowMat);
    snowCone.scale.set(t.r * 0.62, t.h * 0.42, t.r * 0.62);
    snowCone.position.set(0, t.y + t.h * 0.32, 0);
    group.add(snowCone);

    const bulbCount = 5 - ti;
    for (let b = 0; b < bulbCount; b++) {
      const angle = (b / bulbCount) * Math.PI * 2 + ti * 0.7;
      const bulb = new THREE.Mesh(
        SHARED_GEO.sphere,
        bulbMats[(b + ti) % bulbMats.length],
      );
      bulb.scale.setScalar(0.095);
      bulb.position.set(
        Math.cos(angle) * (t.r * 0.72),
        t.y - t.h * 0.26,
        Math.sin(angle) * (t.r * 0.72),
      );
      group.add(bulb);
    }
  });

  const star = new THREE.Mesh(SHARED_GEO.sphere, starMat);
  star.scale.set(0.18, 0.22, 0.08);
  star.position.set(0, 3.82, 0);
  group.add(star);

  enableShadows(group, false, true);
  return group;
}

// ---------- POLICE OFFICER, POLICE DOG, TRAMPOLINE & VERTICAL SETPIECES ----------

export interface PoliceRig {
  root: THREE.Group;
  visual: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
}

export interface PoliceDogRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  tail: THREE.Group;
  frontLeftLeg: THREE.Group;
  frontRightLeg: THREE.Group;
  backLeftLeg: THREE.Group;
  backRightLeg: THREE.Group;
}

export interface TrampolineRig {
  group: THREE.Group;
  pad: THREE.Mesh;
}

export function buildPoliceOfficerRig(
  textures: ProceduralTexturePack,
): PoliceRig {
  const root = new THREE.Group();
  const visual = new THREE.Group();
  root.add(visual);

  const navyMat = makeMat(0x1e3a5f, 0.62, 0.1);
  const darkNavyMat = makeMat(0x0f172a, 0.7, 0.12);
  const skinMat = makeMat(0xebb992, 0.62, 0.02);
  const goldMat = makeMat(0xfacc15, 0.24, 0.85);
  const neonMat = makeMat(0x38bdf8, 0.35, 0.25, {
    emissive: 0x0284c7,
    emissiveIntensity: 0.4,
  });
  const bootMat = makeMat(0x111827, 0.55, 0.2);

  // Legs
  const buildLeg = (xPos: number) => {
    const hip = new THREE.Group();
    hip.position.set(xPos, 0.84, 0);

    const thigh = new THREE.Mesh(SHARED_GEO.capsule, darkNavyMat);
    thigh.scale.set(0.24, 0.26, 0.24);
    thigh.position.set(0, -0.2, 0);
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.4, 0);
    hip.add(knee);

    const shin = new THREE.Mesh(SHARED_GEO.capsule, darkNavyMat);
    shin.scale.set(0.2, 0.24, 0.2);
    shin.position.set(0, -0.18, 0);
    knee.add(shin);

    const boot = new THREE.Mesh(SHARED_GEO.roundedBox, bootMat);
    boot.scale.set(0.24, 0.16, 0.36);
    boot.position.set(0, -0.37, -0.05);
    knee.add(boot);

    return { hip, knee };
  };

  const leftL = buildLeg(-0.19);
  const rightL = buildLeg(0.19);
  visual.add(leftL.hip);
  visual.add(rightL.hip);

  // Torso (broad municipal Zabıta / Police coat + reflective stripe + badge)
  const torso = new THREE.Group();
  torso.position.set(0, 1.18, 0);
  visual.add(torso);

  const jacket = new THREE.Mesh(SHARED_GEO.capsule, navyMat);
  jacket.scale.set(0.68, 0.44, 0.46);
  torso.add(jacket);

  const belt = new THREE.Mesh(SHARED_GEO.cylinder, darkNavyMat);
  belt.scale.set(0.37, 0.11, 0.26);
  belt.position.set(0, -0.22, 0);
  torso.add(belt);

  const buckle = new THREE.Mesh(SHARED_GEO.roundedBox, goldMat);
  buckle.scale.set(0.12, 0.08, 0.06);
  buckle.position.set(0, -0.22, -0.25);
  torso.add(buckle);

  const reflector = new THREE.Mesh(SHARED_GEO.cylinder, neonMat);
  reflector.scale.set(0.36, 0.07, 0.25);
  reflector.position.set(0, 0.04, 0);
  torso.add(reflector);

  const badge = new THREE.Mesh(SHARED_GEO.sphere, goldMat);
  badge.scale.set(0.08, 0.1, 0.04);
  badge.position.set(0.14, 0.16, -0.23);
  torso.add(badge);

  // Head + Peaked Zabıta/Police Cap + Mustache
  const head = new THREE.Group();
  head.position.set(0, 0.48, 0);
  torso.add(head);

  const skull = new THREE.Mesh(SHARED_GEO.sphere, skinMat);
  skull.scale.set(0.27, 0.3, 0.27);
  skull.position.set(0, 0.14, 0);
  head.add(skull);

  const hairBack = new THREE.Mesh(SHARED_GEO.sphere, darkNavyMat);
  hairBack.scale.set(0.28, 0.24, 0.25);
  hairBack.position.set(0, 0.17, 0.045);
  head.add(hairBack);

  const faceMat = getTexMat(
    textures,
    'police_face',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.characterTextures.furkan.faceTex,
        color: 0xffffff,
        roughness: 0.56,
        metalness: 0.02,
      }),
  );
  const faceMesh = new THREE.Mesh(SHARED_GEO.facePatch, faceMat);
  faceMesh.scale.set(0.27, 0.29, 0.27);
  faceMesh.position.set(0, 0.12, 0);
  head.add(faceMesh);

  const mustache = new THREE.Mesh(SHARED_GEO.capsule, darkNavyMat);
  mustache.rotation.z = Math.PI / 2;
  mustache.scale.set(0.04, 0.11, 0.04);
  mustache.position.set(0, 0.06, -0.26);
  head.add(mustache);

  const capCrown = new THREE.Mesh(SHARED_GEO.cylinder, navyMat);
  capCrown.scale.set(0.3, 0.16, 0.3);
  capCrown.position.set(0, 0.38, 0);
  head.add(capCrown);

  const capBand = new THREE.Mesh(SHARED_GEO.cylinder, goldMat);
  capBand.scale.set(0.28, 0.04, 0.28);
  capBand.position.set(0, 0.31, 0);
  head.add(capBand);

  const capVisor = new THREE.Mesh(SHARED_GEO.roundedBox, darkNavyMat);
  capVisor.scale.set(0.34, 0.04, 0.22);
  capVisor.position.set(0, 0.29, -0.22);
  capVisor.rotation.x = 0.18;
  head.add(capVisor);

  const capCrest = new THREE.Mesh(SHARED_GEO.sphere, goldMat);
  capCrest.scale.set(0.06, 0.07, 0.03);
  capCrest.position.set(0, 0.39, -0.29);
  head.add(capCrest);

  // Arms with rounded shoulder/elbow caps anchored into jacket shoulders
  const buildArm = (xPos: number) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(xPos, 0.23, 0);

    const sCap = new THREE.Mesh(SHARED_GEO.sphere, navyMat);
    sCap.scale.setScalar(0.1);
    shoulder.add(sCap);

    const upper = new THREE.Mesh(SHARED_GEO.capsule, navyMat);
    upper.scale.set(0.18, 0.22, 0.18);
    upper.position.set(0, -0.17, 0);
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.34, 0);
    shoulder.add(elbow);

    const eCap = new THREE.Mesh(SHARED_GEO.sphere, navyMat);
    eCap.scale.setScalar(0.082);
    elbow.add(eCap);

    const forearm = new THREE.Mesh(SHARED_GEO.capsule, navyMat);
    forearm.scale.set(0.15, 0.2, 0.15);
    forearm.position.set(0, -0.14, 0);
    elbow.add(forearm);

    const hand = new THREE.Mesh(SHARED_GEO.sphere, skinMat);
    hand.scale.setScalar(0.08);
    hand.position.set(0, -0.3, 0);
    elbow.add(hand);

    return { shoulder, elbow };
  };

  const leftA = buildArm(-0.33);
  const rightA = buildArm(0.33);
  torso.add(leftA.shoulder);
  torso.add(rightA.shoulder);

  // Whistle/baton in right hand
  const baton = new THREE.Mesh(SHARED_GEO.cylinder, darkNavyMat);
  baton.rotation.x = Math.PI / 2;
  baton.scale.set(0.035, 0.42, 0.035);
  baton.position.set(0, -0.32, -0.16);
  rightA.elbow.add(baton);

  visual.scale.setScalar(1.06);
  enableShadows(root, true, true);

  return {
    root,
    visual,
    torso,
    head,
    leftArm: leftA.shoulder,
    rightArm: rightA.shoulder,
    leftElbow: leftA.elbow,
    rightElbow: rightA.elbow,
    leftLeg: leftL.hip,
    rightLeg: rightL.hip,
    leftKnee: leftL.knee,
    rightKnee: rightL.knee,
  };
}

export function buildPoliceDogRig(): PoliceDogRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.set(0, 0.48, 0);
  root.add(body);

  const furMat = makeMat(0xb47b44, 0.78, 0.03);
  const saddleMat = makeMat(0x27272a, 0.82, 0.04);
  const vestMat = makeMat(0x1d4ed8, 0.55, 0.15);
  const stripeMat = makeMat(0xfacc15, 0.35, 0.4, {
    emissive: 0xeab308,
    emissiveIntensity: 0.3,
  });
  const noseMat = makeMat(0x09090b, 0.35, 0.2);

  // Dog torso + tactical K9 harness
  const chest = new THREE.Mesh(SHARED_GEO.capsule, furMat);
  chest.rotation.x = Math.PI / 2;
  chest.scale.set(0.36, 0.46, 0.34);
  body.add(chest);

  const darkBack = new THREE.Mesh(SHARED_GEO.roundedBox, saddleMat);
  darkBack.scale.set(0.34, 0.18, 0.54);
  darkBack.position.set(0, 0.11, 0.04);
  body.add(darkBack);

  const vest = new THREE.Mesh(SHARED_GEO.roundedBox, vestMat);
  vest.scale.set(0.39, 0.26, 0.42);
  vest.position.set(0, 0.04, -0.02);
  body.add(vest);

  const vestStripe = new THREE.Mesh(SHARED_GEO.box, stripeMat);
  vestStripe.scale.set(0.41, 0.06, 0.38);
  vestStripe.position.set(0, 0.05, -0.02);
  body.add(vestStripe);

  // Head + Snout + Pointed K9 Ears
  const head = new THREE.Group();
  head.position.set(0, 0.22, -0.44);
  body.add(head);

  const skull = new THREE.Mesh(SHARED_GEO.sphere, furMat);
  skull.scale.set(0.18, 0.17, 0.2);
  head.add(skull);

  const snout = new THREE.Mesh(SHARED_GEO.capsule, saddleMat);
  snout.rotation.x = Math.PI / 2;
  snout.scale.set(0.11, 0.14, 0.1);
  snout.position.set(0, -0.04, -0.2);
  head.add(snout);

  const nose = new THREE.Mesh(SHARED_GEO.sphere, noseMat);
  nose.scale.setScalar(0.045);
  nose.position.set(0, -0.02, -0.31);
  head.add(nose);

  for (const ex of [-0.1, 0.1]) {
    const ear = new THREE.Mesh(SHARED_GEO.cone, saddleMat);
    ear.scale.set(0.06, 0.17, 0.05);
    ear.position.set(ex, 0.2, 0.02);
    ear.rotation.z = ex < 0 ? 0.14 : -0.14;
    head.add(ear);

    const eye = new THREE.Mesh(SHARED_GEO.sphere, noseMat);
    eye.scale.setScalar(0.026);
    eye.position.set(ex * 0.85, 0.05, -0.15);
    head.add(eye);
  }

  // Tail
  const tail = new THREE.Group();
  tail.position.set(0, 0.1, 0.42);
  body.add(tail);

  const tailMesh = new THREE.Mesh(SHARED_GEO.capsule, saddleMat);
  tailMesh.rotation.x = 0.72;
  tailMesh.scale.set(0.06, 0.26, 0.06);
  tailMesh.position.set(0, 0.12, 0.14);
  tail.add(tailMesh);

  // 4 Animated Legs
  const buildDogLeg = (lx: number, lz: number) => {
    const leg = new THREE.Group();
    leg.position.set(lx, -0.1, lz);

    const limb = new THREE.Mesh(SHARED_GEO.capsule, furMat);
    limb.scale.set(0.095, 0.22, 0.095);
    limb.position.set(0, -0.17, 0);
    leg.add(limb);

    const paw = new THREE.Mesh(SHARED_GEO.sphere, noseMat);
    paw.scale.set(0.065, 0.045, 0.085);
    paw.position.set(0, -0.35, -0.02);
    leg.add(paw);

    body.add(leg);
    return leg;
  };

  const frontLeftLeg = buildDogLeg(-0.14, -0.28);
  const frontRightLeg = buildDogLeg(0.14, -0.28);
  const backLeftLeg = buildDogLeg(-0.14, 0.28);
  const backRightLeg = buildDogLeg(0.14, 0.28);

  enableShadows(root, true, true);
  return {
    root,
    body,
    head,
    tail,
    frontLeftLeg,
    frontRightLeg,
    backLeftLeg,
    backRightLeg,
  };
}

export function buildTrampolineModel(): TrampolineRig {
  const group = new THREE.Group();
  const frameMat = makeMat(0x1e293b, 0.35, 0.78);
  const springMat = makeMat(0xfacc15, 0.22, 0.88, {
    emissive: 0xd97706,
    emissiveIntensity: 0.3,
  });
  const rimMat = makeMat(0xef4444, 0.45, 0.12);
  const padMat = makeMat(0x06b6d4, 0.32, 0.12, {
    emissive: 0x0284c7,
    emissiveIntensity: 0.42,
  });
  const arrowMat = makeMat(0xfef08a, 0.25, 0.15, {
    emissive: 0xfacc15,
    emissiveIntensity: 0.75,
  });

  // Heavy steel base ring resting on road
  const baseRing = new THREE.Mesh(SHARED_GEO.torus, frameMat);
  baseRing.rotation.x = Math.PI / 2;
  baseRing.scale.set(1.06, 1.06, 0.36);
  baseRing.position.set(0, 0.08, 0);
  group.add(baseRing);

  // 4 golden coil springs lifting the bounce deck
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const spring = new THREE.Mesh(SHARED_GEO.cylinder, springMat);
    spring.scale.set(0.12, 0.28, 0.12);
    spring.position.set(Math.cos(a) * 0.82, 0.22, Math.sin(a) * 0.82);
    group.add(spring);
  }

  // Red safety bumper collar
  const safetyRim = new THREE.Mesh(SHARED_GEO.torus, rimMat);
  safetyRim.rotation.x = Math.PI / 2;
  safetyRim.scale.set(1.04, 1.04, 0.48);
  safetyRim.position.set(0, 0.36, 0);
  group.add(safetyRim);

  // Cyan springy bounce mat (animates squash/rebound on launch)
  const pad = new THREE.Mesh(SHARED_GEO.cylinder, padMat);
  pad.scale.set(0.96, 0.12, 0.96);
  pad.position.set(0, 0.36, 0);
  group.add(pad);

  // Bright upward chevron ring on pad top
  const chevronRing = new THREE.Mesh(SHARED_GEO.torus, arrowMat);
  chevronRing.rotation.x = Math.PI / 2;
  chevronRing.scale.set(0.56, 0.56, 0.22);
  chevronRing.position.set(0, 0.43, 0);
  group.add(chevronRing);

  enableShadows(group, true, true);
  return { group, pad };
}

export function buildOverpassModel(
  textures: ProceduralTexturePack,
  rampLane: number,
  deckLanes: readonly [number, number],
): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = getTexMat(
    textures,
    'habibi_stone',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.habibiStoneTex,
        bumpMap: textures.stoneWallBump,
        bumpScale: 0.04,
        color: 0xffffff,
        roughness: 0.84,
        metalness: 0.04,
      }),
  );
  const deckMat = getTexMat(
    textures,
    'sidewalk_tile',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.sidewalkTex,
        bumpMap: textures.sidewalkBump,
        bumpScale: 0.035,
        color: 0xfef3c7,
        roughness: 0.72,
        metalness: 0.05,
      }),
  );
  const railMat = makeMat(0x1e293b, 0.4, 0.75);
  const chevronMat = getTexMat(
    textures,
    'speed_pad',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.speedPadTex,
        emissive: 0x0ea5e9,
        emissiveMap: textures.speedPadTex,
        emissiveIntensity: 0.55,
        roughness: 0.3,
        metalness: 0.2,
      }),
  );
  const goldTrimMat = makeMat(0xf59e0b, 0.3, 0.65);

  const deckHeight = 2.75;
  const minDeckX = LANE_X_POSITIONS[deckLanes[0]] - 1.24;
  const maxDeckX = LANE_X_POSITIONS[deckLanes[1]] + 1.24;
  const deckWidth = maxDeckX - minDeckX;
  const deckCenterX = (minDeckX + maxDeckX) * 0.5;

  // Elevated Deck spanning z = +8 down to z = -8 (16m long) at top y = 2.75m
  const deckSlab = new THREE.Mesh(SHARED_GEO.roundedBox, deckMat);
  deckSlab.scale.set(deckWidth, 0.34, 16.0);
  deckSlab.position.set(deckCenterX, deckHeight - 0.17, 0);
  group.add(deckSlab);

  // Side trim beams & safety handrails along deck edges
  for (const edgeX of [minDeckX + 0.08, maxDeckX - 0.08]) {
    const beam = new THREE.Mesh(SHARED_GEO.box, goldTrimMat);
    beam.scale.set(0.14, 0.18, 16.0);
    beam.position.set(edgeX, deckHeight - 0.26, 0);
    group.add(beam);

    const topRail = new THREE.Mesh(SHARED_GEO.cylinder, railMat);
    topRail.rotation.x = Math.PI / 2;
    topRail.scale.set(0.04, 16.0, 0.04);
    topRail.position.set(edgeX, deckHeight + 0.76, 0);
    group.add(topRail);

    for (let pz = -7.2; pz <= 7.2; pz += 3.6) {
      const post = new THREE.Mesh(SHARED_GEO.cylinder, railMat);
      post.scale.set(0.05, 0.78, 0.05);
      post.position.set(edgeX, deckHeight + 0.38, pz);
      group.add(post);
    }
  }

  // Supporting outer & divider piers (placed strictly outside lane centers so lanes below remain open)
  const pierOuterX = minDeckX < -3.0 ? -4.15 : 4.15;
  const pierInnerX = minDeckX < -3.0 ? 1.3 : -1.3;
  for (const pz of [-6.8, 0, 6.8]) {
    const outerPier = new THREE.Mesh(SHARED_GEO.octaCylinder, stoneMat);
    outerPier.scale.set(0.32, deckHeight - 0.15, 0.32);
    outerPier.position.set(pierOuterX, (deckHeight - 0.15) * 0.5, pz);
    group.add(outerPier);

    const innerPier = new THREE.Mesh(SHARED_GEO.cylinder, railMat);
    innerPier.scale.set(0.14, deckHeight - 0.15, 0.14);
    innerPier.position.set(pierInnerX, (deckHeight - 0.15) * 0.5, pz);
    group.add(innerPier);
  }

  // Walkable Front Ramp from z = +14 (y = 0) up to z = +8 (y = 2.75) on rampLane
  const rampX = LANE_X_POSITIONS[rampLane];
  const rampLen = Math.hypot(6.0, deckHeight);
  const rampAngle = Math.atan2(deckHeight, 6.0);

  const rampMesh = new THREE.Mesh(SHARED_GEO.roundedBox, chevronMat);
  rampMesh.scale.set(2.35, 0.24, rampLen);
  rampMesh.position.set(rampX, deckHeight * 0.5 - 0.12, 11.0);
  rampMesh.rotation.x = rampAngle;
  group.add(rampMesh);

  for (const rx of [rampX - 1.16, rampX + 1.16]) {
    const curb = new THREE.Mesh(SHARED_GEO.box, goldTrimMat);
    curb.scale.set(0.12, 0.28, rampLen);
    curb.position.set(rx, deckHeight * 0.5 - 0.06, 11.0);
    curb.rotation.x = rampAngle;
    group.add(curb);
  }

  enableShadows(group, false, true);
  return group;
}

export function buildUnderpassTunnelModel(
  textures: ProceduralTexturePack,
): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = getTexMat(
    textures,
    'habibi_stone',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.habibiStoneTex,
        bumpMap: textures.stoneWallBump,
        bumpScale: 0.045,
        color: 0xd6c7b2,
        roughness: 0.86,
        metalness: 0.04,
      }),
  );
  const darkVaultMat = makeMat(0x292524, 0.9, 0.04);
  const brassMat = makeMat(0xd97706, 0.3, 0.82);
  const lanternMat = makeMat(0xfde68a, 0.2, 0.2, {
    emissive: 0xf59e0b,
    emissiveIntensity: 1.15,
  });
  const snowMat = makeMat(0xf8fafc, 0.54, 0.04);

  const tunnelLen = 24.0;
  // Side cut-stone tunnel walls just outside the 3 road lanes
  for (const sx of [-5.0, 5.0]) {
    const wall = new THREE.Mesh(SHARED_GEO.roundedBox, stoneMat);
    wall.scale.set(1.15, 4.4, tunnelLen);
    wall.position.set(sx, 2.2, 0);
    group.add(wall);

    // Interior stone buttress ribs & warm glowing sconce lanterns
    for (let lz = -9.6; lz <= 9.6; lz += 4.8) {
      const rib = new THREE.Mesh(SHARED_GEO.roundedBox, darkVaultMat);
      rib.scale.set(0.32, 4.3, 0.45);
      rib.position.set(sx < 0 ? sx + 0.55 : sx - 0.55, 2.15, lz);
      group.add(rib);

      const bracket = new THREE.Mesh(SHARED_GEO.box, brassMat);
      bracket.scale.set(0.24, 0.08, 0.08);
      bracket.position.set(sx < 0 ? sx + 0.68 : sx - 0.68, 2.85, lz);
      group.add(bracket);

      const bulb = new THREE.Mesh(SHARED_GEO.sphere, lanternMat);
      bulb.scale.set(0.16, 0.2, 0.16);
      bulb.position.set(sx < 0 ? sx + 0.74 : sx - 0.74, 2.68, lz);
      group.add(bulb);
    }

    // Crisp purple "Yapımcı HAKAN GÜL" mural on tunnel inner stone wall
    attachProducerMural(
      group,
      textures,
      sx < 0 ? sx + 0.6 : sx - 0.6,
      2.2,
      0,
      sx < 0 ? Math.PI / 2 : -Math.PI / 2,
      4.3,
      1.08,
    );
  }

  // Thick vaulted ceiling slab & overhead ribbed stone arches (clear height y = 4.4m)
  const roofSlab = new THREE.Mesh(SHARED_GEO.roundedBox, darkVaultMat);
  roofSlab.scale.set(11.2, 0.65, tunnelLen);
  roofSlab.position.set(0, 4.65, 0);
  group.add(roofSlab);

  const roofTopStone = new THREE.Mesh(SHARED_GEO.roundedBox, stoneMat);
  roofTopStone.scale.set(11.6, 0.45, tunnelLen + 0.4);
  roofTopStone.position.set(0, 5.1, 0);
  group.add(roofTopStone);

  const roofSnow = new THREE.Mesh(SHARED_GEO.box, snowMat);
  roofSnow.scale.set(11.4, 0.14, tunnelLen + 0.2);
  roofSnow.position.set(0, 5.38, 0);
  group.add(roofSnow);

  // Entry (+12) & Exit (-12) curved stone portal arches
  for (const pz of [-11.8, 11.8]) {
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      const a = Math.PI * 0.1 + t * Math.PI * 0.8;
      const ax = Math.cos(a) * 4.75;
      const ay = 2.3 + Math.sin(a) * 2.35;
      const keystone = new THREE.Mesh(SHARED_GEO.roundedBox, stoneMat);
      keystone.scale.set(1.05, 0.7, 0.9);
      keystone.position.set(ax, ay, pz);
      keystone.rotation.z = a - Math.PI / 2;
      group.add(keystone);
    }
  }

  enableShadows(group, false, true);
  return group;
}

export function buildStoneRiverBridgeModel(
  textures: ProceduralTexturePack,
  raisedLane: number,
): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = getTexMat(
    textures,
    'habibi_stone',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.habibiStoneTex,
        bumpMap: textures.stoneWallBump,
        bumpScale: 0.045,
        color: 0xffffff,
        roughness: 0.84,
        metalness: 0.04,
      }),
  );
  const deckMat = getTexMat(
    textures,
    'stone_road',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.stoneRoadTex,
        bumpMap: textures.stoneRoadBump,
        bumpScale: 0.04,
        color: 0xfff8ed,
        roughness: 0.78,
        metalness: 0.04,
      }),
  );
  const raisedMat = getTexMat(
    textures,
    'sidewalk_tile',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.sidewalkTex,
        bumpMap: textures.sidewalkBump,
        bumpScale: 0.035,
        color: 0xfef3c7,
        roughness: 0.72,
        metalness: 0.05,
      }),
  );
  const riverMat = getTexMat(
    textures,
    'bridge_river_water',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.seaWaterTex,
        bumpMap: textures.seaWaterBump,
        bumpScale: 0.05,
        color: 0x38bdf8,
        roughness: 0.16,
        metalness: 0.3,
      }),
  );
  const brassMat = makeMat(0xd97706, 0.28, 0.84);
  const snowMat = makeMat(0xf8fafc, 0.52, 0.04);

  const deckHeight = 0.42;
  const raisedHeight = 1.08;

  // Cross-river shimmering water channel flowing beneath the stone bridge arches
  const waterStrip = new THREE.Mesh(SHARED_GEO.plane, riverMat);
  waterStrip.rotation.x = -Math.PI / 2;
  waterStrip.scale.set(68, 13.5, 1);
  waterStrip.position.set(0, 0.04, 0);
  group.add(waterStrip);

  // Main Bridge Road Deck (flat middle z = -8..+8 at y = 0.42 + 3m sloped approaches)
  const centerDeck = new THREE.Mesh(SHARED_GEO.roundedBox, deckMat);
  centerDeck.scale.set(9.2, 0.38, 16.0);
  centerDeck.position.set(0, deckHeight - 0.19, 0);
  group.add(centerDeck);

  const slopeAngle = Math.atan2(deckHeight, 3.0);
  const slopeLen = Math.hypot(3.0, deckHeight);
  for (const dir of [-1, 1]) {
    const ramp = new THREE.Mesh(SHARED_GEO.roundedBox, deckMat);
    ramp.scale.set(9.2, 0.32, slopeLen);
    ramp.position.set(0, deckHeight * 0.5 - 0.15, dir * 9.5);
    ramp.rotation.x = dir * slopeAngle;
    group.add(ramp);
  }

  // Raised historic stone side walkway on raisedLane (lane 0 or 2) at y = 1.08m
  const rx = LANE_X_POSITIONS[raisedLane];
  const raisedDeck = new THREE.Mesh(SHARED_GEO.roundedBox, raisedMat);
  raisedDeck.scale.set(2.35, 0.72, 16.0);
  raisedDeck.position.set(rx, raisedHeight - 0.36, 0);
  group.add(raisedDeck);

  const rSlopeAngle = Math.atan2(raisedHeight, 3.0);
  const rSlopeLen = Math.hypot(3.0, raisedHeight);
  for (const dir of [-1, 1]) {
    const rRamp = new THREE.Mesh(SHARED_GEO.roundedBox, raisedMat);
    rRamp.scale.set(2.35, 0.36, rSlopeLen);
    rRamp.position.set(rx, raisedHeight * 0.5 - 0.16, dir * 9.5);
    rRamp.rotation.x = dir * rSlopeAngle;
    group.add(rRamp);
  }

  // Stone bridge outer parapets, arched piers & snow-dusted balustrade posts
  for (const sx of [-4.75, 4.75]) {
    const wall = new THREE.Mesh(SHARED_GEO.roundedBox, stoneMat);
    wall.scale.set(0.48, 1.05, 19.6);
    wall.position.set(sx, 0.65, 0);
    group.add(wall);

    const wallSnow = new THREE.Mesh(SHARED_GEO.box, snowMat);
    wallSnow.scale.set(0.5, 0.1, 19.4);
    wallSnow.position.set(sx, 1.22, 0);
    group.add(wallSnow);

    for (let pz = -8.4; pz <= 8.4; pz += 4.2) {
      const post = new THREE.Mesh(SHARED_GEO.octaCylinder, stoneMat);
      post.scale.set(0.32, 1.45, 0.32);
      post.position.set(sx, 0.72, pz);
      group.add(post);

      const finial = new THREE.Mesh(SHARED_GEO.sphere, brassMat);
      finial.scale.setScalar(0.14);
      finial.position.set(sx, 1.52, pz);
      group.add(finial);
    }

    // Sub-bridge stone arch piers flanking the river channel
    for (const pz of [-6.2, 0, 6.2]) {
      const pier = new THREE.Mesh(SHARED_GEO.roundedBox, stoneMat);
      pier.scale.set(1.1, 0.9, 1.6);
      pier.position.set(sx + (sx < 0 ? -0.45 : 0.45), -0.1, pz);
      group.add(pier);
    }

    attachProducerMural(
      group,
      textures,
      sx < 0 ? sx + 0.26 : sx - 0.26,
      0.86,
      0,
      sx < 0 ? Math.PI / 2 : -Math.PI / 2,
      3.6,
      0.78,
    );
  }

  enableShadows(group, false, true);
  return group;
}

export function buildFinishArchModel(
  textures: ProceduralTexturePack,
): THREE.Group {
  const group = new THREE.Group();

  const stoneMat = getTexMat(
    textures,
    'habibi_stone',
    () =>
      new THREE.MeshStandardMaterial({
        map: textures.habibiStoneTex,
        bumpMap: textures.stoneWallBump,
        bumpScale: 0.04,
        color: 0xffffff,
        roughness: 0.8,
        metalness: 0.05,
      }),
  );
  const goldMat = makeMat(0xf59e0b, 0.25, 0.78);
  const emeraldMat = makeMat(0x10b981, 0.35, 0.35);
  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  // Left & Right monumental Hatay stone pillars flanking all 3 lanes
  for (const sx of [-4.65, 4.65]) {
    const base = new THREE.Mesh(SHARED_GEO.roundedBox, stoneMat);
    base.scale.set(1.15, 0.85, 1.25);
    base.position.set(sx, 0.42, 0);
    group.add(base);

    const column = new THREE.Mesh(SHARED_GEO.roundedBox, stoneMat);
    column.scale.set(0.85, 4.6, 0.92);
    column.position.set(sx, 2.7, 0);
    group.add(column);

    const cap = new THREE.Mesh(SHARED_GEO.roundedBox, goldMat);
    cap.scale.set(1.1, 0.35, 1.12);
    cap.position.set(sx, 5.1, 0);
    group.add(cap);

    const finial = new THREE.Mesh(SHARED_GEO.sphere, lanternGlowMat);
    finial.scale.setScalar(0.32);
    finial.position.set(sx, 5.55, 0);
    group.add(finial);
  }

  // Overhead horizontal stone beam + gold cornice
  const headerBeam = new THREE.Mesh(SHARED_GEO.roundedBox, stoneMat);
  headerBeam.scale.set(10.3, 1.15, 1.05);
  headerBeam.position.set(0, 5.0, 0);
  group.add(headerBeam);

  const trimBeam = new THREE.Mesh(SHARED_GEO.box, goldMat);
  trimBeam.scale.set(10.5, 0.22, 1.14);
  trimBeam.position.set(0, 5.65, 0);
  group.add(trimBeam);

  // Festive hanging lantern bulbs across the span
  for (let i = -3; i <= 3; i++) {
    const bulb = new THREE.Mesh(SHARED_GEO.sphere, lanternGlowMat);
    bulb.scale.setScalar(0.16);
    bulb.position.set(i * 1.22, 4.28, 0.42);
    group.add(bulb);
  }

  // Crisp procedural "BİTİŞ" canvas banner on front & back of crossbar
  let bannerMat: THREE.MeshBasicMaterial;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#064e3b';
      ctx.fillRect(0, 0, 512, 128);
      // Checkered racing edges
      for (let x = 0; x < 512; x += 32) {
        ctx.fillStyle = (x / 32) % 2 === 0 ? '#fef3c7' : '#0f172a';
        ctx.fillRect(x, 0, 32, 18);
        ctx.fillRect(x, 110, 32, 18);
      }
      ctx.fillStyle = '#fef08a';
      ctx.font = '900 62px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★  BİTİŞ  ★', 256, 66);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    bannerMat = new THREE.MeshBasicMaterial({ map: tex });
  } else {
    bannerMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
  }

  for (const dir of [-1, 1]) {
    const signPlane = new THREE.Mesh(SHARED_GEO.plane, bannerMat);
    signPlane.scale.set(7.6, 1.0, 1);
    signPlane.position.set(0, 5.0, dir * 0.54);
    if (dir < 0) signPlane.rotation.y = Math.PI;
    group.add(signPlane);
  }

  // Road finish line checkered threshold strip (polygonOffset avoids Z-fighting)
  const lineDarkMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.65,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const lineLightMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.25,
    roughness: 0.45,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 12; col++) {
      const cell = new THREE.Mesh(
        SHARED_GEO.plane,
        (row + col) % 2 === 0 ? lineLightMat : lineDarkMat,
      );
      cell.rotation.x = -Math.PI / 2;
      cell.scale.set(0.75, 0.72, 1);
      cell.position.set(-4.125 + col * 0.75, 0.024, -0.36 + row * 0.72);
      group.add(cell);
    }
  }

  // Side emerald pennants
  for (const sx of [-4.15, 4.15]) {
    const pennant = new THREE.Mesh(SHARED_GEO.box, emeraldMat);
    pennant.scale.set(0.18, 1.2, 0.7);
    pennant.position.set(sx, 3.6, 0);
    group.add(pennant);
  }

  enableShadows(group, true, true);
  return group;
}


