import * as THREE from 'three';
import {
  BH,
  BOOMERANG_SPINE_UV,
  BW,
  HotelId,
  LEISURE_LAYOUT_UV,
  LEISURE_POLYS_UV,
  NW,
} from './constants';
import { FacadeStyle, ToonLibrary } from './toonMaterials';

export interface AnimatedFlag {
  mesh: THREE.Mesh;
  geometry: THREE.PlaneGeometry;
  basePositions: Float32Array;
  phase: number;
}

export interface AnimatedBird {
  root: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  center: THREE.Vector3;
  radius: number;
  speed: number;
  phase: number;
  baseY: number;
}

export interface ConstructionFx {
  targetGroup: THREE.Group;
  scaffolding: THREE.Group;
  craneArm?: THREE.Object3D;
  puffs: { mesh: THREE.Mesh; dir: THREE.Vector3 }[];
  staggerProps?: { obj: THREE.Object3D; delay: number }[];
  isLeisure?: boolean;
  elapsed: number;
  duration: number;
}

export interface AnimatedFountain {
  jet: THREE.Mesh;
  ring: THREE.Mesh;
  droplets: { mesh: THREE.Mesh; angle: number; phase: number }[];
  baseJetY: number;
  baseRadius: number;
  sprayHeight: number;
  sprayRadius: number;
  phase: number;
}

export interface AnimatedSnowCap {
  mesh: THREE.Object3D;
  mode: 'scaleY' | 'scaleAll' | 'fade';
  mat?: THREE.MeshToonMaterial;
  maxOpacity?: number;
}

export interface FrozenPoolEntry {
  iceMesh: THREE.Mesh;
  iceMat: THREE.MeshToonMaterial;
  waterMesh: THREE.Mesh;
}

export interface AnimatedPropsRegistry {
  flags: AnimatedFlag[];
  birds: AnimatedBird[];
  poolTex: THREE.CanvasTexture | null;
  trees: { crown: THREE.Object3D; phase: number }[];
  constructions: ConstructionFx[];
  fountains: AnimatedFountain[];
  snowCaps: AnimatedSnowCap[];
  iceRinks: FrozenPoolEntry[];
}

export class HotelModelBuilder {
  private lib: ToonLibrary;

  constructor(lib: ToonLibrary) {
    this.lib = lib;
  }

  private box(
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material | THREE.Material[],
    x: number,
    y: number,
    z: number,
    edges = true
  ): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    if (edges) this.lib.addEdges(m, 24);
    parent.add(m);
    return m;
  }

  private currentWindowIntensity(): number {
    return 0.04 + Math.pow(this.lib.nightBlend, 1.35) * 1.18;
  }

  private facadeMats(style: FacadeStyle, topColor: number): THREE.Material[] {
    const { map, emissiveMap } = this.lib.facade(style);
    const sideMat = this.lib.toon(0xffffff, {
      map,
      emissive: 0xffd27d,
      emissiveIntensity: this.currentWindowIntensity(),
      emissiveMap,
      isWindowLit: true,
    });
    const capMat = this.lib.toon(topColor);
    return [sideMat, sideMat, capMat, capMat, sideMat, sideMat];
  }

  private registerSnowCap(
    mesh: THREE.Object3D,
    registry: AnimatedPropsRegistry,
    mode: 'scaleY' | 'scaleAll' | 'fade' = 'scaleY',
    mat?: THREE.MeshToonMaterial,
    maxOpacity = 0.78
  ): void {
    if (mode === 'scaleY') {
      mesh.scale.y = 0.001;
    } else if (mode === 'scaleAll') {
      mesh.scale.setScalar(0.001);
    } else if (mat) {
      mat.opacity = 0;
    }
    mesh.visible = false;
    registry.snowCaps.push({ mesh, mode, mat, maxOpacity });
  }

  private createHippedRoof(
    w: number,
    h: number,
    d: number,
    color: number,
    rounded = false,
    registry?: AnimatedPropsRegistry
  ): THREE.Group {
    const g = new THREE.Group();
    const mat = this.lib.toon(color);
    // Construct true hipped frustum (4-sided chamfered rectangular pyramid, NEVER skewed cone)
    const hw = w / 2;
    const hd = d / 2;
    const rw = Math.max(0.18, hw - hd * 0.65);
    const rd = 0.08;

    const makePrism = (padW: number, padH: number, ridgeYPad = 0) => {
      const bHw = hw + padW;
      const bHd = hd + padW;
      const tRw = rw + padW * 0.5;
      const tRd = rd + padW * 0.4;
      const topY = h + padH;
      const vertices = new Float32Array([
        // Front face
        -bHw, ridgeYPad, bHd,   bHw, ridgeYPad, bHd,   tRw, topY, tRd,
        -bHw, ridgeYPad, bHd,   tRw, topY, tRd,  -tRw, topY, tRd,
        // Back face
         bHw, ridgeYPad,-bHd,  -bHw, ridgeYPad,-bHd,  -tRw, topY,-tRd,
         bHw, ridgeYPad,-bHd,  -tRw, topY,-tRd,   tRw, topY,-tRd,
        // Left hip
        -bHw, ridgeYPad,-bHd,  -bHw, ridgeYPad, bHd,  -tRw, topY, tRd,
        -bHw, ridgeYPad,-bHd,  -tRw, topY, tRd,  -tRw, topY,-tRd,
        // Right hip
         bHw, ridgeYPad, bHd,   bHw, ridgeYPad,-bHd,   tRw, topY,-tRd,
         bHw, ridgeYPad, bHd,   tRw, topY,-tRd,   tRw, topY, tRd,
        // Top ridge cap
        -tRw, topY, tRd,   tRw, topY, tRd,   tRw, topY,-tRd,
        -tRw, topY, tRd,   tRw, topY,-tRd,  -tRw, topY,-tRd,
      ]);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
      geo.computeVertexNormals();
      return geo;
    };

    const mesh = new THREE.Mesh(makePrism(0, 0), mat);
    mesh.castShadow = true;
    this.lib.addEdges(mesh, 22);
    g.add(mesh);

    if (rounded) {
      // Soft Polynesian curved eaves overhang rim
      const rim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.1, d + 0.14), mat);
      rim.position.y = 0.03;
      rim.castShadow = true;
      this.lib.addEdges(rim, 26);
      g.add(rim);
    }

    if (registry) {
      const snowMat = this.lib.toon(0xf5faff);
      const snowRoof = new THREE.Mesh(makePrism(0.03, 0.045, 0.04), snowMat);
      g.add(snowRoof);
      this.registerSnowCap(snowRoof, registry, 'scaleY');
    }
    return g;
  }

  /**
   * Builds a curved annular-wedge building block (for L'Étoile Parisian chateau wings)
   * with proper wrap-around UVs so windows never stretch!
   * Local +Z faces INWARD toward the central fountain plaza.
   */
  private createCurvedWingGeo(
    innerR: number,
    outerR: number,
    arcSpan: number,
    height: number,
    segs = 14
  ): THREE.BufferGeometry {
    const midR = (innerR + outerR) / 2;
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];

    // Helper: arc centered at (0, 0, +midR) in local space (toward plaza +Z) so concave innerR sits at +Z!
    const pt = (r: number, a: number) => [Math.sin(a) * r, midR - Math.cos(a) * r];

    let vCursor = 0;
    const addQuad = (
      x0: number, y0: number, z0: number, u0: number, v0: number,
      x1: number, y1: number, z1: number, u1: number, v1: number,
      x2: number, y2: number, z2: number, u2: number, v2: number,
      x3: number, y3: number, z3: number, u3: number, v3: number
    ) => {
      pos.push(x0, y0, z0, x1, y1, z1, x2, y2, z2, x3, y3, z3);
      uv.push(u0, v0, u1, v1, u2, v2, u3, v3);
      idx.push(vCursor, vCursor + 1, vCursor + 2, vCursor, vCursor + 2, vCursor + 3);
      vCursor += 4;
    };

    for (let i = 0; i < segs; i++) {
      const t0 = i / segs;
      const t1 = (i + 1) / segs;
      const a0 = -arcSpan / 2 + t0 * arcSpan;
      const a1 = -arcSpan / 2 + t1 * arcSpan;

      const [ix0, iz0] = pt(innerR, a0);
      const [ix1, iz1] = pt(innerR, a1);
      const [ox0, oz0] = pt(outerR, a0);
      const [ox1, oz1] = pt(outerR, a1);

      // Inner concave plaza-facing wall (outward normal points +Z toward central fountain)
      addQuad(
        ix0, 0, iz0, t0, 0,
        ix1, 0, iz1, t1, 0,
        ix1, height, iz1, t1, 1,
        ix0, height, iz0, t0, 1
      );
      // Outer convex street-facing wall (outward normal points -Z away from fountain)
      addQuad(
        ox1, 0, oz1, 1 - t1, 0,
        ox0, 0, oz0, 1 - t0, 0,
        ox0, height, oz0, 1 - t0, 1,
        ox1, height, oz1, 1 - t1, 1
      );
      // Top cap (outward normal +Y)
      addQuad(
        ix0, height, iz0, t0, 0,
        ix1, height, iz1, t1, 0,
        ox1, height, oz1, t1, 1,
        ox0, height, oz0, t0, 1
      );
      // Bottom cap (outward normal -Y)
      addQuad(
        ox0, 0, oz0, t0, 1,
        ox1, 0, oz1, t1, 1,
        ix1, 0, iz1, t1, 0,
        ix0, 0, iz0, t0, 0
      );
    }

    // Two gable end walls with outward normals (-X at start, +X at end)
    const [ixS, izS] = pt(innerR, -arcSpan / 2);
    const [oxS, ozS] = pt(outerR, -arcSpan / 2);
    addQuad(
      oxS, 0, ozS, 0, 0,
      ixS, 0, izS, 0.35, 0,
      ixS, height, izS, 0.35, 1,
      oxS, height, ozS, 0, 1
    );

    const [ixE, izE] = pt(innerR, arcSpan / 2);
    const [oxE, ozE] = pt(outerR, arcSpan / 2);
    addQuad(
      ixE, 0, izE, 0.65, 0,
      oxE, 0, ozE, 1, 0,
      oxE, height, ozE, 1, 1,
      ixE, height, izE, 0.65, 1
    );

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  public createFlag(
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    color: number,
    registry: AnimatedPropsRegistry,
    height = 1.05
  ): void {
    const poleMat = this.lib.toon(0xdfe6e9);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, height, 6), poleMat);
    pole.position.set(x, y + height / 2, z);
    pole.castShadow = true;
    parent.add(pole);

    const finial = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 8, 8),
      this.lib.toon(0xffd54f)
    );
    finial.position.set(x, y + height + 0.03, z);
    parent.add(finial);

    const geo = new THREE.PlaneGeometry(0.58, 0.3, 8, 2);
    geo.translate(0.29, 0, 0);
    const basePositions = new Float32Array(geo.attributes.position.array);
    const flagMat = this.lib.toon(color, { side: THREE.DoubleSide });
    const flag = new THREE.Mesh(geo, flagMat);
    flag.position.set(x, y + height - 0.16, z);
    flag.castShadow = true;
    parent.add(flag);

    registry.flags.push({
      mesh: flag,
      geometry: geo,
      basePositions,
      phase: Math.random() * Math.PI * 2,
    });
  }

  public createPalmTree(
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    scale = 1,
    registry?: AnimatedPropsRegistry
  ): void {
    const g = new THREE.Group();
    const trunkMat = this.lib.toon(0x8d5b3c);
    for (let i = 0; i < 4; i++) {
      const t = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055 * (1 - i * 0.12), 0.075 * (1 - i * 0.12), 0.34, 6),
        trunkMat
      );
      t.position.set(i * 0.05, 0.17 + i * 0.3, 0);
      t.rotation.z = -0.14;
      t.castShadow = true;
      g.add(t);
    }

    const crown = new THREE.Group();
    crown.position.set(0.18, 1.25, 0);
    const leafMat = this.lib.toon(0x43a047, { side: THREE.DoubleSide });
    for (let k = 0; k < 6; k++) {
      const ang = (k / 6) * Math.PI * 2;
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.68, 4), leafMat);
      frond.rotation.z = Math.PI * 0.62;
      frond.rotation.y = ang;
      frond.position.set(Math.cos(ang) * 0.26, -0.05, Math.sin(ang) * 0.26);
      this.lib.addEdges(frond, 28);
      crown.add(frond);
    }
    g.add(crown);
    g.position.set(x, y, z);
    g.scale.setScalar(scale);
    parent.add(g);

    if (registry) {
      registry.trees.push({ crown, phase: Math.random() * Math.PI * 2 });
    }
  }

  public buildHotelUnit(
    hid: HotelId,
    plotIndex: number,
    isMain: boolean,
    ownerColor: number | null,
    registry: AnimatedPropsRegistry
  ): THREE.Group {
    const root = new THREE.Group();
    const flagCol = ownerColor ?? 0xffd54f;

    switch (hid) {
      case 'fujiyama': {
        // 3 hexagonal reflective gold-bronze mirror skyscrapers with dark charcoal fluted crowns!
        const heights = [3.15, 4.7, 3.85]; // [0]=left, [1]=main center, [2]=right
        const bodyH = heights[plotIndex] ?? 3.6;
        const r = 1.4;

        const darkCharcoal = this.lib.toon(0x21242b);
        const plinth = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.12, r + 0.16, 0.22, 6), darkCharcoal);
        plinth.position.y = 0.11;
        plinth.receiveShadow = true;
        this.lib.addEdges(plinth, 20);
        root.add(plinth);

        const { map, emissiveMap } = this.lib.facade('fuji');
        const wallMat = this.lib.toon(0xffffff, {
          map,
          emissive: 0xffcf70,
          emissiveIntensity: this.currentWindowIntensity(),
          emissiveMap,
          isWindowLit: true,
        });

        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r, r, bodyH, 6), wallMat);
        shaft.position.y = 0.22 + bodyH / 2;
        shaft.castShadow = true;
        this.lib.addEdges(shaft, 20);
        root.add(shaft);

        // Chunky fluted dark charcoal Art-Deco crown collar
        const crownY = 0.22 + bodyH;
        const collar = new THREE.Mesh(
          new THREE.CylinderGeometry(r + 0.16, r + 0.16, 0.72, 6),
          darkCharcoal
        );
        collar.position.y = crownY + 0.36;
        collar.castShadow = true;
        this.lib.addEdges(collar, 20);
        root.add(collar);

        // Vertical fluted ribs on all 6 faces of the collar
        const faceDist = (r + 0.16) * Math.cos(Math.PI / 6);
        for (let f = 0; f < 6; f++) {
          const ang = (f * Math.PI) / 3 + Math.PI / 6;
          for (let k = -2; k <= 2; k++) {
            const rib = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.64, 0.08), darkCharcoal);
            const off = k * 0.28;
            rib.position.set(
              Math.sin(ang) * (faceDist + 0.03) + Math.cos(ang) * off,
              crownY + 0.36,
              Math.cos(ang) * (faceDist + 0.03) - Math.sin(ang) * off
            );
            rib.rotation.y = ang;
            root.add(rib);
          }
        }

        // Small black penthouse mechanical block on top
        this.box(root, 0.56, 0.22, 0.34, darkCharcoal, 0, crownY + 0.83, -0.45);

        // Winter snow slab across hexagonal Fujiyama roof & penthouse
        const fSnowMat = this.lib.toon(0xf5faff);
        const fRoofSnow = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.13, r + 0.13, 0.055, 6), fSnowMat);
        fRoofSnow.position.y = crownY + 0.745;
        root.add(fRoofSnow);
        this.registerSnowCap(fRoofSnow, registry, 'scaleY');
        const fPentSnow = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.05, 0.32), fSnowMat);
        fPentSnow.position.set(0, crownY + 0.96, -0.45);
        root.add(fPentSnow);
        this.registerSnowCap(fPentSnow, registry, 'scaleY');

        if (isMain) {
          // Engraved circular Helipad "H" on top of Main tower
          const heli = new THREE.Mesh(
            new THREE.CircleGeometry(0.86, 24),
            this.lib.toon(0xffffff, { map: this.lib.helipadTex() })
          );
          heli.rotation.x = -Math.PI / 2;
          heli.position.set(0, crownY + 0.778, 0.15);
          root.add(heli);

          // Recessed entrance + red FUJIYAMA sign at bottom front
          this.box(root, 0.82, 0.28, 0.22, darkCharcoal, 0, 0.16, faceDist - 0.05);
          const signMat = this.lib.toon(0xc62828);
          this.box(root, 0.88, 0.16, 0.1, signMat, 0, 0.42, faceDist + 0.02);

          this.createFlag(root, -0.58, crownY + 0.72, -0.55, flagCol, registry, 0.95);
        }
        break;
      }

      case 'royal': {
        const cream = this.lib.toon(0xf2e1b8);
        const sky = this.lib.toon(0x29b6f6);

        const addCreamFlutedCrown = (w: number, d: number, yBase: number, hasBlock = true) => {
          this.box(root, w + 0.16, 0.54, d + 0.16, cream, 0, yBase + 0.27, 0);
          // Front & back vertical plastic ribs
          const countX = Math.max(5, Math.round(w / 0.24));
          for (let i = 0; i < countX; i++) {
            const rx = -w / 2 + (i + 0.5) * (w / countX);
            this.box(root, 0.09, 0.5, 0.08, cream, rx, yBase + 0.27, d / 2 + 0.1, false);
            this.box(root, 0.09, 0.5, 0.08, cream, rx, yBase + 0.27, -d / 2 - 0.1, false);
          }
          const countZ = Math.max(4, Math.round(d / 0.24));
          for (let i = 0; i < countZ; i++) {
            const rz = -d / 2 + (i + 0.5) * (d / countZ);
            this.box(root, 0.08, 0.5, 0.09, cream, -w / 2 - 0.1, yBase + 0.27, rz, false);
            this.box(root, 0.08, 0.5, 0.09, cream, w / 2 + 0.1, yBase + 0.27, rz, false);
          }
          if (hasBlock) {
            this.box(root, 0.65, 0.22, 0.42, cream, 0, yBase + 0.65, 0);
          }
        };

        if (plotIndex === 2) {
          // Royal-annexe3_e24c5582.jpg: Low cream-trimmed front entrance/lobby pavilion!
          const w = 2.75;
          const d = 1.4;
          // Stepped cream patio apron with miniature bollard posts
          this.box(root, w + 0.25, 0.18, 2.25, cream, 0, 0.09, 0.18);
          for (let i = -3; i <= 3; i++) {
            const b = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.2, 6), cream);
            b.position.set(i * 0.42, 0.24, 1.18);
            root.add(b);
          }

          // Lobby glass body set slightly back
          this.box(root, w - 0.2, 1.22, d, this.facadeMats('royalLobby', 0xf2e1b8), 0, 0.79, -0.2);

          // Semicircular domed cream porch canopy on columns
          const canopy = new THREE.Mesh(
            new THREE.SphereGeometry(0.32, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
            cream
          );
          canopy.position.set(0, 0.76, 0.64);
          this.lib.addEdges(canopy, 28);
          root.add(canopy);
          [-0.22, 0, 0.22].forEach((cx, idx) => {
            const col = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.62, 6), cream);
            col.position.set(cx, 0.48, idx === 1 ? 0.86 : 0.72);
            root.add(col);
          });

          // Cream ribbed crown on top
          const cw = w - 0.12;
          const cd = d + 0.12;
          this.box(root, cw, 0.5, cd, cream, 0, 1.65, -0.2);
          for (let i = -4; i <= 4; i++) {
            this.box(root, 0.09, 0.46, 0.08, cream, i * 0.28, 1.65, -0.2 + cd / 2 + 0.03, false);
          }
          this.box(root, 0.56, 0.2, 0.36, cream, 0, 2.0, -0.2);

          // Snow caps on Royal lobby crown, penthouse & canopy dome
          const rSnow = this.lib.toon(0xf5faff);
          const lSnow = new THREE.Mesh(new THREE.BoxGeometry(cw - 0.04, 0.065, cd - 0.04), rSnow);
          lSnow.position.set(0, 1.93, -0.2);
          const lpSnow = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.055, 0.34), rSnow);
          lpSnow.position.set(0, 2.13, -0.2);
          const domeSnow = new THREE.Mesh(
            new THREE.SphereGeometry(0.326, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.43),
            rSnow
          );
          domeSnow.position.set(0, 0.785, 0.64);
          root.add(lSnow, lpSnow, domeSnow);
          this.registerSnowCap(lSnow, registry, 'scaleY');
          this.registerSnowCap(lpSnow, registry, 'scaleY');
          this.registerSnowCap(domeSnow, registry, 'scaleAll');
        } else {
          // 3 Tall sky-blue mirrored glass skyscrapers ([1] main center, [0] left, [3] right)
          const w = isMain ? 2.8 : 3.05;
          const d = isMain ? 2.15 : 1.58;
          const h = isMain ? 4.45 : 3.7;
          this.box(root, w + 0.2, 0.16, d + 0.2, cream, 0, 0.08, 0);
          this.box(
            root,
            w,
            h,
            d,
            this.facadeMats(isMain ? 'royalMain' : 'royalTower', 0xf2e1b8),
            0,
            0.16 + h / 2,
            0
          );
          addCreamFlutedCrown(w, d, 0.16 + h, true);
          const rSnow = this.lib.toon(0xf5faff);
          const tSnow = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, 0.075, d + 0.12), rSnow);
          tSnow.position.set(0, 0.16 + h + 0.57, 0);
          const pSnow = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.06, 0.40), rSnow);
          pSnow.position.set(0, 0.16 + h + (isMain ? 0.82 : 0.78), 0);
          root.add(tSnow, pSnow);
          this.registerSnowCap(tSnow, registry, 'scaleY');
          this.registerSnowCap(pSnow, registry, 'scaleY');
          if (isMain) {
            // Subtle sky-blue penthouse marker + waving owner flag
            this.box(root, 0.68, 0.06, 0.44, sky, 0, 0.16 + h + 0.77, 0, false);
            this.createFlag(root, 0.85, 0.16 + h + 0.54, 0.6, flagCol, registry, 1.05);
          }
        }
        break;
      }

      case 'president': {
        // 4 Diamond-section silver & blue glass skyscrapers with steeply slanted dark charcoal sawtooth roofs!
        const heights = [5.1, 4.4, 5.95, 3.6]; // [2] corner is tallest!
        const h = heights[plotIndex] ?? 4.5;
        const size = 2.18;
        const dark = this.lib.toon(0x1f2329);

        const plainTex = this.lib.facade(isMain ? 'presidentMain' : 'president');
        const frontTex = this.lib.facade(isMain ? 'presidentMainFront' : 'presidentFront');
        const plainMat = this.lib.toon(0xffffff, {
          map: plainTex.map,
          emissive: 0xffd27d,
          emissiveIntensity: this.currentWindowIntensity(),
          emissiveMap: plainTex.emissiveMap,
          isWindowLit: true,
        });
        const frontMat = this.lib.toon(0xffffff, {
          map: frontTex.map,
          emissive: 0xffd27d,
          emissiveIntensity: this.currentWindowIntensity(),
          emissiveMap: frontTex.emissiveMap,
          isWindowLit: true,
        });
        // Local -Z (index 5) faces the board/President grounds after rotation.y = -0.78
        const presMats = [plainMat, plainMat, dark, dark, plainMat, frontMat];

        this.box(root, size + 0.16, 0.16, size + 0.16, dark, 0, 0.08, 0);
        this.box(root, size, h, size, presMats, 0, 0.16 + h / 2, 0);

        // True sloped sawtooth-ribbed roof prism (NO deformed cone!)
        const half = size / 2 + 0.06;
        const lowH = 0.22;
        const highH = 1.25;
        const shape = new THREE.Shape();
        shape.moveTo(-half, 0);
        shape.lineTo(half, 0);
        shape.lineTo(half, highH);
        shape.lineTo(-half, lowH);
        shape.closePath();

        const roofGeo = new THREE.ExtrudeGeometry(shape, {
          depth: half * 2,
          bevelEnabled: false,
        });
        roofGeo.translate(0, 0, -half);
        const roof = new THREE.Mesh(roofGeo, dark);
        roof.position.y = 0.16 + h;
        roof.castShadow = true;
        this.lib.addEdges(roof, 20);
        root.add(roof);

        // Sawtooth vertical ribs along the slanted top & upper collar
        const slopeAng = Math.atan2(highH - lowH, half * 2);
        const slopeLen = Math.hypot(half * 2, highH - lowH);
        const ribCount = 7;
        for (let i = 0; i < ribCount; i++) {
          const rz = -half + ((i + 0.5) / ribCount) * (half * 2);
          const rib = new THREE.Mesh(new THREE.BoxGeometry(slopeLen * 0.96, 0.12, 0.12), dark);
          rib.position.set(0, 0.16 + h + (lowH + highH) / 2 + 0.04, rz);
          rib.rotation.z = slopeAng;
          root.add(rib);
        }

        // Angled winter snow sheet resting on the slanted sawtooth roof
        const pSnow = new THREE.Mesh(
          new THREE.BoxGeometry(slopeLen * 0.98, 0.075, half * 1.98),
          this.lib.toon(0xf5faff)
        );
        pSnow.position.set(0, 0.16 + h + (lowH + highH) / 2 + 0.11, 0);
        pSnow.rotation.z = slopeAng;
        root.add(pSnow);
        this.registerSnowCap(pSnow, registry, 'scaleY');

        if (isMain) {
          this.createFlag(root, 0.72, 0.16 + h + highH - 0.15, -0.72, flagCol, registry, 1.0);
        }
        break;
      }

      case 'etoile': {
        // 5 curved Parisian red-brick chateau wings; main wing [4] (Bank side) is notably wider, deeper & taller!
        const arcSpan = isMain ? 0.98 : 0.60;
        const innerR = isMain ? 2.68 : 2.82;
        const outerR = isMain ? 4.78 : 4.38;
        const wallH = isMain ? 2.48 : 1.88;

        const darkSlate = this.lib.toon(0x21262e);
        const { map, emissiveMap } = this.lib.facade(isMain ? 'etoileMain' : 'etoile');
        const wallMat = this.lib.toon(0xffffff, {
          map,
          emissive: 0xffcf70,
          emissiveIntensity: this.currentWindowIntensity(),
          emissiveMap,
          isWindowLit: true,
        });

        // Curved black stone plinth
        const plinthGeo = this.createCurvedWingGeo(innerR - 0.08, outerR + 0.08, arcSpan + 0.03, 0.16, 14);
        const plinth = new THREE.Mesh(plinthGeo, darkSlate);
        plinth.receiveShadow = true;
        this.lib.addEdges(plinth, 24);
        root.add(plinth);

        // Curved magenta-crimson chateau body
        const bodyGeo = this.createCurvedWingGeo(innerR, outerR, arcSpan, wallH, 16);
        const body = new THREE.Mesh(bodyGeo, wallMat);
        body.position.y = 0.16;
        body.castShadow = true;
        this.lib.addEdges(body, 22);
        root.add(body);

        // 2-tier stepped curved charcoal slate mansard roof
        const tier1 = new THREE.Mesh(
          this.createCurvedWingGeo(innerR - 0.1, outerR + 0.1, arcSpan + 0.04, isMain ? 0.38 : 0.32, 16),
          darkSlate
        );
        tier1.position.y = 0.16 + wallH;
        tier1.castShadow = true;
        this.lib.addEdges(tier1, 22);
        root.add(tier1);

        const roof1H = isMain ? 0.38 : 0.32;
        const roof2H = isMain ? 0.48 : 0.38;
        const tier2 = new THREE.Mesh(
          this.createCurvedWingGeo(innerR + 0.26, outerR - 0.26, arcSpan - 0.02, roof2H, 16),
          darkSlate
        );
        tier2.position.y = 0.16 + wallH + roof1H;
        tier2.castShadow = true;
        this.lib.addEdges(tier2, 22);
        root.add(tier2);

        // Twin 4-flue chimney stacks at both curved ends
        const midR = (innerR + outerR) / 2;
        [-1, 1].forEach((side) => {
          const a = side * (arcSpan / 2 - 0.03);
          const cx = Math.sin(a) * midR;
          const cz = midR - Math.cos(a) * midR;
          const stack = this.box(
            root,
            0.22,
            0.34,
            0.9,
            darkSlate,
            cx,
            0.16 + wallH + roof1H + roof2H - 0.04,
            cz
          );
          stack.rotation.y = -a;
          for (let f = -1.5; f <= 1.5; f += 1) {
            const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.2, 6), darkSlate);
            flue.position.set(
              cx - Math.sin(a) * (f * 0.2),
              0.16 + wallH + roof1H + roof2H + 0.2,
              cz + Math.cos(a) * (f * 0.2)
            );
            root.add(flue);
          }
        });

        // Stepped black front entrance staircase facing INWARD (+Z) onto the round fountain plaza
        const innerFaceZ = midR - innerR;
        const stepW = isMain ? 0.96 : 0.76;
        this.box(root, stepW, 0.12, 0.4, darkSlate, 0, 0.06, innerFaceZ + 0.2);
        this.box(root, stepW - 0.1, 0.12, 0.24, darkSlate, 0, 0.18, innerFaceZ + 0.12);

        if (isMain) {
          this.createFlag(root, 0, 0.16 + wallH + roof1H + roof2H, 0, flagCol, registry, 1.05);
        }

        // Curved mansard chateau roof snow caps (lower terrace + top mansard roof)
        const eSnowMat = this.lib.toon(0xf5faff);
        const eSnowTier1 = new THREE.Mesh(
          this.createCurvedWingGeo(innerR - 0.08, outerR + 0.08, arcSpan + 0.03, 0.06, 16),
          eSnowMat
        );
        eSnowTier1.position.y = 0.16 + wallH + roof1H;
        const eSnowTier2 = new THREE.Mesh(
          this.createCurvedWingGeo(innerR + 0.27, outerR - 0.27, arcSpan - 0.03, 0.065, 16),
          eSnowMat
        );
        eSnowTier2.position.y = 0.16 + wallH + roof1H + roof2H;
        root.add(eSnowTier1, eSnowTier2);
        this.registerSnowCap(eSnowTier1, registry, 'scaleY');
        this.registerSnowCap(eSnowTier2, registry, 'scaleY');
        break;
      }

      case 'boomerang': {
        // Built directly in board-aligned V-chevron shape matching plateau_6ef39921.png!
        const leftW = NW(BOOMERANG_SPINE_UV[0][0], BOOMERANG_SPINE_UV[0][1]);
        const bendW = NW(BOOMERANG_SPINE_UV[1][0], BOOMERANG_SPINE_UV[1][1]);
        const rightW = NW(BOOMERANG_SPINE_UV[2][0], BOOMERANG_SPINE_UV[2][1]);

        // Local coords centered at bendW
        const vL = new THREE.Vector2(leftW.x - bendW.x, leftW.z - bendW.z);
        const vR = new THREE.Vector2(rightW.x - bendW.x, rightW.z - bendW.z);
        const lenL = vL.length();
        const lenR = vR.length();
        const angL = Math.atan2(-vL.y, vL.x);
        const angR = Math.atan2(-vR.y, vR.x);

        const cream = this.lib.toon(0xf4e3be);
        const green = this.lib.toon(0x1f7a3e);
        const wallH = 2.45;
        const thick = 1.48;

        const { map, emissiveMap } = this.lib.facade('boom');
        const wallMat = this.lib.toon(0xffffff, {
          map,
          emissive: 0xffcf70,
          emissiveIntensity: this.currentWindowIntensity(),
          emissiveMap,
          isWindowLit: true,
        });
        const chevronMats = [cream, wallMat];

        const bSnowMat = this.lib.toon(0xf5faff);
        // Build left wing, right wing, and central chamfered rotunda bay aligned EXACTLY to spine!
        const buildWing = (len: number, ang: number) => {
          const wGroup = new THREE.Group();
          wGroup.rotation.y = ang;
          // Cream plinth
          this.box(wGroup, len + 0.25, 0.16, thick + 0.22, cream, len / 2, 0.08, 0);
          // Main multi-balcony body
          this.box(wGroup, len, wallH, thick, [wallMat, wallMat, cream, cream, wallMat, wallMat], len / 2, 0.16 + wallH / 2, 0);
          // Cream overhanging flat roof
          this.box(wGroup, len + 0.2, 0.14, thick + 0.2, cream, len / 2, 0.16 + wallH + 0.07, 0);
          // Rooftop molded HVAC boxes (Boomerang_f613787d.jpg)
          this.box(wGroup, len * 0.42, 0.16, 0.44, cream, len * 0.58, 0.16 + wallH + 0.2, 0);

          const wRoofSnow = new THREE.Mesh(new THREE.BoxGeometry(len + 0.18, 0.065, thick + 0.18), bSnowMat);
          wRoofSnow.position.set(len / 2, 0.16 + wallH + 0.17, 0);
          const wHvacSnow = new THREE.Mesh(new THREE.BoxGeometry(len * 0.40, 0.055, 0.42), bSnowMat);
          wHvacSnow.position.set(len * 0.58, 0.16 + wallH + 0.305, 0);
          wGroup.add(wRoofSnow, wHvacSnow);
          this.registerSnowCap(wRoofSnow, registry, 'scaleY');
          this.registerSnowCap(wHvacSnow, registry, 'scaleY');
          return wGroup;
        };

        root.add(buildWing(lenL, angL));
        root.add(buildWing(lenR, angR));

        // Central corner hub bridging both wings seamlessly + circular elevator drum
        const hub = new THREE.Mesh(
          new THREE.CylinderGeometry(thick * 0.62, thick * 0.62, wallH, 12),
          chevronMats[1]
        );
        hub.position.y = 0.16 + wallH / 2;
        hub.castShadow = true;
        root.add(hub);

        const roofCap = new THREE.Mesh(
          new THREE.CylinderGeometry(thick * 0.72, thick * 0.72, 0.16, 12),
          cream
        );
        roofCap.position.y = 0.16 + wallH + 0.07;
        this.lib.addEdges(roofCap, 24);
        root.add(roofCap);

        const elevDrum = new THREE.Mesh(
          new THREE.CylinderGeometry(0.54, 0.56, 0.34, 18),
          cream
        );
        elevDrum.position.y = 0.16 + wallH + 0.3;
        elevDrum.castShadow = true;
        this.lib.addEdges(elevDrum, 24);
        root.add(elevDrum);

        const hubSnow = new THREE.Mesh(new THREE.CylinderGeometry(thick * 0.70, thick * 0.70, 0.065, 12), bSnowMat);
        hubSnow.position.y = 0.16 + wallH + 0.17;
        const drumSnow = new THREE.Mesh(new THREE.CylinderGeometry(0.53, 0.53, 0.055, 18), bSnowMat);
        drumSnow.position.y = 0.16 + wallH + 0.49;
        root.add(hubSnow, drumSnow);
        this.registerSnowCap(hubSnow, registry, 'scaleY');
        this.registerSnowCap(drumSnow, registry, 'scaleY');

        // Front entrance steps & green BOOMERANG awning facing NW (inner concave angle toward track)
        const frontDir = new THREE.Vector2(
          vL.x / lenL + vR.x / lenR,
          vL.y / lenL + vR.y / lenR
        ).normalize();
        const frontAng = Math.atan2(frontDir.x, frontDir.y);
        const frontGroup = new THREE.Group();
        frontGroup.rotation.y = frontAng;
        this.box(frontGroup, 1.55, 0.18, 0.65, cream, 0, 0.09, thick * 0.5 + 0.25);
        this.box(frontGroup, 1.75, 0.14, 0.42, green, 0, 0.78, thick * 0.5 + 0.22);
        this.box(frontGroup, 1.55, 0.3, 0.12, green, 0, 0.16 + wallH - 0.15, thick * 0.52);
        root.add(frontGroup);

        this.createFlag(root, 0, 0.16 + wallH + 0.46, 0, flagCol, registry, 1.05);
        break;
      }

      case 'tajmahal': {
        // Warm ivory/cream molded plastic (Taj_Mahal-Annexe_1-2webp_b68be153.jpg & s-l1200__2__ea11b7c2.webp)
        const ivory = this.lib.toon(0xf2dfb4);
        const creamDark = this.lib.toon(0xe0c892);
        const archDark = this.lib.toon(0x523121);

        if (isMain) {
          // Central main palace [1]
          const w = 2.65;
          const d = 2.55;
          this.box(root, w + 0.22, 0.2, d + 0.25, creamDark, 0, 0.1, 0);
          this.box(root, w, 1.65, d, this.facadeMats('tajMain', 0xf2dfb4), 0, 1.02, 0);

          // Central iwan portal facing South (+Z)
          this.box(root, 1.15, 1.85, 0.38, ivory, 0, 1.12, d / 2 + 0.06);
          this.box(root, 0.62, 1.15, 0.18, archDark, 0, 0.78, d / 2 + 0.18);

          // 4 Corner cream spirelets
          [
            [-w / 2 + 0.16, -d / 2 + 0.16],
            [w / 2 - 0.16, -d / 2 + 0.16],
            [-w / 2 + 0.16, d / 2 - 0.16],
            [w / 2 - 0.16, d / 2 - 0.16],
          ].forEach(([mx, mz]) => {
            const sp = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.55, 8), ivory);
            sp.position.set(mx, 2.12, mz);
            root.add(sp);
          });

          // Open-arched circular drum + large bulbous cream onion dome
          const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.82, 0.52, 18), ivory);
          drum.position.y = 2.1;
          this.lib.addEdges(drum, 28);
          root.add(drum);

          const domePts = [
            new THREE.Vector2(0.0, 0.0),
            new THREE.Vector2(0.76, 0.0),
            new THREE.Vector2(0.95, 0.36),
            new THREE.Vector2(0.84, 0.82),
            new THREE.Vector2(0.42, 1.18),
            new THREE.Vector2(0.08, 1.42),
            new THREE.Vector2(0.0, 1.65),
          ];
          const dome = new THREE.Mesh(new THREE.LatheGeometry(domePts, 20), ivory);
          dome.position.y = 2.34;
          dome.castShadow = true;
          this.lib.addHullOutline(dome, 1.03);
          root.add(dome);

          // Snow dusting on Taj Mahal main cornice roof & bulbous dome top
          const tajSnowMat = this.lib.toon(0xf5faff);
          const mRoofSnow = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.065, d + 0.08), tajSnowMat);
          mRoofSnow.position.y = 1.87;
          const domeSnow = new THREE.Mesh(
            new THREE.SphereGeometry(0.85, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.44),
            tajSnowMat
          );
          domeSnow.scale.set(1.02, 0.92, 1.02);
          domeSnow.position.y = 2.86;
          root.add(mRoofSnow, domeSnow);
          this.registerSnowCap(mRoofSnow, registry, 'scaleY');
          this.registerSnowCap(domeSnow, registry, 'scaleAll');

          this.createFlag(root, -w / 2 - 0.1, 0.2, d / 2 + 0.12, flagCol, registry, 1.1);
        } else {
          // Side Annex Wing [0] & [2] matching Taj_Mahal-Annexe_1-2webp_b68be153.jpg!
          const w = 1.68;
          const d = 3.35;
          this.box(root, w + 0.24, 0.18, d + 0.45, creamDark, 0, 0.09, 0.1);
          this.box(root, w, 1.52, d, this.facadeMats('tajWing', 0xf2dfb4), 0, 0.94, 0);
          // Flat roof overhang + 4 corner spirelets
          this.box(root, w + 0.18, 0.09, d + 0.18, ivory, 0, 1.74, 0);
          [
            [-w / 2 + 0.08, -d / 2 + 0.08],
            [w / 2 - 0.08, -d / 2 + 0.08],
            [-w / 2 + 0.08, d / 2 - 0.08],
            [w / 2 - 0.08, d / 2 - 0.08],
          ].forEach(([mx, mz]) => {
            const sp = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.44, 8), ivory);
            sp.position.set(mx, 2.0, mz);
            root.add(sp);
          });

          // Tall protruding square arched portico at front +Z end
          this.box(root, 0.88, 1.28, 0.56, ivory, 0, 0.82, d / 2 + 0.26);
          this.box(root, 0.46, 0.94, 0.6, archDark, 0, 0.65, d / 2 + 0.26, false);

          // Rear arched drum + smaller onion dome
          const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.52, 0.44, 16), ivory);
          drum.position.set(0, 2.0, -0.42);
          root.add(drum);
          const domePts = [
            new THREE.Vector2(0.0, 0.0),
            new THREE.Vector2(0.48, 0.0),
            new THREE.Vector2(0.62, 0.24),
            new THREE.Vector2(0.5, 0.56),
            new THREE.Vector2(0.16, 0.82),
            new THREE.Vector2(0.0, 1.02),
          ];
          const dome = new THREE.Mesh(new THREE.LatheGeometry(domePts, 18), ivory);
          dome.position.set(0, 2.2, -0.42);
          dome.castShadow = true;
          this.lib.addHullOutline(dome, 1.03);
          root.add(dome);

          const tajSnowMat = this.lib.toon(0xf5faff);
          const wSnow = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.06, d + 0.16), tajSnowMat);
          wSnow.position.y = 1.81;
          const pSnow = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.055, 0.54), tajSnowMat);
          pSnow.position.set(0, 1.48, d / 2 + 0.26);
          const dSnow = new THREE.Mesh(
            new THREE.SphereGeometry(0.54, 14, 7, 0, Math.PI * 2, 0, Math.PI * 0.44),
            tajSnowMat
          );
          dSnow.position.set(0, 2.52, -0.42);
          root.add(wSnow, pSnow, dSnow);
          this.registerSnowCap(wSnow, registry, 'scaleY');
          this.registerSnowCap(pSnow, registry, 'scaleY');
          this.registerSnowCap(dSnow, registry, 'scaleAll');
        }
        break;
      }

      case 'waikiki': {
        const darkWood = this.lib.toon(0x472a19);
        const w = isMain ? 4.3 : 2.95;
        const d = isMain ? 2.2 : 1.78;
        const wallH = isMain ? 1.15 : 0.92;
        const stiltH = 0.28;

        // 6 or 8 cylindrical dark brown stilts
        const cols = isMain ? 4 : 3;
        for (let i = 0; i < cols; i++) {
          const sx = -w * 0.38 + (i / (cols - 1)) * w * 0.76;
          [-d * 0.36, d * 0.36].forEach((sz) => {
            const st = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, stiltH, 6), darkWood);
            st.position.set(sx, stiltH / 2, sz);
            root.add(st);
          });
        }

        // Ribbed dark brown veranda tray
        this.box(root, w, 0.16, d, darkWood, 0, stiltH + 0.08, 0);
        // Protruding stairs (at both short ends on main, and on the +X short end facing the leisure grounds on bungalows)
        if (isMain) {
          this.box(root, 0.36, 0.18, 0.65, darkWood, w / 2 + 0.16, stiltH * 0.6, 0);
          this.box(root, 0.36, 0.18, 0.65, darkWood, -w / 2 - 0.16, stiltH * 0.6, 0);
        } else {
          this.box(root, 0.36, 0.18, 0.62, darkWood, w / 2 + 0.18, stiltH * 0.6, 0);
        }

        // Woven bamboo walls (door only on the +X short end for annexes)
        let waikikiMats: THREE.Material[];
        if (isMain) {
          waikikiMats = this.facadeMats('waikikiMain', 0x472a19);
        } else {
          const sideTex = this.lib.facade('waikikiHutSide');
          const doorTex = this.lib.facade('waikikiHutDoor');
          const sideMat = this.lib.toon(0xffffff, {
            map: sideTex.map,
            emissive: 0xffd27d,
            emissiveIntensity: this.currentWindowIntensity(),
            emissiveMap: sideTex.emissiveMap,
            isWindowLit: true,
          });
          const doorMat = this.lib.toon(0xffffff, {
            map: doorTex.map,
            emissive: 0xffd27d,
            emissiveIntensity: this.currentWindowIntensity(),
            emissiveMap: doorTex.emissiveMap,
            isWindowLit: true,
          });
          waikikiMats = [doorMat, sideMat, darkWood, darkWood, sideMat, sideMat];
        }

        this.box(
          root,
          w - 0.45,
          wallH,
          d - 0.45,
          waikikiMats,
          0,
          stiltH + 0.16 + wallH / 2,
          0
        );

        // Dark brown hipped shingle roof + seasonal roof snow cap
        const roof = this.createHippedRoof(w + 0.25, isMain ? 0.95 : 0.78, d + 0.22, 0x472a19, true, registry);
        roof.position.y = stiltH + 0.16 + wallH;
        root.add(roof);

        if (isMain) {
          this.createPalmTree(root, -w / 2 - 0.4, 0, d / 2 + 0.3, 0.95, registry);
          this.createFlag(root, w / 2 - 0.3, stiltH + 0.16, d / 2 - 0.25, flagCol, registry, 1.35);
        }
        break;
      }

      case 'safari': {
        // Safari-annexe_6d9d5d2b.jpg: ochre woven walls, blue plank door, dark brown stilt deck & textured hipped roof
        const darkWood = this.lib.toon(0x472a19);
        const w = isMain ? 3.85 : 3.2;
        const d = isMain ? 2.25 : 1.9;
        const wallH = isMain ? 1.08 : 0.94;
        const stiltH = 0.28;

        for (let i = 0; i < 3; i++) {
          const sx = -w * 0.36 + i * w * 0.36;
          [-d * 0.35, d * 0.35].forEach((sz) => {
            const st = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, stiltH, 6), darkWood);
            st.position.set(sx, stiltH / 2, sz);
            root.add(st);
          });
        }

        this.box(root, w, 0.16, d, darkWood, 0, stiltH + 0.08, 0);
        // Protruding front staircase facing +Z (toward Safari base!)
        this.box(root, 0.62, 0.18, 0.42, darkWood, 0, stiltH * 0.6, d / 2 + 0.2);

        this.box(
          root,
          w - 0.48,
          wallH,
          d - 0.48,
          this.facadeMats('safari', 0x472a19),
          0,
          stiltH + 0.16 + wallH / 2,
          0
        );

        const roof = this.createHippedRoof(w + 0.24, isMain ? 0.92 : 0.8, d + 0.22, 0x4a2f1d, false, registry);
        roof.position.y = stiltH + 0.16 + wallH;
        root.add(roof);

        if (isMain) {
          this.createFlag(root, -w / 2 + 0.25, stiltH + 0.16, d / 2 - 0.22, flagCol, registry, 1.35);
        }
        break;
      }
    }

    return root;
  }

  /**
   * Builds a custom die-cut shaped leisure base sculpted directly to the
   * hotel's colored board zone polygon in LEISURE_POLYS_UV[hid]!
   */
  public buildLeisureComplex(
    hid: HotelId,
    ownerColor: number | null,
    registry: AnimatedPropsRegistry
  ): { group: THREE.Group; center: THREE.Vector3 } {
    const g = new THREE.Group();
    const uvPoly = LEISURE_POLYS_UV[hid];
    const worldPts = uvPoly.map(([u, v]) => NW(u, v));

    let minX = 1e9;
    let maxX = -1e9;
    let minZ = 1e9;
    let maxZ = -1e9;
    for (const p of worldPts) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    const cx = (minX + maxX) / 2;
    const cz = (minZ + maxZ) / 2;
    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);

    const tex = this.lib.leisureBaseArt(hid, { minX, maxX, minZ, maxZ });
    const layout = LEISURE_LAYOUT_UV[hid];

    // Smooth curved die-cut plaque matching LEISURE_POLYS_UV
    const shape = new THREE.Shape();
    worldPts.forEach((p, idx) => {
      const sx = p.x - cx;
      const sy = -(p.z - cz);
      if (idx === 0) shape.moveTo(sx, sy);
      else shape.lineTo(sx, sy);
    });
    shape.closePath();

    const plaqueGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.055,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    plaqueGeo.rotateX(-Math.PI / 2);

    const posAttr = plaqueGeo.attributes.position as THREE.BufferAttribute;
    const uvAttr = plaqueGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      const px = posAttr.getX(i) + cx;
      const pz = posAttr.getZ(i) + cz;
      const u = (px - minX) / spanX;
      const v = 1 - (pz - minZ) / spanZ;
      uvAttr.setXY(i, u, v);
    }
    uvAttr.needsUpdate = true;

    const plaqueMat = this.lib.toon(0xffffff, { map: tex });
    const plaque = new THREE.Mesh(plaqueGeo, plaqueMat);
    plaque.position.y = -0.055;
    plaque.receiveShadow = true;
    plaque.castShadow = true;
    this.lib.addEdges(plaque, 28);
    g.add(plaque);

    // Winter snow blanket gently covering the leisure lawn without burying pool/tennis lines
    const lawnSnowGeo = new THREE.ShapeGeometry(shape);
    lawnSnowGeo.rotateX(-Math.PI / 2);
    const lawnSnowMat = this.lib.toon(0xf4f9ff, {
      transparent: true,
      opacity: 0,
    });
    lawnSnowMat.depthWrite = false;
    const lawnSnowMesh = new THREE.Mesh(lawnSnowGeo, lawnSnowMat);
    lawnSnowMesh.position.y = 0.015;
    lawnSnowMesh.renderOrder = 1;
    g.add(lawnSnowMesh);
    this.registerSnowCap(lawnSnowMesh, registry, 'fade', lawnSnowMat, 0.72);

    // Animated shimmering water pool with distinct 3D coping rim + shape (round, oval, kidney, rect)
    const poolWorld = NW(layout.pool.u, layout.pool.v);
    const poolX = poolWorld.x - cx;
    const poolZ = poolWorld.z - cz;
    const poolW = layout.pool.w * BW;
    const poolD = layout.pool.h * BH;
    const poolTex = this.lib.poolWaterTex();
    registry.poolTex = poolTex;
    const poolMat = this.lib.toon(0xffffff, {
      map: poolTex,
      emissive: 0x0b6fa4,
      emissiveIntensity: 0.12,
      isWindowLit: true,
    });

    const createKidneyShape = (w: number, d: number) => {
      const ks = new THREE.Shape();
      const hw = w * 0.5;
      const hh = d * 0.5;
      ks.moveTo(-hw * 0.6, -hh);
      ks.bezierCurveTo(hw * 0.9, -hh * 1.05, hw * 1.15, -hh * 0.1, hw * 0.65, hh * 0.25);
      ks.bezierCurveTo(hw * 1.05, hh * 0.7, hw * 0.4, hh * 1.05, -hw * 0.5, hh * 0.9);
      ks.bezierCurveTo(-hw * 1.05, hh * 0.55, -hw * 0.65, 0, -hw * 0.95, -hh * 0.45);
      ks.closePath();
      return ks;
    };

    const copingMat = this.lib.toon(hid === 'president' ? 0xf3e8c4 : 0xf0ebe0);
    let waterGeo: THREE.BufferGeometry;
    let copingMesh: THREE.Mesh;

    if (layout.pool.shape === 'round') {
      const rad = Math.min(poolW, poolD) * 0.5;
      waterGeo = new THREE.CircleGeometry(rad, 24);
      copingMesh = new THREE.Mesh(
        new THREE.RingGeometry(rad, rad + 0.14, 24),
        copingMat
      );
      copingMesh.rotation.x = -Math.PI / 2;
      copingMesh.position.set(poolX, 0.028, poolZ);
    } else if (layout.pool.shape === 'oval') {
      waterGeo = new THREE.CircleGeometry(0.5, 24);
      waterGeo.scale(poolW, poolD, 1);
      copingMesh = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.57, 24), copingMat);
      copingMesh.scale.set(poolW, poolD, 1);
      copingMesh.rotation.x = -Math.PI / 2;
      copingMesh.rotation.z = -layout.pool.ang;
      copingMesh.position.set(poolX, 0.028, poolZ);
    } else if (layout.pool.shape === 'kidney') {
      waterGeo = new THREE.ShapeGeometry(createKidneyShape(poolW, poolD), 18);
      const kPos = waterGeo.attributes.position as THREE.BufferAttribute;
      const kUv = waterGeo.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < kPos.count; i++) {
        kUv.setXY(i, kPos.getX(i) / poolW + 0.5, kPos.getY(i) / poolD + 0.5);
      }
      kUv.needsUpdate = true;
      copingMesh = new THREE.Mesh(
        new THREE.ShapeGeometry(createKidneyShape(poolW + 0.24, poolD + 0.24), 18),
        copingMat
      );
      copingMesh.rotation.x = -Math.PI / 2;
      copingMesh.rotation.z = -layout.pool.ang;
      copingMesh.position.set(poolX, 0.018, poolZ);
    } else {
      waterGeo = new THREE.PlaneGeometry(poolW, poolD);
      const outer = new THREE.Shape();
      const hw = poolW * 0.5 + 0.12;
      const hh = poolD * 0.5 + 0.12;
      outer.moveTo(-hw, -hh);
      outer.lineTo(hw, -hh);
      outer.lineTo(hw, hh);
      outer.lineTo(-hw, hh);
      outer.closePath();
      const hole = new THREE.Path();
      hole.moveTo(-poolW * 0.5, -poolD * 0.5);
      hole.lineTo(poolW * 0.5, -poolD * 0.5);
      hole.lineTo(poolW * 0.5, poolD * 0.5);
      hole.lineTo(-poolW * 0.5, poolD * 0.5);
      hole.closePath();
      outer.holes.push(hole);
      const copingGeo = new THREE.ExtrudeGeometry(outer, { depth: 0.038, bevelEnabled: false });
      copingGeo.rotateX(-Math.PI / 2);
      copingMesh = new THREE.Mesh(copingGeo, copingMat);
      copingMesh.rotation.y = -layout.pool.ang;
      copingMesh.position.set(poolX, 0.004, poolZ);
      this.lib.addEdges(copingMesh, 28);
    }
    copingMesh.receiveShadow = true;
    g.add(copingMesh);

    const water = new THREE.Mesh(waterGeo, poolMat);
    water.rotation.x = -Math.PI / 2;
    water.rotation.z = -layout.pool.ang;
    water.position.set(poolX, 0.025, poolZ);
    g.add(water);

    // Winter ice-rink sheet freezing over the pool water
    const iceMat = this.lib.toon(0xffffff, {
      map: this.lib.iceRinkTex(),
      emissive: 0xbfefff,
      emissiveIntensity: 0.14,
      transparent: true,
      opacity: 0,
    });
    const iceMesh = new THREE.Mesh(waterGeo, iceMat);
    iceMesh.rotation.x = -Math.PI / 2;
    iceMesh.rotation.z = -layout.pool.ang;
    iceMesh.position.set(poolX, 0.027, poolZ);
    iceMesh.renderOrder = 2;
    iceMesh.visible = false;
    g.add(iceMesh);
    registry.iceRinks.push({ iceMesh, iceMat, waterMesh: water });

    // Mini 3D diving board + chrome ladder positioned on opposite ends of the pool
    const popProps: THREE.Object3D[] = [];
    const boardGroup = new THREE.Group();
    boardGroup.position.set(poolX, 0.06, poolZ);
    boardGroup.rotation.y = -layout.pool.ang;
    this.box(boardGroup, 0.15, 0.036, 0.36, this.lib.toon(0xffffff), 0, 0.02, -poolD * 0.36);
    this.box(boardGroup, 0.11, 0.012, 0.14, this.lib.toon(0x1e88e5), 0, 0.04, -poolD * 0.36 + 0.08, false);
    // Chrome pool handrail/ladder at opposite edge
    const chromeMat = this.lib.toon(0xe2e8f0);
    [-0.08, 0.08].forEach((lx) => {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.13, 6), chromeMat);
      rail.position.set(lx, 0.025, poolD * 0.42);
      boardGroup.add(rail);
    });
    g.add(boardGroup);
    popProps.push(boardGroup);

    // 3D Tennis Net(s)
    const addTennisNet = (tSpec: { u: number; v: number; h: number; ang: number }) => {
      const tw = NW(tSpec.u, tSpec.v);
      const tenD = tSpec.h * BH;
      const netGroup = new THREE.Group();
      netGroup.position.set(tw.x - cx, 0.02, tw.z - cz);
      netGroup.rotation.y = -tSpec.ang;
      const chrome = this.lib.toon(0xdfe6e9);
      const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.2, 6), chrome);
      postL.position.set(0, 0.1, -tenD * 0.42);
      const postR = postL.clone();
      postR.position.set(0, 0.1, tenD * 0.42);
      const netMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.024, 0.12, tenD * 0.84),
        this.lib.toon(0xffffff, { transparent: true, opacity: 0.86 })
      );
      netMesh.position.y = 0.095;
      // Crisp white top net tape
      this.box(netGroup, 0.032, 0.02, tenD * 0.84, this.lib.toon(0xffffff), 0, 0.16, 0, false);
      netGroup.add(postL, postR, netMesh);
      g.add(netGroup);
      popProps.push(netGroup);
    };
    addTennisNet(layout.tennis);
    if (layout.tennis2) addTennisNet(layout.tennis2);

    // President-specific 3D luxury details: poolside red/white/blue striped sun-cabana + stepped marble courtyard fountain
    if (hid === 'president') {
      const whitePost = this.lib.toon(0xffffff);
      const cabanaW = NW(0.172, 0.742);
      const cab = new THREE.Group();
      cab.position.set(cabanaW.x - cx, 0.02, cabanaW.z - cz);
      cab.rotation.y = -layout.pool.ang;

      // 4 slim white pillars supporting the tilted red/white/blue striped poolside sun awning
      [
        [-0.58, -0.14],
        [0.58, -0.14],
        [-0.58, 0.14],
        [0.58, 0.14],
      ].forEach(([px, pz]) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.44, 6), whitePost);
        post.position.set(px, 0.22, pz);
        cab.add(post);
      });

      const awningMat = this.lib.toon(0xffffff, {
        map: this.lib.stripedAwningTex(['#d32f2f', '#ffffff', '#1565c0']),
        side: THREE.DoubleSide,
      });
      const canopyGeo = new THREE.BoxGeometry(1.32, 0.045, 0.44);
      const canopy = new THREE.Mesh(canopyGeo, awningMat);
      canopy.position.set(0, 0.44, 0.03);
      canopy.rotation.x = 0.22;
      canopy.castShadow = true;
      this.lib.addEdges(canopy, 25);
      const cabSnow = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.03, 0.45), this.lib.toon(0xf5faff));
      cabSnow.position.set(0, 0.468, 0.03);
      cabSnow.rotation.x = 0.22;
      cab.add(canopy, cabSnow);
      this.registerSnowCap(cabSnow, registry, 'scaleY');
      g.add(cab);
      popProps.push(cab);

      // 3D Stepped square marble fountain on President's blue-grey avenue courtyard
      const fWorld = NW(0.272, 0.808);
      const fGroup = new THREE.Group();
      fGroup.position.set(fWorld.x - cx, 0.02, fWorld.z - cz);
      fGroup.rotation.y = -0.65;
      const marble = this.lib.toon(0xe6ecf2);
      const slateRim = this.lib.toon(0x607d8b);
      this.box(fGroup, 0.92, 0.08, 0.92, slateRim, 0, 0.04, 0);
      this.box(fGroup, 0.78, 0.12, 0.78, marble, 0, 0.11, 0);
      this.box(fGroup, 0.54, 0.05, 0.54, this.lib.toon(0x38bdf8), 0, 0.175, 0, false);
      const tier = this.box(fGroup, 0.28, 0.16, 0.28, marble, 0, 0.24, 0);
      tier.rotation.y = Math.PI / 4;
      const spout = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 4), marble);
      spout.position.y = 0.42;
      spout.rotation.y = Math.PI / 4;
      this.lib.addEdges(spout, 24);

      const waterCol = this.lib.toon(0xb3e5fc, { transparent: true, opacity: 0.85 });
      const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.052, 0.22, 8), waterCol);
      jet.position.y = 0.62;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.12, 0.15, 16),
        this.lib.toon(0xe1f5fe, { side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.205;

      const droplets: { mesh: THREE.Mesh; angle: number; phase: number }[] = [];
      for (let d = 0; d < 6; d++) {
        const drop = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), waterCol);
        fGroup.add(drop);
        droplets.push({ mesh: drop, angle: (d / 6) * Math.PI * 2, phase: d / 6 });
      }
      fGroup.add(spout, jet, ring);
      registry.fountains.push({
        jet,
        ring,
        droplets,
        baseJetY: 0.62,
        baseRadius: 0.205,
        sprayHeight: 0.24,
        sprayRadius: 0.21,
        phase: 0.8,
      });
      g.add(fGroup);
      popProps.push(fGroup);
    }

    // 3D Miniature radial-striped parasols, pedestal bistro tables & reclined loungers on open deck
    const wood = this.lib.toon(0x8d5b3c);
    const whiteMat = this.lib.toon(0xfafafa);
    const shrubDark = this.lib.toon(0x1f6b29);
    const shrubMid = this.lib.toon(0x3ca347);
    const rwbChairCols = [0xd32f2f, 0x1565c0, 0xfdd835, 0xffffff];

    layout.parasols.forEach((ps, idx) => {
      const pw = NW(ps.u, ps.v);
      const px = pw.x - cx;
      const pz = pw.z - cz;
      const pGroup = new THREE.Group();
      pGroup.position.set(px, 0.02, pz);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.46, 6), wood);
      pole.position.set(0, 0.23, 0);

      // Authentic radial pinwheel striped canopy texture (President uses R/W/B tri-color stripes!)
      const triCol = hid === 'president' ? 0xd32f2f : undefined;
      const cA = hid === 'president' ? 0xffffff : ps.colors[0];
      const cB = hid === 'president' ? 0x1565c0 : ps.colors[1];
      const canopyMat = this.lib.toon(0xffffff, {
        map: this.lib.parasolTex(cA, cB, triCol),
      });
      const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.29, 0.15, 12), canopyMat);
      canopy.position.set(0, 0.46, 0);
      canopy.castShadow = true;
      this.lib.addEdges(canopy, 28);

      const canopySnow = new THREE.Mesh(
        new THREE.ConeGeometry(0.285, 0.145, 12),
        this.lib.toon(0xf5faff)
      );
      canopySnow.position.set(0, 0.478, 0);
      this.registerSnowCap(canopySnow, registry, 'scaleAll');

      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), whiteMat);
      finial.position.set(0, 0.545, 0);

      // Pedestal bistro table at parasol base + 3 mini chairs
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.032, 0.1, 6), whiteMat);
      ped.position.set(0, 0.05, 0);
      const table = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.028, 12), whiteMat);
      table.position.set(0, 0.115, 0);
      pGroup.add(pole, canopy, canopySnow, finial, ped, table);

      for (let c = 0; c < 3; c++) {
        const a = (c / 3) * Math.PI * 2 + idx * 0.7;
        const chair = new THREE.Mesh(
          new THREE.BoxGeometry(0.07, 0.065, 0.07),
          this.lib.toon(rwbChairCols[(idx + c) % rwbChairCols.length])
        );
        chair.position.set(Math.cos(a) * 0.165, 0.04, Math.sin(a) * 0.165);
        chair.rotation.y = -a;
        pGroup.add(chair);
      }

      // Striped sun-lounger beside parasol with raised backrest & white headrest cushion
      const lg = new THREE.Group();
      lg.position.set(-0.21, 0.02, 0.11);
      lg.rotation.y = 0.35;
      this.box(lg, 0.15, 0.04, 0.28, this.lib.toon(idx % 2 === 0 ? ps.colors[0] : 0xfafafa), 0, 0.02, 0);
      const back = this.box(
        lg,
        0.15,
        0.04,
        0.11,
        this.lib.toon(idx % 2 === 0 ? ps.colors[1] : ps.colors[0]),
        0,
        0.055,
        -0.11,
        false
      );
      back.rotation.x = -0.55;
      this.box(lg, 0.11, 0.025, 0.055, whiteMat, 0, 0.09, -0.13, false);
      pGroup.add(lg);

      g.add(pGroup);
      popProps.push(pGroup);
    });

    // Stylized 3D manicured hedges & floral urn planters framing resort terraces
    if (hid === 'president' || hid === 'etoile' || hid === 'royal' || hid === 'tajmahal') {
      const bushPositions: [number, number][] =
        hid === 'president'
          ? [
              [0.056, 0.618],
              [0.126, 0.660],
              [0.252, 0.832],
              [0.285, 0.842],
              [0.366, 0.878],
            ]
          : hid === 'etoile'
            ? [
                [0.692, 0.314],
                [0.696, 0.408],
              ]
            : hid === 'tajmahal'
              ? [
                  [0.398, 0.288],
                  [0.525, 0.258],
                ]
              : [
                  [0.242, 0.525],
                  [0.312, 0.540],
                ];
      const flowerCols = [0xffeb3b, 0xff5252, 0xf48fb1, 0xffffff];
      bushPositions.forEach(([bu, bv], bIdx) => {
        const bw = NW(bu, bv);
        const bush = new THREE.Group();
        bush.position.set(bw.x - cx, 0.02, bw.z - cz);
        const b1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), shrubDark);
        b1.position.y = 0.11;
        b1.castShadow = true;
        const b2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), shrubMid);
        b2.position.set(0.08, 0.13, -0.04);
        const bloom = new THREE.Mesh(
          new THREE.SphereGeometry(0.04, 6, 6),
          this.lib.toon(flowerCols[bIdx % flowerCols.length])
        );
        bloom.position.set(-0.04, 0.22, 0.05);
        bush.add(b1, b2, bloom);
        g.add(bush);
        popProps.push(bush);
      });
    }

    // Owner flagpole + 3 orbiting cel-shaded birds above the installed base
    this.createFlag(g, poolX + 0.34, 0.02, poolZ + 0.34, ownerColor ?? 0xffd54f, registry, 0.95);

    const birdBodyMat = this.lib.toon(0xffffff);
    const wingMat = this.lib.toon(0xf4f7fa, { side: THREE.DoubleSide });
    for (let b = 0; b < 3; b++) {
      const birdRoot = new THREE.Group();
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.18, 5), birdBodyMat);
      body.rotation.x = Math.PI / 2;
      birdRoot.add(body);

      const wingGeo = new THREE.PlaneGeometry(0.22, 0.08);
      wingGeo.translate(0.11, 0, 0);
      const rightWing = new THREE.Mesh(wingGeo, wingMat);
      const leftWingGeo = new THREE.PlaneGeometry(0.22, 0.08);
      leftWingGeo.translate(-0.11, 0, 0);
      const leftWing = new THREE.Mesh(leftWingGeo, wingMat);

      birdRoot.add(leftWing, rightWing);
      g.add(birdRoot);

      registry.birds.push({
        root: birdRoot,
        leftWing,
        rightWing,
        center: new THREE.Vector3(0, 0, 0),
        radius: 1.0 + b * 0.45,
        speed: 0.9 + b * 0.24,
        phase: b * 2.1,
        baseY: 2.3 + b * 0.35,
      });
    }

    g.userData.popProps = popProps;
    g.position.set(cx, 0, cz);
    return { group: g, center: new THREE.Vector3(cx, 0, cz) };
  }

  public buildEntranceGate(
    x: number,
    z: number,
    angleY: number,
    ownerColor: number | null,
    registry?: AnimatedPropsRegistry
  ): THREE.Group {
    const g = new THREE.Group();
    const cream = this.lib.toon(0xfaf0d7);
    const roofCol = this.lib.toon(ownerColor ?? 0xffca28);
    const barrierMat = this.lib.toon(0xef5350);
    const stripeMat = this.lib.toon(0xffffff);

    this.box(g, 0.72, 0.06, 0.98, cream, 0, 0.03, 0);
    this.box(g, 0.34, 0.42, 0.34, cream, -0.14, 0.26, -0.22);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.2, 4), roofCol);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(-0.14, 0.56, -0.22);
    roof.castShadow = true;
    this.lib.addEdges(roof, 20);
    g.add(roof);

    if (registry) {
      const gateSnow = new THREE.Mesh(new THREE.ConeGeometry(0.315, 0.16, 4), this.lib.toon(0xf5faff));
      gateSnow.rotation.y = Math.PI / 4;
      gateSnow.position.set(-0.14, 0.585, -0.22);
      g.add(gateSnow);
      this.registerSnowCap(gateSnow, registry, 'scaleAll');
    }

    this.box(g, 0.08, 0.07, 0.62, barrierMat, 0.14, 0.26, 0.12);
    this.box(g, 0.085, 0.075, 0.16, stripeMat, 0.14, 0.26, 0.12, false);

    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), this.lib.lampGlow(0xfff176));
    lamp.position.set(-0.14, 0.69, -0.22);
    g.add(lamp);

    g.position.set(x, 0.04, z);
    g.rotation.y = angleY;
    return g;
  }

  public spawnConstructionFx(
    scene: THREE.Scene,
    targetGroup: THREE.Group,
    worldPos: THREE.Vector3,
    registry: AnimatedPropsRegistry,
    isLeisure = false
  ): void {
    targetGroup.scale.set(1, 0.02, 1);

    const scaff = new THREE.Group();
    scaff.position.copy(worldPos);
    const yellowMat = this.lib.toon(0xffca28);
    const darkMat = this.lib.toon(0x263238);

    let craneArm: THREE.Object3D | undefined;
    if (!isLeisure) {
      const mast = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.9, 0.12), yellowMat);
      mast.position.set(1.25, 1.45, 1.05);
      const armGroup = new THREE.Group();
      armGroup.position.set(1.25, 2.85, 1.05);
      const boom = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.12, 0.12), yellowMat);
      boom.position.set(-0.55, 0, 0);
      const counter = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.22, 0.22), darkMat);
      counter.position.set(0.38, 0.04, 0);
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.95, 6), darkMat);
      cable.position.set(-1.15, -0.52, 0);
      armGroup.add(boom, counter, cable);
      scaff.add(mast, armGroup);
      craneArm = armGroup;
    }

    const puffs: { mesh: THREE.Mesh; dir: THREE.Vector3 }[] = [];
    const puffMat = this.lib.toon(isLeisure ? 0xe0f7fa : 0xf5efe6, {
      transparent: true,
      opacity: 0.9,
    });
    const puffCount = isLeisure ? 10 : 8;
    for (let i = 0; i < puffCount; i++) {
      const a = (i / puffCount) * Math.PI * 2;
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 0), puffMat);
      puff.position.set(Math.cos(a) * (isLeisure ? 1.1 : 0.55), 0.25, Math.sin(a) * (isLeisure ? 1.1 : 0.55));
      scaff.add(puff);
      puffs.push({
        mesh: puff,
        dir: new THREE.Vector3(Math.cos(a) * 1.6, 0.8 + Math.random() * 0.65, Math.sin(a) * 1.6),
      });
    }

    let staggerProps: { obj: THREE.Object3D; delay: number }[] | undefined;
    if (isLeisure && Array.isArray(targetGroup.userData.popProps)) {
      const list = targetGroup.userData.popProps as THREE.Object3D[];
      staggerProps = list.map((obj, idx) => {
        obj.scale.setScalar(0.01);
        return {
          obj,
          delay: 0.18 + (idx / Math.max(1, list.length)) * 0.52,
        };
      });
    }

    scene.add(scaff);
    registry.constructions.push({
      targetGroup,
      scaffolding: scaff,
      craneArm,
      puffs,
      staggerProps,
      isLeisure,
      elapsed: 0,
      duration: isLeisure ? 1.45 : 1.35,
    });
  }
}
