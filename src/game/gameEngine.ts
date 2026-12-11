import { AudioEngine } from './audio';
import {
  BANQUE_N,
  BoardCalibration,
  buildCal,
  buildCost,
  CellType,
  H,
  HOTELS,
  HotelId,
  HotelSpec,
  LEISURE_POLYS_UV,
  MAIN_PLOT_IDX,
  maxStage,
  NW,
  PARK_COLORS,
  PLOT_ORDER,
  rentUnit,
  SLOTS_CFG,
  SlotConfig,
  stageName,
} from './constants';
import { CamMode, HotelScene3D, LightingMode } from './engine3d';

export type AIProfile = 'aggressive' | 'financial' | 'tactical' | '-';

export interface PlayerSpec {
  name: string;
  color: number;
  ai: boolean;
  prof?: AIProfile;
}

export interface PlayerState {
  id: number;
  name: string;
  color: number;
  ai: boolean;
  money: number;
  position: number;
  hotels: HotelId[];
  bankrupt: boolean;
  skip: boolean;
  prof: AIProfile;
}

export interface EstateState {
  owner: number | null;
  stage: number;
  invested: number;
  entries: number[];
}

export interface LogEntry {
  id: number;
  msg: string;
  kind: 'normal' | 'ok' | 'bad' | 'imp' | 'warn';
}

export interface ActionButton {
  id: string;
  label: string;
  variant: 'blue' | 'green' | 'red' | 'amber' | 'violet' | 'neutral';
  disabled?: boolean;
  onClick: () => void;
}

export interface ActionPanelState {
  title: string;
  text: string;
  buttons: ActionButton[];
}

export interface DiceOverlayState {
  visible: boolean;
  kind: 'normal' | 'permit';
  value: number;
  face: 'VERT' | 'ROUGE' | 'H' | 'X2';
  label: string;
}

export interface HotelInfoState {
  hotel: HotelSpec;
  estate: EstateState;
  ownerName: string;
}

export interface DebtSaleChoice {
  debtorName: string;
  debtAmount: number;
  options: {
    hotel: HotelSpec;
    stageLabel: string;
    nominalValue: number;
  }[];
}

export interface DebtSummaryModal {
  title: string;
  description: string;
  sales: string[];
  finalMoney: number;
  bankrupt: boolean;
}

export interface RentOverlayState {
  visible: boolean;
  hotelId: HotelId;
  stage: number;
  nights: number;
  unit: number;
  total: number;
  payerName: string;
  payerColor: number;
  ownerName: string;
  ownerColor: number;
}

export interface GameSnapshot {
  players: PlayerState[];
  cur: number;
  turn: number;
  over: boolean;
  winner: PlayerState | null;
  estates: Record<HotelId, EstateState>;
  boardLabels: string[];
  slots: Record<HotelId, SlotConfig[]>;
  panel: ActionPanelState | null;
  diceOverlay: DiceOverlayState;
  rentOverlay: RentOverlayState | null;
  hotelInfo: HotelInfoState | null;
  logs: LogEntry[];
  unreadLogs: number;
  toast: string | null;
  debtChoice: DebtSaleChoice | null;
  debtSummary: DebtSummaryModal | null;
  camMode: CamMode;
  autoFollow: boolean;
  lightingMode: LightingMode;
  nightMode: boolean;
  muted: boolean;
}

interface AuctionState {
  seq: number;
  h: HotelSpec;
  base: number;
  debtor: PlayerState;
  cb: (winner: PlayerState | null, price: number) => void;
  bidders: PlayerState[];
  active: number[];
  idx: number;
  current: number;
  last: number | null;
  step: number;
  rounds: number;
}

export class GameEngine {
  public cal: BoardCalibration;
  public g3: HotelScene3D;
  public au = new AudioEngine();

  private players: PlayerState[] = [];
  private cur = 0;
  private turn = 1;
  private over = false;
  private winner: PlayerState | null = null;
  private startCount = 0;
  private estates = {} as Record<HotelId, EstateState>;
  private board: { i: number; type: string; label: string; sides: HotelId[] }[] = [];
  private slots = {} as Record<HotelId, SlotConfig[]>;
  private placement: {
    hid: HotelId;
    idx: number;
    fromMairie: boolean;
    free: SlotConfig[];
  } | null = null;
  private mairieCrossed = false;
  private mairieUsed = new Set<HotelId>();
  private refused: HotelId[] = [];
  private pendingBuyback: { hid: HotelId; by: number } | null = null;
  private auc: AuctionState | null = null;
  private aucSeq = 0;
  private dice = 0;
  private dieToken = 0;
  private debtSalesLog: string[] = [];
  private afterDebt: (() => void) | null = null;

  private panel: ActionPanelState | null = null;
  private diceOverlay: DiceOverlayState = {
    visible: false,
    kind: 'normal',
    value: 1,
    face: 'VERT',
    label: '',
  };
  private hotelInfo: HotelInfoState | null = null;
  private hotelInfoTimer: number | null = null;
  private rentOverlay: RentOverlayState | null = null;
  private rentCallback: (() => void) | null = null;
  private rentTimer: number | null = null;
  private logs: LogEntry[] = [];
  private logSeq = 0;
  private unreadLogs = 0;
  private drawerOpen = false;
  private toastMsg: string | null = null;
  private toastTimer: number | null = null;
  private debtChoice: DebtSaleChoice | null = null;
  private debtSummary: DebtSummaryModal | null = null;
  private lightingMode: LightingMode = 'auto';

  private timers: number[] = [];
  private disposed = false;
  private onUpdate: (snap: GameSnapshot) => void;

  constructor(
    canvas: HTMLCanvasElement,
    onUpdate: (snap: GameSnapshot) => void
  ) {
    this.onUpdate = onUpdate;
    this.cal = buildCal();
    this.g3 = new HotelScene3D(canvas, {
      onClickWorld: (x, z) => this.clickWorld(x, z),
      onModeChange: () => this.emit(),
      onFireworkPop: () => this.au.firework(),
    });
  }

  private emit(): void {
    if (this.disposed) return;
    this.onUpdate({
      players: this.players.map((p) => ({ ...p, hotels: [...p.hotels] })),
      cur: this.cur,
      turn: this.turn,
      over: this.over,
      winner: this.winner ? { ...this.winner } : null,
      estates: Object.fromEntries(
        Object.entries(this.estates).map(([k, v]) => [k, { ...v, entries: [...v.entries] }])
      ) as Record<HotelId, EstateState>,
      boardLabels: this.board.map((c) => c.label),
      slots: this.slots,
      panel: this.panel,
      diceOverlay: { ...this.diceOverlay },
      rentOverlay: this.rentOverlay ? { ...this.rentOverlay } : null,
      hotelInfo: this.hotelInfo
        ? { ...this.hotelInfo, estate: { ...this.hotelInfo.estate } }
        : null,
      logs: [...this.logs],
      unreadLogs: this.unreadLogs,
      toast: this.toastMsg,
      debtChoice: this.debtChoice,
      debtSummary: this.debtSummary,
      camMode: this.g3.mode,
      autoFollow: this.g3.autoFollow,
      lightingMode: this.lightingMode,
      nightMode: this.lightingMode === 'night',
      muted: this.au.muted,
    });
  }

  private later(ms: number, fn: () => void): void {
    const id = window.setTimeout(() => {
      const idx = this.timers.indexOf(id);
      if (idx >= 0) this.timers.splice(idx, 1);
      if (this.disposed) return;
      try {
        fn();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.log(`Erreur interne : ${msg}`, 'bad');
        this.recover();
      }
    }, ms);
    this.timers.push(id);
  }

  private recover(): void {
    this.dieToken++;
    this.panel = null;
    this.g3.clearSlotMarkers();
    if (this.placement) {
      this.placement = null;
    }
    this.g3.restoreCam();
    this.diceOverlay.visible = false;
    if (this.rentTimer) {
      window.clearTimeout(this.rentTimer);
      this.rentTimer = null;
    }
    this.rentOverlay = null;
    this.rentCallback = null;
    this.emit();
    if (this.auc) {
      this.auctionTick();
      return;
    }
    if (this.checkVictory()) {
      return;
    }
    const p = this.P();
    if (!p) return;
    if (p.bankrupt) {
      this.endTurn();
      return;
    }
    if (p.ai) this.later(800, () => this.aiTurn());
    else this.turnPanel();
  }

  public start(
    specs: PlayerSpec[],
    money: number,
    camMode: CamMode,
    boardImageUrl: string | null
  ): void {
    this.startCount = specs.length;
    HOTELS.forEach((h) => {
      this.estates[h.id] = { owner: null, stage: 0, invested: 0, entries: [] };
    });

    const mainIdx = { ...MAIN_PLOT_IDX };
    this.g3.mainIdx = mainIdx;

    this.board = this.cal.types.map((t, i) => ({
      i,
      type: t.type,
      label: t.label,
      sides: this.cal.sides[i] || [],
    }));
    this.board.forEach((c) => {
      if (c.type === CellType.ACHAT && c.sides.length) {
        c.label = `ACHAT ${H(c.sides[0]).name.toUpperCase()}`;
      }
    });

    this.slots = this.cal.slots;
    this.players = specs.map((s, i) => ({
      id: i,
      name: s.name,
      color: s.color,
      ai: s.ai,
      money,
      position: -1,
      hotels: [],
      bankrupt: false,
      skip: false,
      prof: s.prof ?? '-',
    }));

    const used: number[] = [];
    const stallIdx: number[] = [];
    this.players.forEach((p, i) => {
      let si = PARK_COLORS.indexOf(p.color);
      if (si < 0 || used.includes(si)) {
        si = 0;
        while (used.includes(si)) si++;
      }
      used.push(si);
      stallIdx[i] = si;
    });
    this.g3.stallIdx = stallIdx;

    this.g3.init(this.cal, boardImageUrl);
    HOTELS.forEach((h) => this.g3.hotel3(h.id, 0, [], null, false));
    this.players.forEach((p, i) => this.g3.car(i, p.color, -1 - i));

    const st = this.cal.stalls;
    const pcx = st.reduce((s, p) => s + p.x, 0) / st.length;
    const pcz = st.reduce((s, p) => s + p.z, 0) / st.length;
    this.g3.tx = pcx;
    this.g3.tz = pcz;
    this.g3.dist = 17;
    this.g3.hgt = 11.5;
    this.g3.autoFollow = true;
    this.g3.setCamMode(camMode);
    this.g3.setLightingMode(this.lightingMode);
    this.g3.setActivePlayer(0);

    this.au.init();
    this.log(`Partie lancée — ${this.cal.M} cases`, 'imp');
    this.players.forEach((p, i) => {
      this.log(
        `${p.name} démarre au parking ${['jaune', 'vert', 'bleu', 'rouge'][stallIdx[i]]}`,
        'imp'
      );
    });
    this.turnPanel();
    this.showToast('Auto-suivi actif : la caméra suit la voiture active', 4500);
    if (this.players[0].ai) {
      this.later(900, () => this.aiTurn());
    }
  }

  private P(): PlayerState {
    return this.players[this.cur];
  }

  private E(hid: HotelId): EstateState {
    return this.estates[hid];
  }

  private alive(): number {
    return this.players.filter((p) => !p.bankrupt).length;
  }

  public posLabel(p: PlayerState): string {
    return p.position < 0 ? 'Parking Départ' : this.board[p.position].label;
  }

  public setDrawerOpen(open: boolean): void {
    this.drawerOpen = open;
    if (open) {
      this.unreadLogs = 0;
    }
    this.emit();
  }

  public cycleLightingMode(): void {
    const order: LightingMode[] = ['auto', 'day', 'night'];
    this.lightingMode = order[(order.indexOf(this.lightingMode) + 1) % order.length];
    this.g3.setLightingMode(this.lightingMode);
    const msg =
      this.lightingMode === 'auto'
        ? 'Cycle Jour / Crépuscule / Néon automatique activé'
        : this.lightingMode === 'day'
          ? 'Ambiance Soleil Vintage fixe'
          : 'Ambiance Soirée Néon fixe';
    this.showToast(msg, 2800);
    this.emit();
  }

  public toggleNightMode(): void {
    this.cycleLightingMode();
  }

  public toggleMute(): void {
    this.au.muted = !this.au.muted;
    this.emit();
  }

  public setCamMode(mode: CamMode): void {
    this.g3.setCamMode(mode);
    this.emit();
  }

  public toggleAutoFollow(): void {
    this.g3.autoFollow = !this.g3.autoFollow;
    this.showToast(
      this.g3.autoFollow
        ? 'Auto-suivi activé : caméra centrée sur le joueur actif'
        : 'Caméra libre : glissez pour explorer le plateau',
      3200
    );
    this.emit();
  }

  public zoomCam(delta: number): void {
    this.g3.zoom(delta);
  }

  public homeCam(): void {
    this.g3.home();
    this.emit();
  }

  private log(msg: string, kind: LogEntry['kind'] = 'normal'): void {
    this.logs.unshift({ id: ++this.logSeq, msg, kind });
    if (this.logs.length > 80) this.logs.pop();
    if (!this.drawerOpen) this.unreadLogs++;
    this.emit();
  }

  public showToast(msg: string, ms = 4000): void {
    this.toastMsg = msg;
    this.emit();
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastMsg = null;
      this.emit();
    }, ms);
  }

  private turnPanel(): void {
    const p = this.P();
    this.mairieUsed = new Set();
    this.refused = [];
    this.pendingBuyback = null;
    this.g3.clearSlotMarkers();
    if (this.placement) {
      this.placement = null;
      this.g3.restoreCam();
    }
    this.g3.focusCar(this.cur);

    if (p.ai) {
      this.panel = null;
      this.emit();
      return;
    }

    this.panel = {
      title: `${p.name}`,
      text: `${p.money.toLocaleString('fr-FR')} € · ${this.posLabel(p)}`,
      buttons: [
        {
          id: 'roll',
          label: 'Lancer le dé',
          variant: 'blue',
          onClick: () => this.roll(),
        },
      ],
    };
    this.emit();
  }

  private showDie(val: number, label: string, cb: () => void): void {
    this.diceOverlay = {
      visible: true,
      kind: 'normal',
      value: val,
      face: 'VERT',
      label,
    };
    this.emit();
    this.g3.spinDice();
    this.au.dice();
    this.later(1350, () => {
      this.diceOverlay.visible = false;
      this.emit();
      cb();
    });
  }

  private showPermitDie(
    face: 'VERT' | 'ROUGE' | 'H' | 'X2',
    label: string,
    cb: () => void
  ): void {
    this.diceOverlay = {
      visible: true,
      kind: 'permit',
      value: 1,
      face,
      label,
    };
    this.emit();
    this.g3.spinDice();
    this.au.dice();
    this.later(1350, () => {
      this.diceOverlay.visible = false;
      this.emit();
      cb();
    });
  }

  private rollSpecial(
    label: string,
    cb: (mult: number, face: 'VERT' | 'ROUGE' | 'H' | 'X2') => void
  ): void {
    const faces: ('VERT' | 'ROUGE' | 'H' | 'X2')[] = [
      'VERT',
      'VERT',
      'VERT',
      'ROUGE',
      'H',
      'X2',
    ];
    const d = faces[Math.floor(Math.random() * 6)];
    const token = ++this.dieToken;
    const faceLabel = d === 'VERT' ? 'VERT (Accordé)' : d === 'ROUGE' ? 'ROUGE (Refusé)' : d === 'H' ? 'H (Gratuit)' : '×2 (Double)';
    this.showPermitDie(d, `${label} : ${faceLabel}`, () => {
      if (token !== this.dieToken) return;
      const mult = d === 'ROUGE' ? -1 : d === 'H' ? 0 : d === 'X2' ? 2 : 1;
      const stampPos = this.g3.triggerPermitStamp(d);
      this.au.stamp(d !== 'ROUGE');
      this.g3.cutToWorld(stampPos.x, stampPos.z + 0.5, 10.6, 6.8);
      this.later(820, () => {
        if (token !== this.dieToken) return;
        this.g3.restoreCam();
        cb(mult, d);
      });
    });
  }

  public roll(): void {
    if (this.P().ai || this.over) return;
    this.panel = null;
    this.dice = 1 + Math.floor(Math.random() * 6);
    this.showDie(this.dice, `Dé de déplacement : ${this.dice}`, () => this.move(this.dice));
  }

  private crossedLine(oldPos: number, newPos: number, after: number): boolean {
    const M = this.board.length;
    const target = (after + 1) % M;
    let k = oldPos;
    for (let s = 0; s < M; s++) {
      k = (k + 1 + M) % M;
      if (k === target) return true;
      if (k === newPos) break;
    }
    return false;
  }

  private move(n: number): void {
    const p = this.P();
    const fromPark = p.position < 0;
    const M = this.board.length;
    const old = fromPark ? -1 : p.position;
    let np = fromPark ? (n - 1) % M : (old + n) % M;
    let guard = 0;
    while (
      this.players.some((q, i) => i !== this.cur && !q.bankrupt && q.position === np) &&
      guard < M
    ) {
      np = (np + 1) % M;
      guard++;
    }
    if (np !== (fromPark ? (n - 1) % M : (old + n) % M)) {
      this.log('Case occupée : avancé à la case libre suivante', 'warn');
      this.au.horn();
    }

    this.mairieCrossed = false;
    for (const L of this.cal.lines) {
      if (this.crossedLine(old, np, L.after)) {
        if (L.kind === 'bank') {
          if (!(this.alive() <= 2 && this.startCount > 2)) {
            p.money += 2000;
            this.log(`${p.name} reçoit +2 000 € (ligne Banque)`, 'ok');
            this.au.cash();
            const bankW = NW(BANQUE_N[0], BANQUE_N[1]);
            this.g3.spawnCashBurst(bankW, this.cal.centers[np]);
          } else {
            this.log('Redevance Banque suspendue (2 joueurs restants)', 'warn');
          }
        } else {
          this.mairieCrossed = true;
        }
      }
    }

    this.g3.moveCar(this.cur, fromPark ? 0 : old, np, 900, fromPark);
    this.emit();

    this.later(fromPark ? 1250 : 950, () => {
      p.position = np;
      this.g3.placeCarOnCell(this.cur, np);
      this.land(np, old);
    });
  }

  private rentDueAt(idx: number, p: PlayerState): HotelSpec | null {
    for (const h of HOTELS) {
      const e = this.E(h.id);
      if (e.owner === null || e.owner === p.id || e.stage < 1) continue;
      if (e.entries.includes(idx)) return h;
    }
    return null;
  }

  private land(idx: number, old: number): void {
    const p = this.P();
    const cell = this.board[idx];
    this.g3.hl(idx, true);
    this.later(700, () => this.g3.hl(idx, false));
    this.log(`${p.name} arrive sur ${cell.label}`, 'imp');

    if (!this.mairieCrossed) {
      for (const L of this.cal.lines) {
        if (L.kind === 'mairie' && this.crossedLine(old, idx, L.after)) {
          this.mairieCrossed = true;
          break;
        }
      }
    }

    if (this.mairieCrossed) {
      this.mairieCrossed = false;
      const elig = HOTELS.filter((h) => {
        const e = this.E(h.id);
        return e.owner === p.id && e.stage >= 1;
      });
      if (elig.length) {
        this.log("Ligne Mairie franchie : droit d'achat d'entrées", 'imp');
        if (p.ai) {
          if (this.aiMairieLine(elig)) return;
          this.resolveLand(idx, p);
        } else {
          this.showToast('Ligne Mairie : vous pouvez acheter des entrées');
          this.showMairiePanel(idx);
          return;
        }
      } else {
        this.log('Ligne Mairie : aucun hôtel bâti pour poser une entrée', 'warn');
        this.showToast('Ligne Mairie : aucun hôtel bâti (entrées impossibles)');
      }
    }

    this.resolveLand(idx, p);
  }

  private continueAction(idx: number, p: PlayerState): void {
    const pid = p.id;
    if (p.ai) {
      this.later(700, () => {
        if (this.over || this.cur !== pid || !this.players[pid].ai) return;
        this.aiAct();
      });
    } else {
      this.later(380, () => {
        if (this.over || this.cur !== pid || this.players[pid].ai) return;
        this.effect(this.board[idx], p);
      });
    }
  }

  private freeSlots(hid: HotelId): SlotConfig[] {
    return (this.slots[hid] || []).filter((s) => !this.entryAt(s.c));
  }

  private entryAt(ci: number): boolean {
    return HOTELS.some((h) => this.E(h.id).entries.includes(ci));
  }

  private showMairiePanel(idx: number): void {
    const p = this.P();
    const opts = HOTELS.filter((h) => {
      const e = this.E(h.id);
      return (
        e.owner === p.id &&
        e.stage >= 1 &&
        !this.mairieUsed.has(h.id) &&
        this.freeSlots(h.id).length > 0
      );
    });

    if (!opts.length) {
      this.showToast('Aucune entrée disponible à acheter ce tour');
      this.resolveLand(idx, p);
      return;
    }

    const buttons: ActionButton[] = opts.map((h) => ({
      id: `mairie_${h.id}`,
      label: `${h.name} (${h.entry} €)`,
      variant: 'blue',
      disabled: p.money < h.entry,
      onClick: () => this.startPlacement(h.id, idx, true),
    }));
    buttons.push({
      id: 'mairie_continue',
      label: 'Continuer',
      variant: 'neutral',
      onClick: () => this.resolveLand(idx, this.P()),
    });

    this.panel = {
      title: 'Ligne Mairie — Acheter des entrées',
      text: 'Vous pouvez acheter une borne par hôtel déjà bâti.',
      buttons,
    };
    this.emit();
  }

  private startPlacement(hid: HotelId, idx: number, fromMairie: boolean): void {
    const e = this.E(hid);
    const p = this.P();
    if (e.owner !== p.id || e.stage < 1) {
      this.resolveLand(idx, p);
      return;
    }
    const free = this.freeSlots(hid);
    if (!free.length) {
      this.resolveLand(idx, p);
      return;
    }

    this.placement = { hid, idx, fromMairie, free };
    const zs = this.cal.plotsW[hid];
    const cx = zs.reduce((s, q) => s + q.x, 0) / zs.length;
    const cz = zs.reduce((s, q) => s + q.z, 0) / zs.length;
    this.g3.topView(cx, cz, 15);
    this.g3.showSlotMarkers(free);

    const buttons: ActionButton[] = free.map((s) => ({
      id: `slot_${s.c}`,
      label: `Case ${s.c + 1}`,
      variant: 'amber',
      onClick: () => this.placeEntry(hid, s.c, idx, fromMairie),
    }));
    buttons.push({
      id: 'cancel_slot',
      label: 'Annuler',
      variant: 'neutral',
      onClick: () => this.cancelPlacement(true, idx, fromMairie),
    });

    this.panel = {
      title: `${H(hid).name} — Choisir une borne`,
      text: 'Touchez une marque jaune sur le plateau ou sélectionnez la case ci-dessous.',
      buttons,
    };
    this.emit();
  }

  private cancelPlacement(back: boolean, idx: number, fromMairie: boolean): void {
    this.g3.clearSlotMarkers();
    if (this.placement) {
      this.placement = null;
      this.g3.restoreCam();
    }
    if (back && fromMairie) this.showMairiePanel(idx);
    else if (back && !fromMairie) this.endTurn();
  }

  private placeEntry(hid: HotelId, ci: number, idx: number, fromMairie: boolean): void {
    const h = H(hid);
    const e = this.E(hid);
    const p = this.P();
    if (e.owner !== p.id || e.stage < 1) {
      this.endTurn();
      return;
    }

    this.g3.clearSlotMarkers();
    this.placement = null;
    this.g3.restoreCam();

    if (fromMairie) {
      p.money -= h.entry;
      this.mairieUsed.add(hid);
      if (this.settle(p)) return;
    }
    e.entries.push(ci);
    this.au.build();
    this.log(`${p.name} pose une entrée à ${h.name} (case ${ci + 1})`, 'ok');
    this.g3.hotel3(hid, e.stage, e.entries, p.color, false);
    this.emit();

    if (fromMairie) {
      if (!p.ai) this.showMairiePanel(idx);
    } else {
      this.endTurn();
    }
  }

  private resolveLand(idx: number, p: PlayerState): void {
    const rh = this.rentDueAt(idx, p);
    if (rh) {
      this.payRent(rh, p, () => this.continueAction(idx, p));
      return;
    }
    this.continueAction(idx, p);
  }

  public dismissRentOverlay(): void {
    const cb = this.rentCallback;
    if (cb) cb();
  }

  private payRent(h: HotelSpec, p: PlayerState, after?: () => void): void {
    const e = this.E(h.id);
    if (e.owner === null) return;
    const own = this.players[e.owner];
    const d = 1 + Math.floor(Math.random() * 6);
    const unit = rentUnit(h, e.stage);
    const total = unit * d;

    this.showDie(d, `Dé de nuitée : ${d} nuit${d > 1 ? 's' : ''} (${h.name})`, () => {
      this.log(`${p.name} paie ${total.toLocaleString('fr-FR')} € de nuitée à ${own.name}`, 'warn');
      p.money -= total;
      own.money += total;
      this.au.cash();
      this.g3.spawnCashBurst(this.g3.getCarWorldPos(p.id), this.g3.getCarWorldPos(own.id));
      this.rentOverlay = {
        visible: true,
        hotelId: h.id,
        stage: e.stage,
        nights: d,
        unit,
        total,
        payerName: p.name,
        payerColor: p.color,
        ownerName: own.name,
        ownerColor: own.color,
      };
      this.emit();

      const finishRent = () => {
        if (this.rentTimer) {
          window.clearTimeout(this.rentTimer);
          this.rentTimer = null;
        }
        this.rentOverlay = null;
        this.rentCallback = null;
        this.emit();
        if (this.settle(p)) return;
        if (after) after();
        else this.endTurn();
      };

      this.rentCallback = finishRent;
      this.rentTimer = window.setTimeout(finishRent, 2800);
    });
  }

  private effect(cell: { i: number; type: string; label: string; sides: HotelId[] }, p: PlayerState): void {
    switch (cell.type) {
      case CellType.ACHAT: {
        const sides = cell.sides || [];
        const usable = sides
          .map((hid) => ({ hid, e: this.E(hid) }))
          .filter(
            (o) =>
              o.e.owner === null ||
              (o.e.owner !== p.id && o.e.stage === 0 && !this.refused.includes(o.hid))
          );
        if (!usable.length) {
          this.endTurn();
          return;
        }

        const buttons: ActionButton[] = usable.map((o) => {
          const h = H(o.hid);
          if (o.e.owner === null) {
            return {
              id: `buy_${o.hid}`,
              label: `Acheter ${h.name} (${h.terrain.toLocaleString('fr-FR')} €)`,
              variant: 'green',
              disabled: p.money < h.terrain,
              onClick: () => this.tryBuy(o.hid),
            };
          }
          const price = Math.round(h.terrain / 2);
          return {
            id: `buyback_${o.hid}`,
            label: `Proposer rachat ${h.name} (${price.toLocaleString('fr-FR')} €)`,
            variant: 'amber',
            disabled: p.money < price,
            onClick: () => this.offerBuyback(o.hid),
          };
        });
        buttons.push({
          id: 'pass',
          label: 'Passer',
          variant: 'red',
          onClick: () => this.endTurn(),
        });

        this.panel = {
          title: cell.label,
          text: "Achat soumis au dé noir (Vert, Rouge, H gratuit, ×2). Rachat d'un terrain nu à moitié prix avec accord du propriétaire.",
          buttons,
        };
        this.emit();
        break;
      }

      case CellType.PERMIS: {
        // Keep exact informational behavior requested by user
        const owned = HOTELS.filter((h) => this.E(h.id).owner === p.id);
        const buildable = owned.filter((h) => this.E(h.id).stage < 1 + h.ann.length);
        const leisureable = owned.filter((h) => this.E(h.id).stage === 1 + h.ann.length);

        const buttons: ActionButton[] = [];
        buildable.forEach((h) => {
          const e = this.E(h.id);
          buttons.push({
            id: `permis_${h.id}`,
            label: `${h.name} → ${stageName(h, e.stage + 1)} (${buildCost(h, e.stage).toLocaleString('fr-FR')} €)`,
            variant: 'amber',
            onClick: () => this.permisRoll(h.id),
          });
        });
        leisureable.forEach((h) => {
          buttons.push({
            id: `leisure_${h.id}`,
            label: `${h.name} : Base de loisirs (${h.leisure.toLocaleString('fr-FR')} €, sans dé)`,
            variant: 'green',
            disabled: p.money < h.leisure,
            onClick: () => this.doBuild(h.id, 1),
          });
        });
        buttons.push({
          id: 'pass',
          label: 'Passer',
          variant: 'red',
          onClick: () => this.endTurn(),
        });

        this.panel = {
          title: cell.label,
          text:
            buildable.length || leisureable.length
              ? 'Une seule construction ce tour, sur vos terrains.'
              : 'Aucun bâtiment constructible actuellement sur vos terrains.',
          buttons,
        };
        this.emit();
        break;
      }

      case CellType.CONSTR: {
        const owned = HOTELS.filter(
          (h) => this.E(h.id).owner === p.id && this.E(h.id).stage < maxStage(h)
        );
        if (!owned.length) {
          this.endTurn();
          return;
        }
        const buttons: ActionButton[] = owned.map((h) => {
          const e = this.E(h.id);
          return {
            id: `freebuild_${h.id}`,
            label: `${h.name} → ${stageName(h, e.stage + 1)} (0 €)`,
            variant: 'green',
            onClick: () => this.doBuild(h.id, 0),
          };
        });
        buttons.push({
          id: 'pass',
          label: 'Passer',
          variant: 'red',
          onClick: () => this.endTurn(),
        });

        this.panel = {
          title: cell.label,
          text: 'Construction gratuite : choisissez un bâtiment sur vos terrains.',
          buttons,
        };
        this.emit();
        break;
      }

      case CellType.ENTREE: {
        const owned = HOTELS.filter((h) => {
          const e = this.E(h.id);
          return e.owner === p.id && e.stage >= 1 && this.freeSlots(h.id).length > 0;
        });
        if (!owned.length) {
          this.log('Entrée gratuite perdue (aucun hôtel bâti ou créneaux pleins)', 'warn');
          this.endTurn();
          return;
        }
        const buttons: ActionButton[] = owned.map((h) => ({
          id: `free_ent_${h.id}`,
          label: h.name,
          variant: 'blue',
          onClick: () => this.startPlacement(h.id, -1, false),
        }));
        buttons.push({
          id: 'pass',
          label: 'Passer',
          variant: 'red',
          onClick: () => this.endTurn(),
        });
        this.panel = {
          title: cell.label,
          text: 'Choisissez un hôtel pour poser une borne gratuite.',
          buttons,
        };
        this.emit();
        break;
      }

      default:
        this.endTurn();
    }
  }

  private tryBuy(hid: HotelId): void {
    const p = this.P();
    const e = this.E(hid);
    const h = H(hid);
    if (e.owner !== null) {
      this.log('Terrain déjà vendu', 'warn');
      this.endTurn();
      return;
    }
    this.panel = null;
    this.emit();

    // Keep black special die on purchase as requested by the user
    this.rollSpecial(`Dé d'achat (${h.name})`, (mult, face) => {
      if (face === 'ROUGE' || mult < 0) {
        this.au.err();
        this.log(`Achat de ${h.name} refusé (face rouge)`, 'bad');
        this.showToast('Face rouge : achat annulé');
        this.endTurn();
        return;
      }
      const price = h.terrain * mult;
      if (face === 'H') this.log(`Face H : terrain ${h.name} gratuit !`, 'ok');
      if (face === 'X2')
        this.log(`Face ×2 : terrain ${h.name} à prix double (${price.toLocaleString('fr-FR')} €)`, 'warn');
      this.finishBuy(hid, price);
    });
  }

  private finishBuy(hid: HotelId, price: number): void {
    const e = this.E(hid);
    const h = H(hid);
    const p = this.P();
    if (e.owner !== null) {
      this.endTurn();
      return;
    }
    this.panel = null;
    p.money -= price;
    e.owner = p.id;
    e.invested += price;
    if (!p.hotels.includes(hid)) p.hotels.push(hid);
    this.au.build();
    this.au.sold();
    this.log(`${p.name} achète ${h.name} (-${price.toLocaleString('fr-FR')} €)`, 'ok');
    this.g3.hotel3(hid, 0, e.entries, p.color, false);
    const pt = this.g3.triggerPurchaseScene(hid, p.color, false);
    this.g3.cutToWorld(pt.x, pt.z, 14.5, 8.8);
    this.emit();
    this.later(1050, () => {
      this.g3.restoreCam();
      this.emit();
      if (this.settle(p)) return;
      this.endTurn();
    });
  }

  private offerBuyback(hid: HotelId): void {
    const p = this.P();
    const e = this.E(hid);
    const h = H(hid);
    if (e.owner === null || e.owner === p.id || e.stage !== 0) {
      this.endTurn();
      return;
    }
    const owner = this.players[e.owner];
    const price = Math.round(h.terrain / 2);
    this.panel = null;
    this.pendingBuyback = { hid, by: p.id };
    this.log(
      `${p.name} propose le rachat de ${h.name} à ${owner.name} pour ${price.toLocaleString('fr-FR')} €`,
      'imp'
    );

    if (owner.ai) {
      this.later(900, () => {
        if (!this.pendingBuyback || this.pendingBuyback.hid !== hid) return;
        if (this.aiAcceptBuyback(owner)) {
          this.log(`${owner.name} accepte de vendre ${h.name}`, 'ok');
          this.executeBuyback(hid, price);
        } else {
          this.log(`${owner.name} refuse de vendre ${h.name}`, 'warn');
          this.showToast(`${owner.name} refuse de vendre ${h.name}`);
          this.afterRefusal(hid);
        }
      });
    } else {
      this.panel = {
        title: `Offre de rachat — ${h.name}`,
        text: `${p.name} propose ${price.toLocaleString('fr-FR')} € pour votre terrain nu. ${owner.name}, acceptez-vous ?`,
        buttons: [
          {
            id: 'acc_bb',
            label: `Accepter (${price.toLocaleString('fr-FR')} €)`,
            variant: 'green',
            onClick: () => {
              this.pendingBuyback = null;
              this.executeBuyback(hid, price);
            },
          },
          {
            id: 'ref_bb',
            label: 'Refuser',
            variant: 'red',
            onClick: () => {
              this.pendingBuyback = null;
              this.log(`${owner.name} refuse le rachat de ${h.name}`, 'warn');
              this.showToast(`${owner.name} refuse de vendre ${h.name}`);
              this.afterRefusal(hid);
            },
          },
        ],
      };
      this.emit();
    }
  }

  private aiAcceptBuyback(owner: PlayerState): boolean {
    const unbuilt = HOTELS.filter((h2) => {
      const e2 = this.E(h2.id);
      return e2.owner === owner.id && e2.stage === 0;
    }).length;
    if (owner.money < 2500) return true;
    if (unbuilt >= 2 && Math.random() < 0.35) return true;
    if (owner.prof === 'financial' && Math.random() < 0.2) return true;
    return false;
  }

  private afterRefusal(hid: HotelId): void {
    this.refused.push(hid);
    const p = this.P();
    if (p.ai) {
      this.endTurn();
      return;
    }
    this.effect(this.board[p.position], p);
  }

  private executeBuyback(hid: HotelId, price: number): void {
    const e = this.E(hid);
    const h = H(hid);
    const p = this.P();
    if (e.owner === null) return;
    const owner = this.players[e.owner];
    owner.money += price;
    p.money -= price;
    e.owner = p.id;
    e.invested = price;
    owner.hotels = owner.hotels.filter((x) => x !== hid);
    if (!p.hotels.includes(hid)) p.hotels.push(hid);
    this.pendingBuyback = null;
    this.panel = null;
    this.au.cash();
    this.au.sold();
    this.log(`${p.name} rachète ${h.name} à ${owner.name} (${price.toLocaleString('fr-FR')} €)`, 'ok');
    this.g3.hotel3(hid, 0, e.entries, p.color, false);
    const pt = this.g3.triggerPurchaseScene(hid, p.color, true);
    this.g3.cutToWorld(pt.x, pt.z, 14.5, 8.8);
    this.emit();
    this.later(1050, () => {
      this.g3.restoreCam();
      this.emit();
      if (this.settle(p)) return;
      this.endTurn();
    });
  }

  private permisRoll(hid: HotelId): void {
    const p = this.P();
    const e = this.E(hid);
    const h = H(hid);
    if (e.owner !== p.id || e.stage >= maxStage(h)) {
      this.endTurn();
      return;
    }
    this.panel = null;
    this.emit();

    this.rollSpecial(`Dé de permis (${h.name})`, (mult, face) => {
      if (face === 'ROUGE' || mult < 0) {
        this.au.err();
        this.log(`Permis refusé (face rouge) pour ${h.name}`, 'bad');
        this.showToast('Face rouge : construction annulée');
        this.endTurn();
        return;
      }
      if (face === 'H') this.log('Construction gratuite (face H)', 'ok');
      if (face === 'X2') this.log('Prix doublé (face ×2)', 'warn');
      this.doBuild(hid, mult);
    });
  }

  private getBuildCutawayTarget(hid: HotelId, stage: number): { x: number; z: number; dist: number; hgt: number } {
    const h = H(hid);
    const isLeisure = stage > 1 + h.ann.length;
    const allPlots = this.cal.plotsW[hid] ?? [];
    const avgX = allPlots.length ? allPlots.reduce((s, p) => s + p.x, 0) / allPlots.length : 0;
    const avgZ = allPlots.length ? allPlots.reduce((s, p) => s + p.z, 0) / allPlots.length : 0;

    if (isLeisure) {
      const polyPts = LEISURE_POLYS_UV[hid].map(([u, v]) => NW(u, v));
      const cx = polyPts.reduce((s, q) => s + q.x, 0) / polyPts.length;
      const cz = polyPts.reduce((s, q) => s + q.z, 0) / polyPts.length;
      return {
        x: cx * 0.72 + avgX * 0.28,
        z: cz * 0.72 + avgZ * 0.28,
        dist: 15.8,
        hgt: 10.2,
      };
    }
    const order = PLOT_ORDER[hid] || [0];
    const plotIdx = order[Math.max(0, stage - 1)] ?? 0;
    const pl = allPlots[plotIdx] ?? allPlots[0];
    return {
      x: pl.x * 0.65 + avgX * 0.35,
      z: pl.z * 0.65 + avgZ * 0.35,
      dist: 16.5,
      hgt: 10.6,
    };
  }

  private doBuild(hid: HotelId, mult: number): void {
    const h = H(hid);
    const e = this.E(hid);
    const p = this.P();
    if (e.owner !== p.id || e.stage >= maxStage(h)) {
      this.endTurn();
      return;
    }
    const cost = buildCost(h, e.stage) * mult;
    p.money -= cost;
    e.stage++;
    e.invested += cost;
    this.panel = null;
    this.au.build();
    const stName = stageName(h, e.stage);
    this.log(`${p.name} : ${h.name} → ${stName} (-${cost.toLocaleString('fr-FR')} €)`, 'ok');

    // Clean instant camera cutaway onto the hotel during its 3D build / leisure unveiling
    const focus = this.getBuildCutawayTarget(hid, e.stage);
    this.g3.cutToWorld(focus.x, focus.z, focus.dist, focus.hgt);
    this.g3.hotel3(hid, e.stage, e.entries, p.color, true);
    this.showToast(`${h.name} · ${stName}`, 1800);
    this.emit();

    this.later(1850, () => {
      this.g3.restoreCam();
      this.emit();
      if (this.settle(p)) return;
      this.endTurn();
    });
  }

  private settle(p: PlayerState): boolean {
    if (p.money < 0) {
      this.debt(p);
      return true;
    }
    return false;
  }

  /**
   * Updated debt resolution: lets a human debtor CHOOSE which owned property to auction first!
   */
  private debt(p: PlayerState): void {
    this.log(`${p.name} est à découvert ! Mise en vente des biens...`, 'bad');
    this.debtSalesLog = [];

    const finish = () => {
      this.debtChoice = null;
      if (p.money < 0) {
        p.bankrupt = true;
        p.hotels = [];
        this.au.err();
        this.g3.triggerBankruptcyScene(p.id, p.color);
        HOTELS.forEach((h) => {
          const e = this.E(h.id);
          if (e.owner === p.id) {
            e.owner = null;
            e.stage = 0;
            e.entries = [];
            e.invested = 0;
            this.g3.hotel3(h.id, 0, [], null, false);
          }
        });
        this.debtSummary = {
          title: `Faillite de ${p.name}`,
          description: `Tous les biens ont été vendus mais la dette restait supérieure : ${p.name} est éliminé(e).`,
          sales: [...this.debtSalesLog],
          finalMoney: p.money,
          bankrupt: true,
        };
      } else {
        this.debtSummary = {
          title: 'Enchères terminées — Dette réglée',
          description: `Les biens sélectionnés de ${p.name} ont permis de combler le découvert.`,
          sales: [...this.debtSalesLog],
          finalMoney: p.money,
          bankrupt: false,
        };
      }
      this.afterDebt = () => this.endTurn();
      this.emit();
    };

    const promptOrNext = () => {
      if (p.money >= 0) {
        finish();
        return;
      }
      const mine = HOTELS.filter((h) => this.E(h.id).owner === p.id);
      if (!mine.length) {
        finish();
        return;
      }

      if (!p.ai) {
        // Human chooses which property to put up for auction!
        this.debtChoice = {
          debtorName: p.name,
          debtAmount: Math.abs(p.money),
          options: mine.map((h) => {
            const e = this.E(h.id);
            return {
              hotel: h,
              stageLabel: stageName(h, e.stage),
              nominalValue: h.terrain + e.invested,
            };
          }),
        };
        this.emit();
        return;
      }

      // AI chooses which property to auction (lowest revenue or best value to cover debt)
      mine.sort((a, b) => {
        const ea = this.E(a.id);
        const eb = this.E(b.id);
        return a.terrain + ea.invested - (b.terrain + eb.invested);
      });
      const cover = mine.find((h) => h.terrain + this.E(h.id).invested >= Math.abs(p.money));
      this.auctionSelectedProperty(p, cover ?? mine[mine.length - 1], promptOrNext);
    };

    this.debtNextCallback = promptOrNext;
    promptOrNext();
  }

  private debtNextCallback: (() => void) | null = null;

  public chooseDebtProperty(hid: HotelId): void {
    if (!this.debtChoice) return;
    const p = this.P();
    const h = H(hid);
    this.debtChoice = null;
    this.emit();
    this.auctionSelectedProperty(p, h, () => {
      this.debtNextCallback?.();
    });
  }

  private auctionSelectedProperty(p: PlayerState, h: HotelSpec, onDone: () => void): void {
    const e = this.E(h.id);
    const val = h.terrain + e.invested;
    this.startAuction(h, val, p, (winner, price) => {
      if (winner) {
        winner.money -= price;
        p.money += price;
        e.owner = winner.id;
        if (!winner.hotels.includes(h.id)) winner.hotels.push(h.id);
        this.debtSalesLog.push(`${h.name} → ${winner.name} (${price.toLocaleString('fr-FR')} €)`);
        this.log(`${winner.name} remporte ${h.name} (${price.toLocaleString('fr-FR')} €)`, 'warn');
        this.g3.hotel3(h.id, e.stage, e.entries, winner.color, false);
      } else {
        p.money += val;
        e.owner = null;
        e.stage = 0;
        e.entries = [];
        e.invested = 0;
        this.debtSalesLog.push(`${h.name} → Banque (${val.toLocaleString('fr-FR')} €)`);
        this.log(`${h.name} revendu à la Banque (${val.toLocaleString('fr-FR')} €)`, 'warn');
        this.g3.hotel3(h.id, 0, [], null, false);
      }
      p.hotels = p.hotels.filter((x) => x !== h.id);
      this.emit();
      this.later(450, onDone);
    });
  }

  public closeDebtSummary(): void {
    this.debtSummary = null;
    const fn = this.afterDebt;
    this.afterDebt = null;
    this.emit();
    fn?.();
  }

  private startAuction(
    h: HotelSpec,
    base: number,
    debtor: PlayerState,
    cb: (winner: PlayerState | null, price: number) => void
  ): void {
    const pool = this.players.filter((q) => q !== debtor && !q.bankrupt && q.money >= base);
    if (!pool.length) {
      this.log(`${h.name} : aucun enchérisseur solvable → Banque (${base.toLocaleString('fr-FR')} €)`, 'warn');
      cb(null, base);
      return;
    }
    const di = this.players.indexOf(debtor);
    const bidders: PlayerState[] = [];
    for (let k = 1; k <= this.players.length; k++) {
      const q = this.players[(di + k) % this.players.length];
      if (pool.includes(q)) bidders.push(q);
    }
    this.aucSeq++;
    this.auc = {
      seq: this.aucSeq,
      h,
      base,
      debtor,
      cb,
      bidders,
      active: bidders.map((q) => q.id),
      idx: 0,
      current: 0,
      last: null,
      step: 100,
      rounds: 0,
    };
    this.log(`Enchères ouvertes : ${h.name} (mise min. ${base.toLocaleString('fr-FR')} €)`, 'imp');
    const focus = this.g3.startAuctionScene(h.id);
    this.g3.cutToWorld(focus.x, focus.z, 15.8, 9.8);
    this.auctionTick();
  }

  private minBidOf(a: AuctionState): number {
    return a.current ? a.current + a.step : a.base;
  }

  private aiCeiling(b: PlayerState, a: AuctionState): number {
    const mult = b.prof === 'financial' ? 1.15 : b.prof === 'aggressive' ? 1.45 : 1.3;
    return Math.max(0, Math.min(b.money, Math.floor((a.base * mult) / 50) * 50));
  }

  private aiRaise(a: AuctionState): number {
    return Math.max(a.step, Math.round((a.base * 0.05) / 50) * 50);
  }

  private endAuction(reason: string | null): void {
    const a = this.auc;
    if (!a) return;
    const winner = a.last != null ? this.players.find((q) => q.id === a.last) || null : null;
    const price = a.current || a.base;
    this.auc = null;
    this.panel = null;
    this.au.gavel();
    if (winner) this.au.sold();
    this.g3.finishAuctionScene(winner !== null, a.h.id, winner?.color ?? null);
    if (reason) this.log(reason, 'warn');
    this.emit();
    this.later(820, () => {
      if (!this.auc && !this.over) this.g3.restoreCam();
    });
    a.cb(winner, price);
  }

  private auctionTick(): void {
    const a = this.auc;
    if (!a) return;
    a.rounds++;
    if (a.rounds > 80) {
      this.endAuction(`${a.h.name} : clôture automatique`);
      return;
    }
    const mb = this.minBidOf(a);
    a.active = a.active.filter(
      (id) => id === a.last || (this.players.find((q) => q.id === id)?.money ?? 0) >= mb
    );

    if (a.last != null && a.active.length <= 1 && a.active.includes(a.last)) {
      const w = this.players.find((q) => q.id === a.last);
      this.endAuction(`${w?.name} remporte ${a.h.name} (${(a.current || a.base).toLocaleString('fr-FR')} €)`);
      return;
    }
    if (a.active.length === 0) {
      this.endAuction(null);
      return;
    }

    let guardN = 0;
    while (!a.active.includes(a.bidders[a.idx % a.bidders.length].id) && guardN++ < a.bidders.length * 2) {
      a.idx++;
    }
    const b = a.bidders[a.idx % a.bidders.length];
    if (!a.active.includes(b.id)) {
      this.endAuction(null);
      return;
    }

    if (b.ai) {
      const seq = a.seq;
      this.later(750, () => {
        if (!this.auc || this.auc.seq !== seq) return;
        const cur = this.auc;
        const mb2 = this.minBidOf(cur);
        const ceil = this.aiCeiling(b, cur);
        if (mb2 <= ceil) {
          const amt = Math.min(ceil, mb2 + this.aiRaise(cur));
          this.auctionBid(b, amt);
        } else {
          this.auctionPass(b, true);
        }
      });
    } else {
      const buttons: ActionButton[] = [0, 400, 900].map((s) => {
        const amt = mb + s;
        return {
          id: `bid_${amt}`,
          label: `Miser ${amt.toLocaleString('fr-FR')} €`,
          variant: 'amber',
          disabled: amt > b.money,
          onClick: () => this.auctionBid(b, amt),
        };
      });
      buttons.push({
        id: 'bid_pass',
        label: 'Se retirer',
        variant: 'neutral',
        onClick: () => this.auctionPass(b, false),
      });

      this.panel = {
        title: `Enchères — ${a.h.name}`,
        text: `Vendeur : ${a.debtor.name} · Mise actuelle : ${(a.current || 0).toLocaleString('fr-FR')} € · À vous, ${b.name} (min. ${mb.toLocaleString('fr-FR')} €).`,
        buttons,
      };
      this.emit();
    }
  }

  private auctionBid(b: PlayerState, amt: number): void {
    const a = this.auc;
    if (!a) return;
    a.current = amt;
    a.last = b.id;
    this.au.gavel();
    this.g3.pulseAuctionBid(b.id, b.color);
    this.log(`${b.name} mise ${amt.toLocaleString('fr-FR')} € sur ${a.h.name}`, 'warn');
    a.idx = (a.idx + 1) % a.bidders.length;
    this.panel = null;
    this.emit();
    this.auctionTick();
  }

  private auctionPass(b: PlayerState, auto: boolean): void {
    const a = this.auc;
    if (!a) return;
    a.active = a.active.filter((id) => id !== b.id);
    this.log(`${b.name} se retire de l'enchère${auto ? ' (plafond atteint)' : ''}`);
    a.idx = (a.idx + 1) % a.bidders.length;
    this.panel = null;
    this.emit();
    this.auctionTick();
  }

  private checkVictory(): boolean {
    const alive = this.players.filter((p) => !p.bankrupt);
    if (alive.length <= 1) {
      this.over = true;
      this.winner = alive[0] ?? null;
      this.panel = null;
      this.diceOverlay.visible = false;
      this.g3.clearSlotMarkers();
      this.au.win();
      if (this.winner) this.g3.startVictoryScene(this.winner.id);
      this.emit();
      return true;
    }
    return false;
  }

  private endTurn(): void {
    this.panel = null;
    this.g3.clearSlotMarkers();
    this.pendingBuyback = null;
    if (this.placement) {
      this.placement = null;
      this.g3.restoreCam();
    }

    if (this.checkVictory()) {
      return;
    }

    const current = this.P();
    if (this.dice === 6 && !current.bankrupt) {
      this.log('Double tour (6 obtenu)', 'ok');
      this.turnPanel();
      if (current.ai) this.later(800, () => this.aiTurn());
      return;
    }

    this.dice = 0;
    do {
      this.cur = (this.cur + 1) % this.players.length;
    } while (this.players[this.cur].bankrupt);

    this.turn++;
    const p = this.P();
    if (p.skip) {
      p.skip = false;
      this.log(`${p.name} passe son tour`, 'warn');
      this.emit();
      this.later(850, () => this.endTurn());
      return;
    }

    this.turnPanel();
    if (p.ai) this.later(1000, () => this.aiTurn());
  }

  private aiTurn(): void {
    const p = this.P();
    if (!p.ai || this.over || p.bankrupt) return;
    this.dice = 1 + Math.floor(Math.random() * 6);
    this.showDie(this.dice, `${p.name} obtient ${this.dice}`, () => this.move(this.dice));
  }

  private aiMairieLine(elig: HotelSpec[]): boolean {
    const p = this.P();
    if (!p.ai) return false;
    for (const h of elig) {
      if (this.mairieUsed.has(h.id)) continue;
      if (p.money < h.entry + 1000) continue;
      const free = this.freeSlots(h.id);
      if (!free.length) continue;
      const e = this.E(h.id);
      p.money -= h.entry;
      this.mairieUsed.add(h.id);
      if (this.settle(p)) return true;
      e.entries.push(free[0].c);
      this.log(`${p.name} pose une borne à ${h.name} (case ${free[0].c + 1})`, 'ok');
      this.g3.hotel3(h.id, e.stage, e.entries, p.color, false);
    }
    this.emit();
    return false;
  }

  private aiAct(): void {
    const p = this.P();
    if (this.over || p.bankrupt || !p.ai) return;
    const cell = this.board[p.position];

    if (cell.type === CellType.ACHAT) {
      const sides = cell.sides || [];
      const free = sides.filter((hid) => this.E(hid).owner === null);
      const naked = sides.filter((hid) => {
        const e = this.E(hid);
        return e.owner !== p.id && e.owner !== null && e.stage === 0 && !this.refused.includes(hid);
      });
      if (free.length) {
        const h = H(free[0]);
        const want =
          p.prof === 'financial'
            ? h.terrain >= 2000
            : p.prof === 'aggressive'
              ? h.terrain <= 1500
              : Math.random() < 0.7;
        if (want && p.money >= h.terrain) {
          this.tryBuy(free[0]);
          return;
        }
      }
      if (naked.length && p.prof === 'tactical') {
        const h = H(naked[0]);
        if (p.money > h.terrain / 2 + 2000) {
          this.offerBuyback(naked[0]);
          return;
        }
      }
    }

    if (cell.type === CellType.PERMIS) {
      const buildable = HOTELS.filter((h) => {
        const e = this.E(h.id);
        return e.owner === p.id && e.stage < 1 + h.ann.length && p.money >= buildCost(h, e.stage) + 1500;
      });
      if (buildable.length) {
        buildable.sort((a, b) => b.units[b.units.length - 1] - a.units[a.units.length - 1]);
        this.permisRoll(buildable[0].id);
        return;
      }
      const lei = HOTELS.filter((h) => {
        const e = this.E(h.id);
        return e.owner === p.id && e.stage === 1 + h.ann.length && p.money >= h.leisure + 1000;
      });
      if (lei.length) {
        this.doBuild(lei[0].id, 1);
        return;
      }
    }

    if (cell.type === CellType.ENTREE) {
      const owned = HOTELS.filter((h) => {
        const e = this.E(h.id);
        return e.owner === p.id && e.stage >= 1 && this.freeSlots(h.id).length > 0;
      });
      if (owned.length) {
        const hid = owned[0].id;
        const free = this.freeSlots(hid);
        const e = this.E(hid);
        e.entries.push(free[0].c);
        this.log(`${p.name} pose une borne gratuite à ${H(hid).name} (case ${free[0].c + 1})`, 'ok');
        this.g3.hotel3(hid, e.stage, e.entries, p.color, false);
        this.emit();
        this.endTurn();
        return;
      }
    }

    if (cell.type === CellType.CONSTR) {
      const owned = HOTELS.filter(
        (h) => this.E(h.id).owner === p.id && this.E(h.id).stage < maxStage(h)
      );
      if (owned.length) {
        this.doBuild(owned[0].id, 0);
        return;
      }
    }

    this.endTurn();
  }

  private clickWorld(wx: number, wz: number): void {
    if (this.placement) {
      let best: SlotConfig | null = null;
      let bd = 1.8;
      this.placement.free.forEach((s) => {
        const w = NW(s.u, s.v);
        const d = Math.hypot(wx - w.x, wz - w.z);
        if (d < bd) {
          bd = d;
          best = s;
        }
      });
      if (best) {
        this.placeEntry(
          this.placement.hid,
          (best as SlotConfig).c,
          this.placement.idx,
          this.placement.fromMairie
        );
      }
      return;
    }

    let best = -1;
    let bd = 2.0;
    this.cal.centers.forEach((c, i) => {
      const d = Math.hypot(wx - c.x, wz - c.z);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    if (best >= 0) {
      const c = this.board[best];
      if (c.type === CellType.ACHAT && c.sides.length) {
        const hotel = H(c.sides[0]);
        const estate = this.E(hotel.id);
        this.hotelInfo = {
          hotel,
          estate,
          ownerName: estate.owner === null ? 'Banque' : this.players[estate.owner].name,
        };
        this.emit();
        if (this.hotelInfoTimer) window.clearTimeout(this.hotelInfoTimer);
        this.hotelInfoTimer = window.setTimeout(() => {
          this.hotelInfo = null;
          this.emit();
        }, 5000);
      }
    }
  }

  public debugApplyAll(mode: 'empty' | 'main' | 'annexes' | 'full'): void {
    if (mode === 'empty') {
      this.players.forEach((p) => {
        p.hotels = [];
      });
      HOTELS.forEach((h) => {
        const e = this.E(h.id);
        e.owner = null;
        e.stage = 0;
        e.entries = [];
        e.invested = 0;
        this.g3.hotel3(h.id, 0, [], null, false);
      });
      this.log('Inspecteur 3D : plateau vidé', 'imp');
      this.emit();
      return;
    }

    HOTELS.forEach((h, idx) => {
      const e = this.E(h.id);
      if (e.owner === null) {
        const p = this.players[idx % this.players.length];
        e.owner = p.id;
        if (!p.hotels.includes(h.id)) p.hotels.push(h.id);
      }
      const owner = this.players[e.owner];
      e.stage = mode === 'main' ? 1 : mode === 'annexes' ? 1 + h.ann.length : maxStage(h);
      if (e.entries.length === 0) {
        const avail = this.freeSlots(h.id);
        const src = avail.length ? avail : SLOTS_CFG[h.id] || [];
        e.entries = src.slice(0, 2).map((s) => s.c);
      }
      this.g3.hotel3(h.id, e.stage, e.entries, owner.color, false);
    });
    this.log(
      mode === 'full'
        ? 'Inspecteur 3D : tous les hôtels et bases de loisirs construits'
        : mode === 'annexes'
          ? 'Inspecteur 3D : tous les bâtiments construits'
          : 'Inspecteur 3D : bâtiments principaux construits',
      'ok'
    );
    this.emit();
  }

  public debugSetHotelStage(hid: HotelId, stage: number): void {
    const h = H(hid);
    const e = this.E(hid);
    const target = Math.max(0, Math.min(maxStage(h), stage));
    if (target === 0) {
      e.stage = 0;
      e.entries = [];
      const col = e.owner !== null ? this.players[e.owner].color : null;
      this.g3.hotel3(hid, 0, [], col, false);
    } else {
      if (e.owner === null) {
        const p = this.players[0];
        e.owner = p.id;
        if (!p.hotels.includes(hid)) p.hotels.push(hid);
      }
      e.stage = target;
      if (e.entries.length === 0) {
        const free = this.freeSlots(hid);
        const fallback = this.slots[hid] || SLOTS_CFG[hid] || [];
        const pick = free[0] ?? fallback[0];
        if (pick) e.entries.push(pick.c);
      }
      const owner = this.players[e.owner];
      this.g3.hotel3(hid, e.stage, e.entries, owner.color, true);
    }
    this.emit();
  }

  public debugFocusHotel(hid: HotelId): void {
    const pts: { x: number; z: number }[] = [
      ...this.cal.plotsW[hid],
      ...LEISURE_POLYS_UV[hid].map(([u, v]) => NW(u, v)),
    ];
    if (!pts.length) return;
    const cx = pts.reduce((s, q) => s + q.x, 0) / pts.length;
    const cz = pts.reduce((s, q) => s + q.z, 0) / pts.length;
    this.g3.focusWorld(cx, cz, 12.5, 8.2);
    this.emit();
  }

  public debugFocusCars(): void {
    let focusPos: { x: number; z: number } | null = null;
    this.players.forEach((p, idx) => {
      const cell = idx % this.cal.M;
      p.position = cell;
      const w = this.g3.placeCarOnCell(p.id, cell);
      if (idx === 0) focusPos = w;
    });
    if (focusPos) {
      const { x, z } = focusPos;
      this.g3.focusWorld(x, z, 5.8, 2.8);
    }
    this.log('Inspecteur 3D : voitures alignées sur le circuit', 'imp');
    this.emit();
  }

  public dispose(): void {
    this.disposed = true;
    this.timers.forEach((id) => window.clearTimeout(id));
    this.timers = [];
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    if (this.hotelInfoTimer) window.clearTimeout(this.hotelInfoTimer);
    if (this.rentTimer) window.clearTimeout(this.rentTimer);
    this.rentCallback = null;
    this.g3.dispose();
  }
}
