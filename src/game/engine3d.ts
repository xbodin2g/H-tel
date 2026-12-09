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
import { WorldFloraController } from './worldFlora';
import { EventScenesController } from './eventScenes';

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
    snowCaps: [],
    iceRinks: [],
  };
  private clouds: { group: THREE.Group; speed: number; baseY: number; phase: number }[] = [];
  private cloudMat: THREE.MeshToonMaterial | null = null;
  private oceanTex: THREE.CanvasTexture | null = null;
  private oceanRimMesh: THREE.Mesh | null = null;
  private oceanBathers: { group: THREE.Group; armL?: THREE.Mesh; armR?: THREE.Mesh; ring: THREE.Mesh; baseX: number; baseZ: number; baseY: number; phase: number }[] = [];
  private oceanDolphins: { group: THREE.Group; splash: THREE.Mesh; startX: number; startZ: number; endX: number; endZ: number; phase: number }[] = [];

  private flora!: WorldFloraController;
  private eventScenes!: EventScenesController;
  private winnerId: number | null = null;
  private victoryCarTarget: THREE.Vector3 | null = null;
  private snowRoofCaps: THREE.Mesh[] = [];
  private boardSnowTex: THREE.CanvasTexture | null = null;
  private boardSnowMat: THREE.MeshLambertMaterial | null = null;
  private boardSnowMesh: THREE.Mesh | null = null;
  private carSnowGroups: Record<number, THREE.Group> = {};

  private headlightBeamTex: THREE.CanvasTexture | null = null;
  private headlightPoolTex: THREE.CanvasTexture | null = null;
  private carHeadlights: Record<
    number,
    {
      beamMats: THREE.MeshBasicMaterial[];
      poolMat: THREE.MeshBasicMaterial;
      lampMat: THREE.MeshBasicMaterial;
      tailMat: THREE.MeshBasicMaterial;
    }
  > = {};
  private activeHeadlightSpot: THREE.SpotLight | null = null;
  private activeHeadlightTarget: THREE.Object3D | null = null;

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
  private contextLost = false;
  private woodMapTex: THREE.CanvasTexture | null = null;
  private boardColorTex: THREE.Texture | null = null;
  private diceTextures: THREE.CanvasTexture[] = [];
  private onCellClick?: (x: number, z: number) => void;
  private onModeChange?: (mode: CamMode) => void;
  private onFireworkPop?: () => void;

  constructor(
    canvas: HTMLCanvasElement,
    callbacks?: {
      onClickWorld?: (x: number, z: number) => void;
      onModeChange?: (mode: CamMode) => void;
      onFireworkPop?: () => void;
    }
  ) {
    this.canvas = canvas;
    this.onCellClick = callbacks?.onClickWorld;
    this.onModeChange = callbacks?.onModeChange;
    this.onFireworkPop = callbacks?.onFireworkPop;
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

    const isCompact = Math.min(window.innerWidth, window.innerHeight) < 768;

    this.ren = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.ren.setSize(window.innerWidth, window.innerHeight);
    this.ren.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, isCompact ? 1.75 : 2)
    );
    this.ren.outputColorSpace = THREE.SRGBColorSpace;
    // Preserve saturated 1990s board colors without ACES desaturation/washout
    this.ren.toneMapping = THREE.NoToneMapping;
    this.ren.toneMappingExposure = 1.0;
    this.ren.shadowMap.enabled = !this.isSoftwareGl;
    this.ren.shadowMap.type = THREE.PCFSoftShadowMap;

    const pmrem = new THREE.PMREMGenerator(this.ren);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0xe8d5b5, 0.78);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff9ee, 1.08);
    this.keyLight.position.set(24, 44, 20);
    this.keyLight.castShadow = !this.isSoftwareGl;
    const shadowSize = isCompact ? 1024 : 2048;
    this.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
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

    this.rimLight = new THREE.DirectionalLight(0xcceeff, 0.34);
    this.rimLight.position.set(-28, 18, -22);
    this.scene.add(this.rimLight);

    this.activeHeadlightTarget = new THREE.Object3D();
    this.scene.add(this.activeHeadlightTarget);
    this.activeHeadlightSpot = new THREE.SpotLight(0xfff2ba, 0, 14, Math.PI / 4.2, 0.72, 1.3);
    this.activeHeadlightSpot.castShadow = false;
    this.activeHeadlightSpot.target = this.activeHeadlightTarget;
    this.scene.add(this.activeHeadlightSpot);

    this.flora = new WorldFloraController(this.lib);
    this.scene.add(this.flora.group);

    this.winnerId = null;
    this.victoryCarTarget = null;
    this.eventScenes = new EventScenesController(this.lib, () => this.onFireworkPop?.());
    this.scene.add(this.eventScenes.group);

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
    this.canvas.addEventListener('webglcontextrestored', this.handleContextRestored);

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
    this.contextLost = true;
    cancelAnimationFrame(this.rafId);
  };

  private handleContextRestored = (): void => {
    if (this.disposed) return;
    this.contextLost = false;
    try {
      this.ren.setSize(window.innerWidth, window.innerHeight);
      this.scene.environment?.dispose();
      const pmrem = new THREE.PMREMGenerator(this.ren);
      this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();
      this.clock.getDelta();
      if (!this.isSoftwareGl) {
        this.ren.compile(this.scene, this.cam);
      }
    } catch {
      // Keep render loop resilient across context restore
    }
    this.loop();
  };

  private disposeObjectTree(root: THREE.Object3D): void {
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    const texs = new Set<THREE.Texture>();

    root.traverse((obj) => {
      const anyObj = obj as THREE.Mesh | THREE.LineSegments;
      if (anyObj.geometry) geos.add(anyObj.geometry);
      const m = anyObj.material;
      if (m) {
        if (Array.isArray(m)) {
          for (const item of m) mats.add(item);
        } else {
          mats.add(m);
        }
      }
    });

    geos.forEach((g) => g.dispose());
    mats.forEach((m) => {
      if (this.lib.isSharedMaterial(m)) return;
      const mb = m as THREE.MeshBasicMaterial;
      if (mb.map && !this.lib.isSharedTexture(mb.map)) texs.add(mb.map);
      const ms = m as THREE.MeshStandardMaterial;
      if (ms.emissiveMap && !this.lib.isSharedTexture(ms.emissiveMap)) texs.add(ms.emissiveMap);
      m.dispose();
    });
    texs.forEach((t) => t.dispose());
  }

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

    // 3-stop palette: Vivid Daylight (0.0) -> Golden Sunset Dusk (0.5) -> Neon Night (1.0)
    const bgDay = 0x1f2f3b;
    const bgDusk = 0x2b1d38;
    const bgNight = 0x07101c;

    if (b <= 0.5) {
      const k = b * 2;
      _colA.setHex(bgDay).lerp(_colB.setHex(bgDusk), k);
      this.hemiLight.color.setHex(0xffffff).lerp(_colC.setHex(0xffb48a), k);
      this.hemiLight.groundColor.setHex(0xe8d5b5).lerp(_colC.setHex(0x452d3e), k);
      this.hemiLight.intensity = 0.78 - 0.24 * k;

      this.keyLight.color.setHex(0xfff9ee).lerp(_colC.setHex(0xff9248), k);
      this.keyLight.intensity = 1.08 - 0.42 * k;

      this.rimLight.color.setHex(0xcceeff).lerp(_colC.setHex(0xff64c8), k);
      this.rimLight.intensity = 0.34 + 0.08 * k;
    } else {
      const k = (b - 0.5) * 2;
      _colA.setHex(bgDusk).lerp(_colB.setHex(bgNight), k);
      this.hemiLight.color.setHex(0xffb48a).lerp(_colC.setHex(0x4e7aa8), k);
      this.hemiLight.groundColor.setHex(0x452d3e).lerp(_colC.setHex(0x151926), k);
      this.hemiLight.intensity = 0.54 - 0.1 * k;

      this.keyLight.color.setHex(0xff9248).lerp(_colC.setHex(0x7baeff), k);
      this.keyLight.intensity = 0.66 - 0.18 * k;

      this.rimLight.color.setHex(0xff64c8).lerp(_colC.setHex(0x00d8ff), k);
      this.rimLight.intensity = 0.42 + 0.16 * k;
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
    this.woodMapTex = this.woodTex();
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(240, 240),
      new THREE.MeshLambertMaterial({ map: this.woodMapTex })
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

  private createBoardSnowMaskTex(): THREE.CanvasTexture {
    const W = 1024;
    const Hh = 847;
    const S = W / BW;
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = Hh;
    const g = cv.getContext('2d')!;
    const PX = (x: number) => (x + BW / 2) * S;
    const PY = (z: number) => (z + BH / 2) * S;

    // Base fresh winter snow sheet across lawns & grass meadows
    g.fillStyle = '#eff6ff';
    g.fillRect(0, 0, W, Hh);
    for (let i = 0; i < 64; i++) {
      const rx = (i * 197 + 41) % W;
      const ry = (i * 313 + 73) % Hh;
      const rad = 28 + (i % 7) * 14;
      const grad = g.createRadialGradient(rx, ry, 2, rx, ry, rad);
      grad.addColorStop(0, i % 2 === 0 ? 'rgba(255,255,255,0.65)' : 'rgba(218,234,252,0.52)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(rx, ry, rad, 0, Math.PI * 2);
      g.fill();
    }

    // Cut out track road, river, and Waikiki ocean corner so roads & water stay legible
    g.globalCompositeOperation = 'destination-out';
    g.shadowColor = 'rgba(0,0,0,1)';
    g.shadowBlur = 8;

    const pts = this.curve.getSpacedPoints(500);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = '#000000';
    g.lineWidth = 3.05 * S;
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(PX(p.x), PY(p.z)) : g.moveTo(PX(p.x), PY(p.z))));
    g.closePath();
    g.stroke();

    const rPts = riverPoints();
    if (rPts.length >= 2) {
      const rCurve = new THREE.CatmullRomCurve3(
        rPts.map((p) => new THREE.Vector3(p.x, 0, p.z)),
        false,
        'catmullrom',
        0.5
      );
      g.fillStyle = '#000000';
      for (let i = 0; i < 120; i++) {
        const t = i / 120;
        const p = rCurve.getPoint(t);
        const w = riverWidthAt(rPts, t) * 1.45 * S;
        g.beginPath();
        g.arc(PX(p.x), PY(p.z), w, 0, Math.PI * 2);
        g.fill();
      }
    }

    const bayUV: [number, number][] = [
      [0.0, 0.0],
      [0.148, 0.0],
      [0.112, 0.044],
      [0.078, 0.09],
      [0.042, 0.142],
      [0.0, 0.188],
    ];
    g.fillStyle = '#000000';
    g.beginPath();
    bayUV.forEach(([u, v], idx) => {
      const w = NW(u, v);
      if (idx === 0) g.moveTo(PX(w.x), PY(w.z));
      else g.lineTo(PX(w.x), PY(w.z));
    });
    g.closePath();
    g.fill();

    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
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
    this.boardColorTex = fallbackMap;
    const boardMat = new THREE.MeshLambertMaterial({ map: fallbackMap });
    const pr = new THREE.Mesh(new THREE.PlaneGeometry(BW, BH), boardMat);
    pr.rotation.x = -Math.PI / 2;
    pr.position.y = -0.08;
    pr.receiveShadow = true;
    this.scene.add(pr);

    this.boardSnowTex = this.createBoardSnowMaskTex();
    this.boardSnowMat = new THREE.MeshLambertMaterial({
      map: this.boardSnowTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.boardSnowMesh = new THREE.Mesh(new THREE.PlaneGeometry(BW, BH), this.boardSnowMat);
    this.boardSnowMesh.rotation.x = -Math.PI / 2;
    this.boardSnowMesh.position.y = -0.048;
    this.boardSnowMesh.renderOrder = 3;
    this.boardSnowMesh.receiveShadow = true;
    this.boardSnowMesh.visible = false;
    this.scene.add(this.boardSnowMesh);

    if (boardImageUrl) {
      const loader = new THREE.TextureLoader();
      loader.load(
        boardImageUrl,
        (tex) => {
          if (this.disposed) {
            tex.dispose();
            return;
          }
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = this.ren.capabilities.getMaxAnisotropy();
          boardMat.map = tex;
          boardMat.needsUpdate = true;
          this.boardColorTex = tex;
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

  private buildWaikikiOceanDecor(): void {
    // 1. Pool-style animated coastal bay water overlay on Waikiki ocean corner + gentle undulating shoreline foam rim
    const bayUV: [number, number][] = [
      [0.004, 0.004],
      [0.132, 0.004],
      [0.104, 0.038],
      [0.072, 0.082],
      [0.036, 0.132],
      [0.004, 0.168],
    ];
    const bayShape = new THREE.Shape();
    bayUV.forEach(([u, v], idx) => {
      const w = NW(u, v);
      if (idx === 0) bayShape.moveTo(w.x, -w.z);
      else bayShape.lineTo(w.x, -w.z);
    });
    bayShape.closePath();

    const bayGeo = new THREE.ShapeGeometry(bayShape);
    bayGeo.rotateX(-Math.PI / 2);
    const posAttr = bayGeo.attributes.position as THREE.BufferAttribute;
    const uvs = new Float32Array(posAttr.count * 2);
    for (let i = 0; i < posAttr.count; i++) {
      uvs[i * 2] = posAttr.getX(i) * 0.34;
      uvs[i * 2 + 1] = posAttr.getZ(i) * 0.34;
    }
    bayGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));

    this.oceanTex = this.lib.poolWaterTex().clone();
    this.oceanTex.wrapS = THREE.RepeatWrapping;
    this.oceanTex.wrapT = THREE.RepeatWrapping;
    this.oceanTex.needsUpdate = true;

    const oceanMat = new THREE.MeshBasicMaterial({
      map: this.oceanTex,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    });
    const bayMesh = new THREE.Mesh(bayGeo, oceanMat);
    bayMesh.position.y = 0.012;
    bayMesh.renderOrder = 4;
    this.scene.add(bayMesh);

    // Smooth curved coastal foam ribbon hugging the Waikiki shore (matches pool edges)
    const shorePts = [
      NW(0.132, 0.004),
      NW(0.104, 0.038),
      NW(0.072, 0.082),
      NW(0.036, 0.132),
      NW(0.004, 0.168),
    ].map((p) => new THREE.Vector3(p.x, 0.018, p.z));
    const shoreCurve = new THREE.CatmullRomCurve3(shorePts, false, 'catmullrom', 0.5);
    const rimGeo = new THREE.TubeGeometry(shoreCurve, 32, 0.075, 6, false);
    rimGeo.scale(1, 0.25, 1);
    const rimMat = this.lib.toon(0xe0f8ff, { transparent: true, opacity: 0.78 });
    this.oceanRimMesh = new THREE.Mesh(rimGeo, rimMat);
    this.scene.add(this.oceanRimMesh);

    // 2. Ocean swimmers & floatie bather enjoying Waikiki bay
    const createSwimmer = (u: number, v: number, swimCol: number, withFloatRing: boolean, phase: number) => {
      const wp = NW(u, v);
      const g = new THREE.Group();
      const skin = this.lib.toon(0xf1c27d);
      const suit = this.lib.toon(swimCol);

      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.055, 0.16, 10), suit);
      torso.position.y = 0.03;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), skin);
      head.position.y = 0.15;
      g.add(torso, head);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.14, 0.21, 20),
        this.lib.toon(0xe0f7fa, { side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(wp.x, 0.022, wp.z);
      this.scene.add(ring);

      let armL: THREE.Mesh | undefined;
      let armR: THREE.Mesh | undefined;
      if (withFloatRing) {
        const donut = new THREE.Mesh(
          new THREE.TorusGeometry(0.12, 0.042, 10, 18),
          this.lib.toon(0xff5252)
        );
        donut.rotation.x = Math.PI / 2;
        donut.position.y = 0.04;
        g.add(donut);
      } else {
        armL = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.13, 0.035), skin);
        armL.position.set(-0.08, 0.07, 0);
        armR = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.13, 0.035), skin);
        armR.position.set(0.08, 0.07, 0);
        g.add(armL, armR);
      }

      g.position.set(wp.x, 0.01, wp.z);
      this.scene.add(g);
      this.oceanBathers.push({
        group: g,
        armL,
        armR,
        ring,
        baseX: wp.x,
        baseZ: wp.z,
        baseY: 0.01,
        phase,
      });
    };
    createSwimmer(0.058, 0.062, 0x00acc1, false, 0.2);
    createSwimmer(0.036, 0.104, 0xfdd835, true, 1.9);

    // 3. Two smooth rounded LatheGeometry jumping dolphins arcing gracefully out of Waikiki bay
    const dolphinMat = this.lib.toon(0x5288bd);
    const bellyMat = this.lib.toon(0xe3f1ff);
    const eyeMat = this.lib.toon(0x11151c);

    // Sculpted organic profile along Y axis -> rotateX(Math.PI / 2) puts snout beak at +Z and tail at -Z
    const bodyProfile = [
      new THREE.Vector2(0.0, -0.35),
      new THREE.Vector2(0.020, -0.29),
      new THREE.Vector2(0.042, -0.19),
      new THREE.Vector2(0.076, -0.07),
      new THREE.Vector2(0.094, 0.05),
      new THREE.Vector2(0.090, 0.15),
      new THREE.Vector2(0.072, 0.22),
      new THREE.Vector2(0.042, 0.27),
      new THREE.Vector2(0.025, 0.32),
      new THREE.Vector2(0.015, 0.365),
      new THREE.Vector2(0.0, 0.38),
    ];
    const sharedBodyGeo = new THREE.LatheGeometry(bodyProfile, 18);
    sharedBodyGeo.rotateX(Math.PI / 2);
    sharedBodyGeo.scale(0.92, 1.06, 1.0);

    // Crescent swept dorsal fin
    const dorsalShape = new THREE.Shape();
    dorsalShape.moveTo(0, 0);
    dorsalShape.quadraticCurveTo(-0.04, 0.12, -0.11, 0.15);
    dorsalShape.quadraticCurveTo(-0.08, 0.06, -0.10, 0);
    dorsalShape.closePath();
    const sharedDorsalGeo = new THREE.ExtrudeGeometry(dorsalShape, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.006,
      bevelSegments: 2,
    });
    sharedDorsalGeo.translate(0, 0, -0.009);
    sharedDorsalGeo.rotateY(-Math.PI / 2); // aligns -X chord with -Z tail

    // Curved crescent horizontal fluke
    const flukeShape = new THREE.Shape();
    flukeShape.moveTo(0, 0.04);
    flukeShape.quadraticCurveTo(0.11, 0.02, 0.15, -0.06);
    flukeShape.quadraticCurveTo(0.06, -0.03, 0, -0.02);
    flukeShape.quadraticCurveTo(-0.06, -0.03, -0.15, -0.06);
    flukeShape.quadraticCurveTo(-0.11, 0.02, 0, 0.04);
    const sharedFlukeGeo = new THREE.ExtrudeGeometry(flukeShape, {
      depth: 0.014,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.005,
      bevelSegments: 2,
    });
    sharedFlukeGeo.rotateX(Math.PI / 2);

    // Swept pectoral flipper
    const finShape = new THREE.Shape();
    finShape.moveTo(0, 0);
    finShape.quadraticCurveTo(0.09, -0.02, 0.12, -0.09);
    finShape.quadraticCurveTo(0.05, -0.07, 0.01, -0.04);
    finShape.closePath();
    const sharedFinGeo = new THREE.ExtrudeGeometry(finShape, {
      depth: 0.012,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.004,
      bevelSegments: 2,
    });
    sharedFinGeo.rotateX(Math.PI / 2);

    const createDolphin = (
      su: number,
      sv: number,
      eu: number,
      ev: number,
      phase: number
    ) => {
      const s = NW(su, sv);
      const e = NW(eu, ev);
      const dg = new THREE.Group();

      const body = new THREE.Mesh(sharedBodyGeo, dolphinMat);
      body.castShadow = true;

      // Soft rounded pale belly
      const belly = new THREE.Mesh(new THREE.SphereGeometry(0.076, 14, 12), bellyMat);
      belly.scale.set(0.86, 0.62, 2.55);
      belly.position.set(0, -0.046, 0.05);

      const dorsal = new THREE.Mesh(sharedDorsalGeo, dolphinMat);
      dorsal.position.set(0, 0.078, 0.03);

      const fluke = new THREE.Mesh(sharedFlukeGeo, dolphinMat);
      fluke.position.set(0, 0.005, -0.34);

      const finL = new THREE.Mesh(sharedFinGeo, dolphinMat);
      finL.position.set(0.068, -0.02, 0.11);
      finL.rotation.z = -0.35;
      const finR = new THREE.Mesh(sharedFinGeo, dolphinMat);
      finR.scale.x = -1;
      finR.position.set(-0.068, -0.02, 0.11);
      finR.rotation.z = 0.35;

      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), eyeMat);
      eyeL.position.set(0.058, 0.024, 0.22);
      const eyeR = eyeL.clone();
      eyeR.position.x = -0.058;

      dg.add(body, belly, dorsal, fluke, finL, finR, eyeL, eyeR);
      dg.position.set(s.x, -0.25, s.z);
      dg.rotation.y = Math.atan2(e.x - s.x, e.z - s.z);
      this.scene.add(dg);

      const splash = new THREE.Mesh(
        new THREE.RingGeometry(0.14, 0.24, 20),
        this.lib.toon(0xffffff, { side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
      );
      splash.rotation.x = -Math.PI / 2;
      splash.position.set(s.x, 0.025, s.z);
      splash.visible = false;
      this.scene.add(splash);

      this.oceanDolphins.push({
        group: dg,
        splash,
        startX: s.x,
        startZ: s.z,
        endX: e.x,
        endZ: e.z,
        phase,
      });
    };
    createDolphin(0.026, 0.056, 0.064, 0.024, 0);
    createDolphin(0.088, 0.026, 0.042, 0.074, 1.1);
  }

  private buildDecor(): void {
    // Populate hotel-specific trees, flower groves & seasonal flora
    this.flora.populateHotelFlora();

    this.buildWaikikiOceanDecor();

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
    const snowMat = this.lib.toon(0xf5faff);

    // Mairie miniature: beige/silver horizontal facade, black plinth + semicircular steps, black cupola roof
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

    const mSnow = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.09, 2.56), snowMat);
    mSnow.position.y = 1.88;
    mSnow.scale.y = 0.001;
    mSnow.visible = false;
    this.snowRoofCaps.push(mSnow);

    const mCupolaSnow = new THREE.Mesh(new THREE.CylinderGeometry(0.73, 0.75, 0.07, 20), snowMat);
    mCupolaSnow.position.y = 2.29;
    mCupolaSnow.scale.y = 0.001;
    mCupolaSnow.visible = false;
    this.snowRoofCaps.push(mCupolaSnow);

    mairie.add(mPlinth, mStep1, mStep2, mBody, mRoofSlab, mCupola, mSnow, mCupolaSnow);
    this.builder.createFlag(mairie, 0, 2.26, 0, 0x1e88e5, this.registry, 0.85);
    mairie.position.set(mw.x, -0.02, mw.z);
    this.scene.add(mairie);

    // Banque miniature: classical cream 2-story facade, fluted charcoal cornice, stepped roof + twin 4-flue chimneys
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

    const bTier1 = new THREE.Mesh(new THREE.BoxGeometry(4.05, 0.22, 1.95), darkPlastic);
    bTier1.position.y = 2.36;
    const bTier2 = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.22, 1.45), darkPlastic);
    bTier2.position.y = 2.58;
    const bSnow = new THREE.Mesh(new THREE.BoxGeometry(3.50, 0.09, 1.40), snowMat);
    bSnow.position.y = 2.71;
    bSnow.scale.y = 0.001;
    bSnow.visible = false;
    this.snowRoofCaps.push(bSnow);
    banque.add(bBase, bSteps, bBody, bCornice, bTier1, bTier2, bSnow);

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
      const mats = [1, 2, 3, 4, 5, 6].map((v) => {
        const dtTex = tex(v, d === 1);
        this.diceTextures.push(dtTex);
        return this.lib.toon(0xffffff, { map: dtTex });
      });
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
      if (this.disposed || this.contextLost) return;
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
    this.slotMeshes.forEach((m) => {
      this.scene.remove(m);
      this.disposeObjectTree(m);
    });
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
      this.registry.constructions = this.registry.constructions.filter((c) => {
        if (!notInOld(c.targetGroup)) {
          this.scene.remove(c.scaffolding);
          this.disposeObjectTree(c.scaffolding);
          return false;
        }
        return true;
      });
      this.registry.birds = this.registry.birds.filter((b) => notInOld(b.root));
      this.registry.trees = this.registry.trees.filter((t) => notInOld(t.crown));
      this.registry.fountains = this.registry.fountains.filter((f) => notInOld(f.jet));
      this.registry.snowCaps = this.registry.snowCaps.filter((s) => notInOld(s.mesh));
      this.registry.iceRinks = this.registry.iceRinks.filter((r) => notInOld(r.iceMesh));
      this.scene.remove(oldGroup);
      this.disposeObjectTree(oldGroup);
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
      const gate = this.builder.buildEntranceGate(w.x, w.z, -c.ang, ownerColor, this.registry);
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

  private getMainPlotWorld(hid: HotelId): { x: number; z: number } {
    const plots = this.cal.plotsW[hid] || [];
    const order = PLOT_ORDER[hid] || [0];
    return plots[order[0]] ?? plots[0] ?? { x: 0, z: 0 };
  }

  public triggerPurchaseScene(
    hid: HotelId,
    ownerColor: number,
    isBuyback = false
  ): { x: number; z: number } {
    const pt = this.getMainPlotWorld(hid);
    this.eventScenes?.spawnPurchaseScene(pt.x, pt.z, ownerColor, isBuyback);
    return pt;
  }

  public triggerPermitStamp(face: 'VERT' | 'ROUGE' | 'H' | 'X2'): { x: number; z: number } {
    const mw = NW(MAIRIE_N[0], MAIRIE_N[1]);
    this.eventScenes?.spawnPermitStamp(mw.x, mw.z, face);
    return { x: mw.x, z: mw.z - 1.95 };
  }

  public startAuctionScene(hid: HotelId): { x: number; z: number } {
    const plots = this.cal.plotsW[hid] || [];
    const cx = plots.length ? plots.reduce((s, p) => s + p.x, 0) / plots.length : 0;
    const cz = plots.length ? plots.reduce((s, p) => s + p.z, 0) / plots.length : 0;
    const px = cx * 0.72;
    const pz = cz * 0.72;
    this.eventScenes?.startAuctionScene(px, pz, plots);
    return { x: (cx + px) * 0.5, z: (cz + pz) * 0.5 };
  }

  public pulseAuctionBid(pid: number, bidderColor: number): void {
    const pos = this.getCarWorldPos(pid);
    this.eventScenes?.pulseAuctionBid(pos.x, pos.z, bidderColor);
  }

  public finishAuctionScene(
    wonByPlayer: boolean,
    hid: HotelId,
    winnerColor: number | null
  ): void {
    const pt = this.getMainPlotWorld(hid);
    this.eventScenes?.finishAuctionScene(wonByPlayer, pt.x, pt.z, winnerColor);
  }

  public triggerBankruptcyScene(pid: number, playerColor: number): void {
    const pos = this.getCarWorldPos(pid);
    this.eventScenes?.spawnMovingTruck(pos.x, pos.z, playerColor);
  }

  public startVictoryScene(winnerId: number): void {
    this.winnerId = winnerId;
    this.prevCam = null;
    const mw = NW(MAIRIE_N[0], MAIRIE_N[1]);
    const px = mw.x;
    const pz = mw.z - 2.35;
    this.victoryCarTarget = new THREE.Vector3(px, 0.71, pz);
    this.eventScenes?.startVictoryScene(px, pz);

    this.autoFollow = false;
    this.followZoom = false;
    this.mode = 'orbit';
    this.tx = px;
    this.tz = pz;
    this.dist = 11.8;
    this.hgt = 6.2;
    this.angle = -1.15;
    this.updCam();
    this.onModeChange?.('orbit');
  }

  private ensureHeadlightTextures(): { beamTex: THREE.CanvasTexture; poolTex: THREE.CanvasTexture } {
    if (!this.headlightBeamTex) {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 128;
      const g = c.getContext('2d')!;
      // Vertical gradient: bright opaque source at top (cone apex) -> soft fade at bottom (cone wide end)
      const grad = g.createLinearGradient(0, 0, 0, 128);
      grad.addColorStop(0, 'rgba(255, 248, 204, 0.92)');
      grad.addColorStop(0.28, 'rgba(255, 242, 178, 0.50)');
      grad.addColorStop(0.7, 'rgba(255, 236, 156, 0.16)');
      grad.addColorStop(1, 'rgba(255, 232, 140, 0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 128);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.headlightBeamTex = tex;
    }

    if (!this.headlightPoolTex) {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 128;
      const g = c.getContext('2d')!;
      g.clearRect(0, 0, 256, 128);
      // Twin overlapping forward headlight pools along +X (canvas left -> right)
      [42, 86].forEach((cy) => {
        const rg = g.createRadialGradient(28, cy, 4, 130, cy, 122);
        rg.addColorStop(0, 'rgba(255, 248, 200, 0.72)');
        rg.addColorStop(0.45, 'rgba(255, 240, 165, 0.34)');
        rg.addColorStop(1, 'rgba(255, 232, 145, 0)');
        g.fillStyle = rg;
        g.beginPath();
        g.moveTo(14, cy - 8);
        g.lineTo(250, cy - 42);
        g.lineTo(250, cy + 42);
        g.lineTo(14, cy + 8);
        g.closePath();
        g.fill();
      });
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.headlightPoolTex = tex;
    }

    return { beamTex: this.headlightBeamTex, poolTex: this.headlightPoolTex };
  }

  public car(pid: number, color: number, pos: number): void {
    if (this.cars[pid]) {
      this.scene.remove(this.cars[pid]);
      this.disposeObjectTree(this.cars[pid]);
    }
    delete this.carSnowGroups[pid];
    const prevLights = this.carHeadlights[pid];
    if (prevLights) {
      prevLights.beamMats.forEach((m) => m.dispose());
      prevLights.poolMat.dispose();
      prevLights.lampMat.dispose();
      prevLights.tailMat.dispose();
      delete this.carHeadlights[pid];
    }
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
    const headlampMat = new THREE.MeshBasicMaterial({ color: 0xe8f3ff });
    const amberMat = this.lib.lampGlow(0xff9800);
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xaa1128 });
    const { beamTex, poolTex } = this.ensureHeadlightTextures();
    const beamMats: THREE.MeshBasicMaterial[] = [];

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

      // Volumetric additive headlight cone (+X forward from nose) for dusk/pénombre & night
      const beamMat = new THREE.MeshBasicMaterial({
        map: beamTex,
        color: 0xfff5c0,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const beamGeo = new THREE.ConeGeometry(0.46, 2.35, 14, 1, true);
      beamGeo.rotateZ(Math.PI / 2); // puts narrow apex toward -X (car bumper) and flare toward +X forward
      const beamMesh = new THREE.Mesh(beamGeo, beamMat);
      beamMesh.position.set(2.26, 0.25, side * 0.26);
      beamMesh.rotation.z = -0.06; // subtle downward road pitch
      beamMesh.visible = false;
      beamMesh.renderOrder = 9;
      g.add(beamMesh);
      beamMats.push(beamMat);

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

    // Twin headlight road projection pool right ahead of bumper
    const poolMat = new THREE.MeshBasicMaterial({
      map: poolTex,
      color: 0xfff3ba,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const poolGeo = new THREE.PlaneGeometry(2.9, 1.45);
    poolGeo.rotateX(-Math.PI / 2);
    const poolMesh = new THREE.Mesh(poolGeo, poolMat);
    poolMesh.position.set(2.55, 0.038, 0);
    poolMesh.visible = false;
    poolMesh.renderOrder = 8;
    g.add(poolMesh);

    this.carHeadlights[pid] = {
      beamMats,
      poolMat,
      lampMat: headlampMat,
      tailMat,
    };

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

    // Winter snow dusting sitting flush on canopy roof, sloped hood, and rear deck
    const carSnowGroup = new THREE.Group();
    const carSnowMat = this.lib.toon(0xf5faff);
    const canopySnowGeo = new THREE.SphereGeometry(0.42, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.48);
    canopySnowGeo.scale(1.12, 0.28, 0.86);
    const canopySnow = new THREE.Mesh(canopySnowGeo, carSnowMat);
    canopySnow.position.set(-0.04, 0.78, 0);

    const hoodSnow = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.055, 0.62), carSnowMat);
    hoodSnow.position.set(0.58, 0.51, 0);
    hoodSnow.rotation.z = -0.24;

    const trunkSnow = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, 0.64), carSnowMat);
    trunkSnow.position.set(-0.76, 0.635, 0);
    trunkSnow.rotation.z = 0.06;

    carSnowGroup.add(canopySnow, hoodSnow, trunkSnow);
    carSnowGroup.visible = false;
    g.add(carSnowGroup);
    this.carSnowGroups[pid] = carSnowGroup;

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
        if (this.disposed || this.contextLost) return;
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
        if (this.disposed || this.contextLost) return;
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
    if (!Number.isFinite(this.tx)) this.tx = 0;
    if (!Number.isFinite(this.tz)) this.tz = 0;
    if (!Number.isFinite(this.dist)) this.dist = 17;
    if (!Number.isFinite(this.hgt)) this.hgt = 11.5;
    if (!Number.isFinite(this.topH)) this.topH = 56;
    if (!Number.isFinite(this.angle)) this.angle = -0.9;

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
    const cl = (v: number, a: number, b: number) =>
      Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : a;

    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('pointerdown', (e) => {
      try {
        cv.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unavailable
      }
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
        if (startDist > 4 && d > 4) {
          const ratio = startDist / d;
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
    cv.addEventListener('lostpointercapture', (e) => {
      pts.delete(e.pointerId);
    });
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

    // 4ab. Seasonal flora cycle (Sakura petals, baobabs, flower groves, butterflies, autumn leaves, winter snow)
    const season = this.flora.update(dt, elapsed);

    const snowLvl = season.snowLevel;
    const roofSnowShow = snowLvl > 0.01;
    const roofSnowScale = Math.max(0.001, snowLvl);

    if (this.boardSnowMesh && this.boardSnowMat) {
      this.boardSnowMesh.visible = roofSnowShow;
      if (roofSnowShow) {
        this.boardSnowMat.opacity = snowLvl * 0.88;
      }
    }

    for (let i = 0; i < this.snowRoofCaps.length; i++) {
      const cap = this.snowRoofCaps[i];
      cap.visible = roofSnowShow;
      if (roofSnowShow) cap.scale.y = roofSnowScale;
    }

    for (let i = 0; i < this.registry.snowCaps.length; i++) {
      const sc = this.registry.snowCaps[i];
      sc.mesh.visible = roofSnowShow;
      if (!roofSnowShow) continue;
      if (sc.mode === 'scaleY') {
        sc.mesh.scale.y = roofSnowScale;
      } else if (sc.mode === 'scaleAll') {
        const sAll = 0.82 + 0.18 * snowLvl;
        sc.mesh.scale.set(sAll, roofSnowScale, sAll);
      } else if (sc.mode === 'fade' && sc.mat) {
        sc.mat.opacity = snowLvl * (sc.maxOpacity ?? 0.72);
      }
    }

    const iceAlpha = THREE.MathUtils.clamp((season.winterWeight - 0.24) / 0.22, 0, 1);
    const iceShow = iceAlpha > 0.01;
    const frozenSolid = season.winterWeight > 0.48;
    for (let i = 0; i < this.registry.iceRinks.length; i++) {
      const ir = this.registry.iceRinks[i];
      ir.iceMesh.visible = iceShow;
      ir.iceMat.opacity = iceAlpha * 0.96;
      ir.waterMesh.visible = !frozenSolid;
    }

    const carSnowShow = snowLvl > 0.04;
    for (const pidStr of Object.keys(this.carSnowGroups)) {
      const cg = this.carSnowGroups[Number(pidStr)];
      if (!cg) continue;
      cg.visible = carSnowShow;
      if (!carSnowShow) continue;
      const sxz = 0.9 + 0.1 * snowLvl;
      const sy = Math.max(0.05, snowLvl);
      for (let c = 0; c < cg.children.length; c++) {
        cg.children[c].scale.set(sxz, sy, sxz);
      }
    }

    // 4ac. Waikiki pool-style ocean animation, swimmers, smooth rounded jumping dolphins & drifting clouds
    if (this.oceanTex) {
      this.oceanTex.offset.x = Math.sin(elapsed * 0.95) * 0.065;
      this.oceanTex.offset.y += dt * 0.13;
    }
    if (this.oceanRimMesh) {
      const tide = Math.sin(elapsed * 1.45) * 0.025;
      this.oceanRimMesh.position.set(tide, 0, tide);
      const rimMat = this.oceanRimMesh.material as THREE.MeshToonMaterial;
      rimMat.opacity = 0.62 + 0.22 * Math.sin(elapsed * 2.1);
    }

    const bathersWarmEnough = season.winterWeight < 0.45;
    for (let i = 0; i < this.oceanBathers.length; i++) {
      const bt = this.oceanBathers[i];
      bt.group.visible = bathersWarmEnough;
      bt.ring.visible = bathersWarmEnough;
      if (!bathersWarmEnough) continue;
      const bob = Math.sin(elapsed * 3.1 + bt.phase) * 0.025;
      const drift = Math.sin(elapsed * 0.8 + bt.phase) * 0.18;
      bt.group.position.set(bt.baseX + drift, bt.baseY + bob, bt.baseZ - drift * 0.8);
      if (bt.armL && bt.armR) {
        bt.armL.rotation.x = Math.sin(elapsed * 6.5 + bt.phase) * 0.9;
        bt.armR.rotation.x = -Math.sin(elapsed * 6.5 + bt.phase) * 0.9;
      }
      const rs = 0.85 + ((elapsed * 0.9 + bt.phase) % 1) * 0.65;
      bt.ring.position.set(bt.group.position.x, 0.022, bt.group.position.z);
      bt.ring.scale.set(rs, rs, 1);
    }

    for (let i = 0; i < this.oceanDolphins.length; i++) {
      const dl = this.oceanDolphins[i];
      const cyc = (elapsed * 0.46 + dl.phase) % 2.4;
      if (cyc <= 1.0) {
        dl.group.visible = true;
        const t = cyc;
        const px = THREE.MathUtils.lerp(dl.startX, dl.endX, t);
        const pz = THREE.MathUtils.lerp(dl.startZ, dl.endZ, t);
        const py = 0.02 + Math.sin(t * Math.PI) * 0.68;
        dl.group.position.set(px, py, pz);
        // Pitch smoothly along the parabolic leap tangent (nose up on exit, diving cleanly on entry)
        dl.group.rotation.x = -Math.cos(t * Math.PI) * 0.85;
        if (t < 0.22 || t > 0.78) {
          dl.splash.visible = true;
          const sp = t < 0.22 ? t / 0.22 : (t - 0.78) / 0.22;
          dl.splash.position.set(t < 0.5 ? dl.startX : dl.endX, 0.025, t < 0.5 ? dl.startZ : dl.endZ);
          dl.splash.scale.setScalar(0.6 + sp * 1.5);
        } else {
          dl.splash.visible = false;
        }
      } else {
        dl.group.visible = false;
        dl.splash.visible = false;
      }
    }

    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.group.position.x += c.speed * dt;
      if (c.group.position.x > 34) c.group.position.x = -34;
      c.group.position.y = c.baseY + Math.sin(elapsed * 0.45 + c.phase) * 0.35;
    }

    // 4b. Themed miniature characters + winter ice skaters + celebration crowd + sky airplanes & event scenes
    const celebrating = this.winnerId !== null;
    for (const hid of Object.keys(this.hotelLiving) as HotelId[]) {
      this.hotelLiving[hid]?.update(dt, elapsed, season.winterWeight, celebrating);
    }
    this.skyTraffic?.update(dt, elapsed, (this.hotelStages.fujiyama ?? 0) >= 1);
    this.eventScenes?.update(dt, elapsed);

    if (this.winnerId !== null && this.victoryCarTarget) {
      const winCar = this.cars[this.winnerId];
      if (winCar) {
        winCar.position.lerp(this.victoryCarTarget, Math.min(1, dt * 4.2));
        winCar.rotation.y += dt * 0.85;
      }
    }

    // 0. Automatic Day -> Sunset Dusk -> Neon Night -> Dawn cycle
    if (this.lightingMode === 'auto') {
      const targetBlend = Math.max(0, Math.min(1, 0.5 - 0.56 * Math.cos(elapsed * 0.15)));
      if (Math.abs(targetBlend - this.nightBlend) > 0.002) {
        this.applyLightingBlend(targetBlend);
      }
    }

    // 4c. Car headlights turned on automatically during dusk/pénombre & night
    const headlightPower = THREE.MathUtils.clamp((this.nightBlend - 0.14) / 0.34, 0, 1);
    const beamsOn = headlightPower > 0.01;
    for (const pidStr of Object.keys(this.cars)) {
      const pid = Number(pidStr);
      const hl = this.carHeadlights[pid];
      const carGroup = this.cars[pid];
      if (!hl || !carGroup) continue;
      for (let b = 0; b < hl.beamMats.length; b++) {
        hl.beamMats[b].opacity = headlightPower * 0.52;
      }
      hl.poolMat.opacity = headlightPower * 0.65;
      hl.lampMat.color.lerpColors(
        _colA.setHex(0xdceeff),
        _colB.setHex(0xfff9b8),
        headlightPower
      );
      hl.tailMat.color.lerpColors(
        _colA.setHex(0xaa1128),
        _colB.setHex(0xff2644),
        headlightPower
      );
      for (let cIdx = 0; cIdx < carGroup.children.length; cIdx++) {
        const child = carGroup.children[cIdx];
        if (child.renderOrder === 8 || child.renderOrder === 9) {
          child.visible = beamsOn;
        }
      }
    }
    if (this.activeHeadlightSpot && this.activeHeadlightTarget) {
      const activeCar = this.cars[this.activeCarId];
      if (activeCar && beamsOn) {
        const yaw = -activeCar.rotation.y;
        const fwdX = Math.cos(yaw);
        const fwdZ = Math.sin(yaw);
        this.activeHeadlightSpot.intensity = headlightPower * 7.5;
        this.activeHeadlightSpot.position.set(
          activeCar.position.x + fwdX * 0.72,
          0.32,
          activeCar.position.z + fwdZ * 0.72
        );
        this.activeHeadlightTarget.position.set(
          activeCar.position.x + fwdX * 4.8,
          0.02,
          activeCar.position.z + fwdZ * 4.8
        );
      } else {
        this.activeHeadlightSpot.intensity = 0;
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
        this.disposeObjectTree(c.scaffolding);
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
        this.disposeObjectTree(b.mesh);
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
      if (this.disposed || this.contextLost) return;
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
    if (this.disposed || this.contextLost) return;
    try {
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
      if (this.winnerId !== null && this.mode === 'orbit') {
        this.angle += dt * 0.18;
      }
      if (this.mode !== 'orbit' || this.autoFollow || this.followZoom || this.winnerId !== null) {
        this.updCam();
      }

      this.ren.render(this.scene, this.cam);
    } catch {
      // Prevent transient frame errors from freezing the WebGL loop
    }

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
    this.canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.registry.constructions.forEach((c) => {
      this.scene.remove(c.scaffolding);
      this.disposeObjectTree(c.scaffolding);
    });
    this.registry.constructions = [];
    this.cashBills.forEach((b) => {
      this.scene.remove(b.mesh);
      this.disposeObjectTree(b.mesh);
    });
    this.cashBills = [];
    this.clearSlotMarkers();

    this.riverTex?.dispose();
    this.riverSparkleTex?.dispose();
    this.oceanTex?.dispose();
    this.boardSnowTex?.dispose();
    this.boardSnowMat?.dispose();
    this.woodMapTex?.dispose();
    this.boardColorTex?.dispose();
    this.diceTextures.forEach((t) => t.dispose());
    this.diceTextures = [];
    this.headlightBeamTex?.dispose();
    this.headlightPoolTex?.dispose();
    for (const pid of Object.keys(this.carHeadlights)) {
      const hl = this.carHeadlights[Number(pid)];
      hl.beamMats.forEach((m) => m.dispose());
      hl.poolMat.dispose();
      hl.lampMat.dispose();
      hl.tailMat.dispose();
    }
    this.carHeadlights = {};
    this.flora?.dispose();
    this.eventScenes?.dispose();
    this.scene.environment?.dispose();
    this.disposeObjectTree(this.scene);
    this.lib.dispose();
    this.ren.dispose();
  }
}
