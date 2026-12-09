import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  BANQUE_N,
  BH,
  BoardCalibration,
  BOOMERANG_SPINE_UV,
  BW,
  ETOILE_CENTER_UV,
  H,
  HOTELS,
  HotelId,
  MAIRIE_N,
  NW,
  PARK_COLORS,
  PARK_CFG,
  PLOT_ORDER,
  riverPoints,
  riverWidthAt,
} from './constants';
import { AnimatedPropsRegistry, HotelModelBuilder } from './hotelModels';
import { createHotelLivingGroup, HotelLivingGroup, SkyTrafficController } from './livingWorld';
import { ToonLibrary } from './toonMaterials';

export type CamMode = 'orbit' | 'top' | 'fp';
export type LightingMode = 'auto' | 'day' | 'night';

const _colA = new THREE.Color();
const _colB = new THREE.Color();
const _colC = new THREE.Color();

interface FlyingBill {
  mesh: THREE.Mesh;
  start: THREE.Vector3;
  end: THREE.Vector3;
  elapsed: number;
  duration: number;
}

const _v3A = new THREE.Vector3();
const _v3B = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class HotelScene3D {
  public angle = -0.9;
  public dist = 17;
  public hgt = 11.5;
  public tx = 0;
  public tz = 0;
  public mode: CamMode = 'orbit';
  public autoFollow = true;
  public followZoom = false;
  public topH = 56;
  public mainIdx: Record<HotelId, number> = {} as Record<HotelId, number>;
  public stallIdx: number[] = [0, 1, 2, 3];

  private canvas: HTMLCanvasElement;
  private scene!: THREE.Scene;
  private cam!: THREE.PerspectiveCamera;
  private ren!: THREE.WebGLRenderer;
  private isSoftwareGl = false;
  private lib = new ToonLibrary();
  private builder = new HotelModelBuilder(this.lib);
  private registry: AnimatedPropsRegistry = {
    flags: [],
    birds: [],
    poolTex: null,
    trees: [],
    constructions: [],
    fountains: [],
  };
  private clouds: { group: THREE.Group; speed: number; baseY: number; phase: number }[] = [];
  private cloudMat: THREE.MeshToonMaterial | null = null;
  private windmillHub: THREE.Group | null = null;

  private cal!: BoardCalibration;
  private curve!: THREE.CatmullRomCurve3;
  private cellPts: { x: number; z: number; ang: number }[] = [];
  private frac: number[] = [];
  private hotels3: Partial<Record<HotelId, THREE.Group>> = {};
  private hotelPrevStage: Partial<Record<HotelId, number>> = {};
  private hotelStages: Partial<Record<HotelId, number>> = {};
  private hotelLiving: Partial<Record<HotelId, HotelLivingGroup>> = {};
  private skyTraffic: SkyTrafficController | null = null;
  private cars: Record<number, THREE.Group> = {};
  private carPositions: Record<number, number> = {};
  private activeCarId = 0;
  private diceM: THREE.Mesh[] = [];
  private hlMesh!: THREE.Mesh;
  private slotMeshes: THREE.Mesh[] = [];
  private riverTex: THREE.CanvasTexture | null = null;
  private riverSparkleTex: THREE.CanvasTexture | null = null;
  private cashBills: FlyingBill[] = [];
  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private prevCam: {
    mode: CamMode;
    tx: number;
    tz: number;
    autoFollow: boolean;
    followZoom: boolean;
    topH: number;
    angle: number;
    dist: number;
    hgt: number;
  } | null = null;

  public lightingMode: LightingMode = 'auto';
  private nightBlend = 0;

  private clock = new THREE.Clock();
  private rafId = 0;
  private disposed = false;
  private onCellClick?: (x: number, z: number) => void;
  private onModeChange?: (mode: CamMode) => void;

  constructor(
    canvas: HTMLCanvasElement,
    callbacks?: {
      onClickWorld?: (x: number, z: number) => void;
      onModeChange?: (mode: CamMode) => void;
    }
  ) {
    this.canvas = canvas;
    this.onCellClick = callbacks?.onClickWorld;
    this.onModeChange = callbacks?.onModeChange;
  }

  public init(cal: BoardCalibration, boardImageUrl: string | null): void {
    this.cal = cal;
    this.isSoftwareGl = detectSoftwareGl();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1f2f3b);
    this.scene.fog = new THREE.FogExp2(0x1f2f3b, 0.0042);

    this.cam = new THREE.PerspectiveCamera(
      48,
      this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight),
      0.1,
      400
    );

    this.ren = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.ren.setSize(window.innerWidth, window.innerHeight);
    this.ren.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.ren.outputColorSpace = THREE.SRGBColorSpace;
    // Preserve saturated 1990s board colors without ACES desaturation/washout
    this.ren.toneMapping = THREE.NoToneMapping;
    this.ren.toneMappingExposure = 1.0;
    this.ren.shadowMap.enabled = !this.isSoftwareGl;
    this.ren.shadowMap.type = THREE.PCFSoftShadowMap;

    const pmrem = new THREE.PMREMGenerator(this.ren);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.hemiLight = new THREE.HemisphereLight(0xf6f9ff, 0x6b4c35, 0.58);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff5e4, 0.72);
    this.keyLight.position.set(24, 44, 20);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.02;
    Object.assign(this.keyLight.shadow.camera, {
      left: -34,
      right: 34,
      top: 30,
      bottom: -30,
      near: 2,
      far: 110,
    });
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x9ed8ff, 0.24);
    this.rimLight.position.set(-28, 18, -22);
    this.scene.add(this.rimLight);

    this.buildTable();
    this.buildTrack();
    this.buildBoardBase(boardImageUrl);
    this.buildRiver();
    this.buildDecor();
    this.buildDice3D();
    this.skyTraffic = new SkyTrafficController(this.lib, this.cal);
    this.scene.add(this.skyTraffic.group);
    this.updCam();
    this.bindPointer();

    window.addEventListener('resize', this.handleResize);
    this.canvas.addEventListener('webglcontextlost', this.handleContextLost);

    if (!this.isSoftwareGl) {
      this.ren.compile(this.scene, this.cam);
    }

    this.loop();
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    this.cam.aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.cam.updateProjectionMatrix();
    this.ren.setSize(window.innerWidth, window.innerHeight);
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
  };

  public setLightingMode(mode: LightingMode): void {
    this.lightingMode = mode;
    if (mode === 'day') this.applyLightingBlend(0);
    else if (mode === 'night') this.applyLightingBlend(1);
  }

  public setNightMode(night: boolean): void {
    this.setLightingMode(night ? 'night' : 'day');
  }

  private applyLightingBlend(t: number): void {
    const b = Math.max(0, Math.min(1, t));
    this.nightBlend = b;
    this.lib.setNightBlend(b);

    // 3-stop palette: Day (0.0) -> Golden Sunset Dusk (0.5) -> Neon Night (1.0)
    const bgDay = 0x1f2f3b;
    const bgDusk = 0x2b1d38;
    const bgNight = 0x07101c;

    if (b <= 0.5) {
      const k = b * 2;
      _colA.setHex(bgDay).lerp(_colB.setHex(bgDusk), k);
      this.hemiLight.color.setHex(0xf6f9ff).lerp(_colC.setHex(0xffb48a), k);
      this.hemiLight.groundColor.setHex(0x6b4c35).lerp(_colC.setHex(0x3a2836), k);
      this.hemiLight.intensity = 0.58 - 0.08 * k;

      this.keyLight.color.setHex(0xfff5e4).lerp(_colC.setHex(0xff9248), k);
      this.keyLight.intensity = 0.72 - 0.1 * k;

      this.rimLight.color.setHex(0x9ed8ff).lerp(_colC.setHex(0xff64c8), k);
      this.rimLight.intensity = 0.24 + 0.16 * k;
    } else {
      const k = (b - 0.5) * 2;
      _colA.setHex(bgDusk).lerp(_colB.setHex(bgNight), k);
      this.hemiLight.color.setHex(0xffb48a).lerp(_colC.setHex(0x4e7aa8), k);
      this.hemiLight.groundColor.setHex(0x3a2836).lerp(_colC.setHex(0x151926), k);
      this.hemiLight.intensity = 0.5 - 0.06 * k;

      this.keyLight.color.setHex(0xff9248).lerp(_colC.setHex(0x7baeff), k);
      this.keyLight.intensity = 0.62 - 0.14 * k;

      this.rimLight.color.setHex(0xff64c8).lerp(_colC.setHex(0x00d8ff), k);
      this.rimLight.intensity = 0.4 + 0.18 * k;
    }

    (this.scene.background as THREE.Color).copy(_colA);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(_colA);
      this.scene.fog.density = 0.0042 + b * 0.0048;
    }

    if (this.cloudMat) {
      if (b <= 0.5) {
        this.cloudMat.color.setHex(0xfafcff).lerp(_colC.setHex(0xffd0b0), b * 2);
      } else {
        this.cloudMat.color.setHex(0xffd0b0).lerp(_colC.setHex(0x637fa8), (b - 0.5) * 2);
      }
    }
  }

  private woodTex(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const x = c.getContext('2d')!;
    x.fillStyle = '#7e522e';
    x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 90; i++) {
      x.strokeStyle = `rgba(${55 + ((Math.random() * 50) | 0)},${32 + ((Math.random() * 30) | 0)},15,${0.08 + Math.random() * 0.14})`;
      x.lineWidth = 1 + Math.random() * 3;
      x.beginPath();
      const y = Math.random() * 512;
      x.moveTo(0, y);
      x.bezierCurveTo(170, y + Math.random() * 14 - 7, 340, y + Math.random() * 14 - 7, 512, y);
      x.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(4, 4);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  private buildTable(): void {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240),
      new THREE.MeshLambertMaterial({ map: this.woodTex() })
    );
    m.rotation.x = -Math.PI / 2;
    m.position.y = -1.35;
    m.receiveShadow = true;
    this.scene.add(m);
  }

  private buildTrack(): void {
    this.curve = new THREE.CatmullRomCurve3(
      this.cal.trackWorld.map((p) => new THREE.Vector3(p.x, 0, p.z)),
      true,
      'catmullrom',
      0.5
    );
    this.cellPts = this.cal.centers.map((c, i) => {
      const t = this.curve.getTangent(i / this.cal.M);
      return { x: c.x, z: c.z, ang: Math.atan2(t.z, t.x) };
    });
    this.frac = this.cellPts.map((_, i) => i / this.cal.M);
  }

  private uAtX(x: number): number {
    const M = this.frac.length;
    const i = ((Math.floor(x) % M) + M) % M;
    const f = x - Math.floor(x);
    const u1 = this.frac[i];
    let u2 = this.frac[(i + 1) % M];
    if (u2 < u1) u2 += 1;
    return (((u1 + (u2 - u1) * f) % 1) + 1) % 1;
  }

  private boardPrint(): THREE.CanvasTexture {
    const W = 2048;
    const Hh = 1694;
    const S = W / BW;
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = Hh;
    const g = cv.getContext('2d')!;
    const PX = (x: number) => (x + BW / 2) * S;
    const PY = (z: number) => (z + BH / 2) * S;

    g.fillStyle = '#ddd3c0';
    g.fillRect(0, 0, W, Hh);

    const poly = (pts: [number, number][], c: string) => {
      g.fillStyle = c;
      g.beginPath();
      pts.forEach((p, i) => (i ? g.lineTo(PX(p[0]), PY(p[1])) : g.moveTo(PX(p[0]), PY(p[1]))));
      g.closePath();
      g.fill();
    };

    poly([[-23, -19], [-7, -19], [-8, -13], [-13, -9], [-17, -6], [-21, -4], [-23, -2]], '#f4d03f');
    poly([[-7, -19], [5, -19], [5, -9], [2, -5], [-1, -5], [-8, -9], [-8, -13]], '#8d6e63');
    poly([[5, -19], [23, -19], [23, -6], [19, -6], [16, -9], [5, -12]], '#d9c08a');
    poly([[-23, 19], [-23, 4], [-17, 5], [-12, 7], [-7, 9], [-2, 11], [2, 13], [2, 19]], '#9aa7c0');
    poly([[13, 19], [23, 19], [23, 8], [19, 9], [16, 11], [13, 14]], '#e07b39');
    poly([[-17, -6], [-11, -7], [-8, -3], [-9, 1], [-13, 2], [-17, 0]], '#66bb6a');
    poly([[8, 1], [14, 0], [15, 4], [13, 7], [9, 7], [8, 4]], '#ef9a9a');
    poly([[-4, -2], [4, -3], [7, 0], [7, 4], [2, 6], [-3, 5], [-5, 1]], '#d3c9b4');
    poly([[-1, 11], [6, 11], [6, 19], [-1, 19]], '#cfc8b8');

    const pts = this.curve.getSpacedPoints(700);
    const strokePath = (w: number) => {
      g.lineWidth = w * S;
      g.beginPath();
      pts.forEach((p, i) => (i ? g.lineTo(PX(p.x), PY(p.z)) : g.moveTo(PX(p.x), PY(p.z))));
      g.closePath();
      g.stroke();
    };
    g.lineCap = 'round';
    g.strokeStyle = '#4fc3f7';
    strokePath(3.15);
    g.strokeStyle = '#151515';
    strokePath(2.95);
    g.strokeStyle = '#f6f1e3';
    strokePath(2.2);

    PARK_CFG.forEach((p, i) => {
      const w = NW(p[0], p[1]);
      g.fillStyle = '#' + PARK_COLORS[i].toString(16).padStart(6, '0');
      g.fillRect(PX(w.x) - 0.42 * S, PY(w.z) - 0.42 * S, 0.84 * S, 0.84 * S);
    });

    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }

  private buildBoardBase(boardImageUrl: string | null): void {
    const mk = (w: number, h: number, d: number, c: number, y: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.lib.toon(c));
      m.position.y = y;
      m.receiveShadow = true;
      this.lib.addEdges(m, 25);
      this.scene.add(m);
    };
    mk(BW + 2, 1, BH + 2, 0xc62828, -0.85);
    mk(BW + 1, 1, BH + 1, 0xf6f1e3, -0.78);
    mk(BW, 1, BH, 0xe9dcc0, -0.6);

    const fallbackMap = this.boardPrint();
    const boardMat = new THREE.MeshLambertMaterial({ map: fallbackMap });
    const pr = new THREE.Mesh(new THREE.PlaneGeometry(BW, BH), boardMat);
    pr.rotation.x = -Math.PI / 2;
    pr.position.y = -0.08;
    pr.receiveShadow = true;
    this.scene.add(pr);

    if (boardImageUrl) {
      const loader = new THREE.TextureLoader();
      loader.load(
        boardImageUrl,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = this.ren.capabilities.getMaxAnisotropy();
          boardMat.map = tex;
          boardMat.needsUpdate = true;
          fallbackMap.dispose();
        },
        undefined,
        () => {
          // Keep procedural fallback cleanly on error
        }
      );
    }

    this.hlMesh = new THREE.Mesh(
      new THREE.BoxGeometry(2.3, 0.05, 2.6),
      new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.28 })
    );
    this.hlMesh.visible = false;
    this.scene.add(this.hlMesh);
  }

  private waterTex(sparkle = false): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 512;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, 128, 512);

    if (!sparkle) {
      const grad = g.createLinearGradient(0, 0, 128, 0);
      grad.addColorStop(0, 'rgba(14,56,92,0.96)');
      grad.addColorStop(0.14, 'rgba(34,116,178,0.92)');
      grad.addColorStop(0.5, 'rgba(72,175,235,0.88)');
      grad.addColorStop(0.86, 'rgba(34,116,178,0.92)');
      grad.addColorStop(1, 'rgba(14,56,92,0.96)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 128, 512);

      for (let i = 0; i < 40; i++) {
        g.strokeStyle = `rgba(255,255,255,${0.2 + Math.random() * 0.35})`;
        g.lineWidth = 1.5 + Math.random() * 2.5;
        const x = 12 + Math.random() * 104;
        const y = Math.random() * 512;
        const len = 30 + Math.random() * 75;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + (Math.random() * 14 - 7), y + len / 2, x, y + len);
        g.stroke();
      }
      g.strokeStyle = 'rgba(225,255,248,0.82)';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(4, 0);
      g.lineTo(4, 512);
      g.moveTo(124, 0);
      g.lineTo(124, 512);
      g.stroke();
    } else {
      for (let i = 0; i < 36; i++) {
        const x = 18 + Math.random() * 92;
        const y = Math.random() * 512;
        g.fillStyle = `rgba(255,255,255,${0.25 + Math.random() * 0.55})`;
        g.beginPath();
        g.ellipse(x, y, 2 + Math.random() * 4, 8 + Math.random() * 14, 0, 0, Math.PI * 2);
        g.fill();
      }
    }

    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  private buildRiver(): void {
    const pts = riverPoints();
    if (pts.length < 2) return;
    const curve = new THREE.CatmullRomCurve3(
      pts.map((p) => new THREE.Vector3(p.x, 0, p.z)),
      false,
      'catmullrom',
      0.5
    );
    const N = 120;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const p = curve.getPoint(t);
      const tg = curve.getTangent(t);
      const nx = -tg.z;
      const nz = tg.x;
      const L = Math.hypot(nx, nz) || 1;
      const wI = riverWidthAt(pts, t);
      pos.push(p.x + (nx / L) * wI, 0, p.z + (nz / L) * wI, p.x - (nx / L) * wI, 0, p.z - (nz / L) * wI);
      uv.push(0, t * 8, 1, t * 8);
      if (i < N) {
        const o = i * 2;
        idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();

    this.riverTex = this.waterTex(false);
    const mat = new THREE.MeshBasicMaterial({
      map: this.riverTex,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 0.02;
    mesh.renderOrder = 6;
    this.scene.add(mesh);

    // Second shimmering reflection layer
    this.riverSparkleTex = this.waterTex(true);
    const sparkleMat = new THREE.MeshBasicMaterial({
      map: this.riverSparkleTex,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const sparkleMesh = new THREE.Mesh(geo, sparkleMat);
    sparkleMesh.position.y = 0.035;
    sparkleMesh.renderOrder = 7;
    this.scene.add(sparkleMesh);
  }

  private toonTree(x: number, z: number, s = 1): void {
    const gr = new THREE.Group();
    const tr = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11 * s, 0.17 * s, 0.72 * s, 7),
      this.lib.toon(0x6d4c41)
    );
    tr.position.y = 0.36 * s;
    tr.castShadow = true;

    const crown = new THREE.Group();
    crown.position.y = 0.95 * s;
    const lf1 = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.56 * s, 0),
      this.lib.toon(0x43a047)
    );
    lf1.castShadow = true;
    this.lib.addHullOutline(lf1, 1.05);
    const lf2 = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.38 * s, 0),
      this.lib.toon(0x66bb6a)
    );
    lf2.position.set(0.16 * s, 0.28 * s, -0.1 * s);
    this.lib.addHullOutline(lf2, 1.05);
    crown.add(lf1, lf2);

    gr.add(tr, crown);
    gr.position.set(x, -0.04, z);
    this.scene.add(gr);
    this.registry.trees.push({ crown, phase: Math.random() * Math.PI * 2 });
  }

  private buildDecor(): void {
    [
      [-19.6, -17.6],
      [21.5, -17],
      [-21.5, 17],
      [21.5, 17],
    ].forEach((p) => this.toonTree(p[0], p[1], 1.25));

    // Scenic countryside Windmill (Moulin) with rotating lattice sails on NW corner lawn
    const moulin = new THREE.Group();
    const stonePlinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.66, 0.76, 0.24, 8),
      this.lib.toon(0x90a4ae)
    );
    stonePlinth.position.y = 0.12;
    stonePlinth.castShadow = true;
    stonePlinth.receiveShadow = true;
    this.lib.addEdges(stonePlinth, 24);

    const tower = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.64, 1.85, 8),
      this.lib.toon(0xf3ebd8)
    );
    tower.position.y = 0.24 + 0.925;
    tower.castShadow = true;
    tower.receiveShadow = true;
    this.lib.addEdges(tower, 24);

    const balcony = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.56, 0.08, 8),
      this.lib.toon(0x8d5b3c)
    );
    balcony.position.y = 1.98;
    this.lib.addEdges(balcony, 24);

    const roofCap = new THREE.Mesh(
      new THREE.ConeGeometry(0.58, 0.64, 8),
      this.lib.toon(0xc63d2f)
    );
    roofCap.position.y = 2.41;
    roofCap.castShadow = true;
    this.lib.addEdges(roofCap, 22);

    const mDoor = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.46, 0.12),
      this.lib.toon(0x5d4037)
    );
    mDoor.position.set(0.32, 0.47, 0.48);
    mDoor.rotation.y = 0.56;

    const mWin = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.24, 0.1),
      this.lib.toon(0xffe082, {
        emissive: 0xffd54f,
        emissiveIntensity: 0.18,
        isWindowLit: true,
      })
    );
    mWin.position.set(0.26, 1.38, 0.42);
    mWin.rotation.y = 0.56;

    // Rotating 4-blade timber & canvas lattice sail hub facing inward toward board center
    const hubMount = new THREE.Group();
    hubMount.position.set(0.32, 1.88, 0.36);
    hubMount.rotation.y = 0.72;
    const axle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 0.26, 8),
      this.lib.toon(0x5d4037)
    );
    axle.rotation.x = Math.PI / 2;
    hubMount.add(axle);

    const sailsHub = new THREE.Group();
    sailsHub.position.z = 0.12;
    const sparMat = this.lib.toon(0x6d4c41);
    const sailMat = this.lib.toon(0xfaf5e8, { side: THREE.DoubleSide });
    for (let s = 0; s < 4; s++) {
      const arm = new THREE.Group();
      arm.rotation.z = (s * Math.PI) / 2;
      const spar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.35, 0.04), sparMat);
      spar.position.y = 0.68;
      spar.castShadow = true;
      const canvasSail = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.98, 0.015), sailMat);
      canvasSail.position.set(0.14, 0.84, 0.01);
      canvasSail.rotation.y = 0.16;
      canvasSail.castShadow = true;
      this.lib.addEdges(canvasSail, 24);
      arm.add(spar, canvasSail);
      sailsHub.add(arm);
    }
    const hubCap = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), this.lib.toon(0xc63d2f));
    sailsHub.add(hubCap);
    hubMount.add(sailsHub);
    this.windmillHub = sailsHub;

    moulin.add(stonePlinth, tower, balcony, roofCap, mDoor, mWin, hubMount);
    moulin.position.set(-21.6, -0.04, -16.4);
    this.scene.add(moulin);

    // Drifting cel-shaded sky clouds overhead
    this.cloudMat = this.lib.toon(0xfafcff);
    const cloudConfigs: [number, number, number, number, number][] = [
      [-24, 21.5, -13, 1.15, 0.42],
      [-8, 23.0, -4, 1.35, 0.34],
      [9, 20.8, -15, 1.05, 0.48],
      [22, 22.4, 3, 1.25, 0.38],
      [-16, 22.0, 12, 1.18, 0.45],
      [4, 23.6, 15, 1.30, 0.31],
      [27, 21.2, -7, 0.98, 0.52],
    ];
    cloudConfigs.forEach(([cx, cy, cz, scale, speed], idx) => {
      const cg = new THREE.Group();
      const puffs: [number, number, number, number][] = [
        [0, 0, 0, 1.1],
        [-0.95, -0.15, 0.18, 0.82],
        [0.95, -0.12, -0.15, 0.86],
        [0.32, 0.35, 0.12, 0.78],
        [-0.38, 0.28, -0.12, 0.72],
      ];
      puffs.forEach(([px, py, pz, r]) => {
        const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), this.cloudMat!);
        m.position.set(px, py, pz);
        m.scale.set(1.25, 0.72, 0.95);
        cg.add(m);
      });
      cg.scale.setScalar(scale);
      cg.position.set(cx, cy, cz);
      this.scene.add(cg);
      this.clouds.push({ group: cg, speed, baseY: cy, phase: idx * 1.3 });
    });

    const mw = NW(MAIRIE_N[0], MAIRIE_N[1]);
    const bw = NW(BANQUE_N[0], BANQUE_N[1]);
    const darkPlastic = this.lib.toon(0x22252b);

    // Mairie miniature (Mairie_59ccc6f8.jpg): beige/silver horizontal facade, black plinth + semicircular steps, black cupola roof
    const mairie = new THREE.Group();
    const { map: mMap, emissiveMap: mEm } = this.lib.facade('mairie');
    const mWall = this.lib.toon(0xffffff, {
      map: mMap,
      emissive: 0xffdf85,
      emissiveIntensity: 0.05,
      emissiveMap: mEm,
      isWindowLit: true,
    });
    const mPlinth = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.16, 2.55), darkPlastic);
    mPlinth.position.y = 0.08;
    // Semicircular front entrance steps facing -Z (toward Achat d'entrées line)
    const mStep1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.72, 0.1, 16, 1, false, Math.PI * 0.5, Math.PI),
      darkPlastic
    );
    mStep1.position.set(0, 0.05, -1.28);
    const mStep2 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.5, 0.16, 16, 1, false, Math.PI * 0.5, Math.PI),
      darkPlastic
    );
    mStep2.position.set(0, 0.08, -1.28);

    const mBody = new THREE.Mesh(new THREE.BoxGeometry(2.95, 1.48, 2.25), mWall);
    mBody.position.y = 0.16 + 0.74;
    mBody.castShadow = true;
    this.lib.addEdges(mBody, 22);

    const mRoofSlab = new THREE.Mesh(new THREE.BoxGeometry(3.32, 0.22, 2.62), darkPlastic);
    mRoofSlab.position.y = 1.75;
    mRoofSlab.castShadow = true;
    this.lib.addEdges(mRoofSlab, 22);

    const mCupola = new THREE.Mesh(new THREE.CylinderGeometry(0.74, 1.02, 0.42, 24), darkPlastic);
    mCupola.position.y = 2.06;
    mCupola.castShadow = true;
    this.lib.addEdges(mCupola, 22);

    mairie.add(mPlinth, mStep1, mStep2, mBody, mRoofSlab, mCupola);
    this.builder.createFlag(mairie, 0, 2.26, 0, 0x1e88e5, this.registry, 0.85);
    mairie.position.set(mw.x, -0.02, mw.z);
    this.scene.add(mairie);

    // Banque miniature (Banque_5a461f62.jpg): classical cream 2-story facade, fluted charcoal cornice, stepped roof + twin 4-flue chimneys
    const banque = new THREE.Group();
    const { map: bMap, emissiveMap: bEm } = this.lib.facade('banque');
    const bWall = this.lib.toon(0xffffff, {
      map: bMap,
      emissive: 0xffdf85,
      emissiveIntensity: 0.05,
      emissiveMap: bEm,
      isWindowLit: true,
    });
    const bBase = new THREE.Mesh(new THREE.BoxGeometry(4.55, 0.18, 2.45), darkPlastic);
    bBase.position.y = 0.09;
    const bSteps = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.16, 0.48), darkPlastic);
    bSteps.position.set(0, 0.08, -1.35);

    const bBody = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.65, 2.15), bWall);
    bBody.position.y = 0.18 + 0.825;
    bBody.castShadow = true;
    this.lib.addEdges(bBody, 22);

    // Fluted dark cornice collar
    const bCornice = new THREE.Mesh(new THREE.BoxGeometry(4.62, 0.42, 2.52), darkPlastic);
    bCornice.position.y = 2.04;
    bCornice.castShadow = true;
    this.lib.addEdges(bCornice, 22);
    for (let i = -7; i <= 7; i++) {
      const ribF = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.38, 0.08), darkPlastic);
      ribF.position.set(i * 0.28, 2.04, -1.28);
      const ribB = ribF.clone();
      ribB.position.z = 1.28;
      banque.add(ribF, ribB);
    }

    // Stepped slate roof tiers + twin 4-flue chimney stacks
    const bTier1 = new THREE.Mesh(new THREE.BoxGeometry(4.05, 0.22, 1.95), darkPlastic);
    bTier1.position.y = 2.36;
    const bTier2 = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.22, 1.45), darkPlastic);
    bTier2.position.y = 2.58;
    banque.add(bBase, bSteps, bBody, bCornice, bTier1, bTier2);

    [-1.78, 1.78].forEach((cx) => {
      const ch = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.38, 1.15), darkPlastic);
      ch.position.set(cx, 2.68, 0);
      banque.add(ch);
      for (let f = -1.5; f <= 1.5; f += 1) {
        const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.22, 6), darkPlastic);
        flue.position.set(cx, 2.94, f * 0.25);
        banque.add(flue);
      }
    });

    banque.position.set(bw.x, -0.02, bw.z);
    this.scene.add(banque);

    // Animated central fountain sculpture in L'Étoile plaza
    const ec = NW(ETOILE_CENTER_UV[0], ETOILE_CENTER_UV[1]);
    const fountain = new THREE.Group();
    const fRim = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.1, 8, 24),
      this.lib.toon(0xe6dcc8)
    );
    fRim.rotation.x = Math.PI / 2;
    fRim.position.y = 0.06;
    const fPoolWater = new THREE.Mesh(
      new THREE.CircleGeometry(1.12, 24),
      this.lib.toon(0x2d9be0)
    );
    fPoolWater.rotation.x = -Math.PI / 2;
    fPoolWater.position.y = 0.08;
    const fCenter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.26, 0.42, 12),
      this.lib.toon(0xf4e8d2)
    );
    fCenter.position.y = 0.21;
    const fBasin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.18, 0.14, 14),
      this.lib.toon(0x4fc3f7)
    );
    fBasin.position.y = 0.42;

    const eJetMat = this.lib.toon(0xc8f0ff, { transparent: true, opacity: 0.88 });
    const eJet = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.09, 0.36, 10), eJetMat);
    eJet.position.y = 0.65;
    const eRing = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.30, 24),
      this.lib.toon(0xe1f5fe, { side: THREE.DoubleSide, transparent: true, opacity: 0.75 })
    );
    eRing.rotation.x = -Math.PI / 2;
    eRing.position.y = 0.095;

    const eDroplets: { mesh: THREE.Mesh; angle: number; phase: number }[] = [];
    for (let d = 0; d < 8; d++) {
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 6), eJetMat);
      fountain.add(drop);
      eDroplets.push({ mesh: drop, angle: (d / 8) * Math.PI * 2, phase: d / 8 });
    }
    fountain.add(fRim, fPoolWater, fCenter, fBasin, eJet, eRing);
    fountain.position.set(ec.x, -0.04, ec.z);
    this.scene.add(fountain);
    this.registry.fountains.push({
      jet: eJet,
      ring: eRing,
      droplets: eDroplets,
      baseJetY: 0.65,
      baseRadius: 0.095,
      sprayHeight: 0.34,
      sprayRadius: 0.36,
      phase: 0,
    });
  }

  private buildDice3D(): void {
    this.diceM = [];
    const tex = (v: number, dark: boolean) => {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const x = c.getContext('2d')!;
      x.fillStyle = dark ? '#1a1c24' : '#fdfbf5';
      x.fillRect(0, 0, 128, 128);
      x.strokeStyle = dark ? '#454a5c' : '#d6cfc0';
      x.lineWidth = 6;
      x.strokeRect(3, 3, 122, 122);
      x.fillStyle = dark ? '#7CFC00' : '#181a22';
      const pips: Record<number, [number, number][]> = {
        1: [[64, 64]],
        2: [[40, 40], [88, 88]],
        3: [[36, 36], [64, 64], [92, 92]],
        4: [[40, 40], [88, 40], [40, 88], [88, 88]],
        5: [[38, 38], [90, 38], [64, 64], [38, 90], [90, 90]],
        6: [[40, 34], [88, 34], [40, 64], [88, 64], [40, 94], [88, 94]],
      };
      pips[v].forEach((p) => {
        x.beginPath();
        x.arc(p[0], p[1], 11, 0, Math.PI * 2);
        x.fill();
      });
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };

    for (let d = 0; d < 2; d++) {
      const mats = [1, 2, 3, 4, 5, 6].map((v) =>
        this.lib.toon(0xffffff, { map: tex(v, d === 1) })
      );
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 1.2), mats);
      m.position.set(-1.5 + d * 1.7, -0.7, BH / 2 + 1.65);
      m.rotation.set(0.35, 0.55, 0);
      m.castShadow = true;
      this.lib.addEdges(m, 25);
      this.scene.add(m);
      this.diceM.push(m);
    }
  }

  public spinDice(): void {
    const t0 = Date.now();
    const step = () => {
      if (this.disposed) return;
      const e = Date.now() - t0;
      this.diceM.forEach((m, i) => {
        m.rotation.x += 0.28 + i * 0.06;
        m.rotation.y += 0.24;
        m.position.y = -0.7 + Math.abs(Math.sin(e / 85 + i)) * 1.25;
      });
      if (e < 850) requestAnimationFrame(step);
      else this.diceM.forEach((m) => (m.position.y = -0.7));
    };
    step();
  }

  public hl(i: number, on: boolean): void {
    if (!this.hlMesh) return;
    const c = this.cellPts[i];
    if (!c) return;
    this.hlMesh.visible = on;
    if (on) {
      this.hlMesh.position.set(c.x, 0.04, c.z);
      this.hlMesh.rotation.y = -c.ang;
    }
  }

  public showSlotMarkers(slots: { c: number; u: number; v: number }[]): void {
    this.clearSlotMarkers();
    slots.forEach((s) => {
      const w = NW(s.u, s.v);
      const c = this.cellPts[s.c];
      if (!c) return;
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(1.55, 0.08, 1.05),
        new THREE.MeshBasicMaterial({ color: 0xffe033, transparent: true, opacity: 0.65 })
      );
      m.position.set(w.x, 0.05, w.z);
      m.rotation.y = -c.ang;
      this.scene.add(m);
      this.slotMeshes.push(m);
    });
  }

  public clearSlotMarkers(): void {
    this.slotMeshes.forEach((m) => this.scene.remove(m));
    this.slotMeshes = [];
  }

  public hotel3(
    hid: HotelId,
    stage: number,
    entries: number[],
    ownerColor: number | null,
    animateNew = false
  ): void {
    const prevStage = this.hotelPrevStage[hid] ?? 0;
    this.hotelPrevStage[hid] = stage;
    this.hotelStages[hid] = stage;
    delete this.hotelLiving[hid];

    const oldGroup = this.hotels3[hid];
    if (oldGroup) {
      const notInOld = (obj: THREE.Object3D): boolean => {
        let p: THREE.Object3D | null = obj;
        while (p) {
          if (p === oldGroup) return false;
          p = p.parent;
        }
        return true;
      };
      this.registry.flags = this.registry.flags.filter((f) => {
        if (!notInOld(f.mesh)) {
          f.geometry.dispose();
          return false;
        }
        return true;
      });
      this.registry.birds = this.registry.birds.filter((b) => notInOld(b.root));
      this.registry.trees = this.registry.trees.filter((t) => notInOld(t.crown));
      this.registry.fountains = this.registry.fountains.filter((f) => notInOld(f.jet));
      this.scene.remove(oldGroup);
    }

    const h = H(hid);
    const g = new THREE.Group();
    this.scene.add(g);

    const plots = this.cal.plotsW[hid];
    const order = PLOT_ORDER[hid] || [this.mainIdx[hid] ?? 0];
    const ec = NW(ETOILE_CENTER_UV[0], ETOILE_CENTER_UV[1]);
    const boomBend = NW(BOOMERANG_SPINE_UV[1][0], BOOMERANG_SPINE_UV[1][1]);

    const nb = Math.max(0, Math.min(stage, 1 + h.ann.length));
    for (let b = 0; b < nb; b++) {
      const pi = order[b] ?? b;
      const pl = plots[pi];
      if (!pl) continue;
      const isMain = b === 0;
      const unit = this.builder.buildHotelUnit(hid, pi, isMain, ownerColor, this.registry);

      if (hid === 'boomerang') {
        unit.position.set(boomBend.x, -0.02, boomBend.z);
        unit.rotation.y = 0;
      } else if (hid === 'etoile') {
        unit.position.set(pl.x, -0.02, pl.z);
        // Curve inward directly around the central Étoile fountain plaza
        unit.rotation.y = Math.atan2(ec.x - pl.x, ec.z - pl.z);
      } else {
        unit.position.set(pl.x, -0.02, pl.z);
        unit.rotation.y = -pl.rot;
      }
      g.add(unit);

      if (animateNew && stage > prevStage && b === nb - 1 && stage <= 1 + h.ann.length) {
        this.builder.spawnConstructionFx(
          this.scene,
          unit,
          unit.position.clone(),
          this.registry
        );
      }
    }

    if (stage > 1 + h.ann.length) {
      const { group: leisure, center } = this.builder.buildLeisureComplex(
        hid,
        ownerColor,
        this.registry
      );
      g.add(leisure);

      if (animateNew && stage > prevStage) {
        this.builder.spawnConstructionFx(this.scene, leisure, center, this.registry, true);
      }
    }

    entries.forEach((ci) => {
      const slot = (this.cal.slots[hid] || []).find((s) => s.c === ci);
      if (!slot) return;
      const w = NW(slot.u, slot.v);
      const c = this.cellPts[ci];
      if (!c) return;
      const gate = this.builder.buildEntranceGate(w.x, w.z, -c.ang, ownerColor);
      g.add(gate);
    });

    // Living themed miniature guests, tennis players, swimmers & springboard diver
    const living = createHotelLivingGroup(hid, stage, this.cal, this.lib);
    if (living) {
      g.add(living.group);
      this.hotelLiving[hid] = living;
    }

    this.hotels3[hid] = g;
  }

  public spawnCashBurst(fromCellOrWorld: { x: number; z: number }, toWorld: { x: number; z: number }): void {
    const colors = [0x4db6ac, 0xb39ddb, 0xffb74d, 0x64b5f6, 0xe57373];
    for (let i = 0; i < 6; i++) {
      const mat = this.lib.toon(colors[i % colors.length], { side: THREE.DoubleSide });
      const bill = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 0.22), mat);
      this.lib.addEdges(bill, 25);
      const start = new THREE.Vector3(
        fromCellOrWorld.x + (Math.random() - 0.5) * 0.6,
        0.4,
        fromCellOrWorld.z + (Math.random() - 0.5) * 0.6
      );
      const end = new THREE.Vector3(
        toWorld.x + (Math.random() - 0.5) * 0.5,
        0.5,
        toWorld.z + (Math.random() - 0.5) * 0.5
      );
      bill.position.copy(start);
      this.scene.add(bill);
      this.cashBills.push({
        mesh: bill,
        start,
        end,
        elapsed: -i * 0.06,
        duration: 0.72,
      });
    }
  }

  public getCarWorldPos(pid: number): { x: number; z: number } {
    const c = this.cars[pid];
    if (c) return { x: c.position.x, z: c.position.z };
    return this.stallPos(pid);
  }

  public stallPos(pid: number): { x: number; z: number } {
    const i = this.stallIdx[pid] ?? pid;
    return this.cal.stalls[Math.min(i, this.cal.stalls.length - 1)];
  }

  public setActivePlayer(pid: number): void {
    this.activeCarId = pid;
  }

  public car(pid: number, color: number, pos: number): void {
    if (this.cars[pid]) this.scene.remove(this.cars[pid]);
    this.carPositions[pid] = pos;

    // Stylized "Concept sports car by 3Demon" silhouette (+X = front nose, -X = rear tail)
    const g = new THREE.Group();
    const paint = new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.14,
      metalness: 0.25,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const glass = new THREE.MeshPhysicalMaterial({
      color: 0x0b0f18,
      roughness: 0.08,
      metalness: 0.2,
      clearcoat: 1.0,
    });
    const tireMat = this.lib.toon(0x16181e);
    const carbonMat = this.lib.toon(0x1d2028);
    const chrome = new THREE.MeshStandardMaterial({
      color: 0xf1f5f9,
      roughness: 0.16,
      metalness: 0.92,
    });
    const headlampMat = this.lib.lampGlow(0xf5fbff);
    const amberMat = this.lib.lampGlow(0xff9800);
    const tailMat = this.lib.lampGlow(0xff1744);

    // 1. Extruded muscular fastback central body profile
    const bodyShape = new THREE.Shape();
    bodyShape.moveTo(-1.02, 0.22);
    bodyShape.lineTo(-1.06, 0.56);
    bodyShape.quadraticCurveTo(-0.92, 0.64, -0.58, 0.62);
    bodyShape.quadraticCurveTo(-0.18, 0.80, 0.24, 0.72);
    bodyShape.quadraticCurveTo(0.64, 0.58, 1.08, 0.34);
    bodyShape.lineTo(1.12, 0.22);
    bodyShape.lineTo(0.95, 0.14);
    bodyShape.lineTo(-0.94, 0.14);
    bodyShape.closePath();

    const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
      depth: 0.72,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.05,
      bevelSegments: 2,
    });
    bodyGeo.translate(0, 0, -0.36);
    const chassis = new THREE.Mesh(bodyGeo, paint);
    chassis.castShadow = true;
    this.lib.addHullOutline(chassis, 1.03);
    g.add(chassis);

    // Pointed V-nose hood prow & lower dark front splitter
    const prow = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.52, 4), paint);
    prow.rotation.z = -Math.PI / 2;
    prow.rotation.x = Math.PI / 4;
    prow.scale.set(0.55, 1, 1.05);
    prow.position.set(1.06, 0.28, 0);
    g.add(prow);

    const splitter = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.72), carbonMat);
    splitter.position.set(1.02, 0.16, 0);
    g.add(splitter);

    // 2. Sculpted smoked fastback canopy & windshield
    const canopyGeo = new THREE.CylinderGeometry(0.36, 0.5, 1.12, 12);
    canopyGeo.rotateZ(Math.PI / 2);
    canopyGeo.scale(1.15, 0.56, 0.84);
    const canopy = new THREE.Mesh(canopyGeo, glass);
    canopy.position.set(-0.04, 0.62, 0);
    g.add(canopy);

    // Wing mirrors on slim stalks
    [-1, 1].forEach((side) => {
      const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.08), paint);
      stalk.position.set(0.28, 0.56, side * 0.44);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.14), paint);
      mirror.position.set(0.27, 0.61, side * 0.50);
      g.add(stalk, mirror);
    });

    // 3. Flared wide fender haunches + black side intakes + oversized 5-spoke chrome wheels
    const buildWheel = (wx: number, wz: number, side: number) => {
      // Open half-torus fender lip wrapping the top of the wheel without solid caps occluding the rim
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(0.39, 0.068, 8, 16, Math.PI),
        paint
      );
      arch.position.set(wx, 0.34, wz - side * 0.06);
      arch.castShadow = true;
      g.add(arch);

      const wheelGroup = new THREE.Group();
      wheelGroup.position.set(wx, 0.34, wz);

      // Wide low-profile rubber tire
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 20), tireMat);
      tire.rotation.x = Math.PI / 2;
      tire.castShadow = true;
      wheelGroup.add(tire);

      // Recessed dark brake rotor
      const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.245, 16), carbonMat);
      brake.rotation.x = Math.PI / 2;
      wheelGroup.add(brake);

      // Deep-dish chrome rim ring + center hub
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.032, 8, 20), chrome);
      rim.position.z = side * 0.115;
      wheelGroup.add(rim);

      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.26, 10), chrome);
      hub.rotation.x = Math.PI / 2;
      wheelGroup.add(hub);

      // 5 crisp chrome spokes
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.24, 0.03), chrome);
        spoke.position.set(Math.cos(a) * 0.12, Math.sin(a) * 0.12, side * 0.112);
        spoke.rotation.z = a + Math.PI / 2;
        wheelGroup.add(spoke);
      }

      g.add(wheelGroup);
    };

    [1, -1].forEach((side) => {
      buildWheel(0.68, side * 0.56, side);
      buildWheel(-0.68, side * 0.56, side);

      // Black triangular side air intake ahead of rear wheel haunch
      const intake = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.08), carbonMat);
      intake.position.set(-0.26, 0.52, side * 0.43);
      intake.rotation.y = side * 0.25;
      g.add(intake);

      // Recessed front headlight pocket with triple circular lamps + amber corner
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.24), carbonMat);
      pocket.position.set(1.06, 0.31, side * 0.28);
      pocket.rotation.y = side * -0.28;
      g.add(pocket);

      for (let b = 0; b < 3; b++) {
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), headlampMat);
        bulb.position.set(1.10 - b * 0.025, 0.31, side * (0.20 + b * 0.065));
        g.add(bulb);
      }
      const blink = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.05), amberMat);
      blink.position.set(1.02, 0.33, side * 0.40);
      g.add(blink);

      // Stacked vertical twin round red taillights at rear
      const tailPod = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.14), carbonMat);
      tailPod.position.set(-1.05, 0.42, side * 0.35);
      g.add(tailPod);
      [0.48, 0.36].forEach((ty) => {
        const tl = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), tailMat);
        tl.position.set(-1.08, ty, side * 0.35);
        g.add(tl);
      });
    });

    // Twin chrome center exhaust pipes under rear diffuser
    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.62), carbonMat);
    diffuser.position.set(-1.02, 0.19, 0);
    g.add(diffuser);
    [-0.07, 0.07].forEach((ez) => {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.16, 10), chrome);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(-1.08, 0.17, ez);
      g.add(pipe);
    });

    g.scale.setScalar(0.68);
    this.placeCar(g, pos);
    this.scene.add(g);
    this.cars[pid] = g;
  }

  private placeCar(g: THREE.Group, pos: number): void {
    if (pos < 0) {
      const s = this.stallPos(-pos - 1);
      g.position.set(s.x, 0.03, s.z);
      g.rotation.y = -1.9;
      return;
    }
    const u = this.frac[pos % this.frac.length];
    const p = this.curve.getPoint(u);
    const t = this.curve.getTangent(u);
    g.position.set(p.x, 0.03, p.z);
    g.rotation.y = -Math.atan2(t.z, t.x);
  }

  public moveCar(
    pid: number,
    from: number,
    to: number,
    ms = 900,
    stallFirst = false
  ): void {
    const g = this.cars[pid];
    if (!g) return;
    this.carPositions[pid] = to;
    const M = this.frac.length;

    const run = (a: number, b: number, dur: number) => {
      let bb = b;
      if (bb < a) bb += M;
      const t0 = Date.now();
      const step = () => {
        if (this.disposed) return;
        const k = Math.min((Date.now() - t0) / dur, 1);
        const e = 1 - Math.pow(1 - k, 3);
        const x = a + (bb - a) * e;
        const u = this.uAtX(x);
        const p = this.curve.getPoint(u);
        const t = this.curve.getTangent(u);
        g.position.set(p.x, 0.03 + Math.sin(k * Math.PI) * 0.16, p.z);
        g.rotation.y = -Math.atan2(t.z, t.x);
        if (k < 1) requestAnimationFrame(step);
      };
      step();
    };

    if (stallFirst) {
      const s = this.stallPos(pid);
      const t0 = Date.now();
      const u0 = this.frac[from % M];
      const c0 = this.curve.getPoint(u0);
      const t0a = Math.atan2(this.curve.getTangent(u0).z, this.curve.getTangent(u0).x);
      const ph = () => {
        if (this.disposed) return;
        const k = Math.min((Date.now() - t0) / 280, 1);
        g.position.set(s.x + (c0.x - s.x) * k, 0.03, s.z + (c0.z - s.z) * k);
        g.rotation.y = -1.9 + (-t0a + 1.9) * k;
        if (k < 1) requestAnimationFrame(ph);
        else run(from, to, ms);
      };
      ph();
    } else {
      run(from, to, ms);
    }
  }

  private savePrevCamIfNeeded(): void {
    if (this.prevCam) return;
    this.prevCam = {
      mode: this.mode,
      tx: this.tx,
      tz: this.tz,
      autoFollow: this.autoFollow,
      followZoom: this.followZoom,
      topH: this.topH,
      angle: this.angle,
      dist: this.dist,
      hgt: this.hgt,
    };
  }

  public topView(x: number, z: number, h = 15): void {
    this.savePrevCamIfNeeded();
    this.mode = 'top';
    this.tx = x;
    this.tz = z;
    this.topH = h;
    this.updCam();
    this.onModeChange?.('top');
  }

  public cutToWorld(x: number, z: number, dist = 12.2, hgt = 7.6, angle?: number): void {
    this.savePrevCamIfNeeded();
    this.autoFollow = false;
    this.followZoom = false;
    this.mode = 'orbit';
    this.tx = x;
    this.tz = z;
    this.dist = dist;
    this.hgt = hgt;
    if (angle !== undefined) this.angle = angle;
    this.updCam();
    this.onModeChange?.('orbit');
  }

  public restoreCam(): void {
    if (!this.prevCam) return;
    Object.assign(this, this.prevCam);
    this.prevCam = null;
    this.updCam();
    this.onModeChange?.(this.mode);
  }

  public setCamMode(m: CamMode): void {
    this.mode = m;
    this.prevCam = null;
    this.updCam();
    this.onModeChange?.(m);
  }

  public zoom(deltaSign: number): void {
    this.followZoom = false;
    if (this.mode === 'top') {
      this.topH = Math.max(6, Math.min(62, this.topH - deltaSign * 6));
    } else {
      this.dist = Math.max(5, Math.min(85, this.dist - deltaSign * 5));
      this.hgt = Math.max(2.5, Math.min(55, this.hgt - deltaSign * 3.5));
    }
    this.updCam();
  }

  public home(): void {
    this.prevCam = null;
    this.autoFollow = true;
    this.followZoom = true;
    this.angle = -0.9;
    this.updCam();
  }

  public focusCar(pid: number): void {
    this.activeCarId = pid;
    if (this.mode === 'orbit' && this.autoFollow) {
      const p = this.getCarWorldPos(pid);
      this.tx = p.x;
      this.tz = p.z;
    }
  }

  public focusWorld(x: number, z: number, dist = 13.5, hgt = 9.5, angle?: number): void {
    this.prevCam = null;
    this.autoFollow = false;
    this.followZoom = false;
    this.mode = 'orbit';
    this.tx = x;
    this.tz = z;
    this.dist = dist;
    this.hgt = hgt;
    if (angle !== undefined) this.angle = angle;
    this.updCam();
    this.onModeChange?.('orbit');
  }

  public placeCarOnCell(pid: number, cellIdx: number): { x: number; z: number } {
    const g = this.cars[pid];
    if (g) {
      this.carPositions[pid] = cellIdx;
      this.placeCar(g, cellIdx);
      return { x: g.position.x, z: g.position.z };
    }
    return this.getCarWorldPos(pid);
  }

  public updCam(): void {
    if (this.mode === 'top') {
      this.cam.position.set(this.tx, this.topH, this.tz + 0.02);
      this.cam.lookAt(this.tx, 0, this.tz);
      return;
    }
    if (this.mode === 'fp') {
      const g = this.cars[this.activeCarId];
      if (g) {
        const yaw = -g.rotation.y;
        const fwdX = Math.cos(yaw);
        const fwdZ = Math.sin(yaw);
        this.cam.position.set(g.position.x - fwdX * 4.6, 2.35, g.position.z - fwdZ * 4.6);
        this.cam.lookAt(g.position.x + fwdX * 4.8, 0.65, g.position.z + fwdZ * 4.8);
        return;
      }
    }
    this.cam.position.set(
      this.tx + Math.cos(this.angle) * this.dist,
      this.hgt,
      this.tz + Math.sin(this.angle) * this.dist
    );
    this.cam.lookAt(this.tx, 0.2, this.tz);
  }

  private bindPointer(): void {
    const cv = this.canvas;
    const pts = new Map<number, { x: number; y: number }>();
    let moved = 0;
    let downT = 0;
    let lastTap = 0;
    let lx = 0;
    let ly = 0;
    let startDist = 0;
    let startD = 0;
    let startTopH = 0;
    let lastMid: { x: number; y: number } | null = null;
    const cl = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('pointerdown', (e) => {
      cv.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      moved = 0;
      downT = Date.now();
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        startDist = Math.hypot(a.x - b.x, a.y - b.y);
        startD = this.dist;
        startTopH = this.topH;
        lastMid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      }
    });

    cv.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      moved += Math.abs(dx) + Math.abs(dy);
      if (this.mode === 'fp') return;

      if (pts.size === 1 && this.mode === 'orbit') {
        this.angle -= dx * 0.006;
        this.hgt = cl(this.hgt + dy * 0.09, 2.5, 55);
        this.updCam();
      } else if (pts.size === 1 && this.mode === 'top') {
        this.tx = cl(this.tx - dx * this.topH * 0.0016, -22, 22);
        this.tz = cl(this.tz - dy * this.topH * 0.0016, -20, 20);
        this.updCam();
      } else if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (startDist > 0) {
          const ratio = startDist / Math.max(d, 20);
          if (this.mode === 'top') this.topH = cl(startTopH * ratio, 6, 62);
          else this.dist = cl(startD * ratio, 5, 85);
        }
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        if (lastMid) {
          const mx = mid.x - lastMid.x;
          const my = mid.y - lastMid.y;
          if (this.mode === 'top') {
            this.tx = cl(this.tx - mx * this.topH * 0.0014, -22, 22);
            this.tz = cl(this.tz - my * this.topH * 0.0014, -20, 20);
          } else if (this.mode === 'orbit' && !this.autoFollow) {
            const s = this.dist * 0.0016;
            const rx = -Math.sin(this.angle);
            const rz = -Math.cos(this.angle);
            const fx = -Math.cos(this.angle);
            const fz = -Math.sin(this.angle);
            this.tx = cl(this.tx - (rx * mx + fx * my) * s, -22, 22);
            this.tz = cl(this.tz - (rz * mx + fz * my) * s, -20, 20);
          }
        }
        lastMid = mid;
        this.updCam();
      }
    });

    const up = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      if (pts.size === 1) {
        const [a] = [...pts.values()];
        lastMid = { x: a.x, y: a.y };
        startDist = 0;
      }
      if (pts.size === 0) {
        lastMid = null;
        startDist = 0;
        if (moved < 9 && Date.now() - downT < 400) {
          const now = Date.now();
          if (now - lastTap < 320 && Math.hypot(e.clientX - lx, e.clientY - ly) < 40) {
            this.home();
            lastTap = 0;
          } else {
            lastTap = now;
            lx = e.clientX;
            ly = e.clientY;
            this.raycastGroundClick(e.clientX, e.clientY);
          }
        }
      }
    };

    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.followZoom = false;
        if (this.mode === 'top') this.topH = cl(this.topH + e.deltaY * 0.02, 6, 62);
        else this.dist = cl(this.dist + e.deltaY * 0.03, 5, 85);
        this.updCam();
      },
      { passive: false }
    );
  }

  private raycastGroundClick(clientX: number, clientY: number): void {
    _v3A.set((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1, 0.5);
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(_v3A.x, _v3A.y), this.cam);
    if (rc.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.05), _v3B)) {
      this.onCellClick?.(_v3B.x, _v3B.z);
    }
  }

  private updateAnimations(dt: number, elapsed: number): void {
    // 1. River flow + shimmering pool/river reflections
    if (this.riverTex) this.riverTex.offset.y -= dt * 0.42;
    if (this.riverSparkleTex) {
      this.riverSparkleTex.offset.y -= dt * 0.72;
      this.riverSparkleTex.offset.x = Math.sin(elapsed * 1.4) * 0.08;
    }
    if (this.registry.poolTex) {
      this.registry.poolTex.offset.x = Math.sin(elapsed * 1.1) * 0.06;
      this.registry.poolTex.offset.y += dt * 0.14;
    }

    // 2. Waving flags (sine wave vertex displacement)
    for (let i = this.registry.flags.length - 1; i >= 0; i--) {
      const f = this.registry.flags[i];
      const posAttr = f.geometry.attributes.position as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const base = f.basePositions;
      for (let v = 0; v < arr.length; v += 3) {
        const bx = base[v];
        const by = base[v + 1];
        const amp = Math.min(1, bx / 0.55) * 0.095;
        arr[v + 2] = Math.sin(elapsed * 5.8 + bx * 8.0 + f.phase) * amp;
        arr[v + 1] = by + Math.cos(elapsed * 4.4 + bx * 5.0 + f.phase) * amp * 0.25;
      }
      posAttr.needsUpdate = true;
    }

    // 3. Orbiting flapping birds above leisure bases
    for (let i = 0; i < this.registry.birds.length; i++) {
      const b = this.registry.birds[i];
      const a = elapsed * b.speed + b.phase;
      const nx = b.center.x + Math.cos(a) * b.radius;
      const nz = b.center.z + Math.sin(a) * b.radius;
      const ny = b.baseY + Math.sin(elapsed * 2.2 + b.phase) * 0.2;
      b.root.position.set(nx, ny, nz);
      b.root.rotation.y = -a;
      const flap = Math.sin(elapsed * 11 + b.phase) * 0.58;
      b.leftWing.rotation.z = -flap;
      b.rightWing.rotation.z = flap;
    }

    // 4. Lively tree & palm foliage gust sway
    for (let i = 0; i < this.registry.trees.length; i++) {
      const t = this.registry.trees[i];
      const gust = Math.sin(elapsed * 2.1 + t.phase) * 0.055 + Math.sin(elapsed * 4.3 + t.phase * 1.7) * 0.022;
      t.crown.rotation.z = gust;
      t.crown.rotation.x = Math.cos(elapsed * 1.5 + t.phase) * 0.04;
    }

    // 4a. Animated plaza fountains (water jet, arching droplets, expanding water ripple ring)
    for (let i = 0; i < this.registry.fountains.length; i++) {
      const ft = this.registry.fountains[i];
      const pulse = 0.85 + 0.3 * Math.sin(elapsed * 5.2 + ft.phase);
      ft.jet.scale.set(1, pulse, 1);
      ft.jet.position.y = ft.baseJetY + (pulse - 1) * 0.1;

      const rip = (elapsed * 0.75 + ft.phase) % 1;
      const rs = 0.65 + rip * 1.95;
      ft.ring.scale.set(rs, rs, 1);

      for (let d = 0; d < ft.droplets.length; d++) {
        const dr = ft.droplets[d];
        const k = (elapsed * 1.15 + dr.phase + ft.phase) % 1;
        const r = 0.05 + k * ft.sprayRadius;
        const y = ft.baseJetY + Math.sin(k * Math.PI) * ft.sprayHeight - k * ft.sprayHeight * 0.55;
        dr.mesh.position.set(Math.cos(dr.angle) * r, Math.max(ft.baseRadius + 0.02, y), Math.sin(dr.angle) * r);
        dr.mesh.scale.setScalar(1 - k * 0.45);
      }
    }

    // 4ab. Rotating countryside windmill & drifting cel-shaded clouds
    if (this.windmillHub) {
      this.windmillHub.rotation.z += dt * 0.95;
    }
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.group.position.x += c.speed * dt;
      if (c.group.position.x > 34) c.group.position.x = -34;
      c.group.position.y = c.baseY + Math.sin(elapsed * 0.45 + c.phase) * 0.35;
    }

    // 4b. Themed miniature characters + sky airplanes & Fujiyama helipad helicopter
    for (const hid of Object.keys(this.hotelLiving) as HotelId[]) {
      this.hotelLiving[hid]?.update(dt, elapsed);
    }
    this.skyTraffic?.update(dt, elapsed, (this.hotelStages.fujiyama ?? 0) >= 1);

    // 0. Automatic Day -> Sunset Dusk -> Neon Night -> Dawn cycle
    if (this.lightingMode === 'auto') {
      const targetBlend = Math.max(0, Math.min(1, 0.5 - 0.56 * Math.cos(elapsed * 0.15)));
      if (Math.abs(targetBlend - this.nightBlend) > 0.002) {
        this.applyLightingBlend(targetBlend);
      }
    }

    // 5. Snappy construction pop-in, rotating crane & staggered leisure unfolding
    for (let i = this.registry.constructions.length - 1; i >= 0; i--) {
      const c = this.registry.constructions[i];
      c.elapsed += dt;
      const p = Math.min(1, c.elapsed / c.duration);

      if (c.isLeisure) {
        // Base plaque rises briskly in the first 35% of the animation
        const baseP = Math.min(1, p / 0.35);
        const s = 1 - Math.pow(1 - baseP, 3);
        c.targetGroup.scale.set(1, Math.max(0.05, s), 1);
        if (c.staggerProps) {
          for (const sp of c.staggerProps) {
            const localP = Math.max(0, Math.min(1, (p - sp.delay) / 0.28));
            const ps = localP <= 0 ? 0.01 : 1 - Math.pow(1 - localP, 3) * Math.cos(localP * Math.PI * 1.8);
            sp.obj.scale.setScalar(Math.max(0.01, ps));
          }
        }
      } else {
        // Elastic ease-out rise on vertical scale + rotating crane arm
        const s = 1 - Math.pow(1 - p, 3) * Math.cos(p * Math.PI * 2.2);
        c.targetGroup.scale.set(1, Math.max(0.05, s), 1);
        if (c.craneArm) {
          c.craneArm.rotation.y = p * Math.PI * 1.6;
        }
      }

      c.puffs.forEach((pf) => {
        pf.mesh.position.addScaledVector(pf.dir, dt * 1.4);
        const ps = Math.max(0.01, 1 - p);
        pf.mesh.scale.setScalar(ps);
      });

      if (p >= 1) {
        c.targetGroup.scale.set(1, 1, 1);
        if (c.staggerProps) {
          for (const sp of c.staggerProps) sp.obj.scale.setScalar(1);
        }
        this.scene.remove(c.scaffolding);
        this.registry.constructions.splice(i, 1);
      }
    }

    // 6. Flying cash bills
    for (let i = this.cashBills.length - 1; i >= 0; i--) {
      const b = this.cashBills[i];
      b.elapsed += dt;
      if (b.elapsed < 0) {
        b.mesh.visible = false;
        continue;
      }
      b.mesh.visible = true;
      const k = Math.min(1, b.elapsed / b.duration);
      b.mesh.position.lerpVectors(b.start, b.end, k);
      b.mesh.position.y += Math.sin(k * Math.PI) * 2.4;
      b.mesh.rotation.y += dt * 7;
      b.mesh.rotation.x = Math.sin(k * Math.PI * 2) * 0.5;
      if (k >= 1) {
        this.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        this.cashBills.splice(i, 1);
      }
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.ren.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        window.setTimeout(cb, 80);
      }
    };
    window.setTimeout(poll, 5);
  }

  private loop = (): void => {
    if (this.disposed) return;
    const dt = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;

    this.updateAnimations(dt, elapsed);

    if (this.mode === 'orbit' && this.autoFollow) {
      const pos = this.getCarWorldPos(this.activeCarId);
      this.tx = THREE.MathUtils.damp(this.tx, pos.x, 7, dt);
      this.tz = THREE.MathUtils.damp(this.tz, pos.z, 7, dt);
    }
    if (this.followZoom && this.mode === 'orbit') {
      this.dist = THREE.MathUtils.damp(this.dist, 17, 5, dt);
      this.hgt = THREE.MathUtils.damp(this.hgt, 11.5, 5, dt);
      if (Math.abs(this.dist - 17) < 0.3 && Math.abs(this.hgt - 11.5) < 0.3) {
        this.followZoom = false;
      }
    }
    if (this.mode !== 'orbit' || this.autoFollow || this.followZoom) {
      this.updCam();
    }

    this.ren.render(this.scene, this.cam);

    if (this.isSoftwareGl) {
      this.afterDraw(this.loop);
    } else {
      this.rafId = requestAnimationFrame(this.loop);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    this.riverTex?.dispose();
    this.riverSparkleTex?.dispose();
    this.lib.dispose();
    this.ren.dispose();
  }
}
