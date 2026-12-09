import * as THREE from 'three';
import { NW } from './constants';
import { ToonLibrary } from './toonMaterials';

export type SeasonName = 'spring' | 'summer' | 'autumn' | 'winter';

export interface SeasonalTreeEntry {
  group: THREE.Group;
  crown: THREE.Object3D;
  phase: number;
  kind: 'deciduous' | 'palm' | 'baobab' | 'sakura' | 'indian' | 'cypress' | 'bush';
  foliageMeshes: THREE.Mesh[];
  baseColors: THREE.Color[];
  autumnColors: THREE.Color[];
  winterColors: THREE.Color[];
  springColors: THREE.Color[];
  snowCaps: THREE.Mesh[];
  blossomMeshes?: THREE.Mesh[];
  petalBurstCenter?: THREE.Vector3;
}

interface FallingParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  scale: number;
  phase: number;
  colorIdx: number;
}

interface ButterflyAgent {
  group: THREE.Group;
  wingL: THREE.Mesh;
  wingR: THREE.Mesh;
  centerX: number;
  centerZ: number;
  baseY: number;
  radius: number;
  speed: number;
  phase: number;
}

const _cTmp = new THREE.Color();
const _cTmp2 = new THREE.Color();
const _dummy = new THREE.Object3D();

export class WorldFloraController {
  public readonly group = new THREE.Group();
  public readonly trees: SeasonalTreeEntry[] = [];
  private butterflies: ButterflyAgent[] = [];

  // Instanced sakura petals around Fujiyama & drifting board-wide autumn leaves
  private sakuraPetalsMesh: THREE.InstancedMesh;
  private sakuraPetals: FallingParticle[] = [];

  private autumnLeavesMesh: THREE.InstancedMesh;
  private autumnLeaves: FallingParticle[] = [];

  // Winter snow particle system across the whole board
  private snowPoints: THREE.Points;
  private snowPositions: Float32Array;
  private snowSpeeds: Float32Array;
  private snowMat: THREE.PointsMaterial;
  private snowTex: THREE.CanvasTexture;

  // Created per-tree foliage materials cleaned up on dispose
  private createdMats: THREE.MeshToonMaterial[] = [];

  private readonly sakuraCount = 72;
  private readonly autumnCount = 85;
  private readonly snowCount = 520;

  // Long full-year cycle (~160 seconds total = ~40s per season)
  // Offset so elapsed=0 starts in sunny late Spring / early Summer!
  private readonly yearDuration = 160;
  private readonly initialOffsetSec = 22;

  private lib: ToonLibrary;

  constructor(lib: ToonLibrary) {
    this.lib = lib;

    // 1. Setup Fujiyama Sakura Falling Petals (InstancedMesh)
    const petalGeo = new THREE.PlaneGeometry(0.11, 0.08);
    const petalMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
    });
    this.sakuraPetalsMesh = new THREE.InstancedMesh(petalGeo, petalMat, this.sakuraCount);
    this.sakuraPetalsMesh.frustumCulled = false;
    const fujiOrigin = NW(0.755, 0.665);
    const sakuraCols = [new THREE.Color(0xffb7d5), new THREE.Color(0xf48fb1), new THREE.Color(0xffe4f0)];
    for (let i = 0; i < this.sakuraCount; i++) {
      this.sakuraPetals.push({
        x: fujiOrigin.x + (Math.random() - 0.5) * 9.5,
        y: 0.4 + Math.random() * 4.2,
        z: fujiOrigin.z + (Math.random() - 0.5) * 7.5,
        vx: 0.16 + Math.random() * 0.25,
        vy: -(0.32 + Math.random() * 0.34),
        vz: (Math.random() - 0.5) * 0.22,
        rotX: Math.random() * Math.PI,
        rotY: Math.random() * Math.PI,
        rotZ: Math.random() * Math.PI,
        scale: 0.75 + Math.random() * 0.65,
        phase: Math.random() * Math.PI * 2,
        colorIdx: i % sakuraCols.length,
      });
      this.sakuraPetalsMesh.setColorAt(i, sakuraCols[i % sakuraCols.length]);
    }
    if (this.sakuraPetalsMesh.instanceColor) {
      this.sakuraPetalsMesh.instanceColor.needsUpdate = true;
    }
    this.group.add(this.sakuraPetalsMesh);

    // 2. Setup Autumn Falling Leaves across whole board (InstancedMesh)
    const leafGeo = new THREE.PlaneGeometry(0.16, 0.11);
    const leafMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
    });
    this.autumnLeavesMesh = new THREE.InstancedMesh(leafGeo, leafMat, this.autumnCount);
    this.autumnLeavesMesh.frustumCulled = false;
    const autumnCols = [
      new THREE.Color(0xf59e0b),
      new THREE.Color(0xea580c),
      new THREE.Color(0xdc2626),
      new THREE.Color(0xfacc15),
    ];
    for (let i = 0; i < this.autumnCount; i++) {
      this.autumnLeaves.push({
        x: (Math.random() - 0.5) * 44,
        y: 0.5 + Math.random() * 11,
        z: (Math.random() - 0.5) * 36,
        vx: 0.35 + Math.random() * 0.5,
        vy: -(0.55 + Math.random() * 0.45),
        vz: (Math.random() - 0.5) * 0.35,
        rotX: Math.random() * Math.PI,
        rotY: Math.random() * Math.PI,
        rotZ: Math.random() * Math.PI,
        scale: 0.8 + Math.random() * 0.6,
        phase: Math.random() * Math.PI * 2,
        colorIdx: i % autumnCols.length,
      });
      this.autumnLeavesMesh.setColorAt(i, autumnCols[i % autumnCols.length]);
    }
    if (this.autumnLeavesMesh.instanceColor) {
      this.autumnLeavesMesh.instanceColor.needsUpdate = true;
    }
    this.group.add(this.autumnLeavesMesh);

    // 3. Setup Winter Snowflakes (Points)
    this.snowPositions = new Float32Array(this.snowCount * 3);
    this.snowSpeeds = new Float32Array(this.snowCount);
    for (let i = 0; i < this.snowCount; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 52;
      this.snowPositions[i * 3 + 1] = Math.random() * 16;
      this.snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 44;
      this.snowSpeeds[i] = 1.2 + Math.random() * 1.4;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    this.snowTex = this.createSnowflakeTex();
    this.snowMat = new THREE.PointsMaterial({
      size: 0.38,
      map: this.snowTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      color: 0xffffff,
    });
    this.snowPoints = new THREE.Points(snowGeo, this.snowMat);
    this.snowPoints.frustumCulled = false;
    this.group.add(this.snowPoints);
  }

  private createSnowflakeTex(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(16, 16, 1, 16, 16, 15);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.55, 'rgba(235,248,255,0.85)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 32);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  private uniqueToon(hex: number, side: THREE.Side = THREE.FrontSide): THREE.MeshToonMaterial {
    const mat = new THREE.MeshToonMaterial({
      color: hex,
      gradientMap: this.lib.getGradient3(),
      side,
    });
    this.createdMats.push(mat);
    return mat;
  }

  public addDeciduousTree(x: number, z: number, s = 1): void {
    const gr = new THREE.Group();
    const barkMat = this.lib.toon(0x6d4c41);
    const tr = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095 * s, 0.16 * s, 0.78 * s, 7),
      barkMat
    );
    tr.position.y = 0.39 * s;
    tr.castShadow = true;

    // Sculpted Parisian park stone/iron collar around trunk base
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22 * s, 0.24 * s, 0.06 * s, 8),
      this.lib.toon(0x525866)
    );
    collar.position.y = 0.03 * s;
    gr.add(collar);

    const crown = new THREE.Group();
    crown.position.y = 0.98 * s;

    const m1 = this.uniqueToon(0x3a9d48);
    const lf1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.48 * s, 1), m1);
    lf1.scale.set(1.18, 0.88, 1.12);
    lf1.castShadow = true;
    this.lib.addHullOutline(lf1, 1.05);

    const m2 = this.uniqueToon(0x58ba5e);
    const lf2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.35 * s, 1), m2);
    lf2.position.set(0.18 * s, 0.26 * s, -0.1 * s);
    this.lib.addHullOutline(lf2, 1.05);

    const m3 = this.uniqueToon(0x47ad52);
    const lf3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.30 * s, 1), m3);
    lf3.position.set(-0.20 * s, 0.14 * s, 0.14 * s);
    this.lib.addHullOutline(lf3, 1.05);

    const snowCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.44 * s, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.44),
      this.lib.toon(0xf5faff)
    );
    snowCap.position.y = 0.28 * s;
    snowCap.scale.setScalar(0.001);
    snowCap.visible = false;

    crown.add(lf1, lf2, lf3, snowCap);
    gr.add(tr, crown);
    gr.position.set(x, -0.04, z);
    this.group.add(gr);

    this.trees.push({
      group: gr,
      crown,
      phase: Math.random() * Math.PI * 2,
      kind: 'deciduous',
      foliageMeshes: [lf1, lf2, lf3],
      baseColors: [new THREE.Color(0x3a9d48), new THREE.Color(0x58ba5e), new THREE.Color(0x47ad52)],
      springColors: [new THREE.Color(0x52c44e), new THREE.Color(0x81d878), new THREE.Color(0x6bd464)],
      autumnColors: [new THREE.Color(0xd97706), new THREE.Color(0xfbbf24), new THREE.Color(0xea580c)],
      winterColors: [new THREE.Color(0xb8d4e8), new THREE.Color(0xdcebf7), new THREE.Color(0xc8deee)],
      snowCaps: [snowCap],
    });
  }

  /**
   * Safari Corner & Savanna Umbrella Acacia: wide V-forked trunk + flat tabular olive-green acacia tiers.
   */
  public addSavannaAcacia(u: number, v: number, s = 1): void {
    const wp = NW(u, v);
    const gr = new THREE.Group();
    const barkMat = this.lib.toon(0x6c4c38);

    const baseTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * s, 0.13 * s, 0.56 * s, 7), barkMat);
    baseTrunk.position.y = 0.28 * s;
    baseTrunk.castShadow = true;
    gr.add(baseTrunk);

    const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.045 * s, 0.07 * s, 0.52 * s, 6), barkMat);
    b1.position.set(-0.18 * s, 0.72 * s, 0.06 * s);
    b1.rotation.z = 0.55;
    const b2 = new THREE.Mesh(new THREE.CylinderGeometry(0.045 * s, 0.07 * s, 0.50 * s, 6), barkMat);
    b2.position.set(0.18 * s, 0.70 * s, -0.05 * s);
    b2.rotation.z = -0.52;
    gr.add(b1, b2);

    const crown = new THREE.Group();
    crown.position.y = 0.88 * s;

    const layers: [number, number, number, number, number][] = [
      [0, 0.14 * s, 0, 0.68 * s, 0x5c9e38],
      [-0.28 * s, 0.02 * s, 0.12 * s, 0.44 * s, 0x71ad42],
      [0.26 * s, 0.05 * s, -0.10 * s, 0.42 * s, 0x4f8c30],
    ];
    const foliageMeshes: THREE.Mesh[] = [];
    const snowCaps: THREE.Mesh[] = [];
    const baseCols: THREE.Color[] = [];
    const springCols: THREE.Color[] = [];
    const autumnCols: THREE.Color[] = [];
    const winterCols: THREE.Color[] = [];

    layers.forEach(([px, py, pz, r, colHex]) => {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.78, 0.14 * s, 10), this.uniqueToon(colHex));
      disc.position.set(px, py, pz);
      disc.castShadow = true;
      this.lib.addEdges(disc, 28);
      crown.add(disc);
      foliageMeshes.push(disc);
      baseCols.push(new THREE.Color(colHex));
      springCols.push(new THREE.Color(0x6db344));
      autumnCols.push(new THREE.Color(0xcf9b2c));
      winterCols.push(new THREE.Color(0xc2d8e4));

      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(r * 0.92, r * 0.96, 0.055 * s, 10),
        this.lib.toon(0xf5faff)
      );
      cap.position.set(px, py + 0.08 * s, pz);
      cap.scale.setScalar(0.001);
      cap.visible = false;
      crown.add(cap);
      snowCaps.push(cap);
    });

    gr.add(crown);
    gr.position.set(wp.x, -0.02, wp.z);
    this.group.add(gr);

    this.trees.push({
      group: gr,
      crown,
      phase: Math.random() * Math.PI * 2,
      kind: 'baobab',
      foliageMeshes,
      baseColors: baseCols,
      springColors: springCols,
      autumnColors: autumnCols,
      winterColors: winterCols,
      snowCaps,
    });
  }

  /**
   * Président Corner & Avenue Manor Oak/Maple: stately dark trunk + broad scarlet-autumn estate canopy.
   */
  public addManorOak(u: number, v: number, s = 1): void {
    const wp = NW(u, v);
    const gr = new THREE.Group();
    const barkMat = this.lib.toon(0x523728);

    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * s, 0.19 * s, 0.78 * s, 8), barkMat);
    tr.position.y = 0.39 * s;
    tr.castShadow = true;
    gr.add(tr);

    const crown = new THREE.Group();
    crown.position.y = 0.92 * s;

    const clusters: [number, number, number, number, number][] = [
      [0, 0.24 * s, 0, 0.52 * s, 0x2f8543],
      [-0.30 * s, 0.06 * s, 0.16 * s, 0.38 * s, 0x3b9b51],
      [0.32 * s, 0.08 * s, -0.14 * s, 0.38 * s, 0x38944c],
      [0.02 * s, 0.12 * s, 0.28 * s, 0.34 * s, 0x45a85b],
    ];
    const foliageMeshes: THREE.Mesh[] = [];
    const snowCaps: THREE.Mesh[] = [];
    const baseCols: THREE.Color[] = [];
    const springCols: THREE.Color[] = [];
    const autumnCols: THREE.Color[] = [];
    const winterCols: THREE.Color[] = [];

    clusters.forEach(([px, py, pz, r, colHex], idx) => {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), this.uniqueToon(colHex));
      m.position.set(px, py, pz);
      m.scale.set(1.18, 0.88, 1.15);
      m.castShadow = true;
      this.lib.addHullOutline(m, 1.04);
      crown.add(m);
      foliageMeshes.push(m);
      baseCols.push(new THREE.Color(colHex));
      springCols.push(new THREE.Color(idx % 2 === 0 ? 0x4bbf5c : 0x70d66f));
      autumnCols.push(new THREE.Color(idx % 2 === 0 ? 0xc62828 : 0xf57c00));
      winterCols.push(new THREE.Color(0xbfd7eb));

      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(r * 0.88, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.44),
        this.lib.toon(0xf5faff)
      );
      cap.position.set(px, py + r * 0.42, pz);
      cap.scale.setScalar(0.001);
      cap.visible = false;
      crown.add(cap);
      snowCaps.push(cap);
    });

    gr.add(crown);
    gr.position.set(wp.x, -0.02, wp.z);
    this.group.add(gr);

    this.trees.push({
      group: gr,
      crown,
      phase: Math.random() * Math.PI * 2,
      kind: 'deciduous',
      foliageMeshes,
      baseColors: baseCols,
      springColors: springCols,
      autumnColors: autumnCols,
      winterColors: winterCols,
      snowCaps,
    });
  }

  /**
   * Boomerang Corner & Outback Golden Wattle / Eucalyptus: pale silver bark, olive-sage foliage & golden blossom puffs.
   */
  public addAustralianWattle(u: number, v: number, s = 1): void {
    const wp = NW(u, v);
    const gr = new THREE.Group();
    const gumBark = this.lib.toon(0xc8b8a6);

    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * s, 0.13 * s, 0.68 * s, 7), gumBark);
    tr.position.y = 0.34 * s;
    tr.rotation.z = -0.08;
    tr.castShadow = true;
    gr.add(tr);

    const bL = new THREE.Mesh(new THREE.CylinderGeometry(0.045 * s, 0.07 * s, 0.44 * s, 6), gumBark);
    bL.position.set(-0.14 * s, 0.74 * s, 0.05 * s);
    bL.rotation.z = 0.48;
    const bR = new THREE.Mesh(new THREE.CylinderGeometry(0.045 * s, 0.07 * s, 0.46 * s, 6), gumBark);
    bR.position.set(0.15 * s, 0.72 * s, -0.04 * s);
    bR.rotation.z = -0.52;
    gr.add(bL, bR);

    const crown = new THREE.Group();
    crown.position.y = 0.86 * s;

    const puffs: [number, number, number, number, number][] = [
      [0, 0.16 * s, 0, 0.44 * s, 0x3b8a68],
      [-0.28 * s, 0.04 * s, 0.12 * s, 0.32 * s, 0x4da179],
      [0.28 * s, 0.06 * s, -0.10 * s, 0.34 * s, 0x347d5e],
    ];
    const foliageMeshes: THREE.Mesh[] = [];
    const snowCaps: THREE.Mesh[] = [];
    const baseCols: THREE.Color[] = [];
    const springCols: THREE.Color[] = [];
    const autumnCols: THREE.Color[] = [];
    const winterCols: THREE.Color[] = [];

    puffs.forEach(([px, py, pz, r, colHex]) => {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), this.uniqueToon(colHex));
      m.position.set(px, py, pz);
      m.scale.set(1.22, 0.76, 1.15);
      m.castShadow = true;
      this.lib.addHullOutline(m, 1.04);
      crown.add(m);
      foliageMeshes.push(m);
      baseCols.push(new THREE.Color(colHex));
      springCols.push(new THREE.Color(0x52b587));
      autumnCols.push(new THREE.Color(0x9e8236));
      winterCols.push(new THREE.Color(0xb8d4dc));

      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(r * 0.88, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.42),
        this.lib.toon(0xf5faff)
      );
      cap.position.set(px, py + r * 0.36, pz);
      cap.scale.setScalar(0.001);
      cap.visible = false;
      crown.add(cap);
      snowCaps.push(cap);
    });

    // Bright Australian golden wattle pom-poms
    const goldMat = this.lib.toon(0xffca28);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.075 * s, 6, 6), goldMat);
      puff.position.set(Math.cos(a) * 0.32 * s, (0.12 + (k % 2) * 0.1) * s, Math.sin(a) * 0.28 * s);
      crown.add(puff);
    }

    gr.add(crown);
    gr.position.set(wp.x, -0.02, wp.z);
    this.group.add(gr);

    this.trees.push({
      group: gr,
      crown,
      phase: Math.random() * Math.PI * 2,
      kind: 'deciduous',
      foliageMeshes,
      baseColors: baseCols,
      springColors: springCols,
      autumnColors: autumnCols,
      winterColors: winterCols,
      snowCaps,
    });
  }

  public addPalm(x: number, z: number, s = 1, lean = 0.2): void {
    const gr = new THREE.Group();
    const trunkMat = this.lib.toon(0x8d5b3c);
    const frondMat = this.uniqueToon(0x36b84e, THREE.DoubleSide);
    const cocoMat = this.lib.toon(0x5d4037);

    const seg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.085 * s, 0.12 * s, 0.42 * s, 7), trunkMat);
    seg1.position.set(0, 0.21 * s, 0);
    seg1.rotation.z = lean * 0.35;
    seg1.castShadow = true;

    const seg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.068 * s, 0.085 * s, 0.42 * s, 7), trunkMat);
    seg2.position.set(-lean * 0.08 * s, 0.59 * s, 0);
    seg2.rotation.z = lean * 0.7;
    seg2.castShadow = true;

    const seg3 = new THREE.Mesh(new THREE.CylinderGeometry(0.052 * s, 0.068 * s, 0.38 * s, 7), trunkMat);
    seg3.position.set(-lean * 0.22 * s, 0.94 * s, 0);
    seg3.rotation.z = lean * 1.05;
    seg3.castShadow = true;

    const crown = new THREE.Group();
    crown.position.set(-lean * 0.32 * s, 1.12 * s, 0);

    [-0.06 * s, 0.06 * s].forEach((cx, idx) => {
      const coco = new THREE.Mesh(new THREE.SphereGeometry(0.055 * s, 6, 6), cocoMat);
      coco.position.set(cx, -0.04 * s, idx === 0 ? 0.05 * s : -0.05 * s);
      crown.add(coco);
    });

    const frondMeshes: THREE.Mesh[] = [];
    for (let f = 0; f < 7; f++) {
      const ang = (f / 7) * Math.PI * 2 + lean;
      const frondWrap = new THREE.Group();
      frondWrap.rotation.y = ang;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16 * s, 0.02 * s, 0.62 * s), frondMat);
      blade.position.set(0, 0.05 * s, 0.31 * s);
      blade.rotation.x = 0.34;
      blade.castShadow = true;
      this.lib.addEdges(blade, 26);
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.11 * s, 0.018 * s, 0.28 * s), frondMat);
      tip.position.set(0, -0.10 * s, 0.68 * s);
      tip.rotation.x = 0.72;
      tip.castShadow = true;
      frondWrap.add(blade, tip);
      crown.add(frondWrap);
      frondMeshes.push(blade);
    }

    gr.add(seg1, seg2, seg3, crown);
    gr.position.set(x, -0.03, z);
    this.group.add(gr);

    this.trees.push({
      group: gr,
      crown,
      phase: Math.random() * Math.PI * 2,
      kind: 'palm',
      foliageMeshes: [frondMeshes[0]], // shared frondMat updates all 7 fronds cleanly!
      baseColors: [new THREE.Color(0x36b84e)],
      springColors: [new THREE.Color(0x47cc5a)],
      autumnColors: [new THREE.Color(0x6ca83b)],
      winterColors: [new THREE.Color(0x88bfa8)],
      snowCaps: [],
    });
  }

  /**
   * Safari Baobab: swollen bottle trunk sculpted via LatheGeometry + gnarled upper branches + wide flat umbrella canopy.
   */
  public addBaobab(u: number, v: number, s = 1): void {
    const wp = NW(u, v);
    const gr = new THREE.Group();
    const barkMat = this.lib.toon(0x8c6244);

    // Iconic thick baobab bottle-trunk silhouette
    const trunkPts = [
      new THREE.Vector2(0.30 * s, 0.0),
      new THREE.Vector2(0.24 * s, 0.16 * s),
      new THREE.Vector2(0.27 * s, 0.48 * s),
      new THREE.Vector2(0.23 * s, 0.76 * s),
      new THREE.Vector2(0.16 * s, 0.96 * s),
      new THREE.Vector2(0.12 * s, 1.08 * s),
      new THREE.Vector2(0.0, 1.10 * s),
    ];
    const trunk = new THREE.Mesh(new THREE.LatheGeometry(trunkPts, 10), barkMat);
    trunk.castShadow = true;
    this.lib.addHullOutline(trunk, 1.04);
    gr.add(trunk);

    const crown = new THREE.Group();
    crown.position.set(0, 1.02 * s, 0);

    const foliageMeshes: THREE.Mesh[] = [];
    const snowCaps: THREE.Mesh[] = [];
    const baseCols: THREE.Color[] = [];
    const springCols: THREE.Color[] = [];
    const autumnCols: THREE.Color[] = [];
    const winterCols: THREE.Color[] = [];

    const branches: [number, number, number, number][] = [
      [-0.28 * s, 0.18 * s, 0.14 * s, 0.44 * s],
      [0.30 * s, 0.20 * s, -0.12 * s, 0.42 * s],
      [0.02 * s, 0.25 * s, 0.26 * s, 0.40 * s],
      [0.0 * s, 0.30 * s, -0.22 * s, 0.38 * s],
      [0.0 * s, 0.34 * s, 0.0 * s, 0.52 * s],
    ];

    branches.forEach(([bx, by, bz, r], idx) => {
      const len = Math.hypot(bx, by, bz);
      if (len > 0.15) {
        const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.045 * s, 0.075 * s, len, 6), barkMat);
        limb.position.set(bx * 0.5, by * 0.5, bz * 0.5);
        limb.lookAt(new THREE.Vector3(bx, by, bz));
        limb.rotateX(Math.PI / 2);
        crown.add(limb);
      }

      const colHex = idx % 2 === 0 ? 0x5ca642 : 0x7cb342;
      const pad = new THREE.Mesh(
        new THREE.DodecahedronGeometry(r, 1),
        this.uniqueToon(colHex)
      );
      pad.scale.set(1.38, 0.45, 1.28);
      pad.position.set(bx, by + 0.08 * s, bz);
      pad.castShadow = true;
      this.lib.addHullOutline(pad, 1.04);
      crown.add(pad);

      foliageMeshes.push(pad);
      baseCols.push(new THREE.Color(colHex));
      springCols.push(new THREE.Color(0x6ac44d));
      autumnCols.push(new THREE.Color(0xd99b26));
      winterCols.push(new THREE.Color(0xc5dce8));

      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(r * 0.92, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.42),
        this.lib.toon(0xf5faff)
      );
      cap.scale.set(1.25, 0.35, 1.18);
      cap.position.set(bx, by + 0.18 * s, bz);
      cap.scale.multiplyScalar(0.001);
      cap.visible = false;
      crown.add(cap);
      snowCaps.push(cap);
    });

    gr.add(crown);
    gr.position.set(wp.x, -0.02, wp.z);
    this.group.add(gr);

    this.trees.push({
      group: gr,
      crown,
      phase: Math.random() * Math.PI * 2,
      kind: 'baobab',
      foliageMeshes,
      baseColors: baseCols,
      springColors: springCols,
      autumnColors: autumnCols,
      winterColors: winterCols,
      snowCaps,
    });
  }

  /**
   * Fujiyama Sakura Cherry Blossom Tree: dark gnarled bark + layered pastel pink blossom clouds that bloom & shed petals.
   */
  public addSakura(u: number, v: number, s = 1): void {
    const wp = NW(u, v);
    const gr = new THREE.Group();
    const barkMat = this.lib.toon(0x4a3531);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * s, 0.14 * s, 0.72 * s, 7), barkMat);
    trunk.position.y = 0.36 * s;
    trunk.rotation.z = 0.08;
    trunk.castShadow = true;
    gr.add(trunk);

    const forkL = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * s, 0.08 * s, 0.44 * s, 6), barkMat);
    forkL.position.set(-0.16 * s, 0.78 * s, 0.06 * s);
    forkL.rotation.z = 0.62;
    const forkR = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * s, 0.08 * s, 0.46 * s, 6), barkMat);
    forkR.position.set(0.17 * s, 0.76 * s, -0.05 * s);
    forkR.rotation.z = -0.58;
    gr.add(forkL, forkR);

    const crown = new THREE.Group();
    crown.position.set(0, 0.88 * s, 0);

    const puffs: [number, number, number, number, number][] = [
      [0, 0.18 * s, 0, 0.48 * s, 0xf8bbd0],
      [-0.30 * s, 0.04 * s, 0.12 * s, 0.36 * s, 0xf48fb1],
      [0.32 * s, 0.06 * s, -0.10 * s, 0.36 * s, 0xfce4ec],
      [0.06 * s, 0.28 * s, 0.20 * s, 0.30 * s, 0xf48fb1],
    ];

    const foliageMeshes: THREE.Mesh[] = [];
    const snowCaps: THREE.Mesh[] = [];
    const baseCols: THREE.Color[] = [];
    const springCols: THREE.Color[] = [];
    const autumnCols: THREE.Color[] = [];
    const winterCols: THREE.Color[] = [];

    puffs.forEach(([px, py, pz, r, colHex]) => {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), this.uniqueToon(colHex));
      m.position.set(px, py, pz);
      m.scale.set(1.15, 0.85, 1.1);
      m.castShadow = true;
      this.lib.addHullOutline(m, 1.04);
      crown.add(m);
      foliageMeshes.push(m);
      baseCols.push(new THREE.Color(colHex));
      springCols.push(new THREE.Color(0xff9ec7));
      autumnCols.push(new THREE.Color(0xe65100));
      winterCols.push(new THREE.Color(0xdcebf7));

      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(r * 0.88, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.44),
        this.lib.toon(0xf5faff)
      );
      cap.position.set(px, py + r * 0.42, pz);
      cap.scale.setScalar(0.001);
      cap.visible = false;
      crown.add(cap);
      snowCaps.push(cap);
    });

    gr.add(crown);
    gr.position.set(wp.x, -0.02, wp.z);
    this.group.add(gr);

    this.trees.push({
      group: gr,
      crown,
      phase: Math.random() * Math.PI * 2,
      kind: 'sakura',
      foliageMeshes,
      blossomMeshes: foliageMeshes,
      baseColors: baseCols,
      springColors: springCols,
      autumnColors: autumnCols,
      winterColors: winterCols,
      snowCaps,
    });
  }

  /**
   * Taj Mahal: Sacred Indian Banyan/Ashoka tree with aerial prop roots & golden marigold blossoms, plus Mughal Cypresses!
   */
  public addIndianBanyan(u: number, v: number, s = 1): void {
    const wp = NW(u, v);
    const gr = new THREE.Group();
    const barkMat = this.lib.toon(0x6d4c3d);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * s, 0.18 * s, 0.66 * s, 8), barkMat);
    trunk.position.y = 0.33 * s;
    trunk.castShadow = true;
    gr.add(trunk);

    // Hanging aerial banyan prop roots
    [-0.24 * s, 0.22 * s].forEach((rx, idx) => {
      const rootProp = new THREE.Mesh(new THREE.CylinderGeometry(0.022 * s, 0.032 * s, 0.56 * s, 5), barkMat);
      rootProp.position.set(rx, 0.28 * s, idx === 0 ? 0.12 * s : -0.10 * s);
      gr.add(rootProp);
    });

    const crown = new THREE.Group();
    crown.position.set(0, 0.78 * s, 0);

    const foliageMeshes: THREE.Mesh[] = [];
    const snowCaps: THREE.Mesh[] = [];
    const baseCols: THREE.Color[] = [];
    const springCols: THREE.Color[] = [];
    const autumnCols: THREE.Color[] = [];
    const winterCols: THREE.Color[] = [];

    const domes: [number, number, number, number, number][] = [
      [0, 0.12 * s, 0, 0.48 * s, 0x2e8b44],
      [-0.26 * s, 0.02 * s, 0.12 * s, 0.34 * s, 0x3aa352],
      [0.26 * s, 0.02 * s, -0.10 * s, 0.34 * s, 0x3aa352],
    ];
    domes.forEach(([px, py, pz, r, colHex]) => {
      const d = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), this.uniqueToon(colHex));
      d.position.set(px, py, pz);
      d.scale.set(1.22, 0.78, 1.15);
      d.castShadow = true;
      this.lib.addHullOutline(d, 1.04);
      crown.add(d);
      foliageMeshes.push(d);
      baseCols.push(new THREE.Color(colHex));
      springCols.push(new THREE.Color(0x43b558));
      autumnCols.push(new THREE.Color(0xd98a26));
      winterCols.push(new THREE.Color(0xc2d8e8));

      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(r * 0.9, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.42),
        this.lib.toon(0xf5faff)
      );
      cap.position.set(px, py + r * 0.36, pz);
      cap.scale.setScalar(0.001);
      cap.visible = false;
      crown.add(cap);
      snowCaps.push(cap);
    });

    // Saffron marigold blossom clusters decorating the Indian canopy
    const marigoldMat = this.lib.toon(0xff9800);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.065 * s, 6, 6), marigoldMat);
      fl.position.set(Math.cos(a) * 0.32 * s, 0.14 * s, Math.sin(a) * 0.28 * s);
      crown.add(fl);
    }

    gr.add(crown);
    gr.position.set(wp.x, -0.02, wp.z);
    this.group.add(gr);

    this.trees.push({
      group: gr,
      crown,
      phase: Math.random() * Math.PI * 2,
      kind: 'indian',
      foliageMeshes,
      baseColors: baseCols,
      springColors: springCols,
      autumnColors: autumnCols,
      winterColors: winterCols,
      snowCaps,
    });
  }

  public addMughalCypress(u: number, v: number, s = 1): void {
    const wp = NW(u, v);
    const gr = new THREE.Group();
    const barkMat = this.lib.toon(0x5d4037);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045 * s, 0.065 * s, 0.24 * s, 6), barkMat);
    stem.position.y = 0.12 * s;
    gr.add(stem);

    const crown = new THREE.Group();
    crown.position.y = 0.22 * s;
    const cyPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.16 * s, 0.10 * s),
      new THREE.Vector2(0.21 * s, 0.38 * s),
      new THREE.Vector2(0.16 * s, 0.78 * s),
      new THREE.Vector2(0.08 * s, 1.12 * s),
      new THREE.Vector2(0.0, 1.32 * s),
    ];
    const body = new THREE.Mesh(new THREE.LatheGeometry(cyPts, 10), this.uniqueToon(0x1f6e43));
    body.castShadow = true;
    this.lib.addHullOutline(body, 1.04);
    crown.add(body);

    const cap = new THREE.Mesh(
      new THREE.ConeGeometry(0.14 * s, 0.38 * s, 8),
      this.lib.toon(0xf5faff)
    );
    cap.position.y = 1.14 * s;
    cap.scale.setScalar(0.001);
    cap.visible = false;
    crown.add(cap);

    gr.add(crown);
    gr.position.set(wp.x, -0.02, wp.z);
    this.group.add(gr);

    this.trees.push({
      group: gr,
      crown,
      phase: Math.random() * Math.PI * 2,
      kind: 'cypress',
      foliageMeshes: [body],
      baseColors: [new THREE.Color(0x1f6e43)],
      springColors: [new THREE.Color(0x288753)],
      autumnColors: [new THREE.Color(0x2e6e48)],
      winterColors: [new THREE.Color(0x74a39c)],
      snowCaps: [cap],
    });
  }

  /**
   * Ornamental flower grove ("bosquet de fleurs") withOptional butterfly pollinators!
   */
  public addFlowerGrove(
    u: number,
    v: number,
    s = 1,
    flowerColors: number[] = [0xff4081, 0xffd54f, 0xffffff],
    options: { withButterfly?: boolean; topiary?: boolean } = {}
  ): void {
    const wp = NW(u, v);
    const gr = new THREE.Group();
    const crown = new THREE.Group();

    const foliageMeshes: THREE.Mesh[] = [];
    const snowCaps: THREE.Mesh[] = [];
    const baseCols: THREE.Color[] = [];
    const springCols: THREE.Color[] = [];
    const autumnCols: THREE.Color[] = [];
    const winterCols: THREE.Color[] = [];

    if (options.topiary) {
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18 * s, 0.13 * s, 0.14 * s, 8),
        this.lib.toon(0xe6dcc8)
      );
      pot.position.y = 0.07 * s;
      gr.add(pot);

      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04 * s, 0.05 * s, 0.52 * s, 6), this.lib.toon(0x5d4037));
      stem.position.y = 0.34 * s;
      gr.add(stem);

      crown.position.y = 0.42 * s;
      const b1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24 * s, 1), this.uniqueToon(0x2e9445));
      b1.position.y = 0.06 * s;
      b1.castShadow = true;
      this.lib.addHullOutline(b1, 1.05);
      const b2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16 * s, 1), this.uniqueToon(0x43b558));
      b2.position.y = 0.32 * s;
      this.lib.addHullOutline(b2, 1.05);
      crown.add(b1, b2);
      foliageMeshes.push(b1, b2);
      baseCols.push(new THREE.Color(0x2e9445), new THREE.Color(0x43b558));
      springCols.push(new THREE.Color(0x3eb857), new THREE.Color(0x5dd472));
      autumnCols.push(new THREE.Color(0xd98a26), new THREE.Color(0xf59e0b));
      winterCols.push(new THREE.Color(0xbcd5e8), new THREE.Color(0xdcebf7));

      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.15 * s, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.45),
        this.lib.toon(0xf5faff)
      );
      cap.position.y = 0.42 * s;
      cap.scale.setScalar(0.001);
      cap.visible = false;
      crown.add(cap);
      snowCaps.push(cap);
    } else {
      const m1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26 * s, 1), this.uniqueToon(0x2d8e44));
      m1.scale.set(1.2, 0.72, 1.15);
      m1.position.y = 0.14 * s;
      m1.castShadow = true;
      this.lib.addHullOutline(m1, 1.05);

      const m2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18 * s, 1), this.uniqueToon(0x47b85e));
      m2.position.set(0.15 * s, 0.16 * s, -0.08 * s);
      this.lib.addHullOutline(m2, 1.05);

      crown.add(m1, m2);
      foliageMeshes.push(m1, m2);
      baseCols.push(new THREE.Color(0x2d8e44), new THREE.Color(0x47b85e));
      springCols.push(new THREE.Color(0x3fc95c), new THREE.Color(0x64df78));
      autumnCols.push(new THREE.Color(0xd97706), new THREE.Color(0xf59e0b));
      winterCols.push(new THREE.Color(0xbcd5e8), new THREE.Color(0xdcebf7));

      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.22 * s, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.42),
        this.lib.toon(0xf5faff)
      );
      cap.position.y = 0.24 * s;
      cap.scale.setScalar(0.001);
      cap.visible = false;
      crown.add(cap);
      snowCaps.push(cap);
    }

    // Bright flower blossoms nestled over the bush
    for (let f = 0; f < 6; f++) {
      const ang = (f / 6) * Math.PI * 2;
      const rad = (0.14 + (f % 2) * 0.08) * s;
      const fl = new THREE.Mesh(
        new THREE.SphereGeometry(0.052 * s, 6, 6),
        this.lib.toon(flowerColors[f % flowerColors.length])
      );
      fl.position.set(
        Math.cos(ang) * rad,
        (options.topiary ? 0.14 : 0.24) * s + (f % 2) * 0.04 * s,
        Math.sin(ang) * rad
      );
      crown.add(fl);
    }

    gr.add(crown);
    gr.position.set(wp.x, -0.015, wp.z);
    this.group.add(gr);

    this.trees.push({
      group: gr,
      crown,
      phase: Math.random() * Math.PI * 2,
      kind: 'bush',
      foliageMeshes,
      baseColors: baseCols,
      springColors: springCols,
      autumnColors: autumnCols,
      winterColors: winterCols,
      snowCaps,
    });

    if (options.withButterfly) {
      const bGroup = new THREE.Group();
      const wingCol = flowerColors[0] ?? 0xffeb3b;
      const wMat = this.lib.toon(wingCol, { side: THREE.DoubleSide });
      const wgL = new THREE.PlaneGeometry(0.085, 0.075);
      wgL.translate(-0.042, 0, 0);
      const wingL = new THREE.Mesh(wgL, wMat);
      const wgR = new THREE.PlaneGeometry(0.085, 0.075);
      wgR.translate(0.042, 0, 0);
      const wingR = new THREE.Mesh(wgR, wMat);
      bGroup.add(wingL, wingR);
      bGroup.position.set(wp.x, 0.42, wp.z);
      this.group.add(bGroup);

      this.butterflies.push({
        group: bGroup,
        wingL,
        wingR,
        centerX: wp.x,
        centerZ: wp.z,
        baseY: 0.36 + 0.12 * s,
        radius: 0.28 + Math.random() * 0.16,
        speed: 1.5 + Math.random() * 0.6,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  public populateHotelFlora(): void {
    // Hotel-themed board corners (never placing generic identical trees or ocean clutter!)
    // NE Corner -> Safari Umbrella Acacia; SW Corner -> Président Manor Oak; SE Corner -> Boomerang Golden Wattle
    this.addSavannaAcacia(0.966, 0.052, 1.12);
    this.addManorOak(0.036, 0.946, 1.14);
    this.addAustralianWattle(0.964, 0.944, 1.14);

    // 1. WAIKIKI: 6 sandy coastal palms + hibiscus flower bushes along beach curve
    const sandyPalms: [number, number, number, number][] = [
      [0.142, 0.024, 0.96, -0.20],
      [0.092, 0.088, 0.92, 0.22],
      [0.042, 0.168, 0.88, -0.18],
      [0.036, 0.244, 0.85, 0.16],
      [0.316, 0.058, 0.96, -0.22],
      [0.324, 0.122, 0.84, 0.18],
    ];
    sandyPalms.forEach(([u, v, scale, lean]) => {
      const p = NW(u, v);
      this.addPalm(p.x, p.z, scale, lean);
    });
    this.addFlowerGrove(0.354, 0.248, 0.82, [0xff4081, 0xffeb3b, 0xff7043], { withButterfly: true });
    this.addFlowerGrove(0.132, 0.238, 0.78, [0xff4081, 0xffffff, 0xffca28]);

    // 2. SAFARI: Iconic African Baobabs framing the savannah lodge & watering hole
    this.addBaobab(0.766, 0.088, 1.02);
    this.addBaobab(0.848, 0.136, 0.94);
    this.addBaobab(0.824, 0.312, 0.98);
    this.addBaobab(0.966, 0.096, 0.88);

    // 3. FUJIYAMA: Blooming Japanese Sakura Cherry Trees around zen garden & koi pond
    this.addSakura(0.662, 0.648, 0.95);
    this.addSakura(0.732, 0.742, 0.98);
    this.addSakura(0.782, 0.742, 0.96);
    this.addSakura(0.854, 0.588, 0.92);
    this.addSakura(0.838, 0.704, 0.88);

    // 4. TAJ MAHAL: Sacred Indian Banyans + symmetrical Mughal Garden Cypresses + floral urns
    this.addIndianBanyan(0.366, 0.068, 0.98);
    this.addIndianBanyan(0.542, 0.068, 0.98);
    this.addMughalCypress(0.416, 0.178, 0.92);
    this.addMughalCypress(0.498, 0.178, 0.92);
    this.addFlowerGrove(0.396, 0.288, 0.86, [0xff7043, 0xffca28, 0xffffff], { withButterfly: true });
    this.addFlowerGrove(0.524, 0.264, 0.86, [0xff7043, 0xffffff, 0xffab40]);

    // 5. ROYAL: Manicured Royal Topiaries & crimson/gold/cobalt flower beds
    this.addFlowerGrove(0.146, 0.394, 0.92, [0xe53935, 0xffd54f, 0xffffff], { topiary: true });
    this.addFlowerGrove(0.158, 0.514, 0.88, [0x29b6f6, 0xffd54f, 0xe53935], { withButterfly: true });
    this.addFlowerGrove(0.244, 0.526, 0.86, [0xe53935, 0xffeb3b, 0xffffff], { topiary: true });
    this.addFlowerGrove(0.312, 0.540, 0.86, [0x29b6f6, 0xffd54f, 0xffffff], { topiary: true });
    this.addFlowerGrove(0.362, 0.428, 0.90, [0xe53935, 0xffeb3b, 0xffffff], { withButterfly: true });

    // 6. L'ÉTOILE: Parisian park avenue trees + colorful flower parterres in the haricot park & central plaza
    this.addDeciduousTree(NW(0.688, 0.308).x, NW(0.688, 0.308).z, 0.76);
    this.addDeciduousTree(NW(0.708, 0.360).x, NW(0.708, 0.360).z, 0.78);
    this.addFlowerGrove(0.696, 0.408, 0.86, [0xec407a, 0xffeb3b, 0xba68c8], { withButterfly: true });
    this.addFlowerGrove(0.464, 0.562, 0.74, [0xe53935, 0xffeb3b, 0xffffff], { topiary: true });
    this.addFlowerGrove(0.548, 0.562, 0.74, [0xe53935, 0xffeb3b, 0xffffff], { topiary: true });

    // 7. PRESIDENT: Grand manor oaks & White House rose/hydrangea flower beds
    this.addManorOak(0.048, 0.625, 0.82);
    this.addManorOak(0.368, 0.862, 0.80);
    this.addFlowerGrove(0.126, 0.658, 0.88, [0xd32f2f, 0xffffff, 0x1e88e5], { withButterfly: true });
    this.addFlowerGrove(0.258, 0.836, 0.82, [0xd32f2f, 0xffffff, 0x1e88e5], { topiary: true });
    this.addFlowerGrove(0.368, 0.928, 0.84, [0x1e88e5, 0xffffff, 0xd32f2f], { withButterfly: true });

    // 8. BOOMERANG: Australian golden wattle/outback trees & vibrant coral/gold flower beds
    this.addAustralianWattle(0.938, 0.752, 0.82);
    this.addFlowerGrove(0.822, 0.872, 0.86, [0xff7043, 0xffca28, 0xff4081], { withButterfly: true });
    this.addFlowerGrove(0.896, 0.826, 0.86, [0xffca28, 0xff5722, 0xffffff]);
    this.addFlowerGrove(0.798, 0.942, 0.80, [0xff7043, 0xffeb3b, 0xff4081]);
  }

  public getSeasonState(elapsed: number): {
    season: SeasonName;
    winterWeight: number;
    autumnWeight: number;
    springWeight: number;
    summerWeight: number;
    sakuraBloomWeight: number;
  } {
    // 0.00..0.25 Spring, 0.25..0.50 Summer, 0.50..0.75 Autumn, 0.75..1.00 Winter
    const cycle = (((elapsed + this.initialOffsetSec) / this.yearDuration) % 1 + 1) % 1;
    const bell = (center: number, width = 0.24) => {
      let d = Math.abs(cycle - center);
      if (d > 0.5) d = 1 - d;
      return Math.max(0, 1 - d / width);
    };

    const springWeight = bell(0.125);
    const summerWeight = bell(0.375);
    const autumnWeight = bell(0.625);
    const winterWeight = bell(0.875);

    let season: SeasonName = 'summer';
    if (cycle < 0.25) season = 'spring';
    else if (cycle < 0.5) season = 'summer';
    else if (cycle < 0.75) season = 'autumn';
    else season = 'winter';

    // Long-duration cherry blossom bloom pulse (peaks in Spring AND gentle secondary pulse in Summer)
    const longPulse = 0.5 + 0.5 * Math.sin(elapsed * 0.11);
    const sakuraBloomWeight = Math.min(1, springWeight * 1.15 + summerWeight * 0.35 + longPulse * 0.25) * (1 - winterWeight * 0.85);

    return {
      season,
      springWeight,
      summerWeight,
      autumnWeight,
      winterWeight,
      sakuraBloomWeight,
    };
  }

  public update(dt: number, elapsed: number): {
    winterWeight: number;
    autumnWeight: number;
    springWeight: number;
    snowLevel: number;
  } {
    const st = this.getSeasonState(elapsed);
    const windMult = 1 + st.autumnWeight * 0.55 + st.winterWeight * 0.35;

    // 1. Update every tree & bush: gust sway + seasonal color interpolation + snow cap melt/growth + sakura bloom scale
    for (let i = 0; i < this.trees.length; i++) {
      const t = this.trees[i];
      const gust =
        (Math.sin(elapsed * 2.1 + t.phase) * 0.055 +
          Math.sin(elapsed * 4.3 + t.phase * 1.7) * 0.022) *
        windMult;
      t.crown.rotation.z = gust;
      t.crown.rotation.x = Math.cos(elapsed * 1.5 + t.phase) * 0.04 * windMult;

      // Long-duration cherry blossom fullness animation on Fujiyama Sakuras
      if (t.kind === 'sakura') {
        const sakuraScale = 0.86 + st.sakuraBloomWeight * 0.24;
        t.crown.scale.setScalar(sakuraScale);
      }

      for (let m = 0; m < t.foliageMeshes.length; m++) {
        const mat = t.foliageMeshes[m].material as THREE.MeshToonMaterial;
        _cTmp.copy(t.baseColors[m]);
        if (st.springWeight > 0.01) {
          _cTmp.lerp(t.springColors[m], Math.min(1, st.springWeight * 1.1));
        }
        if (st.autumnWeight > 0.01) {
          _cTmp.lerp(t.autumnColors[m], Math.min(1, st.autumnWeight * 1.2));
        }
        if (st.winterWeight > 0.01) {
          _cTmp.lerp(t.winterColors[m], Math.min(1, st.winterWeight * 1.15));
        }
        mat.color.copy(_cTmp);
      }

      // Smooth snow cap accumulation on trees & bushes in Winter
      const snowShow = st.winterWeight > 0.14;
      const snowScale = Math.min(1, Math.max(0.001, (st.winterWeight - 0.14) / 0.45));
      for (let s = 0; s < t.snowCaps.length; s++) {
        const cap = t.snowCaps[s];
        cap.visible = snowShow;
        if (snowShow) {
          cap.scale.setScalar(snowScale);
        }
      }
    }

    // 2. Butterflies hovering over flower beds (active Spring & Summer, resting in Autumn/Winter)
    const butterflyActive = st.winterWeight < 0.35 && st.autumnWeight < 0.72;
    for (let i = 0; i < this.butterflies.length; i++) {
      const bf = this.butterflies[i];
      bf.group.visible = butterflyActive;
      if (!butterflyActive) continue;
      const a = elapsed * bf.speed + bf.phase;
      const nx = bf.centerX + Math.cos(a) * bf.radius;
      const nz = bf.centerZ + Math.sin(a * 1.3) * bf.radius * 0.85;
      const ny = bf.baseY + Math.sin(elapsed * 4.2 + bf.phase) * 0.09;
      bf.group.position.set(nx, ny, nz);
      bf.group.rotation.y = -a;
      const flap = Math.sin(elapsed * 22 + bf.phase) * 0.95;
      bf.wingL.rotation.z = flap;
      bf.wingR.rotation.z = -flap;
    }

    // 4. Fujiyama Sakura falling petals (continuous long gentle bloom shower outside Winter)
    const sakuraIntensity = Math.max(0.25, st.sakuraBloomWeight) * (1 - st.winterWeight);
    const activePetals = Math.round(this.sakuraCount * sakuraIntensity);
    const fujiOrigin = NW(0.755, 0.665);
    this.sakuraPetalsMesh.visible = activePetals > 0;
    if (activePetals > 0) {
      for (let i = 0; i < this.sakuraCount; i++) {
        if (i >= activePetals) {
          _dummy.scale.setScalar(0.0001);
          _dummy.updateMatrix();
          this.sakuraPetalsMesh.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        const p = this.sakuraPetals[i];
        p.x += (p.vx + Math.sin(elapsed * 1.4 + p.phase) * 0.25) * dt;
        p.y += p.vy * dt;
        p.z += (p.vz + Math.cos(elapsed * 1.2 + p.phase) * 0.18) * dt;
        p.rotX += dt * 1.8;
        p.rotY += dt * 1.3;
        p.rotZ += dt * 1.5;

        if (p.y < 0.04) {
          p.x = fujiOrigin.x + (Math.random() - 0.5) * 8.6;
          p.y = 3.2 + Math.random() * 1.8;
          p.z = fujiOrigin.z + (Math.random() - 0.5) * 6.8;
        }
        _dummy.position.set(p.x, p.y, p.z);
        _dummy.rotation.set(p.rotX, p.rotY, p.rotZ);
        _dummy.scale.setScalar(p.scale);
        _dummy.updateMatrix();
        this.sakuraPetalsMesh.setMatrixAt(i, _dummy.matrix);
      }
      this.sakuraPetalsMesh.instanceMatrix.needsUpdate = true;
    }

    // 5. Autumn falling leaves across the whole board
    const activeLeaves = Math.round(this.autumnCount * Math.min(1, st.autumnWeight * 1.45));
    this.autumnLeavesMesh.visible = activeLeaves > 2;
    if (activeLeaves > 2) {
      for (let i = 0; i < this.autumnCount; i++) {
        if (i >= activeLeaves) {
          _dummy.scale.setScalar(0.0001);
          _dummy.updateMatrix();
          this.autumnLeavesMesh.setMatrixAt(i, _dummy.matrix);
          continue;
        }
        const p = this.autumnLeaves[i];
        p.x += (p.vx + Math.sin(elapsed * 1.6 + p.phase) * 0.45) * dt;
        p.y += p.vy * dt;
        p.z += (p.vz + Math.cos(elapsed * 1.3 + p.phase) * 0.35) * dt;
        p.rotX += dt * 2.4;
        p.rotY += dt * 2.1;
        p.rotZ += dt * 1.8;
        if (p.y < 0.05 || p.x > 24) {
          p.x = (Math.random() - 0.5) * 44;
          p.y = 8 + Math.random() * 6;
          p.z = (Math.random() - 0.5) * 36;
        }
        _dummy.position.set(p.x, p.y, p.z);
        _dummy.rotation.set(p.rotX, p.rotY, p.rotZ);
        _dummy.scale.setScalar(p.scale);
        _dummy.updateMatrix();
        this.autumnLeavesMesh.setMatrixAt(i, _dummy.matrix);
      }
      this.autumnLeavesMesh.instanceMatrix.needsUpdate = true;
    }

    // 6. Winter falling snowflakes
    const snowOpacity = Math.max(0, Math.min(0.9, (st.winterWeight - 0.12) * 1.35));
    this.snowMat.opacity = snowOpacity;
    this.snowPoints.visible = snowOpacity > 0.02;
    if (this.snowPoints.visible) {
      const attr = this.snowPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < this.snowCount; i++) {
        const idx = i * 3;
        this.snowPositions[idx] += Math.sin(elapsed * 0.9 + i) * 0.45 * dt;
        this.snowPositions[idx + 1] -= this.snowSpeeds[i] * dt;
        this.snowPositions[idx + 2] += Math.cos(elapsed * 0.8 + i) * 0.35 * dt;
        if (this.snowPositions[idx + 1] < 0.02) {
          this.snowPositions[idx] = (Math.random() - 0.5) * 50;
          this.snowPositions[idx + 1] = 14 + Math.random() * 4;
          this.snowPositions[idx + 2] = (Math.random() - 0.5) * 42;
        }
      }
      attr.needsUpdate = true;
    }

    return {
      winterWeight: st.winterWeight,
      autumnWeight: st.autumnWeight,
      springWeight: st.springWeight,
      snowLevel: Math.min(1, Math.max(0, (st.winterWeight - 0.14) / 0.48)),
    };
  }

  public dispose(): void {
    this.snowTex.dispose();
    this.snowPoints.geometry.dispose();
    this.snowMat.dispose();
    this.sakuraPetalsMesh.geometry.dispose();
    (this.sakuraPetalsMesh.material as THREE.Material).dispose();
    this.autumnLeavesMesh.geometry.dispose();
    (this.autumnLeavesMesh.material as THREE.Material).dispose();
    this.createdMats.forEach((m) => m.dispose());
    this.createdMats = [];
  }
}

export function lerpSeasonalHex(baseHex: number, autumnHex: number, winterHex: number, autumnW: number, winterW: number, out: THREE.Color): THREE.Color {
  out.setHex(baseHex);
  if (autumnW > 0.01) {
    _cTmp2.setHex(autumnHex);
    out.lerp(_cTmp2, Math.min(1, autumnW));
  }
  if (winterW > 0.01) {
    _cTmp2.setHex(winterHex);
    out.lerp(_cTmp2, Math.min(1, winterW));
  }
  return out;
}
