import * as THREE from 'three';
import { BH, BW, HotelId, LEISURE_LAYOUT_UV, LEISURE_POLYS_UV } from './constants';

export type FacadeStyle =
  | 'royalMain'
  | 'royalTower'
  | 'royalLobby'
  | 'fuji'
  | 'tajMain'
  | 'tajWing'
  | 'boom'
  | 'waikikiMain'
  | 'waikikiHutSide'
  | 'waikikiHutDoor'
  | 'safari'
  | 'president'
  | 'presidentFront'
  | 'presidentMain'
  | 'presidentMainFront'
  | 'etoile'
  | 'etoileMain'
  | 'mairie'
  | 'banque';

export class ToonLibrary {
  private gradient3: THREE.DataTexture;
  private gradient4: THREE.DataTexture;
  private matCache = new Map<string, THREE.Material>();
  private sharedMats = new Set<THREE.Material>();
  private texCache = new Map<string, THREE.CanvasTexture>();
  private nightMaterials: THREE.MeshToonMaterial[] = [];
  private lampMaterials: THREE.MeshBasicMaterial[] = [];
  private outlineMat: THREE.MeshBasicMaterial;
  private edgeMat: THREE.LineBasicMaterial;
  public isNight = false;
  public nightBlend = 0;

  constructor() {
    this.gradient3 = this.makeGradient([132, 208, 255]);
    this.gradient4 = this.makeGradient([118, 178, 224, 255]);
    this.outlineMat = new THREE.MeshBasicMaterial({
      color: 0x16181f,
      side: THREE.BackSide,
    });
    this.edgeMat = new THREE.LineBasicMaterial({
      color: 0x1a1c22,
      transparent: true,
      opacity: 0.62,
    });
    this.sharedMats.add(this.outlineMat);
    this.sharedMats.add(this.edgeMat);
  }

  public isSharedMaterial(mat: THREE.Material): boolean {
    return this.sharedMats.has(mat);
  }

  public isSharedTexture(tex: THREE.Texture): boolean {
    if (tex === this.gradient3 || tex === this.gradient4) return true;
    for (const v of this.texCache.values()) {
      if (v === tex) return true;
    }
    return false;
  }

  public getGradient3(): THREE.DataTexture {
    return this.gradient3;
  }

  private makeGradient(steps: number[]): THREE.DataTexture {
    const data = new Uint8Array(steps);
    const tex = new THREE.DataTexture(data, steps.length, 1, THREE.RedFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  }

  public toon(
    color: number,
    opts: {
      steps?: 3 | 4;
      map?: THREE.Texture;
      emissive?: number;
      emissiveIntensity?: number;
      emissiveMap?: THREE.Texture;
      side?: THREE.Side;
      transparent?: boolean;
      opacity?: number;
      isWindowLit?: boolean;
    } = {}
  ): THREE.MeshToonMaterial {
    const key = JSON.stringify({
      c: color,
      s: opts.steps ?? 3,
      m: opts.map?.uuid ?? '',
      em: opts.emissive ?? 0,
      ei: opts.emissiveIntensity ?? 0,
      emm: opts.emissiveMap?.uuid ?? '',
      sd: opts.side ?? THREE.FrontSide,
      tr: opts.transparent ?? false,
      op: opts.opacity ?? 1,
      nw: opts.isWindowLit ?? false,
    });
    const existing = this.matCache.get(key) as THREE.MeshToonMaterial | undefined;
    if (existing) return existing;

    const mat = new THREE.MeshToonMaterial({
      color,
      gradientMap: opts.steps === 4 ? this.gradient4 : this.gradient3,
      map: opts.map ?? null,
      emissive: new THREE.Color(opts.emissive ?? 0x000000),
      emissiveIntensity: opts.emissiveIntensity ?? 0,
      emissiveMap: opts.emissiveMap ?? null,
      side: opts.side ?? THREE.FrontSide,
      transparent: opts.transparent ?? false,
      opacity: opts.opacity ?? 1,
    });

    if (opts.isWindowLit) {
      this.nightMaterials.push(mat);
    }

    this.matCache.set(key, mat);
    this.sharedMats.add(mat);
    return mat;
  }

  public lampGlow(color = 0xfff3a1): THREE.MeshBasicMaterial {
    const key = `lamp_${color}`;
    const existing = this.matCache.get(key) as THREE.MeshBasicMaterial | undefined;
    if (existing) return existing;
    const mat = new THREE.MeshBasicMaterial({ color });
    this.lampMaterials.push(mat);
    this.matCache.set(key, mat);
    this.sharedMats.add(mat);
    return mat;
  }

  public setNightMode(night: boolean): void {
    this.setNightBlend(night ? 1 : 0);
  }

  public setNightBlend(t: number): void {
    const clamped = Math.max(0, Math.min(1, t));
    this.nightBlend = clamped;
    this.isNight = clamped > 0.45;
    // Smooth dusk ramp: gentle warm glow at dusk (0.3..0.6), vivid neon windows at night
    const windowIntensity = 0.04 + Math.pow(clamped, 1.35) * 1.18;
    for (const mat of this.nightMaterials) {
      mat.emissiveIntensity = windowIntensity;
    }
    const dayCol = new THREE.Color(0xfff8dc);
    const nightCol = new THREE.Color(0xffe066);
    for (const mat of this.lampMaterials) {
      mat.color.lerpColors(dayCol, nightCol, clamped);
    }
  }

  public addEdges(mesh: THREE.Mesh, thresholdAngle = 22): THREE.LineSegments {
    const edges = new THREE.EdgesGeometry(mesh.geometry, thresholdAngle);
    const lines = new THREE.LineSegments(edges, this.edgeMat);
    mesh.add(lines);
    return lines;
  }

  public addHullOutline(mesh: THREE.Mesh, scale = 1.04): THREE.Mesh {
    const hull = new THREE.Mesh(mesh.geometry, this.outlineMat);
    hull.scale.setScalar(scale);
    hull.castShadow = false;
    hull.receiveShadow = false;
    mesh.add(hull);
    return hull;
  }

  public facade(style: FacadeStyle): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
    const mapKey = `fac_${style}`;
    const emKey = `fac_em_${style}`;
    const cachedMap = this.texCache.get(mapKey);
    const cachedEm = this.texCache.get(emKey);
    if (cachedMap && cachedEm) {
      return { map: cachedMap, emissiveMap: cachedEm };
    }

    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 512;
    const g = cv.getContext('2d')!;

    const em = document.createElement('canvas');
    em.width = 256;
    em.height = 512;
    const eg = em.getContext('2d')!;
    eg.fillStyle = '#000000';
    eg.fillRect(0, 0, 256, 512);

    const drawWindow = (
      x: number,
      y: number,
      w: number,
      h: number,
      fill: string,
      frame: string,
      arch = false,
      lit = true
    ) => {
      g.fillStyle = frame;
      if (arch) {
        g.beginPath();
        g.moveTo(x - 2, y + h + 2);
        g.lineTo(x - 2, y + w / 2);
        g.arc(x + w / 2, y + w / 2, w / 2 + 2, Math.PI, 0);
        g.lineTo(x + w + 2, y + h + 2);
        g.closePath();
        g.fill();

        g.fillStyle = fill;
        g.beginPath();
        g.moveTo(x, y + h);
        g.lineTo(x, y + w / 2);
        g.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0);
        g.lineTo(x + w, y + h);
        g.closePath();
        g.fill();

        if (lit) {
          eg.fillStyle = '#ffd97a';
          eg.beginPath();
          eg.moveTo(x + 2, y + h - 2);
          eg.lineTo(x + 2, y + w / 2);
          eg.arc(x + w / 2, y + w / 2, Math.max(2, w / 2 - 2), Math.PI, 0);
          eg.lineTo(x + w - 2, y + h - 2);
          eg.closePath();
          eg.fill();
        }
      } else {
        g.fillRect(x - 2, y - 2, w + 4, h + 4);
        g.fillStyle = fill;
        g.fillRect(x, y, w, h);
        g.fillStyle = 'rgba(255,255,255,0.34)';
        g.fillRect(x + 2, y + 2, Math.max(2, w * 0.25), h - 4);
        if (lit) {
          eg.fillStyle = '#ffd97a';
          eg.fillRect(x + 2, y + 2, w - 4, h - 4);
        }
      }
    };

    switch (style) {
      case 'royalMain':
      case 'royalTower': {
        // Vivid azure-sapphire mirror glass curtain wall with crisp reflections
        const grad = g.createLinearGradient(0, 0, 256, 512);
        grad.addColorStop(0, '#0c7de0');
        grad.addColorStop(0.35, '#29b6ff');
        grad.addColorStop(0.65, '#1294ed');
        grad.addColorStop(1, '#5cd6ff');
        g.fillStyle = grad;
        g.fillRect(0, 0, 256, 512);

        // Diagonal cloud/sky reflection glint across glass
        g.fillStyle = 'rgba(235, 252, 255, 0.30)';
        g.beginPath();
        g.moveTo(0, 120);
        g.lineTo(256, 20);
        g.lineTo(256, 175);
        g.lineTo(0, 275);
        g.closePath();
        g.fill();

        // Dark blue mullions + light blue glass panes
        const cols = 4;
        const rows = 10;
        const cw = 256 / cols;
        const rh = 512 / rows;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const x = c * cw + 6;
            const y = r * rh + 6;
            const lit = (r * 3 + c) % 3 === 0;
            g.strokeStyle = '#094385';
            g.lineWidth = 4;
            g.strokeRect(c * cw + 1, r * rh + 1, cw - 2, rh - 2);
            g.fillStyle = 'rgba(198, 245, 255, 0.38)';
            g.fillRect(x, y, cw - 12, rh - 14);
            if (lit) {
              eg.fillStyle = '#ffe999';
              eg.fillRect(x, y, cw - 12, rh - 14);
            }
          }
        }
        // ROYAL plaque on top band of main tower
        if (style === 'royalMain') {
          g.fillStyle = '#0e4c8f';
          g.fillRect(42, 18, 172, 42);
          g.strokeStyle = '#f8e6b0';
          g.lineWidth = 3;
          g.strokeRect(42, 18, 172, 42);
          g.fillStyle = '#ffffff';
          g.font = 'bold 28px Georgia, serif';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText('ROYAL', 128, 40);
        }
        break;
      }

      case 'royalLobby': {
        // Bright ivory & sky-blue glass entrance facade
        g.fillStyle = '#edf6fc';
        g.fillRect(0, 0, 256, 512);
        // Upper transom row of blue-framed squares
        for (let c = 0; c < 6; c++) {
          drawWindow(10 + c * 40, 32, 28, 72, '#8ed6f6', '#165a99', false, true);
        }
        // Large twin lower glass lobby windows flanking center
        drawWindow(16, 185, 92, 280, '#a6dff5', '#154d85', false, true);
        drawWindow(148, 185, 92, 280, '#a6dff5', '#154d85', false, true);
        // Subtle green garden reflection in lower lobby glass
        g.fillStyle = 'rgba(67,160,71,0.38)';
        g.fillRect(18, 360, 88, 100);
        g.fillRect(150, 360, 88, 100);
        break;
      }

      case 'fuji': {
        // Vivid golden-amber & copper reflective glass curtain wall
        const grad = g.createLinearGradient(0, 0, 256, 0);
        grad.addColorStop(0, '#c27b20');
        grad.addColorStop(0.28, '#f0ba48');
        grad.addColorStop(0.52, '#ffe585');
        grad.addColorStop(0.75, '#e39a2b');
        grad.addColorStop(1, '#ab6616');
        g.fillStyle = grad;
        g.fillRect(0, 0, 256, 512);

        const cols = 4;
        const rows = 13;
        const cw = 256 / cols;
        const rh = 512 / rows;
        for (let r = 0; r < rows; r++) {
          g.fillStyle = '#361f10';
          g.fillRect(0, r * rh, 256, 5);
          for (let c = 0; c < cols; c++) {
            g.fillRect(c * cw, 0, 5, 512);
            if ((r + c) % 2 === 0) {
              eg.fillStyle = '#ffd573';
              eg.fillRect(c * cw + 6, r * rh + 6, cw - 11, rh - 10);
            }
          }
        }
        break;
      }

      case 'tajMain':
      case 'tajWing': {
        // Sunlit warm ivory marble cardstock with vivid arched relief
        g.fillStyle = '#fff0c9';
        g.fillRect(0, 0, 256, 512);
        g.fillStyle = '#e8c47d';
        g.fillRect(0, 0, 256, 16);
        g.fillRect(0, 170, 256, 10);
        g.fillRect(0, 340, 256, 10);

        const cols = style === 'tajMain' ? 4 : 5;
        const cw = 256 / cols;
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < cols; c++) {
            const wx = c * cw + cw * 0.2;
            const ww = cw * 0.6;
            const wy = 28 + r * 168;
            drawWindow(wx, wy, ww, 118, '#b85b30', '#853c1b', true, (r + c) % 2 === 0);
          }
        }
        break;
      }

      case 'boom': {
        // Sunny cream walls with crisp piers + vivid tangerine-orange & bright azure-blue balconies
        g.fillStyle = '#fff1cf';
        g.fillRect(0, 0, 256, 512);
        const cols = 4;
        const cw = 256 / cols;
        g.fillStyle = '#9aaeb8';
        for (let c = 0; c < cols; c++) {
          g.fillRect(c * cw, 0, 9, 512);
        }
        g.fillRect(247, 0, 9, 512);

        const floors = 9;
        const fh = 512 / floors;
        for (let r = 0; r < floors; r++) {
          const y = r * fh + 10;
          const isOrange = r % 2 === 0;
          for (let c = 0; c < cols; c++) {
            const bx = c * cw + 12;
            const bw = cw - 17;
            g.fillStyle = '#335c75';
            g.fillRect(bx + 2, y, bw - 4, fh * 0.34);
            g.fillStyle = isOrange ? '#f56e1e' : '#4a8ec2';
            g.fillRect(bx, y + fh * 0.34, bw, fh * 0.36);
            g.strokeStyle = '#6c5334';
            g.lineWidth = 2;
            g.strokeRect(bx, y + fh * 0.34, bw, fh * 0.36);

            if ((r + c) % 3 === 0) {
              eg.fillStyle = '#ffe082';
              eg.fillRect(bx + 3, y + 2, bw - 6, fh * 0.3);
            }
          }
        }
        break;
      }

      case 'waikikiMain': {
        // Fresh vibrant tropical jade-green bamboo walls with rich red trim
        g.fillStyle = '#7ad674';
        g.fillRect(0, 0, 256, 512);
        g.fillStyle = '#754126';
        g.fillRect(0, 285, 256, 16);
        g.strokeStyle = '#c43227';
        g.lineWidth = 10;
        for (let x = -64; x < 320; x += 64) {
          g.beginPath();
          g.moveTo(x, 300);
          g.lineTo(x + 64, 512);
          g.moveTo(x + 64, 300);
          g.lineTo(x, 512);
          g.stroke();
        }
        for (let c = 0; c < 3; c++) {
          drawWindow(18 + c * 80, 92, 62, 130, '#f7fbf8', '#c43227', false, true);
          g.fillStyle = '#c43227';
          g.fillRect(18 + c * 80, 154, 62, 7);
          g.fillRect(46 + c * 80, 92, 6, 130);
        }
        break;
      }

      case 'waikikiHutSide': {
        // Sunlit golden bamboo walls
        g.fillStyle = '#f0d068';
        g.fillRect(0, 0, 256, 512);
        g.fillStyle = '#dbaf46';
        g.fillRect(0, 315, 256, 197);
        g.strokeStyle = '#994322';
        g.lineWidth = 8;
        for (let x = -128; x < 384; x += 38) {
          g.beginPath();
          g.moveTo(x, 320);
          g.lineTo(x + 120, 512);
          g.moveTo(x + 120, 320);
          g.lineTo(x, 512);
          g.stroke();
        }
        g.fillStyle = '#994322';
        g.fillRect(0, 312, 256, 12);
        drawWindow(28, 178, 82, 92, '#d8f1fc', '#794225', false, true);
        drawWindow(146, 178, 82, 92, '#d8f1fc', '#794225', false, true);
        break;
      }

      case 'waikikiHutDoor':
      case 'safari': {
        // Bright ochre-gold woven bamboo & vivid azure plank door
        g.fillStyle = '#f0cc64';
        g.fillRect(0, 0, 256, 512);
        g.fillStyle = '#d9ac41';
        g.fillRect(0, 315, 256, 197);
        g.strokeStyle = '#964220';
        g.lineWidth = 8;
        for (let x = -128; x < 384; x += 38) {
          g.beginPath();
          g.moveTo(x, 320);
          g.lineTo(x + 120, 512);
          g.moveTo(x + 120, 320);
          g.lineTo(x, 512);
          g.stroke();
        }
        g.fillStyle = '#964220';
        g.fillRect(0, 312, 256, 12);

        g.fillStyle = '#1894eb';
        g.fillRect(98, 200, 60, 312);
        g.strokeStyle = '#6d3b22';
        g.lineWidth = 6;
        g.strokeRect(98, 200, 60, 312);
        g.strokeStyle = '#8ad4ff';
        g.lineWidth = 2;
        [113, 128, 143].forEach((lx) => {
          g.beginPath();
          g.moveTo(lx, 204);
          g.lineTo(lx, 508);
          g.stroke();
        });

        drawWindow(16, 198, 66, 76, '#d8f1fc', '#794225', false, true);
        drawWindow(174, 198, 66, 76, '#d8f1fc', '#794225', false, true);
        break;
      }

      case 'president':
      case 'presidentFront':
      case 'presidentMain':
      case 'presidentMainFront': {
        // Crisp gleaming white-silver chrome panels with vibrant electric-blue grid lines
        const grad = g.createLinearGradient(0, 0, 256, 512);
        grad.addColorStop(0, '#dde7f0');
        grad.addColorStop(0.4, '#ffffff');
        grad.addColorStop(0.75, '#cad8e6');
        grad.addColorStop(1, '#f4f8fc');
        g.fillStyle = grad;
        g.fillRect(0, 0, 256, 512);

        const cols = 4;
        const rows = 14;
        const cw = 256 / cols;
        const rh = 512 / rows;
        for (let r = 0; r < rows; r++) {
          g.fillStyle = '#1082e3';
          g.fillRect(0, r * rh, 256, 6);
          for (let c = 0; c < cols; c++) {
            g.fillRect(c * cw, 0, 6, 512);
            if ((r * 2 + c) % 4 === 0) {
              eg.fillStyle = '#b3e5fc';
              eg.fillRect(c * cw + 8, r * rh + 8, cw - 14, rh - 14);
            }
          }
        }

        if (style === 'presidentFront' || style === 'presidentMainFront') {
          g.fillStyle = '#16355c';
          g.fillRect(88, 430, 80, 82);
          g.strokeStyle = '#90caf9';
          g.lineWidth = 4;
          g.strokeRect(88, 430, 80, 82);
        }

        if (style === 'presidentMain' || style === 'presidentMainFront') {
          g.fillStyle = '#ffffff';
          g.fillRect(28, 22, 200, 44);
          g.strokeStyle = '#1082e3';
          g.lineWidth = 4;
          g.strokeRect(28, 22, 200, 44);
          g.fillStyle = '#0d2b4f';
          g.font = 'bold 26px Georgia, serif';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText('PRESIDENT', 128, 45);
        }
        break;
      }

      case 'etoile':
      case 'etoileMain': {
        // Rich vivid Parisian rose-crimson walls with bright cream trim & royal blue doorway
        g.fillStyle = '#dc365a';
        g.fillRect(0, 0, 256, 512);
        g.fillStyle = 'rgba(110, 10, 32, 0.2)';
        for (let y = 0; y < 512; y += 22) g.fillRect(0, y, 256, 2);

        g.fillStyle = '#fff5e8';
        for (let y = 16; y < 512; y += 34) {
          g.fillRect(0, y, 10, 18);
          g.fillRect(246, y, 10, 18);
        }

        for (let c = 0; c < 3; c++) {
          const cx = 24 + c * 74;
          g.fillStyle = 'rgba(255, 245, 232, 0.28)';
          g.fillRect(cx - 4, 24, 68, 470);
          for (let r = 0; r < 3; r++) {
            const wy = 40 + r * 140;
            if (r === 2 && c === 1) {
              drawWindow(cx + 8, wy + 12, 44, 120, '#1670c9', '#fff6ec', true, false);
            } else {
              drawWindow(cx + 8, wy, 44, 96, '#8fd1fc', '#fff6ec', false, (r + c) % 2 === 0);
            }
          }
        }

        if (style === 'etoileMain') {
          g.fillStyle = '#1565c0';
          g.beginPath();
          g.ellipse(128, 305, 58, 20, 0, 0, Math.PI * 2);
          g.fill();
          g.strokeStyle = '#ffd54f';
          g.lineWidth = 3;
          g.stroke();
          g.fillStyle = '#ffffff';
          g.font = 'bold 17px Georgia, serif';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText("L'ÉTOILE", 128, 306);
        }
        break;
      }

      case 'mairie': {
        // Warm sunlit beige & crisp frosted glass facade with vivid crimson stairwell frame
        g.fillStyle = '#efd9b8';
        g.fillRect(0, 0, 256, 512);
        [70, 200, 330, 445].forEach((y) => {
          g.fillStyle = '#edf5fa';
          g.fillRect(0, y, 256, 58);
          g.strokeStyle = '#b89a74';
          g.lineWidth = 3;
          g.strokeRect(0, y, 256, 58);
        });
        drawWindow(96, 20, 64, 110, '#d8eef9', '#b8292b', false, true);
        drawWindow(28, 20, 52, 95, '#d8eef9', '#b8292b', false, true);
        drawWindow(176, 20, 52, 95, '#d8eef9', '#b8292b', false, true);
        drawWindow(96, 155, 64, 355, '#d8eef9', '#b8292b', false, true);
        break;
      }

      case 'banque': {
        // Sunlit warm cream stone classical facade with bright terracotta arched windows
        g.fillStyle = '#f5e4bc';
        g.fillRect(0, 0, 256, 512);
        g.fillStyle = '#fff3d4';
        [10, 72, 174, 236].forEach((x) => g.fillRect(x, 0, 12, 512));
        g.fillStyle = '#d9bd84';
        g.fillRect(0, 235, 256, 14);

        for (let c = 0; c < 4; c++) {
          const wx = 22 + c * 56;
          drawWindow(wx, 44, 34, 130, '#faf5ec', '#cf4821', true, true);
          if (c === 1 || c === 2) {
            if (c === 1) {
              drawWindow(96, 290, 64, 218, '#a14424', '#702710', true, false);
            }
          } else {
            drawWindow(wx, 290, 34, 180, '#faf5ec', '#cf4821', true, true);
          }
        }
        break;
      }
    }

    const mapTex = new THREE.CanvasTexture(cv);
    mapTex.colorSpace = THREE.SRGBColorSpace;
    mapTex.anisotropy = 4;

    const emTex = new THREE.CanvasTexture(em);
    emTex.colorSpace = THREE.SRGBColorSpace;
    emTex.anisotropy = 4;

    this.texCache.set(mapKey, mapTex);
    this.texCache.set(emKey, emTex);
    return { map: mapTex, emissiveMap: emTex };
  }

  public helipadTex(): THREE.CanvasTexture {
    const key = 'helipad';
    const cached = this.texCache.get(key);
    if (cached) return cached;
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 256;
    const g = cv.getContext('2d')!;
    g.fillStyle = '#252930';
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#5c6472';
    g.lineWidth = 10;
    g.beginPath();
    g.arc(128, 128, 86, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = '#6c7482';
    g.fillRect(84, 72, 22, 112);
    g.fillRect(150, 72, 22, 112);
    g.fillRect(84, 118, 88, 22);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this.texCache.set(key, tex);
    return tex;
  }

  public poolWaterTex(): THREE.CanvasTexture {
    const key = 'poolWater';
    const cached = this.texCache.get(key);
    if (cached) return cached;
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 256;
    const g = cv.getContext('2d')!;
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#167fd4');
    grad.addColorStop(0.5, '#29a8f0');
    grad.addColorStop(1, '#126ebe');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);

    g.strokeStyle = 'rgba(255,255,255,0.52)';
    g.lineWidth = 4;
    for (let y = 16; y < 256; y += 32) {
      g.beginPath();
      for (let x = 0; x <= 256; x += 16) {
        const wy = y + Math.sin((x / 256) * Math.PI * 4 + y) * 5;
        if (x === 0) g.moveTo(x, wy);
        else g.lineTo(x, wy);
      }
      g.stroke();
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    this.texCache.set(key, tex);
    return tex;
  }

  public iceRinkTex(): THREE.CanvasTexture {
    const key = 'iceRink';
    const cached = this.texCache.get(key);
    if (cached) return cached;

    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 256;
    const g = cv.getContext('2d')!;

    // Smooth glossy frost-blue ice surface gradient
    const grad = g.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, '#c6edff');
    grad.addColorStop(0.45, '#e8f9ff');
    grad.addColorStop(1, '#a9def8');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);

    // Diagonal specular frost glare band
    g.fillStyle = 'rgba(255, 255, 255, 0.34)';
    g.beginPath();
    g.moveTo(0, 95);
    g.lineTo(155, 0);
    g.lineTo(215, 0);
    g.lineTo(0, 155);
    g.closePath();
    g.fill();

    // Subtle white ice-skate blade carve arcs & figure-8 loops
    g.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    g.lineWidth = 1.6;
    for (let i = 0; i < 16; i++) {
      const cx = 42 + ((i * 53) % 172);
      const cy = 42 + ((i * 37) % 172);
      const rx = 26 + (i % 4) * 14;
      const ry = 18 + (i % 3) * 12;
      const a0 = (i * 0.8) % (Math.PI * 2);
      g.beginPath();
      g.ellipse(cx, cy, rx, ry, i * 0.4, a0, a0 + Math.PI * 0.95);
      g.stroke();
    }

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this.texCache.set(key, tex);
    return tex;
  }

  public parasolTex(colA: number, colB: number, colC?: number): THREE.CanvasTexture {
    const key = `parasol_${colA}_${colB}_${colC ?? -1}`;
    const cached = this.texCache.get(key);
    if (cached) return cached;

    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 256;
    const g = cv.getContext('2d')!;
    const cx = 128;
    const cy = 128;
    const palette =
      colC !== undefined
        ? [
            `#${colA.toString(16).padStart(6, '0')}`,
            `#${colB.toString(16).padStart(6, '0')}`,
            `#${colC.toString(16).padStart(6, '0')}`,
          ]
        : [
            `#${colA.toString(16).padStart(6, '0')}`,
            `#${colB.toString(16).padStart(6, '0')}`,
          ];

    const wedges = palette.length === 3 ? 12 : 10;
    for (let i = 0; i < wedges; i++) {
      const a0 = (i / wedges) * Math.PI * 2;
      const a1 = ((i + 1) / wedges) * Math.PI * 2;
      g.fillStyle = palette[i % palette.length];
      g.beginPath();
      g.moveTo(cx, cy);
      g.arc(cx, cy, 132, a0, a1);
      g.closePath();
      g.fill();
      g.strokeStyle = 'rgba(20, 24, 30, 0.25)';
      g.lineWidth = 2;
      g.stroke();
    }

    // Center cap button
    g.fillStyle = palette[0];
    g.beginPath();
    g.arc(cx, cy, 16, 0, Math.PI * 2);
    g.fill();

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this.texCache.set(key, tex);
    return tex;
  }

  public stripedAwningTex(colors: string[] = ['#d32f2f', '#ffffff', '#1565c0']): THREE.CanvasTexture {
    const key = `awning_${colors.join('_')}`;
    const cached = this.texCache.get(key);
    if (cached) return cached;

    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 128;
    const g = cv.getContext('2d')!;
    const stripes = 12;
    const sw = cv.width / stripes;
    for (let i = 0; i < stripes; i++) {
      g.fillStyle = colors[i % colors.length];
      g.fillRect(i * sw, 0, sw + 1, cv.height);
    }
    // Crisp scalloped valance shadow trim along front edge
    g.fillStyle = 'rgba(0,0,0,0.14)';
    g.fillRect(0, cv.height - 14, cv.width, 14);
    g.strokeStyle = 'rgba(20, 24, 30, 0.25)';
    g.lineWidth = 2;
    g.strokeRect(1, 1, cv.width - 2, cv.height - 2);

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this.texCache.set(key, tex);
    return tex;
  }

  /**
   * Generates a distortion-free world-scaled artwork CanvasTexture mapped
   * directly onto the exact bounding box of each hotel's shaped leisure base.
   */
  public leisureBaseArt(
    hid: HotelId,
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number }
  ): THREE.CanvasTexture {
    const key = `lbase_v7_${hid}`;
    const cached = this.texCache.get(key);
    if (cached) return cached;

    const spanX = Math.max(1, bounds.maxX - bounds.minX);
    const spanZ = Math.max(1, bounds.maxZ - bounds.minZ);
    const W = 896;
    const Hh = Math.max(320, Math.round(W * (spanZ / spanX)));
    const ppm = W / spanX; // exact pixels per world unit in both axes!

    const toPxX = (u: number) => (((u - 0.5) * BW - bounds.minX) / spanX) * W;
    const toPxY = (v: number) => (((v - 0.5) * BH - bounds.minZ) / spanZ) * Hh;

    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = Hh;
    const g = cv.getContext('2d')!;

    // Clip artwork neatly inside the die-cut polygon silhouette
    const poly = LEISURE_POLYS_UV[hid];
    g.save();
    g.beginPath();
    poly.forEach(([u, v], i) => {
      const px = toPxX(u);
      const py = toPxY(v);
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    });
    g.closePath();
    g.clip();

    // Rich manicured emerald lawn base with subtle mowing stripes
    g.fillStyle = '#2d8a3e';
    g.fillRect(0, 0, W, Hh);
    g.fillStyle = 'rgba(255,255,255,0.06)';
    for (let x = 0; x < W; x += 24) {
      g.fillRect(x, 0, 12, Hh);
    }

    const layout = LEISURE_LAYOUT_UV[hid];

    const drawTennis = (u: number, v: number, uw: number, vh: number, ang: number, clay: boolean) => {
      const cx = toPxX(u);
      const cy = toPxY(v);
      const pw = uw * BW * ppm;
      const ph = vh * BH * ppm;
      g.save();
      g.translate(cx, cy);
      g.rotate(ang);
      g.fillStyle = clay ? '#b56c4c' : '#2f7f3c';
      g.fillRect(-pw / 2, -ph / 2, pw, ph);
      g.strokeStyle = '#ffffff';
      g.lineWidth = 2.5;
      g.strokeRect(-pw / 2 + 3, -ph / 2 + 3, pw - 6, ph - 6);
      g.strokeRect(-pw / 2 + 3, -ph / 2 + 9, pw - 6, ph - 18);
      g.beginPath();
      g.moveTo(0, -ph / 2 + 3);
      g.lineTo(0, ph / 2 - 3);
      g.moveTo(-pw / 4, -ph / 2 + 9);
      g.lineTo(-pw / 4, ph / 2 - 9);
      g.moveTo(pw / 4, -ph / 2 + 9);
      g.lineTo(pw / 4, ph / 2 - 9);
      g.moveTo(-pw / 4, 0);
      g.lineTo(pw / 4, 0);
      g.stroke();
      g.restore();
    };

    const drawParking = (u: number, v: number, uw: number, vh: number, ang: number, color: string) => {
      const cx = toPxX(u);
      const cy = toPxY(v);
      const pw = uw * BW * ppm;
      const ph = vh * BH * ppm;
      g.save();
      g.translate(cx, cy);
      g.rotate(ang);
      g.fillStyle = color;
      g.fillRect(-pw / 2, -ph / 2, pw, ph);
      g.strokeStyle = 'rgba(255,255,255,0.75)';
      g.lineWidth = 2;
      for (let i = -2; i <= 2; i++) {
        const bx = (i * pw) / 5;
        g.beginPath();
        g.moveTo(bx, -ph / 2 + 3);
        g.lineTo(bx, ph / 2 - 3);
        g.stroke();
      }
      g.strokeRect(-pw / 2 + 3, -ph / 2 + 3, pw - 6, ph - 6);
      g.restore();
    };

    const drawBush = (u: number, v: number, r = 16, flowers?: string[]) => {
      const bx = toPxX(u);
      const by = toPxY(v);
      g.fillStyle = '#144918';
      g.beginPath();
      g.arc(bx + 2, by + 3, r, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#1b5e20';
      g.beginPath();
      g.arc(bx, by, r * 0.95, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#388e3c';
      g.beginPath();
      g.arc(bx - r * 0.2, by - r * 0.2, r * 0.68, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#55b259';
      g.beginPath();
      g.arc(bx - r * 0.3, by - r * 0.3, r * 0.36, 0, Math.PI * 2);
      g.fill();
      if (flowers && flowers.length) {
        for (let k = 0; k < 5; k++) {
          const a = k * 1.25;
          const dist = r * 0.48;
          g.fillStyle = flowers[k % flowers.length];
          g.beginPath();
          g.arc(bx + Math.cos(a) * dist, by + Math.sin(a) * dist, Math.max(2.5, r * 0.17), 0, Math.PI * 2);
          g.fill();
        }
      }
    };

    const drawCabana = (
      u: number,
      v: number,
      lenW: number,
      depthH: number,
      ang: number,
      colors: string[]
    ) => {
      const cx = toPxX(u);
      const cy = toPxY(v);
      const pw = lenW * BW * ppm;
      const ph = depthH * BH * ppm;
      g.save();
      g.translate(cx, cy);
      g.rotate(ang);
      // Soft drop shadow
      g.fillStyle = 'rgba(0,0,0,0.22)';
      g.fillRect(-pw / 2 + 2, -ph / 2 + 3, pw, ph);
      const stripes = Math.max(6, Math.round(pw / 8));
      const sw = pw / stripes;
      for (let i = 0; i < stripes; i++) {
        g.fillStyle = colors[i % colors.length];
        g.fillRect(-pw / 2 + i * sw, -ph / 2, sw + 0.6, ph);
      }
      g.strokeStyle = '#263238';
      g.lineWidth = 1.6;
      g.strokeRect(-pw / 2, -ph / 2, pw, ph);
      g.restore();
    };

    const drawBistroCluster = (u: number, v: number, chairColors: string[]) => {
      const cx = toPxX(u);
      const cy = toPxY(v);
      const tr = 7;
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + 0.4;
        const px = cx + Math.cos(a) * 14;
        const py = cy + Math.sin(a) * 14;
        g.save();
        g.translate(px, py);
        g.rotate(a);
        g.fillStyle = chairColors[i % chairColors.length];
        g.fillRect(-4, -3.5, 8, 7);
        g.strokeStyle = '#222';
        g.lineWidth = 1;
        g.strokeRect(-4, -3.5, 8, 7);
        g.restore();
      }
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(cx, cy, tr, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#b0bec5';
      g.lineWidth = 1.5;
      g.stroke();
    };

    const drawSunbed = (u: number, v: number, ang: number, colA: string, colB: string) => {
      const cx = toPxX(u);
      const cy = toPxY(v);
      g.save();
      g.translate(cx, cy);
      g.rotate(ang);
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.fillRect(-10, -4, 22, 11);
      for (let i = 0; i < 5; i++) {
        g.fillStyle = i % 2 === 0 ? colA : colB;
        g.fillRect(-11 + i * 4.4, -5, 4.5, 10);
      }
      g.fillStyle = '#ffffff';
      g.fillRect(-11, -5, 4, 10);
      g.strokeStyle = '#333';
      g.lineWidth = 1;
      g.strokeRect(-11, -5, 22, 10);
      g.restore();
    };

    const drawPoolDeck = (
      p: typeof layout.pool,
      deckColor = '#e8dfc3'
    ) => {
      const cx = toPxX(p.u);
      const cy = toPxY(p.v);
      const pw = p.w * BW * ppm;
      const ph = p.h * BH * ppm;
      g.save();
      g.translate(cx, cy);
      g.rotate(p.ang);
      g.fillStyle = deckColor;
      if (p.shape === 'round' || p.shape === 'oval') {
        g.beginPath();
        g.ellipse(0, 0, pw * 0.68, ph * 0.68, 0, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.85)';
        g.lineWidth = 3;
        g.beginPath();
        g.ellipse(0, 0, pw * 0.54, ph * 0.54, 0, 0, Math.PI * 2);
        g.stroke();
      } else if (p.shape === 'kidney') {
        g.beginPath();
        g.ellipse(0, 0, pw * 0.74, ph * 0.68, 0, 0, Math.PI * 2);
        g.fill();
      } else {
        g.fillRect(-pw * 0.66, -ph * 0.64, pw * 1.32, ph * 1.28);
        g.strokeStyle = 'rgba(255,255,255,0.85)';
        g.lineWidth = 3;
        g.strokeRect(-pw * 0.53, -ph * 0.53, pw * 1.06, ph * 1.06);
      }
      g.restore();
    };

    const drawSign = (
      text: string,
      u: number,
      v: number,
      ang: number,
      bg: string,
      fg: string,
      border: string,
      oval = false
    ) => {
      const cx = toPxX(u);
      const cy = toPxY(v);
      g.save();
      g.translate(cx, cy);
      g.rotate(ang);
      if (oval) {
        g.fillStyle = bg;
        g.beginPath();
        g.ellipse(0, 0, 74, 24, 0, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = border;
        g.lineWidth = 3.2;
        g.stroke();
      } else {
        g.fillStyle = bg;
        g.fillRect(-82, -19, 164, 38);
        g.strokeStyle = border;
        g.lineWidth = 3.2;
        g.strokeRect(-82, -19, 164, 38);
      }
      g.fillStyle = fg;
      g.font = 'bold 22px Georgia, serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, 0, 1);
      g.restore();
    };

    // Hotel-specific thematic ground textures (matching the 1990s physical cardboard bases)
    switch (hid) {
      case 'fujiyama': {
        // Pinkish stone footpath along the 3 hex towers + Zen garden + circular flowerbed + koi pond
        g.strokeStyle = '#ebd7c4';
        g.lineWidth = 20;
        g.beginPath();
        [
          [0.664, 0.630],
          [0.696, 0.648],
          [0.722, 0.634],
          [0.754, 0.678],
          [0.782, 0.624],
          [0.804, 0.636],
          [0.836, 0.624],
        ].forEach(([u, v], i) => (i === 0 ? g.moveTo(toPxX(u), toPxY(v)) : g.lineTo(toPxX(u), toPxY(v))));
        g.stroke();

        // Zen gravel patio & stepping stones
        g.fillStyle = '#ddd3be';
        g.beginPath();
        g.ellipse(toPxX(0.754), toPxY(0.718), 38, 28, 0, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#c0b29b';
        g.lineWidth = 2;
        for (let r = 10; r <= 24; r += 7) {
          g.beginPath();
          g.ellipse(toPxX(0.754), toPxY(0.718), r * 1.3, r, 0, 0, Math.PI * 2);
          g.stroke();
        }
        g.fillStyle = '#2d8a3e';
        g.beginPath();
        g.arc(toPxX(0.754), toPxY(0.718), 11, 0, Math.PI * 2);
        g.fill();

        // Organic blue koi pond + red Japanese arch bridge
        g.fillStyle = '#2688c9';
        g.beginPath();
        g.ellipse(toPxX(0.798), toPxY(0.712), 40, 22, -0.25, 0, Math.PI * 2);
        g.fill();
        g.save();
        g.translate(toPxX(0.798), toPxY(0.712));
        g.rotate(-0.25);
        g.fillStyle = '#c62828';
        g.fillRect(-10, -24, 20, 48);
        g.strokeStyle = '#ffca28';
        g.lineWidth = 2;
        g.strokeRect(-10, -24, 20, 48);
        g.restore();

        drawPoolDeck(layout.pool, '#ebd7c4');
        drawTennis(layout.tennis.u, layout.tennis.v, layout.tennis.w, layout.tennis.h, layout.tennis.ang, true);
        drawSunbed(0.816, 0.654, 0.22, '#f57c00', '#ffeb3b');
        drawSunbed(0.812, 0.672, 0.22, '#f57c00', '#ffeb3b');
        drawBistroCluster(0.840, 0.606, ['#ffb300', '#d84315']);
        drawSign(layout.sign.text, layout.sign.u, layout.sign.v, layout.sign.ang, '#2d8a3e', '#d32f2f', '#ffffff');
        drawBush(0.730, 0.740, 15, ['#f48fb1', '#fff176']);
        drawBush(0.778, 0.740, 15, ['#f48fb1', '#ffffff']);
        drawBush(0.665, 0.654, 13, ['#f48fb1']);
        break;
      }

      case 'boomerang': {
        // Cream curved promenade wrapping along the inner V-hotel concavity
        g.fillStyle = '#ede0ba';
        g.beginPath();
        [
          [0.766, 0.858],
          [0.764, 0.948],
          [0.806, 0.950],
          [0.806, 0.908],
          [0.896, 0.896],
          [0.935, 0.838],
          [0.958, 0.786],
          [0.936, 0.742],
          [0.884, 0.812],
          [0.802, 0.856],
        ].forEach(([u, v], i) => (i === 0 ? g.moveTo(toPxX(u), toPxY(v)) : g.lineTo(toPxX(u), toPxY(v))));
        g.closePath();
        g.fill();

        // Orange sun + BOOMERANG logo
        g.fillStyle = '#e69d24';
        g.beginPath();
        g.arc(toPxX(layout.sign.u), toPxY(layout.sign.v), 25, 0, Math.PI * 2);
        g.fill();
        g.save();
        g.translate(toPxX(layout.sign.u), toPxY(layout.sign.v));
        g.rotate(layout.sign.ang);
        g.fillStyle = '#c63d1e';
        g.font = 'bold 21px Georgia, serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('BOOMERANG', 0, 1);
        g.restore();

        drawPoolDeck(layout.pool, '#ede0ba');
        drawTennis(layout.tennis.u, layout.tennis.v, layout.tennis.w, layout.tennis.h, layout.tennis.ang, false);
        if (layout.tennis2) {
          drawTennis(layout.tennis2.u, layout.tennis2.v, layout.tennis2.w, layout.tennis2.h, layout.tennis2.ang, false);
        }
        if (layout.parking) {
          drawParking(layout.parking.u, layout.parking.v, layout.parking.w, layout.parking.h, layout.parking.ang, layout.parking.color);
        }
        drawSunbed(0.764, 0.892, 0, '#d32f2f', '#ffffff');
        drawSunbed(0.764, 0.906, 0, '#d32f2f', '#ffffff');
        drawBistroCluster(0.804, 0.876, ['#fdd835', '#d32f2f']);
        drawBistroCluster(0.934, 0.774, ['#fdd835', '#d32f2f']);
        drawBush(0.822, 0.875, 14, ['#ff7043', '#ffeb3b']);
        drawBush(0.895, 0.825, 14, ['#ff7043', '#ffffff']);
        drawBush(0.798, 0.936, 13, ['#ffca28']);
        break;
      }

      case 'royal': {
        // Cream marble patio strip along the building fronts
        g.fillStyle = '#ede8d5';
        g.beginPath();
        [
          [0.114, 0.398],
          [0.170, 0.394],
          [0.174, 0.446],
          [0.236, 0.454],
          [0.242, 0.492],
          [0.304, 0.494],
          [0.340, 0.506],
          [0.380, 0.514],
          [0.380, 0.538],
          [0.112, 0.496],
        ].forEach(([u, v], i) => (i === 0 ? g.moveTo(toPxX(u), toPxY(v)) : g.lineTo(toPxX(u), toPxY(v))));
        g.closePath();
        g.fill();

        drawPoolDeck(layout.pool, '#ede8d5');
        drawTennis(layout.tennis.u, layout.tennis.v, layout.tennis.w, layout.tennis.h, layout.tennis.ang, false);
        if (layout.parking) {
          drawParking(layout.parking.u, layout.parking.v, layout.parking.w, layout.parking.h, layout.parking.ang, layout.parking.color);
        }
        drawSunbed(0.122, 0.464, 0.2, '#e53935', '#fff176');
        drawSunbed(0.124, 0.444, 0.2, '#1e88e5', '#ffffff');
        drawBistroCluster(0.178, 0.474, ['#1565c0', '#d32f2f', '#fdd835', '#ffffff']);
        drawBistroCluster(0.220, 0.484, ['#1565c0', '#d32f2f', '#fdd835', '#ffffff']);
        drawBistroCluster(0.346, 0.518, ['#1565c0', '#d32f2f', '#fdd835', '#ffffff']);
        drawSign(layout.sign.text, layout.sign.u, layout.sign.v, layout.sign.ang, '#1357a6', '#ffffff', '#e8c468');
        drawBush(0.242, 0.525, 16, ['#ffeb3b', '#e53935']);
        drawBush(0.312, 0.540, 16, ['#ffeb3b', '#e53935']);
        drawBush(0.158, 0.508, 13, ['#e53935', '#ffca28']);
        break;
      }

      case 'waikiki': {
        // Golden yellow beach corner at the bottom-right coastal curve
        g.fillStyle = '#e7c22c';
        g.beginPath();
        [
          [0.210, 0.244],
          [0.288, 0.266],
          [0.368, 0.294],
          [0.382, 0.268],
          [0.338, 0.232],
          [0.258, 0.224],
        ].forEach(([u, v], i) => (i === 0 ? g.moveTo(toPxX(u), toPxY(v)) : g.lineTo(toPxX(u), toPxY(v))));
        g.closePath();
        g.fill();

        drawPoolDeck(layout.pool, '#e8dfc3');
        drawTennis(layout.tennis.u, layout.tennis.v, layout.tennis.w, layout.tennis.h, layout.tennis.ang, true);
        if (layout.parking) {
          drawParking(layout.parking.u, layout.parking.v, layout.parking.w, layout.parking.h, layout.parking.ang, layout.parking.color);
        }
        drawSunbed(0.246, 0.244, 0.25, '#e53935', '#ffffff');
        drawSunbed(0.262, 0.252, 0.25, '#00acc1', '#ffffff');
        drawBistroCluster(0.162, 0.182, ['#6d4c2f', '#ffca28']);
        drawBistroCluster(0.234, 0.180, ['#6d4c2f', '#ffca28']);
        drawSign(layout.sign.text, layout.sign.u, layout.sign.v, layout.sign.ang, '#2d8a3e', '#d32f2f', '#ffca28');
        drawBush(0.358, 0.248, 14, ['#ff4081', '#ffeb3b']);
        drawBush(0.145, 0.232, 14, ['#ff4081', '#ffffff']);
        drawBush(0.254, 0.168, 13, ['#ffca28']);
        break;
      }

      case 'president': {
        // 1) Left manicured golf putting greens & golden sand bunkers (matching president-base_204062f8.jpg!)
        const drawPuttingGreen = (u: number, v: number, rx: number, ry: number, ang: number) => {
          const px = toPxX(u);
          const py = toPxY(v);
          g.save();
          g.translate(px, py);
          g.rotate(ang);
          g.fillStyle = '#43b251';
          g.beginPath();
          g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
          g.fill();
          g.strokeStyle = 'rgba(255,255,255,0.22)';
          g.lineWidth = 1.5;
          g.stroke();
          g.fillStyle = '#ffffff';
          g.beginPath();
          g.arc(rx * 0.35, 0, 2.5, 0, Math.PI * 2);
          g.fill();
          g.restore();
        };
        drawPuttingGreen(0.068, 0.672, 22, 14, -0.35);
        drawPuttingGreen(0.088, 0.752, 24, 15, 0.2);

        // Golden curved sand bunkers on golf course
        g.fillStyle = '#ecc048';
        g.beginPath();
        g.ellipse(toPxX(0.056), toPxY(0.718), 16, 7, 1.1, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.ellipse(toPxX(0.118), toPxY(0.768), 15, 6, 0.6, 0, Math.PI * 2);
        g.fill();

        // 2) Warm travertine pool patio & secondary right resort terrace with delicate luxury paver grid
        const fillLuxuryPatio = (pts: [number, number][]) => {
          g.save();
          g.beginPath();
          pts.forEach(([u, v], i) => (i === 0 ? g.moveTo(toPxX(u), toPxY(v)) : g.lineTo(toPxX(u), toPxY(v))));
          g.closePath();
          g.fillStyle = '#ebd99d';
          g.fill();
          g.clip();
          g.strokeStyle = 'rgba(145, 118, 66, 0.17)';
          g.lineWidth = 1.2;
          for (let x = 0; x < W; x += 22) {
            g.beginPath();
            g.moveTo(x, 0);
            g.lineTo(x, Hh);
            g.stroke();
          }
          for (let y = 0; y < Hh; y += 22) {
            g.beginPath();
            g.moveTo(0, y);
            g.lineTo(W, y);
            g.stroke();
          }
          g.restore();
        };

        fillLuxuryPatio([
          [0.142, 0.720],
          [0.246, 0.684],
          [0.326, 0.752],
          [0.236, 0.852],
          [0.120, 0.848],
        ]);
        fillLuxuryPatio([
          [0.290, 0.822],
          [0.376, 0.812],
          [0.354, 0.892],
          [0.278, 0.875],
        ]);

        // 3) Diagonal blue-grey marble avenue leading straight to the inner stepped courtyard fountain!
        g.strokeStyle = '#9aa8b8';
        g.lineWidth = 30;
        g.beginPath();
        g.moveTo(toPxX(0.242), toPxY(0.848));
        g.lineTo(toPxX(0.328), toPxY(0.735));
        g.stroke();
        g.strokeStyle = 'rgba(255,255,255,0.28)';
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(toPxX(0.242), toPxY(0.848));
        g.lineTo(toPxX(0.328), toPxY(0.735));
        g.stroke();

        // Circular stone courtyard plaza under the 3D stepped marble fountain
        const fpx = toPxX(0.272);
        const fpy = toPxY(0.808);
        g.fillStyle = '#aeb9c7';
        g.beginPath();
        g.arc(fpx, fpy, 26, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = '#dce3ea';
        g.lineWidth = 2.5;
        g.stroke();

        drawPoolDeck(layout.pool, '#ebd99d');
        drawTennis(layout.tennis.u, layout.tennis.v, layout.tennis.w, layout.tennis.h, layout.tennis.ang, false);
        if (layout.parking) {
          drawParking(layout.parking.u, layout.parking.v, layout.parking.w, layout.parking.h, layout.parking.ang, layout.parking.color);
        }

        // 4) Red/white/blue striped sun-awning STRICTLY beside the pool to shade sunbathers (no road/parking cabanas!)
        const rwb = ['#d32f2f', '#ffffff', '#1565c0'];
        drawCabana(0.172, 0.742, 0.048, 0.015, layout.pool.ang, rwb);

        // 5) Crisp round bistro tables + 4 chairs & striped sun-beds around pool umbrellas & resort terrace
        drawBistroCluster(0.180, 0.768, ['#d32f2f', '#ffffff', '#1565c0', '#fdd835']);
        drawBistroCluster(0.228, 0.712, ['#1565c0', '#ffffff', '#d32f2f', '#43a047']);
        drawBistroCluster(0.268, 0.802, ['#d32f2f', '#1565c0', '#ffffff', '#fdd835']);
        drawBistroCluster(0.296, 0.766, ['#1565c0', '#ffffff', '#d32f2f', '#43a047']);
        drawSunbed(0.175, 0.794, layout.pool.ang, '#d32f2f', '#ffffff');
        drawSunbed(0.192, 0.812, layout.pool.ang, '#1565c0', '#ffffff');
        drawSunbed(0.244, 0.735, layout.pool.ang, '#d32f2f', '#ffffff');

        // Silver-framed PRESIDENT plaque
        drawSign(layout.sign.text, layout.sign.u, layout.sign.v, layout.sign.ang, '#dfe6ec', '#1d262b', '#8d9ba6');

        // Lush bushes lining golf perimeter, avenue, and parking border
        drawBush(0.056, 0.618, 16);
        drawBush(0.088, 0.642, 14);
        drawBush(0.126, 0.660, 15);
        drawBush(0.048, 0.706, 14);
        drawBush(0.252, 0.832, 12);
        drawBush(0.285, 0.842, 13);
        drawBush(0.312, 0.805, 13);
        drawBush(0.366, 0.878, 14);
        drawBush(0.368, 0.924, 14);
        break;
      }

      case 'etoile': {
        // Warm Parisian stone across the central courtyard & pool terrace (bottom/left half),
        // meeting the green "haricot" (bean) lawn below Mairie!
        g.fillStyle = '#dbd6c6';
        g.fillRect(0, 0, W, Hh);

        // Rounded green bean ("haricot") lawn on the Mairie side (u >= 0.580, v <= 0.454)
        g.save();
        g.beginPath();
        [
          [0.576, 0.378],
          [0.598, 0.332],
          [0.614, 0.290],
          [0.646, 0.282],
          [0.684, 0.284],
          [0.716, 0.296],
          [0.724, 0.340],
          [0.722, 0.388],
          [0.708, 0.422],
          [0.682, 0.444],
          [0.644, 0.454],
          [0.612, 0.454],
          [0.598, 0.432],
          [0.582, 0.404],
        ].forEach(([u, v], i) => (i === 0 ? g.moveTo(toPxX(u), toPxY(v)) : g.lineTo(toPxX(u), toPxY(v))));
        g.closePath();
        g.fillStyle = '#2d8a3e';
        g.fill();
        g.clip();
        g.fillStyle = 'rgba(255,255,255,0.06)';
        for (let x = 0; x < W; x += 24) g.fillRect(x, 0, 12, Hh);
        g.restore();

        // Central circular mosaic fountain in the courtyard inside the 5 Étoile buildings
        const fx = toPxX(0.506);
        const fy = toPxY(0.564);
        const fr = 0.030 * BW * ppm;
        g.fillStyle = '#ede8d8';
        g.beginPath();
        g.arc(fx, fy, fr * 1.15, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#2688c9';
        g.beginPath();
        g.arc(fx, fy, fr, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.7)';
        g.lineWidth = 2.5;
        g.beginPath();
        g.arc(fx, fy, fr * 0.62, 0, Math.PI * 2);
        g.stroke();

        // Grey stone terrace strip next to tennis court inside the green bean (matches photo!)
        if (layout.parking) {
          drawParking(
            layout.parking.u,
            layout.parking.v,
            layout.parking.w,
            layout.parking.h,
            layout.parking.ang,
            layout.parking.color
          );
        }

        drawPoolDeck(layout.pool, '#dbd6c6');
        drawTennis(layout.tennis.u, layout.tennis.v, layout.tennis.w, layout.tennis.h, layout.tennis.ang, true);
        drawSunbed(0.534, 0.428, 0.85, '#d32f2f', '#ffffff');
        drawSunbed(0.570, 0.466, 0.85, '#d32f2f', '#ffffff');
        drawBistroCluster(0.478, 0.532, ['#2e7d32', '#ffffff', '#fdd835']);
        drawBistroCluster(0.536, 0.592, ['#c62828', '#ffffff', '#fdd835']);
        drawSign(layout.sign.text, layout.sign.u, layout.sign.v, layout.sign.ang, '#1565c0', '#ffffff', '#ffd54f', true);
        drawBush(0.692, 0.314, 15, ['#e53935', '#ffeb3b']);
        drawBush(0.706, 0.362, 14, ['#ff80ab', '#ffffff']);
        drawBush(0.696, 0.408, 15, ['#e53935', '#ffeb3b']);
        drawBush(0.470, 0.540, 12);
        drawBush(0.542, 0.548, 12);
        break;
      }

      case 'tajmahal': {
        // Mughal symmetrical stone walkway + reflecting channels leading to the oval pool
        g.fillStyle = '#e7d5ad';
        g.fillRect(toPxX(0.426), toPxY(0.145), 62, 140);
        g.fillStyle = '#3ea2df';
        g.fillRect(toPxX(0.453), toPxY(0.152), 14, 80);

        drawPoolDeck(layout.pool, '#f0e2c2');
        drawTennis(layout.tennis.u, layout.tennis.v, layout.tennis.w, layout.tennis.h, layout.tennis.ang, true);
        drawBistroCluster(0.418, 0.256, ['#e65100', '#ffffff', '#ffca28']);
        drawBistroCluster(0.498, 0.238, ['#e65100', '#ffffff', '#ffca28']);
        drawSign(layout.sign.text, layout.sign.u, layout.sign.v, layout.sign.ang, '#f5d76e', '#7b3818', '#ffffff');
        drawBush(0.398, 0.288, 15, ['#ff7043', '#ffeb3b']);
        drawBush(0.525, 0.258, 15, ['#ff7043', '#ffffff']);
        drawBush(0.410, 0.184, 13, ['#ffca28']);
        drawBush(0.512, 0.195, 13, ['#ffca28']);
        break;
      }

      case 'safari': {
        // Warm sandy safari courtyard path under round pool + stone firepit circle
        g.fillStyle = '#d7b878';
        g.beginPath();
        g.ellipse(toPxX(0.874), toPxY(0.240), 62, 78, 0.1, 0, Math.PI * 2);
        g.fill();

        drawPoolDeck(layout.pool, '#d7b878');
        drawTennis(layout.tennis.u, layout.tennis.v, layout.tennis.w, layout.tennis.h, layout.tennis.ang, true);
        drawSunbed(0.844, 0.258, 0, '#8d5b3c', '#ffca28');
        drawBistroCluster(0.864, 0.180, ['#6d4c2f', '#c59a53']);
        drawBistroCluster(0.894, 0.192, ['#6d4c2f', '#c59a53']);
        drawSign(layout.sign.text, layout.sign.u, layout.sign.v, layout.sign.ang, '#ffd54f', '#1c1e22', '#1c1e22');
        drawBush(0.816, 0.312, 15, ['#ff8f00']);
        drawBush(0.898, 0.140, 15, ['#ff8f00']);
        drawBush(0.766, 0.088, 13);
        break;
      }
    }

    g.restore(); // remove polygon clip

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this.texCache.set(key, tex);
    return tex;
  }

  public dispose(): void {
    this.gradient3.dispose();
    this.gradient4.dispose();
    this.outlineMat.dispose();
    this.edgeMat.dispose();
    this.matCache.forEach((m) => m.dispose());
    this.texCache.forEach((t) => t.dispose());
    this.matCache.clear();
    this.texCache.clear();
  }
}
