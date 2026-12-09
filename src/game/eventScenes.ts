import * as THREE from 'three';
import { ToonLibrary } from './toonMaterials';

interface TimedEffect {
  group: THREE.Group;
  elapsed: number;
  duration: number;
  update: (t: number, dt: number, elapsedTotal: number) => void;
  onDone?: () => void;
}

interface FireworkRocket {
  x: number;
  y: number;
  z: number;
  vy: number;
  targetY: number;
  color: THREE.Color;
  exploded: boolean;
  mesh: THREE.Mesh;
}

interface FireworkSpark {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  color: THREE.Color;
}

interface ConfettiPiece {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  scale: number;
}

const _dummy = new THREE.Object3D();
const _cTmp = new THREE.Color();

export class EventScenesController {
  public readonly group = new THREE.Group();
  private lib: ToonLibrary;

  private effects: TimedEffect[] = [];

  // Active auction scene rig
  private auctionGroup: THREE.Group | null = null;
  private gavelPivot: THREE.Group | null = null;
  private gavelSwing = 0; // >0 while slamming down
  private gavelShockRing: THREE.Mesh | null = null;
  private gavelShockT = -1;
  private bidderHaloGroup: THREE.Group | null = null;
  private bidderHaloMat: THREE.MeshBasicMaterial | null = null;
  private auctionSignPosts: THREE.Group[] = [];
  private auctionEndingTimer = -1;

  // Victory podium & fireworks state
  private victoryGroup: THREE.Group | null = null;
  private victoryTimer = 0;
  private victoryActive = false;
  private podiumCenter = new THREE.Vector3();
  private fireworkSpawnTimer = 0;
  private rockets: FireworkRocket[] = [];
  private sparks: FireworkSpark[] = [];
  private sparksMesh: THREE.InstancedMesh | null = null;
  private readonly maxSparks = 140;
  private confettiMesh: THREE.InstancedMesh | null = null;
  private confetti: ConfettiPiece[] = [];
  private readonly confettiCount = 96;
  private onFireworkPop?: () => void;

  constructor(lib: ToonLibrary, onFireworkPop?: () => void) {
    this.lib = lib;
    this.onFireworkPop = onFireworkPop;
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    return geo;
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    return mat;
  }

  private disposeObjectTree(root: THREE.Object3D): void {
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    const texs = new Set<THREE.Texture>();

    root.traverse((obj) => {
      const anyObj = obj as THREE.Mesh | THREE.LineSegments;
      if (anyObj.geometry) {
        geos.add(anyObj.geometry);
      }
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

  private createSignTex(
    line1: string,
    accentHex: string,
    bgHex = '#fefbf3',
    textHex = '#151922'
  ): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const g = c.getContext('2d')!;
    g.fillStyle = bgHex;
    g.fillRect(0, 0, 256, 128);
    g.strokeStyle = accentHex;
    g.lineWidth = 14;
    g.strokeRect(7, 7, 242, 114);
    g.strokeStyle = '#151922';
    g.lineWidth = 3;
    g.strokeRect(16, 16, 224, 96);

    g.fillStyle = textHex;
    g.font = '900 44px system-ui, -apple-system, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(line1, 128, 66);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createStampSealTex(
    label: string,
    ringHex: string,
    fillHex: string
  ): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, 256, 256);

    g.fillStyle = fillHex;
    g.beginPath();
    g.arc(128, 128, 112, 0, Math.PI * 2);
    g.fill();

    g.strokeStyle = ringHex;
    g.lineWidth = 14;
    g.beginPath();
    g.arc(128, 128, 106, 0, Math.PI * 2);
    g.stroke();

    g.setLineDash([12, 8]);
    g.lineWidth = 4;
    g.beginPath();
    g.arc(128, 128, 86, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([]);

    g.save();
    g.translate(128, 128);
    g.rotate(-0.16);
    g.fillStyle = ringHex;
    g.font = '900 36px system-ui, -apple-system, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, 0, 0);
    g.restore();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  /**
   * Scénette 1 : Achat / Rachat de terrain — Panneau « VENDU ! » + Clé VIP dorée qui tombe avec rebond.
   */
  public spawnPurchaseScene(
    x: number,
    z: number,
    ownerColor: number,
    isBuyback = false
  ): void {
    const root = new THREE.Group();
    const hex = '#' + ownerColor.toString(16).padStart(6, '0');
    const wood = this.lib.toon(0xf6efe2);
    const frameMat = this.lib.toon(ownerColor);
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd54f,
      metalness: 0.78,
      roughness: 0.22,
    });
    this.trackMat(goldMat);

    // 1. Real estate post + top crossbar
    const post = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.06, 0.075, 1.55, 8)),
      wood
    );
    post.position.y = 0.775;
    post.castShadow = true;
    const arm = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.48, 0.1, 0.1)),
      wood
    );
    arm.position.set(0.28, 1.46, 0);
    arm.castShadow = true;
    root.add(post, arm);

    // 2. Crisp "VENDU !" / "RACHETÉ !" hanging board
    const signTex = this.createSignTex(
      isBuyback ? 'RACHETÉ !' : 'VENDU !',
      hex,
      '#fffcf4',
      isBuyback ? '#b45309' : '#0f766e'
    );
    const decalMat = this.trackMat(new THREE.MeshBasicMaterial({ map: signTex }));
    const board = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(1.36, 0.68, 0.08)),
      [frameMat, frameMat, frameMat, frameMat, decalMat, decalMat]
    );
    board.position.set(0.32, 1.05, 0);
    board.castShadow = true;
    this.lib.addEdges(board, 25);
    root.add(board);

    // 3. Spinning 3D Golden VIP Key hovering over the signboard
    const keyGroup = new THREE.Group();
    keyGroup.position.set(0.32, 2.02, 0);
    const bow = new THREE.Mesh(
      this.trackGeo(new THREE.TorusGeometry(0.18, 0.045, 8, 16)),
      goldMat
    );
    bow.position.x = -0.22;
    const shaft = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.56, 8)),
      goldMat
    );
    shaft.rotation.z = Math.PI / 2;
    shaft.position.x = 0.18;
    const tooth1 = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.06, 0.14, 0.04)),
      goldMat
    );
    tooth1.position.set(0.32, -0.07, 0);
    const tooth2 = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.05, 0.1, 0.04)),
      goldMat
    );
    tooth2.position.set(0.41, -0.05, 0);
    keyGroup.add(bow, shaft, tooth1, tooth2);
    root.add(keyGroup);

    // 4. Radial golden star puffs on landing
    const puffGeo = this.trackGeo(new THREE.OctahedronGeometry(0.11, 0));
    const puffs: { mesh: THREE.Mesh; vx: number; vz: number }[] = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const pf = new THREE.Mesh(puffGeo, goldMat);
      pf.position.set(Math.cos(a) * 0.25, 0.12, Math.sin(a) * 0.25);
      pf.visible = false;
      root.add(pf);
      puffs.push({ mesh: pf, vx: Math.cos(a) * 1.45, vz: Math.sin(a) * 1.45 });
    }

    root.position.set(x, 4.4, z);
    root.rotation.y = 0.28;
    this.group.add(root);

    this.effects.push({
      group: root,
      elapsed: 0,
      duration: 3.1,
      update: (t) => {
        // 0..0.16 drop + elastic bounce
        if (t < 0.16) {
          const k = t / 0.16;
          const bounce = Math.abs(Math.sin(k * Math.PI * 1.5)) * (1 - k) * 0.9;
          root.position.y = THREE.MathUtils.lerp(4.4, -0.02, Math.min(1, k * 1.25)) + bounce;
          root.scale.setScalar(1);
        } else if (t < 0.85) {
          root.position.y = -0.02;
          root.scale.setScalar(1);
        } else {
          const out = 1 - (t - 0.85) / 0.15;
          root.scale.setScalar(Math.max(0.001, out));
        }

        keyGroup.rotation.y = t * Math.PI * 4.5;
        keyGroup.position.y = 2.02 + Math.sin(t * Math.PI * 6) * 0.12;

        if (t >= 0.12 && t < 0.52) {
          const pk = (t - 0.12) / 0.4;
          for (let i = 0; i < puffs.length; i++) {
            const p = puffs[i];
            p.mesh.visible = true;
            p.mesh.position.set(p.vx * pk, 0.12 + Math.sin(pk * Math.PI) * 0.55, p.vz * pk);
            p.mesh.scale.setScalar(Math.max(0.01, 1 - pk));
            p.mesh.rotation.y = pk * 4;
          }
        } else {
          for (let i = 0; i < puffs.length; i++) puffs[i].mesh.visible = false;
        }
      },
    });
  }

  /**
   * Scénette 3a : Tampon officiel de la Mairie (Permis / Achat) + sceau au sol.
   */
  public spawnPermitStamp(
    mairieX: number,
    mairieZ: number,
    face: 'VERT' | 'ROUGE' | 'H' | 'X2'
  ): void {
    const root = new THREE.Group();
    const sx = mairieX;
    const sz = mairieZ - 1.95;

    const cfg =
      face === 'ROUGE'
        ? { text: 'REFUSÉ', ring: '#dc2626', fill: '#fee2e2', pad: 0xef4444 }
        : face === 'H'
          ? { text: 'GRATUIT H', ring: '#0284c7', fill: '#e0f2fe', pad: 0x38bdf8 }
          : face === 'X2'
            ? { text: 'TARIF ×2', ring: '#d97706', fill: '#fef3c7', pad: 0xf59e0b }
            : { text: 'ACCORDÉ', ring: '#059669', fill: '#d1fae5', pad: 0x10b981 };

    // 1. Luminous circular official seal printed on pavement
    const sealTex = this.createStampSealTex(cfg.text, cfg.ring, cfg.fill);
    const sealMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        map: sealTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    const seal = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(2.5, 2.5)), sealMat);
    seal.rotation.x = -Math.PI / 2;
    seal.position.y = 0.04;
    seal.renderOrder = 8;
    root.add(seal);

    // 2. Oversized 3D turned mahogany & brass stamp tool
    const stampTool = new THREE.Group();
    const mahog = this.lib.toon(0x5d2e1f);
    const brass = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.8, roughness: 0.25 });
    this.trackMat(brass);
    const padMat = this.lib.toon(cfg.pad);

    const rubber = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.86, 0.90, 0.14, 18)),
      padMat
    );
    rubber.position.y = 0.07;
    const basePlate = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.88, 0.94, 0.16, 18)),
      brass
    );
    basePlate.position.y = 0.22;
    const collar = new THREE.Mesh(
      this.trackGeo(new THREE.CylinderGeometry(0.24, 0.42, 0.28, 14)),
      mahog
    );
    collar.position.y = 0.44;
    const knob = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.38, 14, 12)),
      mahog
    );
    knob.scale.set(1, 1.35, 1);
    knob.position.y = 0.95;
    stampTool.add(rubber, basePlate, collar, knob);
    stampTool.position.y = 4.6;
    root.add(stampTool);

    root.position.set(sx, -0.02, sz);
    this.group.add(root);

    this.effects.push({
      group: root,
      elapsed: 0,
      duration: 2.25,
      update: (t) => {
        if (t < 0.18) {
          // Slam down sharply onto Mairie plaza
          const k = t / 0.18;
          stampTool.position.y = THREE.MathUtils.lerp(4.6, 0.02, k * k);
          stampTool.scale.set(1, 1, 1);
          sealMat.opacity = 0;
        } else if (t < 0.30) {
          // Brief squash impact + ink seal pops in
          const k = (t - 0.18) / 0.12;
          stampTool.position.y = 0.02;
          stampTool.scale.set(1 + Math.sin(k * Math.PI) * 0.14, 1 - Math.sin(k * Math.PI) * 0.16, 1 + Math.sin(k * Math.PI) * 0.14);
          sealMat.opacity = Math.min(0.95, k * 1.4);
          seal.scale.setScalar(0.85 + 0.15 * k);
        } else if (t < 0.48) {
          // Stamp lifts upward & fades/shrinks
          const k = (t - 0.30) / 0.18;
          stampTool.position.y = THREE.MathUtils.lerp(0.02, 3.8, k);
          stampTool.scale.setScalar(Math.max(0.001, 1 - k));
          sealMat.opacity = 0.95;
        } else {
          stampTool.visible = false;
          const out = t > 0.78 ? 1 - (t - 0.78) / 0.22 : 1;
          sealMat.opacity = Math.max(0, out * 0.92);
        }
      },
    });
  }

  /**
   * Scénette 2 : Vente aux enchères — Pupitre + marteau de commissaire-priseur + halo sur voiture enchérisseur + panneaux « À VENDRE ».
   */
  public startAuctionScene(
    podiumX: number,
    podiumZ: number,
    plotPositions: { x: number; z: number }[]
  ): void {
    this.clearAuctionRig();

    const ag = new THREE.Group();
    const mahog = this.lib.toon(0x5c2b1c);
    const felt = this.lib.toon(0x0f766e);
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      metalness: 0.78,
      roughness: 0.22,
    });
    this.trackMat(goldMat);

    // Pedestal + slanted velvet reading desk + brass trim
    const base = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.45, 0.18, 1.15)), mahog);
    base.position.y = 0.09;
    const stand = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.92, 0.88, 0.74)), mahog);
    stand.position.y = 0.62;
    stand.castShadow = true;
    this.lib.addEdges(stand, 25);

    const desk = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.38, 0.14, 0.98)), mahog);
    desk.position.y = 1.12;
    desk.castShadow = true;
    const pad = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.16, 0.04, 0.78)), felt);
    pad.position.y = 1.21;
    const block = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.24, 0.28, 0.09, 14)), mahog);
    block.position.set(0.24, 1.26, 0.08);
    const plate = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.68, 0.22, 0.05)), goldMat);
    plate.position.set(0, 0.72, 0.39);
    ag.add(base, stand, desk, pad, block, plate);

    // Articulated Gavel Pivot resting beside sounding block
    const gPivot = new THREE.Group();
    gPivot.position.set(-0.22, 1.32, 0.08);
    const handle = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.036, 0.042, 0.54, 8)), mahog);
    handle.rotation.z = Math.PI / 2;
    handle.position.x = 0.25;
    const gHead = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.34, 12)), mahog);
    gHead.rotation.x = Math.PI / 2;
    gHead.position.x = 0.48;
    const ring1 = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(0.115, 0.02, 6, 14)), goldMat);
    ring1.position.set(0.48, 0, 0.13);
    const ring2 = ring1.clone();
    ring2.position.set(0.48, 0, -0.13);
    gPivot.add(handle, gHead, ring1, ring2);
    ag.add(gPivot);

    // Expanding shockwave ring on gavel slam
    const shockMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const shock = new THREE.Mesh(this.trackGeo(new THREE.RingGeometry(0.28, 0.44, 24)), shockMat);
    shock.rotation.x = -Math.PI / 2;
    shock.position.set(0.24, 1.33, 0.08);
    shock.visible = false;
    ag.add(shock);

    ag.position.set(podiumX, -0.02, podiumZ);
    ag.scale.setScalar(0.01);
    this.group.add(ag);
    this.auctionGroup = ag;
    this.gavelPivot = gPivot;
    this.gavelShockRing = shock;
    this.gavelShockT = -1;
    this.auctionEndingTimer = -1;

    // Bidder spotlight halo ring (placed under current highest bidder's car on bid)
    const halo = new THREE.Group();
    const hMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const ringA = new THREE.Mesh(this.trackGeo(new THREE.RingGeometry(0.95, 1.24, 28)), hMat);
    ringA.rotation.x = -Math.PI / 2;
    const ringB = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(1.08, 0.055, 8, 28)), hMat);
    ringB.rotation.x = Math.PI / 2;
    ringB.position.y = 0.08;
    halo.add(ringA, ringB);
    halo.visible = false;
    this.group.add(halo);
    this.bidderHaloGroup = halo;
    this.bidderHaloMat = hMat;

    // Bright « À VENDRE » signs around the hotel plots up for auction
    this.spawnForSaleSigns(plotPositions);
  }

  public pulseAuctionBid(carX: number, carZ: number, bidderColor: number): void {
    this.gavelSwing = 1.0;
    this.gavelShockT = 0;
    if (this.bidderHaloGroup && this.bidderHaloMat) {
      this.bidderHaloGroup.visible = true;
      this.bidderHaloGroup.position.set(carX, 0.04, carZ);
      this.bidderHaloMat.color.setHex(bidderColor);
    }
  }

  public finishAuctionScene(
    wonByPlayer: boolean,
    hotelX: number,
    hotelZ: number,
    winnerColor: number | null
  ): void {
    this.gavelSwing = 1.25;
    this.gavelShockT = 0;
    this.auctionEndingTimer = 0.78;
    this.clearAuctionSigns();

    if (wonByPlayer && winnerColor !== null) {
      this.spawnPurchaseScene(hotelX, hotelZ, winnerColor, false);
    }
  }

  private clearAuctionSigns(): void {
    for (const s of this.auctionSignPosts) {
      this.group.remove(s);
      this.disposeObjectTree(s);
    }
    this.auctionSignPosts = [];
  }

  private clearAuctionRig(): void {
    this.clearAuctionSigns();
    if (this.auctionGroup) {
      this.group.remove(this.auctionGroup);
      this.disposeObjectTree(this.auctionGroup);
      this.auctionGroup = null;
    }
    if (this.bidderHaloGroup) {
      this.group.remove(this.bidderHaloGroup);
      this.disposeObjectTree(this.bidderHaloGroup);
      this.bidderHaloGroup = null;
    }
    this.gavelPivot = null;
    this.gavelShockRing = null;
    this.bidderHaloMat = null;
    this.auctionEndingTimer = -1;
  }

  /**
   * Scénette 3b : Panneaux « À VENDRE » sur un bien mis en liquidation.
   */
  public spawnForSaleSigns(plots: { x: number; z: number }[]): void {
    this.clearAuctionSigns();
    const postMat = this.lib.toon(0xe2e8f0);
    const redMat = this.lib.toon(0xdc2626);
    const tex = this.createSignTex('À VENDRE', '#dc2626', '#fef08a', '#b91c1c');
    const faceMat = this.trackMat(new THREE.MeshBasicMaterial({ map: tex }));

    plots.slice(0, 3).forEach((pl, idx) => {
      const sg = new THREE.Group();
      const post = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.04, 0.05, 1.15, 6)), postMat);
      post.position.y = 0.575;
      const sign = new THREE.Mesh(
        this.trackGeo(new THREE.BoxGeometry(1.12, 0.56, 0.07)),
        [redMat, redMat, redMat, redMat, faceMat, faceMat]
      );
      sign.position.y = 0.98;
      sign.castShadow = true;
      this.lib.addEdges(sign, 25);
      sg.add(post, sign);

      const offAng = idx * 1.4;
      sg.position.set(pl.x + Math.cos(offAng) * 0.9, -0.02, pl.z + Math.sin(offAng) * 0.9);
      sg.rotation.y = idx * 0.55 - 0.3;
      this.group.add(sg);
      this.auctionSignPosts.push(sg);
    });
  }

  /**
   * Scénette 3c : Camion de déménagement miniature + sceau FAILLITE lorsqu'un joueur est éliminé.
   */
  public spawnMovingTruck(startX: number, startZ: number, playerColor: number): void {
    const root = new THREE.Group();
    const boxMat = this.lib.toon(0xfaf5eb);
    const stripeMat = this.lib.toon(playerColor);
    const darkMat = this.lib.toon(0x1f242d);
    const glassMat = this.lib.toon(0x0f172a);
    const cardboardMat = this.lib.toon(0xc89b62);

    // Cargo van body
    const cargo = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.35, 0.88, 0.86)), boxMat);
    cargo.position.set(-0.26, 0.62, 0);
    cargo.castShadow = true;
    this.lib.addEdges(cargo, 25);

    const stripe = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.37, 0.16, 0.88)), stripeMat);
    stripe.position.set(-0.26, 0.54, 0);

    // Truck cab (+X front)
    const cab = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.62, 0.66, 0.82)), stripeMat);
    cab.position.set(0.74, 0.50, 0);
    cab.castShadow = true;
    this.lib.addEdges(cab, 25);

    const windshield = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.08, 0.30, 0.72)), glassMat);
    windshield.position.set(1.03, 0.62, 0);

    // Stack of mini cardboard moving boxes protruding on rear tailgate
    const b1 = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.28, 0.24, 0.28)), cardboardMat);
    b1.position.set(-0.88, 0.42, -0.18);
    const b2 = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.26, 0.24, 0.26)), cardboardMat);
    b2.position.set(-0.90, 0.42, 0.16);
    root.add(cargo, stripe, cab, windshield, b1, b2);

    // 4 spinning wheels
    const wheels: THREE.Mesh[] = [];
    const wGeo = this.trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 12));
    [
      [0.68, 0.18, 0.44],
      [0.68, 0.18, -0.44],
      [-0.58, 0.18, 0.44],
      [-0.58, 0.18, -0.44],
    ].forEach(([wx, wy, wz]) => {
      const w = new THREE.Mesh(wGeo, darkMat);
      w.rotation.x = Math.PI / 2;
      w.position.set(wx, wy, wz);
      root.add(w);
      wheels.push(w);
    });

    // Red "FAILLITE" overhead warning banner briefly floating above start point
    const failliteTex = this.createSignTex('FAILLITE', '#dc2626', '#fee2e2', '#991b1b');
    const fMat = this.trackMat(new THREE.MeshBasicMaterial({ map: failliteTex }));
    const fSign = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.4, 0.62, 0.06)), fMat);
    fSign.position.set(0, 1.58, 0);
    root.add(fSign);

    // Drive direction pointing outward from board center toward nearest board exit edge
    const outX = Math.abs(startX) > 2 ? Math.sign(startX) : 1;
    const outZ = Math.abs(startZ) > 2 ? Math.sign(startZ) : 1;
    const endX = outX * 26;
    const endZ = outZ * 21;
    const ang = Math.atan2(endZ - startZ, endX - startX);

    root.position.set(startX, 0.02, startZ);
    root.rotation.y = -ang;
    root.scale.setScalar(0.85);
    this.group.add(root);

    this.effects.push({
      group: root,
      elapsed: 0,
      duration: 3.6,
      update: (t, dt) => {
        const moveT = Math.max(0, (t - 0.12) / 0.88);
        const ease = moveT * moveT * (3 - 2 * moveT);
        root.position.x = THREE.MathUtils.lerp(startX, endX, ease);
        root.position.z = THREE.MathUtils.lerp(startZ, endZ, ease);
        root.position.y = 0.02 + Math.abs(Math.sin(t * 28)) * 0.025;
        for (const w of wheels) w.rotation.z -= dt * 14;
        fSign.position.y = 1.58 + Math.sin(t * 10) * 0.08;
        if (t > 0.85) {
          root.scale.setScalar(0.85 * Math.max(0.001, (1 - t) / 0.15));
        }
      },
    });
  }

  /**
   * Scénette 4 : Cérémonie du gagnant — Podium d'or devant la Mairie, feux d'artifice & pluie de confettis !
   */
  public startVictoryScene(podiumX: number, podiumZ: number): void {
    if (this.victoryActive) return;
    this.victoryActive = true;
    this.victoryTimer = 0;
    this.fireworkSpawnTimer = 0.05;
    this.podiumCenter.set(podiumX, -0.02, podiumZ);

    const pg = new THREE.Group();
    const marble = this.lib.toon(0xf8fafc);
    const velvet = this.lib.toon(0xb91c1c);
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd54f,
      metalness: 0.82,
      roughness: 0.18,
    });
    this.trackMat(goldMat);

    // Dark marble stepped plinth + red velvet carpet steps
    const step1 = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(2.05, 2.25, 0.22, 24)), marble);
    step1.position.y = 0.11;
    step1.receiveShadow = true;
    this.lib.addEdges(step1, 25);

    const carpet = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.5, 0.06, 1.3)), velvet);
    carpet.position.set(0, 0.22, 1.25);

    const goldBase = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(1.48, 1.62, 0.46, 24)), goldMat);
    goldBase.position.y = 0.45;
    goldBase.castShadow = true;
    this.lib.addEdges(goldBase, 25);

    const goldRing = new THREE.Mesh(this.trackGeo(new THREE.TorusGeometry(1.52, 0.065, 8, 28)), velvet);
    goldRing.rotation.x = Math.PI / 2;
    goldRing.position.y = 0.68;

    // Front "CHAMPION !" gold sign
    const champTex = this.createSignTex('N°1 CHAMPION', '#d97706', '#fffbeb', '#b45309');
    const cMat = this.trackMat(new THREE.MeshBasicMaterial({ map: champTex }));
    const plaque = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.22, 0.44, 0.08)), cMat);
    plaque.position.set(0, 0.46, 1.56);

    pg.add(step1, carpet, goldBase, goldRing, plaque);
    pg.position.copy(this.podiumCenter);
    pg.scale.set(1, 0.01, 1);
    this.group.add(pg);
    this.victoryGroup = pg;

    // Instanced colorful firework sparks pool
    const sparkGeo = this.trackGeo(new THREE.OctahedronGeometry(0.16, 0));
    const sparkMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    this.sparksMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, this.maxSparks);
    this.sparksMesh.frustumCulled = false;
    for (let i = 0; i < this.maxSparks; i++) {
      _dummy.scale.setScalar(0.0001);
      _dummy.updateMatrix();
      this.sparksMesh.setMatrixAt(i, _dummy.matrix);
      this.sparksMesh.setColorAt(i, _cTmp.setHex(0xffd54f));
    }
    this.sparksMesh.instanceMatrix.needsUpdate = true;
    if (this.sparksMesh.instanceColor) this.sparksMesh.instanceColor.needsUpdate = true;
    this.group.add(this.sparksMesh);

    // Instanced celebratory confetti shower
    const confGeo = this.trackGeo(new THREE.PlaneGeometry(0.22, 0.14));
    const confMat = this.trackMat(
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
    );
    this.confettiMesh = new THREE.InstancedMesh(confGeo, confMat, this.confettiCount);
    this.confettiMesh.frustumCulled = false;
    const cols = [0xffd54f, 0xef4444, 0x38bdf8, 0x34d399, 0xe879f9, 0xfb923c];
    for (let i = 0; i < this.confettiCount; i++) {
      this.confetti.push({
        x: podiumX + (Math.random() - 0.5) * 26,
        y: 2 + Math.random() * 14,
        z: podiumZ + (Math.random() - 0.5) * 20,
        vx: (Math.random() - 0.5) * 1.4,
        vy: -(1.2 + Math.random() * 1.6),
        vz: (Math.random() - 0.5) * 1.4,
        rx: Math.random() * Math.PI,
        ry: Math.random() * Math.PI,
        rz: Math.random() * Math.PI,
        scale: 0.7 + Math.random() * 0.7,
      });
      this.confettiMesh.setColorAt(i, _cTmp.setHex(cols[i % cols.length]));
    }
    if (this.confettiMesh.instanceColor) this.confettiMesh.instanceColor.needsUpdate = true;
    this.group.add(this.confettiMesh);
  }

  private spawnFireworkRocket(): void {
    const palette = [0xffd54f, 0xff4081, 0x00e5ff, 0x69f0ae, 0xff6e40, 0xba68c8];
    const colHex = palette[Math.floor(Math.random() * palette.length)];
    const rx = this.podiumCenter.x + (Math.random() - 0.5) * 18;
    const rz = this.podiumCenter.z + (Math.random() - 0.5) * 14;
    const rMesh = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.14, 8, 8)),
      this.trackMat(new THREE.MeshBasicMaterial({ color: colHex }))
    );
    rMesh.position.set(rx, 0.4, rz);
    this.group.add(rMesh);
    this.rockets.push({
      x: rx,
      y: 0.4,
      z: rz,
      vy: 9.5 + Math.random() * 4.5,
      targetY: 7.5 + Math.random() * 5.2,
      color: new THREE.Color(colHex),
      exploded: false,
      mesh: rMesh,
    });
  }

  public update(dt: number, elapsed: number): void {
    // 1. Update finite timed 3D scenes (Purchase, Stamp, Moving Truck)
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.elapsed += dt;
      const t = Math.min(1, fx.elapsed / fx.duration);
      fx.update(t, dt, elapsed);
      if (t >= 1) {
        fx.onDone?.();
        this.group.remove(fx.group);
        this.disposeObjectTree(fx.group);
        this.effects.splice(i, 1);
      }
    }

    // 2. Update active Auction Podium + Gavel strike + Bidder Halo
    if (this.auctionGroup) {
      if (this.auctionEndingTimer > 0) {
        this.auctionEndingTimer -= dt;
        if (this.auctionEndingTimer <= 0) {
          this.clearAuctionRig();
        } else if (this.auctionEndingTimer < 0.25) {
          this.auctionGroup.scale.setScalar(Math.max(0.001, this.auctionEndingTimer / 0.25));
        }
      } else {
        const curScale = this.auctionGroup.scale.x;
        const nextScale = THREE.MathUtils.damp(curScale, 1.0, 10, dt);
        this.auctionGroup.scale.setScalar(nextScale);
      }
    }

    if (this.gavelPivot && this.gavelSwing > 0) {
      this.gavelSwing = Math.max(0, this.gavelSwing - dt * 3.8);
      // Raises cleanly then snaps down sharply onto sounding block
      const s = 1 - this.gavelSwing;
      const arc = s < 0.45 ? Math.sin((s / 0.45) * (Math.PI / 2)) * 0.95 : Math.cos(((s - 0.45) / 0.55) * (Math.PI / 2)) * 0.95;
      this.gavelPivot.rotation.z = arc;
    }

    if (this.gavelShockRing && this.gavelShockT >= 0) {
      this.gavelShockT += dt * 2.2;
      if (this.gavelShockT >= 1) {
        this.gavelShockRing.visible = false;
        this.gavelShockT = -1;
      } else {
        this.gavelShockRing.visible = true;
        this.gavelShockRing.scale.setScalar(0.8 + this.gavelShockT * 3.8);
        (this.gavelShockRing.material as THREE.MeshBasicMaterial).opacity = (1 - this.gavelShockT) * 0.9;
      }
    }

    if (this.bidderHaloGroup && this.bidderHaloGroup.visible) {
      const pulse = 1 + Math.sin(elapsed * 7) * 0.1;
      this.bidderHaloGroup.scale.setScalar(pulse);
    }

    for (let i = 0; i < this.auctionSignPosts.length; i++) {
      const s = this.auctionSignPosts[i];
      s.rotation.z = Math.sin(elapsed * 3.4 + i) * 0.05;
    }

    // 3. Victory Podium + Sky Fireworks + Confetti Shower
    if (this.victoryActive && this.victoryGroup) {
      this.victoryTimer += dt;
      const rise = Math.min(1, this.victoryTimer / 0.65);
      const easeRise = 1 - Math.pow(1 - rise, 3);
      this.victoryGroup.scale.set(1, Math.max(0.01, easeRise), 1);

      this.fireworkSpawnTimer -= dt;
      if (this.fireworkSpawnTimer <= 0) {
        this.fireworkSpawnTimer = 0.55 + Math.random() * 0.45;
        this.spawnFireworkRocket();
      }

      for (let i = this.rockets.length - 1; i >= 0; i--) {
        const r = this.rockets[i];
        r.y += r.vy * dt;
        r.mesh.position.y = r.y;
        if (r.y >= r.targetY) {
          this.group.remove(r.mesh);
          this.disposeObjectTree(r.mesh);
          this.onFireworkPop?.();
          for (let k = 0; k < 22 && this.sparks.length < this.maxSparks; k++) {
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.acos(2 * Math.random() - 1);
            const spd = 2.6 + Math.random() * 3.4;
            this.sparks.push({
              x: r.x,
              y: r.y,
              z: r.z,
              vx: Math.sin(phi) * Math.cos(theta) * spd,
              vy: Math.cos(phi) * spd + 1.2,
              vz: Math.sin(phi) * Math.sin(theta) * spd,
              life: 0,
              maxLife: 1.0 + Math.random() * 0.55,
              color: r.color,
            });
          }
          this.rockets.splice(i, 1);
        }
      }

      if (this.sparksMesh) {
        for (let i = this.sparks.length - 1; i >= 0; i--) {
          const sp = this.sparks[i];
          sp.life += dt;
          sp.vy -= 4.2 * dt;
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          sp.z += sp.vz * dt;
          if (sp.life >= sp.maxLife || sp.y < 0.05) {
            this.sparks.splice(i, 1);
          }
        }
        for (let i = 0; i < this.maxSparks; i++) {
          if (i < this.sparks.length) {
            const sp = this.sparks[i];
            const k = 1 - sp.life / sp.maxLife;
            _dummy.position.set(sp.x, sp.y, sp.z);
            _dummy.rotation.set(sp.life * 6, sp.life * 4, 0);
            _dummy.scale.setScalar(Math.max(0.01, k * 1.25));
            _dummy.updateMatrix();
            this.sparksMesh.setMatrixAt(i, _dummy.matrix);
            this.sparksMesh.setColorAt(i, sp.color);
          } else {
            _dummy.scale.setScalar(0.0001);
            _dummy.updateMatrix();
            this.sparksMesh.setMatrixAt(i, _dummy.matrix);
          }
        }
        this.sparksMesh.instanceMatrix.needsUpdate = true;
        if (this.sparksMesh.instanceColor) this.sparksMesh.instanceColor.needsUpdate = true;
      }

      if (this.confettiMesh) {
        for (let i = 0; i < this.confettiCount; i++) {
          const c = this.confetti[i];
          c.x += (c.vx + Math.sin(elapsed * 3.1 + i) * 0.45) * dt;
          c.y += c.vy * dt;
          c.z += (c.vz + Math.cos(elapsed * 2.7 + i) * 0.45) * dt;
          c.rx += dt * 4.5;
          c.ry += dt * 3.8;
          c.rz += dt * 5.2;
          if (c.y < 0.05) {
            c.x = this.podiumCenter.x + (Math.random() - 0.5) * 26;
            c.y = 11 + Math.random() * 5;
            c.z = this.podiumCenter.z + (Math.random() - 0.5) * 20;
          }
          _dummy.position.set(c.x, c.y, c.z);
          _dummy.rotation.set(c.rx, c.ry, c.rz);
          _dummy.scale.setScalar(c.scale);
          _dummy.updateMatrix();
          this.confettiMesh.setMatrixAt(i, _dummy.matrix);
        }
        this.confettiMesh.instanceMatrix.needsUpdate = true;
      }
    }
  }

  public dispose(): void {
    this.clearAuctionRig();
    for (const r of this.rockets) {
      this.group.remove(r.mesh);
      this.disposeObjectTree(r.mesh);
    }
    this.rockets = [];
    this.sparks = [];
    for (const fx of this.effects) {
      this.group.remove(fx.group);
    }
    this.effects = [];
    this.disposeObjectTree(this.group);
  }
}
