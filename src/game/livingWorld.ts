import * as THREE from 'three';
import {
  BoardCalibration,
  BOOMERANG_SPINE_UV,
  BW,
  BH,
  ETOILE_CENTER_UV,
  H,
  HotelId,
  LEISURE_LAYOUT_UV,
  NW,
  PLOT_ORDER,
} from './constants';
import { ToonLibrary } from './toonMaterials';

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();

interface CharacterRig {
  root: THREE.Group;
  body: THREE.Group;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
}

export interface HotelLivingGroup {
  group: THREE.Group;
  update: (dt: number, elapsed: number) => void;
}

interface CostumePalette {
  skin: number;
  shirt: number;
  pants: number;
  accent: number;
  hatColor: number;
  hatStyle: 'turban' | 'safari' | 'beret' | 'tophat' | 'straw' | 'bun' | 'visor' | 'sunhat';
}

const HOTEL_COSTUMES: Record<HotelId, CostumePalette[]> = {
  tajmahal: [
    { skin: 0xb97a57, shirt: 0xfef9ec, pants: 0xf4ead2, accent: 0xc62828, hatColor: 0xffb300, hatStyle: 'turban' },
    { skin: 0xad6d4c, shirt: 0xffe0b2, pants: 0xfff8e1, accent: 0x00897b, hatColor: 0xe65100, hatStyle: 'turban' },
  ],
  safari: [
    { skin: 0x8d5524, shirt: 0xd9a05b, pants: 0x6d5838, accent: 0x2e7d32, hatColor: 0xe3cba1, hatStyle: 'safari' },
    { skin: 0x6f401a, shirt: 0xe67e22, pants: 0x4e342e, accent: 0xffca28, hatColor: 0xdcc494, hatStyle: 'safari' },
  ],
  president: [
    { skin: 0xf4c29f, shirt: 0x16294a, pants: 0x1b263b, accent: 0xd32f2f, hatColor: 0xfafafa, hatStyle: 'sunhat' },
    { skin: 0xeeb490, shirt: 0xf5f5f5, pants: 0x1565c0, accent: 0xd32f2f, hatColor: 0xfaf0d7, hatStyle: 'sunhat' },
  ],
  royal: [
    { skin: 0xf5c8a8, shirt: 0x13479a, pants: 0x102855, accent: 0xffd54f, hatColor: 0x1a1e26, hatStyle: 'tophat' },
    { skin: 0xdfad8a, shirt: 0x6a1b9a, pants: 0x311b92, accent: 0xffd54f, hatColor: 0x1565c0, hatStyle: 'tophat' },
  ],
  etoile: [
    { skin: 0xf6cbb0, shirt: 0xffffff, pants: 0x1d263b, accent: 0xc62828, hatColor: 0xc62828, hatStyle: 'beret' },
    { skin: 0xebc0a1, shirt: 0x880e4f, pants: 0x212121, accent: 0xffd54f, hatColor: 0x1c2028, hatStyle: 'beret' },
  ],
  fujiyama: [
    { skin: 0xf7d2b5, shirt: 0x283593, pants: 0x1a237e, accent: 0xffca28, hatColor: 0x16181e, hatStyle: 'bun' },
    { skin: 0xf4caa8, shirt: 0xd84315, pants: 0x8e24aa, accent: 0xffd54f, hatColor: 0x16181e, hatStyle: 'bun' },
  ],
  waikiki: [
    { skin: 0xd29166, shirt: 0x00acc1, pants: 0xfff8e1, accent: 0xff4081, hatColor: 0xf3d47a, hatStyle: 'straw' },
    { skin: 0xc68255, shirt: 0xff7043, pants: 0xfafafa, accent: 0xffeb3b, hatColor: 0xeed074, hatStyle: 'straw' },
  ],
  boomerang: [
    { skin: 0xebb188, shirt: 0xf57c00, pants: 0x1e88e5, accent: 0xffeb3b, hatColor: 0xffffff, hatStyle: 'visor' },
    { skin: 0xf3c39f, shirt: 0x00897b, pants: 0xfdd835, accent: 0xd84315, hatColor: 0xf57c00, hatStyle: 'visor' },
  ],
};

function buildThemedCharacter(
  lib: ToonLibrary,
  palette: CostumePalette,
  opts: { swimwear?: boolean; hasRacket?: boolean } = {}
): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skinMat = lib.toon(palette.skin);
  const shirtMat = opts.swimwear ? lib.toon(palette.accent) : lib.toon(palette.shirt);
  const pantsMat = opts.swimwear ? skinMat : lib.toon(palette.pants);
  const accentMat = lib.toon(palette.accent);
  const hatMat = lib.toon(palette.hatColor);

  // Legs (~0.11 high)
  const legGeo = new THREE.BoxGeometry(0.036, 0.105, 0.036);
  legGeo.translate(0, -0.052, 0);
  const legL = new THREE.Mesh(legGeo, pantsMat);
  legL.position.set(-0.022, 0.105, 0);
  const legR = new THREE.Mesh(legGeo, pantsMat);
  legR.position.set(0.022, 0.105, 0);
  body.add(legL, legR);

  // Torso (~0.11 high)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.11, 0.052), shirtMat);
  torso.position.y = 0.16;
  torso.castShadow = true;
  body.add(torso);

  // Thematic sash / tie / kimono obi
  const sash = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.024, 0.056), accentMat);
  sash.position.y = 0.125;
  body.add(sash);

  // Arms
  const armGeo = new THREE.BoxGeometry(0.028, 0.092, 0.028);
  armGeo.translate(0, -0.042, 0);
  const armL = new THREE.Mesh(armGeo, opts.swimwear ? skinMat : shirtMat);
  armL.position.set(-0.06, 0.205, 0);
  const armR = new THREE.Mesh(armGeo, opts.swimwear ? skinMat : shirtMat);
  armR.position.set(0.06, 0.205, 0);
  body.add(armL, armR);

  if (opts.hasRacket) {
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.08, 4), lib.toon(0x37474f));
    stick.position.set(0, -0.095, 0.035);
    stick.rotation.x = Math.PI / 2;
    const headRing = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.005, 5, 10), lib.toon(0xfdd835));
    headRing.position.set(0, -0.095, 0.092);
    armR.add(stick, headRing);
  }

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 8), skinMat);
  head.position.y = 0.255;
  body.add(head);

  // Distinctive cultural/resort headwear (skip on swimmers so they keep pool silhouette)
  if (!opts.swimwear) {
    switch (palette.hatStyle) {
      case 'turban': {
        const turb = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 7), hatMat);
        turb.scale.set(1.08, 0.85, 1.08);
        turb.position.y = 0.285;
        const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.015, 0), accentMat);
        jewel.position.set(0, 0.295, 0.054);
        body.add(turb, jewel);
        break;
      }
      case 'safari': {
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.082, 0.014, 10), hatMat);
        brim.position.y = 0.282;
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2), hatMat);
        dome.position.y = 0.286;
        body.add(brim, dome);
        break;
      }
      case 'beret': {
        const beret = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.042, 0.024, 10), hatMat);
        beret.position.set(0.01, 0.292, 0);
        beret.rotation.z = -0.24;
        body.add(beret);
        break;
      }
      case 'tophat': {
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.012, 10), hatMat);
        brim.position.y = 0.288;
        const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.065, 10), hatMat);
        crown.position.y = 0.322;
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.014, 10), accentMat);
        band.position.y = 0.298;
        body.add(brim, crown, band);
        break;
      }
      case 'sunhat':
      case 'straw': {
        const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.092, 0.012, 12), hatMat);
        brim.position.y = 0.282;
        const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.032, 10), hatMat);
        dome.position.y = 0.30;
        const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.048, 0.01, 10), accentMat);
        ribbon.position.y = 0.292;
        body.add(brim, dome, ribbon);
        break;
      }
      case 'bun': {
        const hair = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), hatMat);
        hair.position.y = 0.262;
        const bun = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), hatMat);
        bun.position.set(0, 0.305, -0.02);
        const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.075, 4), accentMat);
        pin.rotation.z = 0.7;
        pin.position.set(0, 0.305, -0.02);
        body.add(hair, bun, pin);
        break;
      }
      case 'visor': {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.016, 8), hatMat);
        cap.position.y = 0.284;
        const peak = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.009, 0.045), accentMat);
        peak.position.set(0, 0.28, 0.048);
        body.add(cap, peak);
        break;
      }
    }
  }

  return { root, body, armL, armR, legL, legR };
}

/**
 * Spawns animated hotel-themed miniature people for a hotel given its build stage:
 * - stage >= 1: courtyard walkers strolling walkways and entering/exiting front doorways.
 * - leisure built: tennis players + bouncing ball, pool swimmers, and springboard diver + splash.
 */
export function createHotelLivingGroup(
  hid: HotelId,
  stage: number,
  cal: BoardCalibration,
  lib: ToonLibrary
): HotelLivingGroup | null {
  if (stage <= 0) return null;

  const group = new THREE.Group();
  const h = H(hid);
  const order = PLOT_ORDER[hid] || [0];
  const plots = cal.plotsW[hid] || [];
  const nb = Math.max(0, Math.min(stage, 1 + h.ann.length));
  const palettes = HOTEL_COSTUMES[hid];
  const layout = LEISURE_LAYOUT_UV[hid];
  const poolWorld = NW(layout.pool.u, layout.pool.v);
  const signWorld = NW(layout.sign.u, layout.sign.v);
  const ec = NW(ETOILE_CENTER_UV[0], ETOILE_CENTER_UV[1]);
  const boomBend = NW(BOOMERANG_SPINE_UV[1][0], BOOMERANG_SPINE_UV[1][1]);

  const updaters: ((dt: number, elapsed: number) => void)[] = [];

  // 1) Courtyard Strollers & Hotel Door-Goers (active as soon as any unit is built)
  const builtDoors: THREE.Vector3[] = [];
  for (let b = 0; b < nb; b++) {
    const pi = order[b] ?? b;
    const pl = plots[pi];
    if (!pl) continue;
    let dx: number;
    let dz: number;
    if (hid === 'etoile') {
      const ang = Math.atan2(ec.x - pl.x, ec.z - pl.z);
      dx = pl.x + Math.sin(ang) * 1.15;
      dz = pl.z + Math.cos(ang) * 1.15;
    } else if (hid === 'boomerang') {
      dx = boomBend.x - 0.55;
      dz = boomBend.z - 0.65;
    } else {
      // Step slightly outside front face toward the pool/courtyard side
      const vx = poolWorld.x - pl.x;
      const vz = poolWorld.z - pl.z;
      const len = Math.max(0.01, Math.hypot(vx, vz));
      dx = pl.x + (vx / len) * 1.05;
      dz = pl.z + (vz / len) * 1.05;
    }
    builtDoors.push(new THREE.Vector3(dx, 0.02, dz));
  }

  const courtyardCenter =
    hid === 'etoile'
      ? new THREE.Vector3(ec.x, 0.02, ec.z)
      : new THREE.Vector3(
          (poolWorld.x + signWorld.x) * 0.5,
          0.02,
          (poolWorld.z + signWorld.z) * 0.5
        );

  const walkerCount = Math.min(3, Math.max(2, nb));
  for (let w = 0; w < walkerCount; w++) {
    const pal = palettes[w % palettes.length];
    const rig = buildThemedCharacter(lib, pal);
    rig.root.scale.setScalar(1.02);
    group.add(rig.root);

    const doorPt = builtDoors[w % builtDoors.length] ?? courtyardCenter;
    const midPt = new THREE.Vector3(
      (doorPt.x + courtyardCenter.x) * 0.5 + (w - 1) * 0.35,
      0.02,
      (doorPt.z + courtyardCenter.z) * 0.5 + ((w % 2) * 2 - 1) * 0.3
    );
    const farPt =
      w === 0
        ? new THREE.Vector3(signWorld.x, 0.02, signWorld.z)
        : builtDoors[(w + 1) % builtDoors.length]?.clone() ?? courtyardCenter.clone();
    const speed = 0.24 + w * 0.04;
    const phase = w * 1.9 + hid.length * 0.43;

    updaters.push((_dt, elapsed) => {
      // Triangle wave from doorway -> courtyard -> sign/doorway, pausing inside doorway at u < 0.1
      const raw = ((elapsed * speed + phase) % 2 + 2) % 2;
      const ping = raw <= 1 ? raw : 2 - raw; // 0..1..0

      if (ping < 0.08) {
        // Inside hotel lobby doorway
        rig.root.visible = false;
        return;
      }
      rig.root.visible = true;

      const t = (ping - 0.08) / 0.92;
      if (t < 0.5) {
        const k = t * 2;
        _vA.lerpVectors(doorPt, midPt, k);
        _vB.subVectors(midPt, doorPt);
      } else {
        const k = (t - 0.5) * 2;
        _vA.lerpVectors(midPt, farPt, k);
        _vB.subVectors(farPt, midPt);
      }
      if (raw > 1) _vB.negate();

      rig.root.position.copy(_vA);
      if (_vB.lengthSq() > 1e-5) {
        rig.root.rotation.y = Math.atan2(_vB.x, _vB.z);
      }

      const stride = Math.sin(elapsed * 9.5 + phase) * 0.58;
      rig.legL.rotation.x = stride;
      rig.legR.rotation.x = -stride;
      rig.armL.rotation.x = -stride * 0.85;
      rig.armR.rotation.x = stride * 0.85;
      rig.body.position.y = Math.abs(Math.cos(elapsed * 9.5 + phase)) * 0.018;
    });
  }

  // 2) Leisure Base Activities (tennis rally + ball, pool swimmers, springboard diver + splash!)
  const hasLeisure = stage > 1 + h.ann.length;
  if (hasLeisure) {
    // 2a. Tennis Players + Bouncing Yellow Ball
    const tenCenter = NW(layout.tennis.u, layout.tennis.v);
    const tenLen = layout.tennis.w * BW;
    const tenWid = layout.tennis.h * BH;
    const ang = -layout.tennis.ang;
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);

    const p1 = buildThemedCharacter(lib, palettes[0], { hasRacket: true });
    const p2 = buildThemedCharacter(lib, palettes[1 % palettes.length], { hasRacket: true });
    group.add(p1.root, p2.root);

    const ballMat = lib.toon(0xd4ff00, { emissive: 0xaeea00, emissiveIntensity: 0.25 });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.036, 7, 7), ballMat);
    group.add(ball);

    const rallyFreq = 2.6;
    const rallyPhase = hid.length * 0.8;
    const reachX = Math.max(0.45, tenLen * 0.34);
    const swayZ = Math.max(0.2, tenWid * 0.26);

    updaters.push((_dt, elapsed) => {
      const cyc = (elapsed * rallyFreq * 0.5 + rallyPhase) % 2; // 0..1 p1->p2, 1..2 p2->p1
      const leg = cyc <= 1 ? cyc : cyc - 1;
      const z1 = Math.sin(elapsed * 1.8 + rallyPhase) * swayZ;
      const z2 = Math.cos(elapsed * 1.6 + rallyPhase) * swayZ;

      // Player 1 (-X side facing +X toward net)
      p1.root.position.set(
        tenCenter.x - reachX * cosA - z1 * sinA,
        0.025,
        tenCenter.z + reachX * sinA - z1 * cosA
      );
      p1.root.rotation.y = ang + Math.PI / 2;

      // Player 2 (+X side facing -X toward net)
      p2.root.position.set(
        tenCenter.x + reachX * cosA - z2 * sinA,
        0.025,
        tenCenter.z - reachX * sinA - z2 * cosA
      );
      p2.root.rotation.y = ang - Math.PI / 2;

      // Forehand swing near ball contact
      const swing1 = cyc < 0.25 ? Math.sin((cyc / 0.25) * Math.PI) * 1.15 : 0;
      const swing2 = cyc >= 1 && cyc < 1.25 ? Math.sin(((cyc - 1) / 0.25) * Math.PI) * 1.15 : 0;
      p1.armR.rotation.x = -0.6 - swing1;
      p2.armR.rotation.x = -0.6 - swing2;
      p1.body.position.y = Math.abs(Math.sin(elapsed * 6.5)) * 0.015;
      p2.body.position.y = Math.abs(Math.cos(elapsed * 6.5)) * 0.015;

      // Double-bounce parabolic tennis ball trajectory
      const bxLocal = cyc <= 1 ? THREE.MathUtils.lerp(-reachX, reachX, leg) : THREE.MathUtils.lerp(reachX, -reachX, leg);
      const bzLocal = cyc <= 1 ? THREE.MathUtils.lerp(z1, z2, leg) : THREE.MathUtils.lerp(z2, z1, leg);
      // 1 bounce on opponent side at leg=0.72 + clears net around leg=0.5
      let by = 0.16;
      if (leg < 0.72) {
        const k = leg / 0.72;
        by = 0.06 + Math.sin(k * Math.PI) * 0.26;
      } else {
        const k = (leg - 0.72) / 0.28;
        by = 0.06 + Math.sin(k * Math.PI) * 0.14;
      }
      ball.position.set(
        tenCenter.x + bxLocal * cosA - bzLocal * sinA,
        by,
        tenCenter.z - bxLocal * sinA - bzLocal * cosA
      );
    });

    // 2b. Pool Swimmer bobbing gently in water
    const poolW = layout.pool.w * BW;
    const poolD = layout.pool.h * BH;
    const poolAng = -layout.pool.ang;
    const cosP = Math.cos(poolAng);
    const sinP = Math.sin(poolAng);

    const swimmer = buildThemedCharacter(lib, palettes[0], { swimwear: true });
    swimmer.root.scale.setScalar(0.95);
    swimmer.legL.visible = false;
    swimmer.legR.visible = false;
    group.add(swimmer.root);

    const swimRing = new THREE.Mesh(
      new THREE.RingGeometry(0.07, 0.105, 16),
      lib.toon(0xffffff, { transparent: true, opacity: 0.65, side: THREE.DoubleSide })
    );
    swimRing.rotation.x = -Math.PI / 2;
    group.add(swimRing);

    const swimRx = Math.min(poolW, poolD) * 0.22;
    const swimRz = Math.min(poolW, poolD) * 0.18;
    const sPhase = hid.length * 1.3;

    updaters.push((_dt, elapsed) => {
      const a = elapsed * 0.9 + sPhase;
      const lx = Math.cos(a) * swimRx * 0.55;
      const lz = Math.sin(a) * swimRz + poolD * 0.08;
      const wx = poolWorld.x + lx * cosP + lz * sinP;
      const wz = poolWorld.z - lx * sinP + lz * cosP;

      swimmer.root.position.set(wx, -0.095 + Math.sin(elapsed * 4.5 + sPhase) * 0.012, wz);
      swimmer.root.rotation.y = poolAng - a;
      swimmer.armL.rotation.x = Math.sin(elapsed * 5.5 + sPhase) * 1.25;
      swimmer.armR.rotation.x = -Math.sin(elapsed * 5.5 + sPhase) * 1.25;

      const ringPulse = (elapsed * 0.9 + sPhase * 0.3) % 1;
      swimRing.position.set(wx, 0.032, wz);
      swimRing.scale.setScalar(0.75 + ringPulse * 1.15);
      (swimRing.material as THREE.MeshToonMaterial).opacity = (1 - ringPulse) * 0.55;
    });

    // 2c. Springboard Diver leaping from board tip into the pool with splash ring!
    const diver = buildThemedCharacter(lib, palettes[1 % palettes.length], { swimwear: true });
    diver.root.scale.setScalar(0.95);
    group.add(diver.root);

    const splashRing = new THREE.Mesh(
      new THREE.RingGeometry(0.06, 0.12, 18),
      lib.toon(0xe0f7fa, { transparent: true, opacity: 0, side: THREE.DoubleSide })
    );
    splashRing.rotation.x = -Math.PI / 2;
    group.add(splashRing);

    const boardStartZ = -poolD * 0.44;
    const boardTipZ = -poolD * 0.24;
    const entryZ = poolD * 0.05;
    const divePhase = hid.length * 0.67;

    updaters.push((_dt, elapsed) => {
      const p = ((elapsed * 0.19 + divePhase) % 1 + 1) % 1; // ~5.2s cycle
      let lz = boardStartZ;
      let ly = 0.085;
      let pitchX = 0;
      let visible = true;
      let splashK = -1;

      if (p < 0.22) {
        // Walk carefully out to diving board tip
        const k = p / 0.22;
        lz = THREE.MathUtils.lerp(boardStartZ, boardTipZ, k);
        ly = 0.085 + Math.abs(Math.sin(k * Math.PI * 3)) * 0.015;
        diver.legL.rotation.x = Math.sin(k * Math.PI * 3) * 0.45;
        diver.legR.rotation.x = -diver.legL.rotation.x;
        diver.armL.rotation.x = 0;
        diver.armR.rotation.x = 0;
      } else if (p < 0.36) {
        // Two bouncy springboard jumps at tip
        const k = (p - 0.22) / 0.14;
        lz = boardTipZ;
        ly = 0.085 + Math.abs(Math.sin(k * Math.PI * 2)) * 0.08;
        diver.armL.rotation.x = -k * 2.6;
        diver.armR.rotation.x = -k * 2.6;
        diver.legL.rotation.x = 0;
        diver.legR.rotation.x = 0;
      } else if (p < 0.58) {
        // Parabolic arc dive headfirst into pool water!
        const k = (p - 0.36) / 0.22;
        lz = THREE.MathUtils.lerp(boardTipZ, entryZ, k);
        ly = 0.095 + Math.sin(k * Math.PI) * 0.44 - k * 0.18;
        pitchX = k * Math.PI * 0.85;
        diver.armL.rotation.x = -2.85;
        diver.armR.rotation.x = -2.85;
      } else if (p < 0.78) {
        // Expanding water splash ring as diver swims underwater toward side
        const k = (p - 0.58) / 0.2;
        visible = k > 0.45;
        lz = THREE.MathUtils.lerp(entryZ, entryZ + 0.12, k);
        ly = -0.095;
        pitchX = 0;
        splashK = k;
      } else {
        // Swim calm stroke back behind the board out of sight before climbing
        const k = (p - 0.78) / 0.22;
        visible = k < 0.72;
        lz = THREE.MathUtils.lerp(entryZ + 0.12, boardStartZ, k);
        ly = -0.095;
        diver.armL.rotation.x = Math.sin(k * 14) * 1.1;
        diver.armR.rotation.x = -Math.sin(k * 14) * 1.1;
      }

      diver.root.visible = visible;
      const wx = poolWorld.x + lz * sinP;
      const wz = poolWorld.z + lz * cosP;
      diver.root.position.set(wx, ly, wz);
      diver.root.rotation.y = poolAng;
      diver.body.rotation.x = pitchX;

      if (splashK >= 0) {
        splashRing.visible = true;
        splashRing.position.set(poolWorld.x + entryZ * sinP, 0.035, poolWorld.z + entryZ * cosP);
        splashRing.scale.setScalar(0.5 + splashK * 2.4);
        (splashRing.material as THREE.MeshToonMaterial).opacity = (1 - splashK) * 0.85;
      } else {
        splashRing.visible = false;
      }
    });
  }

  return {
    group,
    update: (dt: number, elapsed: number) => {
      for (let i = 0; i < updaters.length; i++) {
        updaters[i](dt, elapsed);
      }
    },
  };
}

interface AirplaneAgent {
  root: THREE.Group;
  propL: THREE.Object3D;
  propR: THREE.Object3D;
  rx: number;
  rz: number;
  y: number;
  speed: number;
  phase: number;
  dir: 1 | -1;
}

type HeliState = 'patrol' | 'approach' | 'descend' | 'parked' | 'takeoff';

export class SkyTrafficController {
  public readonly group = new THREE.Group();
  private airplanes: AirplaneAgent[] = [];
  private heliRoot: THREE.Group;
  private heliMainRotor: THREE.Object3D;
  private heliTailRotor: THREE.Object3D;
  private heliBeacon: THREE.MeshBasicMaterial;

  private fujiHelipadWorld: THREE.Vector3;
  private heliState: HeliState = 'patrol';
  private heliStateTimer = 0;
  private heliPos = new THREE.Vector3(-8, 11.2, 6);
  private heliYaw = 0;

  constructor(lib: ToonLibrary, cal: BoardCalibration) {
    // Exact rooftop 'H' helipad coordinates on Fujiyama Main Tower (PLOTS_CFG.fujiyama[1], crownY + 0.73 = 5.65, offset z = +0.15)
    const fujiMain = cal.plotsW.fujiyama?.[1] ?? NW(0.7535, 0.6352);
    const ry = -(fujiMain.rot ?? -0.14);
    this.fujiHelipadWorld = new THREE.Vector3(
      fujiMain.x + Math.sin(ry) * 0.15,
      -0.02 + 5.65,
      fujiMain.z + Math.cos(ry) * 0.15
    );

    // 1. Build 2 Retro-Modern Twin-Prop Executive Airliners cruising high skies
    const planeColors = [
      { body: 0xfefefe, stripe: 0xd32f2f, wing: 0xe2e8f0 },
      { body: 0xfefefe, stripe: 0x1565c0, wing: 0xdce4f0 },
    ];
    planeColors.forEach((pc, idx) => {
      const plane = new THREE.Group();
      const bodyMat = lib.toon(pc.body);
      const stripeMat = lib.toon(pc.stripe);
      const wingMat = lib.toon(pc.wing);
      const darkMat = lib.toon(0x1b222c);

      // Fuselage along +Z nose
      const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.19, 1.9, 10), bodyMat);
      fuse.rotation.x = Math.PI / 2;
      fuse.castShadow = true;
      lib.addEdges(fuse, 25);
      plane.add(fuse);

      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.55, 10), stripeMat);
      nose.rotation.x = Math.PI / 2;
      nose.position.z = 1.22;
      plane.add(nose);

      const cockpit = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.36), darkMat);
      cockpit.position.set(0, 0.16, 0.78);
      plane.add(cockpit);

      // Swept main wings
      const wing = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.06, 0.55), wingMat);
      wing.position.set(0, -0.02, 0.12);
      wing.castShadow = true;
      lib.addEdges(wing, 25);
      plane.add(wing);

      // Tail stabilizer & painted vertical fin
      const hStab = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.045, 0.28), wingMat);
      hStab.position.set(0, 0.04, -0.82);
      const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.52, 0.42), stripeMat);
      vFin.position.set(0, 0.30, -0.78);
      vFin.rotation.x = -0.25;
      plane.add(hStab, vFin);

      // Wingtip nav lights (red port, green starboard)
      const redNav = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), lib.lampGlow(0xff1744));
      redNav.position.set(-1.42, 0.0, 0.12);
      const greenNav = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), lib.lampGlow(0x00e676));
      greenNav.position.set(1.42, 0.0, 0.12);
      plane.add(redNav, greenNav);

      // Twin wing engine nacelles + spinning props
      const makeProp = (xOff: number) => {
        const nac = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.42, 8), stripeMat);
        nac.rotation.x = Math.PI / 2;
        nac.position.set(xOff, -0.06, 0.25);
        plane.add(nac);

        const prop = new THREE.Group();
        prop.position.set(xOff, -0.06, 0.49);
        const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.045, 0.02), darkMat);
        const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.42, 0.02), darkMat);
        prop.add(b1, b2);
        plane.add(prop);
        return prop;
      };
      const propL = makeProp(-0.68);
      const propR = makeProp(0.68);

      plane.scale.setScalar(0.92);
      this.group.add(plane);
      this.airplanes.push({
        root: plane,
        propL,
        propR,
        rx: 19 + idx * 4.5,
        rz: 14 + idx * 3.5,
        y: 14.5 + idx * 2.4,
        speed: 0.19 + idx * 0.045,
        phase: idx * 2.8,
        dir: idx === 0 ? 1 : -1,
      });
    });

    // 2. Build VIP Hotel Helicopter (lands on Fujiyama's rooftop 'H' helipad!)
    this.heliRoot = new THREE.Group();
    const hRed = lib.toon(0xc62828);
    const hWhite = lib.toon(0xfafafa);
    const hGold = lib.toon(0xffca28);
    const hGlass = lib.toon(0x162436);
    const hDark = lib.toon(0x21242b);

    // Bubble cabin
    const cabin = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), hRed);
    cabin.scale.set(0.95, 0.85, 1.35);
    cabin.position.set(0, 0.34, 0.05);
    cabin.castShadow = true;
    lib.addEdges(cabin, 25);
    this.heliRoot.add(cabin);

    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.37, 10, 8), hGlass);
    canopy.scale.set(0.92, 0.72, 1.05);
    canopy.position.set(0, 0.39, 0.25);
    this.heliRoot.add(canopy);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.65), hGold);
    stripe.position.set(0, 0.28, -0.02);
    this.heliRoot.add(stripe);

    // Tail boom & vertical fin
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.11, 1.15, 8), hWhite);
    boom.rotation.x = Math.PI / 2;
    boom.position.set(0, 0.36, -0.82);
    boom.castShadow = true;
    this.heliRoot.add(boom);

    const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.22), hRed);
    tailFin.position.set(0, 0.46, -1.34);
    tailFin.rotation.x = -0.35;
    this.heliRoot.add(tailFin);

    // Landing skids (bottom touches local y = 0!)
    [-0.28, 0.28].forEach((sx) => {
      const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.05, 6), hDark);
      skid.rotation.x = Math.PI / 2;
      skid.position.set(sx, 0.024, 0.06);
      const strutF = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.24, 5), hDark);
      strutF.position.set(sx * 0.82, 0.13, 0.26);
      const strutB = strutF.clone();
      strutB.position.set(sx * 0.82, 0.13, -0.18);
      this.heliRoot.add(skid, strutF, strutB);
    });

    // Main rotor mast + cross blades
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.22, 6), hDark);
    mast.position.set(0, 0.72, 0);
    this.heliRoot.add(mast);

    this.heliMainRotor = new THREE.Group();
    this.heliMainRotor.position.set(0, 0.84, 0);
    const mBlade1 = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.022, 0.11), hDark);
    const mBlade2 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 2.15), hDark);
    const rotorHub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 8), hGold);
    this.heliMainRotor.add(mBlade1, mBlade2, rotorHub);
    this.heliRoot.add(this.heliMainRotor);

    // Tail rotor
    this.heliTailRotor = new THREE.Group();
    this.heliTailRotor.position.set(0.07, 0.48, -1.34);
    const tBlade1 = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.42, 0.055), hGold);
    const tBlade2 = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.055, 0.42), hGold);
    this.heliTailRotor.add(tBlade1, tBlade2);
    this.heliRoot.add(this.heliTailRotor);

    // Navigation belly beacon
    this.heliBeacon = lib.lampGlow(0xff1744);
    const beaconMesh = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), this.heliBeacon);
    beaconMesh.position.set(0, 0.06, 0.1);
    this.heliRoot.add(beaconMesh);

    this.heliRoot.scale.setScalar(0.84);
    this.heliRoot.position.copy(this.heliPos);
    this.group.add(this.heliRoot);
  }

  public update(dt: number, elapsed: number, isFujiMainBuilt: boolean): void {
    // 1. Update high-altitude cruising airplanes
    for (let i = 0; i < this.airplanes.length; i++) {
      const a = this.airplanes[i];
      const theta = elapsed * a.speed * a.dir + a.phase;
      const x = Math.cos(theta) * a.rx + Math.sin(theta * 0.5) * 4.2;
      const z = Math.sin(theta) * a.rz;
      const y = a.y + Math.sin(elapsed * 0.65 + a.phase) * 0.55;

      // Tangent direction
      const dx = (-Math.sin(theta) * a.rx + 0.5 * Math.cos(theta * 0.5) * 4.2) * a.dir;
      const dz = Math.cos(theta) * a.rz * a.dir;

      a.root.position.set(x, y, z);
      a.root.rotation.y = Math.atan2(dx, dz);
      a.root.rotation.z = -0.24 * a.dir;
      a.propL.rotation.z += dt * 34;
      a.propR.rotation.z -= dt * 34;
    }

    // 2. Update VIP Helicopter + Fujiyama 'H' Helipad Landing State Machine
    this.heliStateTimer += dt;
    const rotorSpin = this.heliState === 'parked' ? 11 : 26;
    this.heliMainRotor.rotation.y += dt * rotorSpin;
    this.heliTailRotor.rotation.x += dt * rotorSpin * 1.4;
    const pulse = Math.sin(elapsed * 7) > 0.2;
    this.heliBeacon.color.setHex(pulse ? 0xff1744 : 0x450a0a);

    if (!isFujiMainBuilt && this.heliState !== 'patrol') {
      this.heliState = 'takeoff';
      this.heliStateTimer = 0;
    }

    const hoverTargetY = this.fujiHelipadWorld.y + 3.6;
    let targetPitch = 0;

    switch (this.heliState) {
      case 'patrol': {
        const pa = elapsed * 0.32;
        _vA.set(Math.cos(pa) * 14.5, 10.6 + Math.sin(elapsed * 0.85) * 0.6, Math.sin(pa) * 10.5);
        _vB.subVectors(_vA, this.heliPos);
        const step = Math.min(1, dt * 1.6);
        this.heliPos.lerp(_vA, step);
        if (_vB.lengthSq() > 0.01) {
          this.heliYaw = Math.atan2(_vB.x, _vB.z);
        }
        targetPitch = 0.14;

        if (isFujiMainBuilt && this.heliStateTimer > 12.5) {
          this.heliState = 'approach';
          this.heliStateTimer = 0;
        }
        break;
      }

      case 'approach': {
        _vA.set(this.fujiHelipadWorld.x, hoverTargetY, this.fujiHelipadWorld.z);
        _vB.subVectors(_vA, this.heliPos);
        const dist = _vB.length();
        if (dist > 0.05) {
          const move = Math.min(dist, dt * 5.8);
          this.heliPos.addScaledVector(_vB.normalize(), move);
          if (Math.hypot(_vB.x, _vB.z) > 0.15) {
            this.heliYaw = Math.atan2(_vB.x, _vB.z);
          }
          targetPitch = Math.min(0.18, dist * 0.04);
        }
        if (dist < 0.24) {
          this.heliState = 'descend';
          this.heliStateTimer = 0;
        }
        break;
      }

      case 'descend': {
        _vA.set(this.fujiHelipadWorld.x, this.fujiHelipadWorld.y + 0.03, this.fujiHelipadWorld.z);
        _vB.subVectors(_vA, this.heliPos);
        const dist = _vB.length();
        const move = Math.min(dist, dt * (0.9 + dist * 0.85));
        if (dist > 0.005) {
          this.heliPos.addScaledVector(_vB.normalize(), move);
        }
        if (dist < 0.04) {
          this.heliPos.copy(_vA);
          this.heliState = 'parked';
          this.heliStateTimer = 0;
        }
        break;
      }

      case 'parked': {
        this.heliPos.set(this.fujiHelipadWorld.x, this.fujiHelipadWorld.y + 0.03, this.fujiHelipadWorld.z);
        if (this.heliStateTimer > 3.8) {
          this.heliState = 'takeoff';
          this.heliStateTimer = 0;
        }
        break;
      }

      case 'takeoff': {
        _vA.set(this.fujiHelipadWorld.x, hoverTargetY + 1.2, this.fujiHelipadWorld.z);
        _vB.subVectors(_vA, this.heliPos);
        const dist = _vB.length();
        const move = Math.min(dist, dt * 2.8);
        if (dist > 0.05) {
          this.heliPos.addScaledVector(_vB.normalize(), move);
        }
        if (dist < 0.25 || this.heliStateTimer > 2.2) {
          this.heliState = 'patrol';
          this.heliStateTimer = 0;
        }
        break;
      }
    }

    this.heliRoot.position.copy(this.heliPos);
    this.heliRoot.rotation.set(targetPitch, this.heliYaw, 0);
  }
}
