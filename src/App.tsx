import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Compass,
  FileText,
  LocateFixed,
  LogOut,
  Map as MapIcon,
  Minus,
  Moon,
  Plus,
  RotateCcw,
  ScrollText,
  Sun,
  SunMoon,
  Video,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import { HotelLogo } from './components/HotelLogo';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallBanner';
import { CarBadge, TitleDeedCard } from './components/TitleDeedCard';
import { COLOR_OPTS, H, HOTELS, maxStage, rentUnit, stageName } from './game/constants';
import { CamMode } from './game/engine3d';
import { AIProfile, GameEngine, GameSnapshot, PlayerSpec } from './game/gameEngine';

const INTRO_VIDEO = `${import.meta.env.BASE_URL}assets/aistudio/VID_20261209_223000_1_8fa5bc0d.mp4`;
const DEFAULT_BOARD_PNG = `${import.meta.env.BASE_URL}assets/aistudio/plateau_6ef39921.png`;

type ScreenPhase = 'intro' | 'menu' | 'playing';

interface HumanDraft {
  name: string;
  color: number;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const introVideoRef = useRef<HTMLVideoElement | null>(null);

  const [phase, setPhase] = useState<ScreenPhase>('intro');
  const [introMuted, setIntroMuted] = useState(false);
  const [introNeedsTap, setIntroNeedsTap] = useState(false);
  const [humCount, setHumCount] = useState(1);
  const [aiCount, setAiCount] = useState(2);
  const [aiProfile, setAiProfile] = useState<'mixed' | 'aggressive' | 'financial' | 'tactical'>('mixed');
  const [startMoney, setStartMoney] = useState(12000);
  const [startCam, setStartCam] = useState<CamMode>('orbit');
  const [debugEnabled, setDebugEnabled] = useState(false);
  const [menuError, setMenuError] = useState<string | null>(null);

  const [humans, setHumans] = useState<HumanDraft[]>([
    { name: 'Joueur 1', color: COLOR_OPTS[0].value },
    { name: 'Joueur 2', color: COLOR_OPTS[1].value },
    { name: 'Joueur 3', color: COLOR_OPTS[2].value },
    { name: 'Joueur 4', color: COLOR_OPTS[3].value },
  ]);

  const [snap, setSnap] = useState<GameSnapshot | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [deedsOpen, setDeedsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [debugOpen, setDebugOpen] = useState(false);
  const [quitConfirmOpen, setQuitConfirmOpen] = useState(false);
  const [canvasKey, setCanvasKey] = useState(0);
  const [camMenuOpen, setCamMenuOpen] = useState(true);
  const [winnerMinimized, setWinnerMinimized] = useState(false);

  const keyHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => keyHandlerRef.current(e);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (phase !== 'intro') return;
    const video = introVideoRef.current;
    if (!video) return;

    let cancelled = false;
    const startPlayback = async () => {
      video.currentTime = 0;
      video.muted = false;
      video.volume = 1;
      try {
        await video.play();
        if (!cancelled) {
          setIntroMuted(false);
          setIntroNeedsTap(false);
        }
      } catch {
        if (cancelled) return;
        video.muted = true;
        setIntroMuted(true);
        try {
          await video.play();
          if (!cancelled) {
            setIntroNeedsTap(false);
          }
        } catch {
          if (!cancelled) {
            setIntroNeedsTap(true);
          }
        }
      }
    };

    void startPlayback();

    return () => {
      cancelled = true;
      video.pause();
    };
  }, [phase]);

  const finishIntro = () => {
    if (introVideoRef.current) {
      introVideoRef.current.pause();
    }
    setPhase('menu');
  };

  const enableIntroSound = () => {
    const video = introVideoRef.current;
    if (!video) return;
    video.muted = false;
    video.volume = 1;
    setIntroMuted(false);
    setIntroNeedsTap(false);
    void video.play().catch(() => {
      // Ignore if playback remains blocked
    });
  };

  const updateHumanName = (idx: number, name: string) => {
    setHumans((prev) => prev.map((h, i) => (i === idx ? { ...h, name } : h)));
  };

  const updateHumanColor = (idx: number, color: number) => {
    setHumans((prev) => {
      const next = prev.map((h) => ({ ...h }));
      const conflictIdx = next.findIndex((h, i) => i !== idx && h.color === color);
      if (conflictIdx >= 0) {
        next[conflictIdx].color = next[idx].color;
      }
      next[idx].color = color;
      return next;
    });
  };

  const startGame = () => {
    if (humCount + aiCount < 2 || humCount + aiCount > 4) {
      setMenuError('La partie requiert entre 2 et 4 joueurs au total.');
      return;
    }
    if (!canvasRef.current) return;
    setMenuError(null);

    const usedColors: number[] = [];
    const specs: PlayerSpec[] = [];
    for (let i = 0; i < humCount; i++) {
      const draft = humans[i];
      const name = draft.name.trim() || `Joueur ${i + 1}`;
      specs.push({ name, color: draft.color, ai: false });
      usedColors.push(draft.color);
    }

    const aiNames = ['Victor (IA)', 'Sophia (IA)', 'Arthur (IA)'];
    const profList: AIProfile[] =
      aiProfile === 'mixed'
        ? ['aggressive', 'financial', 'tactical']
        : [aiProfile, aiProfile, aiProfile];
    const prefColors = [0x1e88e5, 0xe53935, 0x43a047, 0xfdd835];

    for (let i = 0; i < aiCount; i++) {
      const col = prefColors.find((c) => !usedColors.includes(c)) ?? prefColors[0];
      usedColors.push(col);
      specs.push({
        name: aiNames[i],
        color: col,
        ai: true,
        prof: profList[i % 3],
      });
    }

    setPhase('playing');
    setWinnerMinimized(false);
    engineRef.current?.dispose();
    const engine = new GameEngine(canvasRef.current, (nextSnap) => {
      setSnap(nextSnap);
    });
    engineRef.current = engine;
    engine.start(specs, startMoney, startCam, DEFAULT_BOARD_PNG);
  };

  const toggleDrawer = (open?: boolean) => {
    const next = open ?? !drawerOpen;
    setDrawerOpen(next);
    engineRef.current?.setDrawerOpen(next);
  };

  const quitToMenu = () => {
    engineRef.current?.dispose();
    engineRef.current = null;
    setQuitConfirmOpen(false);
    setDrawerOpen(false);
    setDeedsOpen(false);
    setHelpOpen(false);
    setDebugOpen(false);
    setWinnerMinimized(false);
    setSnap(null);
    setCanvasKey((k) => k + 1);
    setPhase('menu');
  };

  const activePlayer = snap ? snap.players[snap.cur] : null;

  keyHandlerRef.current = (e: KeyboardEvent) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    const tag = target?.tagName;
    const inInput =
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      Boolean(target?.isContentEditable);

    const isEnter = e.key === 'Enter';
    const isConfirm = isEnter || e.key === ' ';
    const isEscape = e.key === 'Escape';
    const digitMatch =
      /^(?:Digit|Numpad)([1-9])$/.exec(e.code) ??
      (/^[1-9]$/.test(e.key) ? [e.key, e.key] : null);

    if (phase === 'intro') {
      if (isEscape) {
        e.preventDefault();
        finishIntro();
      } else if (isConfirm) {
        e.preventDefault();
        if (introNeedsTap || introMuted) enableIntroSound();
        else finishIntro();
      }
      return;
    }

    if (phase === 'menu') {
      if (isEnter && (!inInput || tag === 'INPUT')) {
        if (tag === 'BUTTON') return;
        e.preventDefault();
        startGame();
      }
      return;
    }

    if (phase !== 'playing' || !snap || inInput) return;

    if (quitConfirmOpen) {
      if (isConfirm) {
        e.preventDefault();
        quitToMenu();
      } else if (isEscape) {
        e.preventDefault();
        setQuitConfirmOpen(false);
      }
      return;
    }

    if (helpOpen) {
      if (isEscape || isConfirm) {
        e.preventDefault();
        setHelpOpen(false);
      }
      return;
    }

    if (deedsOpen) {
      if (isEscape || isConfirm) {
        e.preventDefault();
        setDeedsOpen(false);
      }
      return;
    }

    if (drawerOpen) {
      if (isEscape) {
        e.preventDefault();
        toggleDrawer(false);
      }
      return;
    }

    if (snap.debtChoice) {
      if (digitMatch) {
        const opt = snap.debtChoice.options[Number(digitMatch[1]) - 1];
        if (opt) {
          e.preventDefault();
          engineRef.current?.chooseDebtProperty(opt.hotel.id);
        }
      } else if (isConfirm && snap.debtChoice.options.length > 0) {
        e.preventDefault();
        engineRef.current?.chooseDebtProperty(snap.debtChoice.options[0].hotel.id);
      }
      return;
    }

    if (snap.debtSummary) {
      if (isConfirm || isEscape) {
        e.preventDefault();
        engineRef.current?.closeDebtSummary();
      }
      return;
    }

    if (snap.rentOverlay?.visible) {
      if (isConfirm || isEscape) {
        e.preventDefault();
        engineRef.current?.dismissRentOverlay();
      }
      return;
    }

    if (snap.over && snap.winner) {
      if (isConfirm) {
        e.preventDefault();
        window.location.reload();
      } else if (isEscape) {
        e.preventDefault();
        setWinnerMinimized((v) => !v);
      }
      return;
    }

    if (snap.panel && !snap.over) {
      if (digitMatch) {
        const btn = snap.panel.buttons[Number(digitMatch[1]) - 1];
        if (btn && !btn.disabled) {
          e.preventDefault();
          btn.onClick();
        }
        return;
      }

      const secondaryIds = new Set([
        'pass',
        'bid_pass',
        'ref_bb',
        'cancel_slot',
        'mairie_continue',
      ]);

      if (isEscape || e.key === 'Backspace') {
        const sec = snap.panel.buttons.find((b) => secondaryIds.has(b.id) && !b.disabled);
        if (sec) {
          e.preventDefault();
          sec.onClick();
        }
        return;
      }

      if (isConfirm) {
        const primary =
          snap.panel.buttons.find((b) => !b.disabled && !secondaryIds.has(b.id)) ??
          snap.panel.buttons.find((b) => !b.disabled);
        if (primary) {
          e.preventDefault();
          primary.onClick();
        }
      }
    }
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#16222b] select-none">
      {/* Dedicated WebGL Canvas Container */}
      <canvas
        key={canvasKey}
        ref={canvasRef}
        className="block h-full w-full cursor-grab touch-none active:cursor-grabbing"
      />

      {/* INTRO VIDEO OVERLAY (BEFORE MENU) */}
      {phase === 'intro' && (
        <div
          onClick={() => {
            if (introNeedsTap || introMuted) {
              enableIntroSound();
            } else {
              finishIntro();
            }
          }}
          className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-black"
        >
          <video
            ref={introVideoRef}
            src={INTRO_VIDEO}
            playsInline
            preload="auto"
            onEnded={finishIntro}
            onError={finishIntro}
            className="h-full w-full object-contain"
          />

          {introNeedsTap && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                enableIntroSound();
              }}
              className="fixed flex items-center gap-2 rounded-xl border border-amber-300/60 bg-slate-950/90 px-5 py-3 text-sm font-bold text-amber-200 shadow-2xl transition-colors hover:bg-slate-900"
            >
              <Volume2 className="h-5 w-5 text-amber-300" />
              <span>Lancer l&apos;introduction avec le son</span>
            </button>
          )}

          {!introNeedsTap && introMuted && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                enableIntroSound();
              }}
              className="fixed bottom-5 left-5 flex items-center gap-2 rounded-lg border border-sky-400/50 bg-slate-950/90 px-4 py-2 text-sm font-semibold text-sky-200 shadow-lg transition-colors hover:bg-slate-900"
            >
              <Volume2 className="h-4 w-4 text-sky-300" />
              <span>Activer la musique</span>
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              finishIntro();
            }}
            className="fixed right-5 bottom-5 rounded-lg border border-amber-300/40 bg-slate-950/90 px-4 py-2 text-sm font-semibold text-amber-100 transition-colors hover:bg-slate-900"
          >
            Passer l&apos;intro
          </button>
        </div>
      )}

      {/* START MENU */}
      {phase === 'menu' && (
        <div className="fixed inset-0 z-40 overflow-y-auto bg-[radial-gradient(ellipse_at_top,rgba(25,75,112,0.55),#0d1821_70%)] px-3 py-4 sm:px-6 sm:py-5">
          <div className="mx-auto flex min-h-full w-full max-w-[460px] flex-col justify-center gap-3.5 sm:max-w-3xl sm:gap-4 lg:max-w-4xl">
            <div className="text-center">
              <HotelLogo variant="hero" />
              <p className="mt-1.5 text-xs text-slate-300 sm:text-sm">
                Jeu de société 3D · Édition classique MB
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:items-start sm:gap-4">
              {/* Players Setup Card */}
              <div className="rounded-xl border border-slate-700/80 bg-[#0e1b24]/95 p-3.5 shadow-xl sm:p-4">
                <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-2">
                  <h2 className="text-xs font-bold tracking-wider text-amber-300 uppercase">
                    Joueurs &amp; Adversaires
                  </h2>
                  <span className="text-xs text-slate-400">2 à 4 joueurs</span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-sm sm:gap-3">
                  <label className="flex min-w-0 flex-col gap-1 text-slate-300">
                    <span className="text-xs text-slate-400">Humains</span>
                    <select
                      value={humCount}
                      onChange={(e) => setHumCount(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-100"
                    >
                      {[1, 2, 3, 4].map((n) => (
                        <option key={n} value={n}>
                          {n} humain{n > 1 ? 's' : ''}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex min-w-0 flex-col gap-1 text-slate-300">
                    <span className="text-xs text-slate-400">Adversaires IA</span>
                    <select
                      value={aiCount}
                      onChange={(e) => setAiCount(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-100"
                    >
                      {[0, 1, 2, 3].map((n) => (
                        <option key={n} value={n}>
                          {n} IA
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="mt-3 space-y-2">
                  {Array.from({ length: humCount }).map((_, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={14}
                        value={humans[idx].name}
                        onChange={(e) => updateHumanName(idx, e.target.value)}
                        placeholder={`Joueur ${idx + 1}`}
                        className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-slate-100 focus:border-sky-400 focus:outline-none"
                      />
                      <select
                        value={humans[idx].color}
                        onChange={(e) => updateHumanColor(idx, Number(e.target.value))}
                        className="shrink-0 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-slate-100"
                      >
                        {COLOR_OPTS.map((c) => (
                          <option key={c.value} value={c.value}>
                            {c.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>

                {aiCount > 0 && (
                  <label className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3 text-sm text-slate-300">
                    <span className="text-xs text-slate-400">Style des IA</span>
                    <select
                      value={aiProfile}
                      onChange={(e) =>
                        setAiProfile(
                          e.target.value as 'mixed' | 'aggressive' | 'financial' | 'tactical'
                        )
                      }
                      className="min-w-0 max-w-full flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-slate-100 sm:flex-initial"
                    >
                      <option value="mixed">Mixte (Victor, Sophia, Arthur)</option>
                      <option value="aggressive">Agressif (Victor)</option>
                      <option value="financial">Financier (Sophia)</option>
                      <option value="tactical">Tactique (Arthur)</option>
                    </select>
                  </label>
                )}
              </div>

              {/* Right Column: Rules, Launch CTA & PWA Install */}
              <div className="space-y-3.5 sm:space-y-4">
                <div className="rounded-xl border border-slate-700/80 bg-[#0e1b24]/95 p-3.5 shadow-xl sm:p-4">
                  <h2 className="mb-3 border-b border-slate-800 pb-2 text-xs font-bold tracking-wider text-amber-300 uppercase">
                    Plateau &amp; Règles
                  </h2>

                  <div className="space-y-2.5 text-sm">
                    <label className="flex flex-wrap items-center justify-between gap-2 text-slate-300">
                      <span className="text-xs text-slate-400">Capital initial</span>
                      <select
                        value={startMoney}
                        onChange={(e) => setStartMoney(Number(e.target.value))}
                        className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-100"
                      >
                        <option value={12000}>12 000 € (3–4 joueurs)</option>
                        <option value={25000}>25 000 € (2 joueurs)</option>
                      </select>
                    </label>

                    <label className="flex flex-wrap items-center justify-between gap-2 text-slate-300">
                      <span className="text-xs text-slate-400">Caméra initiale</span>
                      <select
                        value={startCam}
                        onChange={(e) => setStartCam(e.target.value as CamMode)}
                        className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-slate-100"
                      >
                        <option value="orbit">Orbite (auto-suivi)</option>
                        <option value="top">Zénithale</option>
                        <option value="fp">Suivi rapproché</option>
                      </select>
                    </label>

                    <label className="flex items-center justify-between gap-2 text-slate-300">
                      <span className="text-xs text-slate-400">Mode Débug (Inspecteur 3D)</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={debugEnabled}
                        onClick={() => setDebugEnabled((v) => !v)}
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
                          debugEnabled
                            ? 'border-amber-400 bg-amber-400'
                            : 'border-slate-600 bg-slate-800'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 rounded-full bg-slate-950 transition-transform ${
                            debugEnabled ? 'translate-x-5 bg-slate-950' : 'translate-x-1 bg-slate-300'
                          }`}
                        />
                      </button>
                    </label>
                  </div>
                </div>

                {menuError && (
                  <div className="rounded-lg border border-rose-500/50 bg-rose-950/80 px-3 py-2 text-center text-xs font-medium text-rose-200">
                    {menuError}
                  </div>
                )}

                <button
                  type="button"
                  onClick={startGame}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-6 py-3.5 text-base font-extrabold tracking-wide text-slate-950 shadow-lg transition-transform hover:brightness-105 active:scale-[0.99]"
                >
                  <span>Commencer la partie</span>
                  <kbd className="hidden rounded bg-slate-950/15 px-1.5 py-0.5 text-[11px] font-bold text-slate-950 sm:inline-block">
                    Entrée
                  </kbd>
                </button>

                <PWAInstallButton />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* IN-GAME HUD */}
      {phase === 'playing' && snap && (
        <>
          {/* Top Bar */}
          <header className="pointer-events-auto fixed top-0 right-0 left-0 z-20 flex items-center justify-between gap-4 border-b border-slate-800/80 bg-[#0a141d]/92 px-3 py-1.5 sm:px-5">
            <div className="flex min-w-0 items-center gap-3.5">
              <HotelLogo variant="nav" />
              {activePlayer && (
                <span className="truncate text-xs font-medium text-slate-300 sm:text-sm">
                  Tour {Math.ceil(snap.turn / snap.players.length)} ·{' '}
                  <strong className="text-white">{activePlayer.name}</strong>
                </span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <PWAInstallButton compact />
              <button
                type="button"
                onClick={() => engineRef.current?.cycleLightingMode()}
                title={
                  snap.lightingMode === 'auto'
                    ? 'Cycle Jour / Crépuscule / Néon automatique (cliquer pour changer)'
                    : snap.lightingMode === 'day'
                      ? 'Jour fixe (cliquer pour Soirée Néon)'
                      : 'Soirée Néon fixe (cliquer pour Cycle Auto)'
                }
                className="flex h-9 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-800"
              >
                {snap.lightingMode === 'auto' ? (
                  <SunMoon className="h-4 w-4 text-cyan-300" />
                ) : snap.lightingMode === 'day' ? (
                  <Sun className="h-4 w-4 text-amber-300" />
                ) : (
                  <Moon className="h-4 w-4 text-sky-300" />
                )}
                <span className="hidden sm:inline">
                  {snap.lightingMode === 'auto'
                    ? 'Cycle Auto'
                    : snap.lightingMode === 'day'
                      ? 'Jour'
                      : 'Néon'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.toggleMute()}
                title={snap.muted ? 'Activer le son' : 'Couper le son'}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200 transition-colors hover:bg-slate-800"
              >
                {snap.muted ? <VolumeX className="h-4 w-4 text-rose-300" /> : <Volume2 className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() => setDeedsOpen(true)}
                title="Titres de propriété"
                className="flex h-9 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-800"
              >
                <FileText className="h-4 w-4 text-amber-300" />
                <span className="hidden sm:inline">Titres</span>
              </button>

              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                title="Règles"
                className="flex h-9 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-800"
              >
                <BookOpen className="h-4 w-4 text-sky-300" />
                <span className="hidden sm:inline">Règles</span>
              </button>

              {debugEnabled && (
                <button
                  type="button"
                  onClick={() => setDebugOpen((v) => !v)}
                  title="Inspecteur 3D (Debug)"
                  className={`flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                    debugOpen
                      ? 'border-amber-400 bg-amber-400 text-slate-950'
                      : 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  <Wrench className="h-4 w-4" />
                  <span className="hidden sm:inline">Inspecteur 3D</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => toggleDrawer()}
                title="Journal de partie"
                className="relative flex h-9 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-800"
              >
                <ScrollText className="h-4 w-4 text-emerald-300" />
                <span className="hidden sm:inline">Journal</span>
                {snap.unreadLogs > 0 && (
                  <span className="font-mono-num ml-0.5 rounded bg-rose-600 px-1.5 py-0.2 text-[10px] font-bold text-white">
                    {snap.unreadLogs > 9 ? '9+' : snap.unreadLogs}
                  </span>
                )}
              </button>
            </div>
          </header>

          {/* Player Ledger Row */}
          <div className="pointer-events-none fixed top-[54px] right-3 left-3 z-10 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {snap.players.map((p, idx) => {
              const isTurn = idx === snap.cur;
              const hex = `#${p.color.toString(16).padStart(6, '0')}`;
              return (
                <div
                  key={p.id}
                  style={{ opacity: p.bankrupt ? 0.45 : 1 }}
                  className={`pointer-events-auto rounded-lg border px-2.5 py-1.5 transition-colors ${
                    isTurn
                      ? 'border-amber-400 bg-[#0d1d29]/95 shadow-md'
                      : 'border-slate-700/80 bg-[#0a141d]/90'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-sm"
                        style={{ backgroundColor: hex }}
                      />
                      <span className="truncate text-xs font-bold text-slate-100">
                        {p.name}
                        {p.bankrupt ? ' (Faillite)' : ''}
                      </span>
                    </div>
                    <span className="font-mono-num shrink-0 text-xs font-bold text-amber-300">
                      {p.money.toLocaleString('fr-FR')} €
                    </span>
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-slate-400">
                    {p.position < 0 ? 'Parking Départ' : snap.boardLabels[p.position]}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Camera Controls Dock (Right side, compact) */}
          <div className="pointer-events-auto fixed top-1/2 right-3 z-20 flex -translate-y-1/2 flex-col items-end gap-1.5">
            {camMenuOpen && (
              <div className="flex flex-col gap-1 rounded-xl border border-slate-700/80 bg-[#0a141d]/92 p-1.5 shadow-xl">
                {(
                  [
                    { id: 'orbit', label: 'Orbite', icon: Compass },
                    { id: 'top', label: 'Zénith', icon: MapIcon },
                    { id: 'fp', label: 'Suivi', icon: Video },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = snap.camMode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => engineRef.current?.setCamMode(item.id)}
                      className={`flex h-9 w-12 flex-col items-center justify-center rounded-lg text-[10px] font-semibold transition-colors ${
                        active
                          ? 'bg-sky-500 text-slate-950'
                          : 'text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
                <div className="my-0.5 h-px bg-slate-800" />
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleAutoFollow()}
                  className={`flex h-9 w-12 flex-col items-center justify-center rounded-lg text-[10px] font-semibold transition-colors ${
                    snap.autoFollow
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <LocateFixed className="h-3.5 w-3.5" />
                  <span>Auto</span>
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.zoomCam(1)}
                  className="flex h-8 w-12 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800"
                  title="Zoomer"
                >
                  <Plus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.zoomCam(-1)}
                  className="flex h-8 w-12 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800"
                  title="Dézoomer"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.homeCam()}
                  className="flex h-8 w-12 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800"
                  title="Recentrer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => setCamMenuOpen((v) => !v)}
              title="Contrôles caméra"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-700 bg-[#0a141d]/92 text-slate-200 shadow-lg hover:bg-slate-800"
            >
              <Video className="h-4 w-4" />
            </button>
          </div>

          {/* 3D Inspector Debug Drawer (Left side) */}
          {debugEnabled && debugOpen && (
            <aside className="pointer-events-auto fixed top-[112px] left-3 z-20 flex max-h-[calc(100vh-220px)] w-72 flex-col rounded-xl border border-amber-400/70 bg-[#0a141d]/95 p-3 shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <div className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-amber-300 uppercase">
                  <Wrench className="h-3.5 w-3.5" />
                  <span>Inspecteur 3D</span>
                </div>
                <button
                  type="button"
                  onClick={() => setDebugOpen(false)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mt-2.5 grid grid-cols-2 gap-1.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => engineRef.current?.debugApplyAll('full')}
                  className="col-span-2 rounded-lg bg-emerald-500 px-2.5 py-1.5 text-slate-950 transition-colors hover:bg-emerald-400"
                >
                  Tout construire (+ Bases)
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.debugApplyAll('annexes')}
                  className="rounded-lg bg-sky-500 px-2 py-1.5 text-slate-950 transition-colors hover:bg-sky-400"
                >
                  Bâtiments seuls
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.debugApplyAll('empty')}
                  className="rounded-lg bg-rose-600 px-2 py-1.5 text-white transition-colors hover:bg-rose-500"
                >
                  Tout raser
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.debugFocusCars()}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 text-slate-100 transition-colors hover:bg-slate-700"
                >
                  Voir Voitures
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.setCamMode('top')}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 text-slate-100 transition-colors hover:bg-slate-700"
                >
                  Vue Zénith
                </button>
              </div>

              <div className="mt-2.5 flex-1 space-y-1.5 overflow-y-auto border-t border-slate-800 pt-2 pr-0.5">
                {HOTELS.map((h) => {
                  const e = snap.estates[h.id];
                  const mStage = maxStage(h);
                  return (
                    <div
                      key={h.id}
                      className="flex items-center justify-between gap-1.5 rounded-lg border border-slate-800 bg-slate-900/85 px-2 py-1.5 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => engineRef.current?.debugFocusHotel(h.id)}
                        title={`Centrer sur ${h.name}`}
                        className="flex min-w-0 flex-1 items-center gap-1.5 text-left font-semibold text-slate-100 hover:text-amber-300"
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: h.accentHex }}
                        />
                        <span className="truncate">{h.name}</span>
                      </button>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            engineRef.current?.debugSetHotelStage(h.id, Math.max(0, e.stage - 1))
                          }
                          disabled={e.stage <= 0}
                          className="flex h-6 w-6 items-center justify-center rounded bg-slate-800 text-slate-200 hover:bg-slate-700 disabled:opacity-35"
                        >
                          -
                        </button>
                        <span className="font-mono-num w-8 text-center text-[11px] font-bold text-amber-300">
                          {e.stage}/{mStage}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            engineRef.current?.debugSetHotelStage(
                              h.id,
                              Math.min(mStage, e.stage + 1)
                            )
                          }
                          disabled={e.stage >= mStage}
                          className="flex h-6 w-6 items-center justify-center rounded bg-slate-800 text-slate-200 hover:bg-slate-700 disabled:opacity-35"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            engineRef.current?.debugSetHotelStage(h.id, mStage);
                            engineRef.current?.debugFocusHotel(h.id);
                          }}
                          className="rounded bg-amber-400/90 px-1.5 py-0.5 text-[10px] font-bold text-slate-950 hover:bg-amber-300"
                          title="Construire au max + centrer"
                        >
                          Base
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </aside>
          )}

          {/* Clicked Hotel Inspection Card */}
          {snap.hotelInfo && (
            <div className="pointer-events-auto fixed bottom-24 left-3 z-20 w-64 rounded-xl border border-amber-400/70 bg-[#0a141d]/95 p-3 shadow-xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                <h3 className="font-display text-base font-bold text-amber-200">
                  {snap.hotelInfo.hotel.name}
                </h3>
                <span className="text-xs font-bold text-amber-400">
                  {'★'.repeat(Math.min(5, snap.hotelInfo.estate.stage))}
                </span>
              </div>
              <div className="mt-2 space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-400">Propriétaire</span>
                  <span className="font-semibold text-slate-100">{snap.hotelInfo.ownerName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Étape</span>
                  <span className="font-semibold text-slate-100">
                    {stageName(snap.hotelInfo.hotel, snap.hotelInfo.estate.stage)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Bornes</span>
                  <span className="font-mono-num font-semibold text-slate-100">
                    {snap.hotelInfo.estate.entries.map((c) => c + 1).join(', ') || '—'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Nuitée unitaire</span>
                  <span className="font-mono-num font-semibold text-amber-300">
                    {snap.hotelInfo.estate.stage
                      ? rentUnit(snap.hotelInfo.hotel, snap.hotelInfo.estate.stage)
                      : 0}{' '}
                    €
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Bottom Action Dock */}
          {snap.panel && !snap.over && (
            <div className="action-dock pointer-events-auto fixed right-0 bottom-0 left-0 z-20 mx-auto max-w-3xl rounded-t-2xl border-t border-x border-slate-700/80 bg-[#0a141d]/95 px-4 pt-3 pb-4 shadow-2xl">
              <div className="action-dock-copy">
                <div className="action-dock-title text-sm font-bold text-amber-300">{snap.panel.title}</div>
                <p className="action-dock-text mt-0.5 text-xs leading-relaxed text-slate-300 sm:text-sm">
                  {snap.panel.text}
                </p>
              </div>
              <div className="action-dock-actions mt-3 flex flex-wrap gap-2">
                {snap.panel.buttons.map((btn, idx) => {
                  const styleMap = {
                    blue: 'bg-sky-500 text-slate-950 hover:bg-sky-400',
                    green: 'bg-emerald-500 text-slate-950 hover:bg-emerald-400',
                    red: 'bg-rose-600 text-white hover:bg-rose-500',
                    amber: 'bg-amber-400 text-slate-950 hover:bg-amber-300',
                    violet: 'bg-violet-500 text-white hover:bg-violet-400',
                    neutral: 'bg-slate-700 text-slate-100 hover:bg-slate-600',
                  };
                  const isSecondary =
                    btn.id === 'pass' ||
                    btn.id === 'bid_pass' ||
                    btn.id === 'ref_bb' ||
                    btn.id === 'cancel_slot' ||
                    btn.id === 'mairie_continue';
                  const shortcutHint =
                    snap.panel!.buttons.length === 1
                      ? 'Entrée'
                      : isSecondary
                        ? 'Échap'
                        : idx < 9
                          ? String(idx + 1)
                          : null;
                  return (
                    <button
                      key={btn.id}
                      type="button"
                      disabled={btn.disabled}
                      onClick={btn.onClick}
                      className={`action-dock-btn inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm ${styleMap[btn.variant]}`}
                    >
                      <span>{btn.label}</span>
                      {shortcutHint && !btn.disabled && (
                        <kbd className="hidden rounded bg-black/20 px-1.5 py-0.5 text-[10px] font-bold opacity-85 sm:inline-block">
                          {shortcutHint}
                        </kbd>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Dice Roll Overlay */}
          {snap.diceOverlay.visible && (
            <div className="pointer-events-none fixed inset-0 z-30 flex flex-col items-center justify-center bg-black/45">
              {snap.diceOverlay.kind === 'normal' ? (
                <div className="animate-dice-roll grid h-24 w-24 grid-cols-3 grid-rows-3 gap-1 rounded-2xl border border-slate-300 bg-gradient-to-br from-white to-slate-200 p-3.5 shadow-2xl">
                  {Array.from({ length: 9 }).map((_, idx) => {
                    const pat: Record<number, number[]> = {
                      1: [4],
                      2: [0, 8],
                      3: [0, 4, 8],
                      4: [0, 2, 6, 8],
                      5: [0, 2, 4, 6, 8],
                      6: [0, 2, 3, 5, 6, 8],
                    };
                    const visible = pat[snap.diceOverlay.value]?.includes(idx);
                    return (
                      <span
                        key={idx}
                        className={`rounded-full bg-slate-900 ${visible ? 'opacity-100' : 'opacity-0'}`}
                      />
                    );
                  })}
                </div>
              ) : (
                <div className="animate-dice-roll flex h-24 w-24 items-center justify-center rounded-2xl border-2 border-slate-600 bg-gradient-to-br from-slate-800 to-black shadow-2xl">
                  {snap.diceOverlay.face === 'VERT' && (
                    <span className="h-11 w-11 rounded-full bg-emerald-500 shadow-[0_0_16px_#22c55e]" />
                  )}
                  {snap.diceOverlay.face === 'ROUGE' && (
                    <span className="h-11 w-11 rounded-full bg-rose-500 shadow-[0_0_16px_#ef4444]" />
                  )}
                  {snap.diceOverlay.face === 'H' && (
                    <span className="text-4xl font-black text-white">H</span>
                  )}
                  {snap.diceOverlay.face === 'X2' && (
                    <span className="text-4xl font-black text-amber-300">×2</span>
                  )}
                </div>
              )}
              <div className="mt-3 rounded-lg bg-slate-950/90 px-4 py-1.5 text-sm font-semibold text-slate-100 shadow-lg">
                {snap.diceOverlay.label}
              </div>
            </div>
          )}

          {/* Animated Nightly Rent Title Deed Payment Overlay */}
          {snap.rentOverlay?.visible && (
            <div
              onClick={() => engineRef.current?.dismissRentOverlay()}
              className="fixed inset-0 z-30 flex cursor-pointer items-center justify-center bg-black/55 p-4"
            >
              <div className="w-full max-w-[390px]">
                <TitleDeedCard
                  hotel={H(snap.rentOverlay.hotelId)}
                  ownerName={snap.rentOverlay.ownerName}
                  ownerColor={snap.rentOverlay.ownerColor}
                  currentStage={snap.rentOverlay.stage}
                  highlightNights={snap.rentOverlay.nights}
                  rentTotal={snap.rentOverlay.total}
                  payerName={snap.rentOverlay.payerName}
                  payerColor={snap.rentOverlay.payerColor}
                  animateRent
                />
                <div className="mt-2 text-center text-[11px] font-medium text-slate-200/90">
                  Touchez la carte <span className="hidden sm:inline">(ou Entrée)</span> pour continuer
                </div>
              </div>
            </div>
          )}

          {/* Toast Notification */}
          {snap.toast && (
            <div className="pointer-events-none fixed bottom-24 left-1/2 z-30 -translate-x-1/2 rounded-lg border border-slate-700 bg-[#0a141d]/95 px-4 py-2 text-center text-xs font-medium text-slate-100 shadow-xl sm:text-sm">
              {snap.toast}
            </div>
          )}

          {/* Journal Side Drawer */}
          {drawerOpen && (
            <>
              <div
                onClick={() => toggleDrawer(false)}
                className="fixed inset-0 z-30 bg-black/50"
              />
              <aside className="fixed top-0 right-0 bottom-0 z-40 flex w-[min(88vw,350px)] flex-col border-l border-slate-700 bg-[#0a141d] p-4 shadow-2xl">
                <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                  <h3 className="text-sm font-bold text-amber-300">Journal de partie</h3>
                  <button
                    type="button"
                    onClick={() => toggleDrawer(false)}
                    className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="my-2.5 max-h-36 overflow-y-auto border-b border-slate-800 pb-2.5 text-xs text-slate-400">
                  <div className="mb-1 font-semibold text-slate-200">Propriétés :</div>
                  {HOTELS.map((h) => {
                    const e = snap.estates[h.id];
                    const own = e.owner !== null ? snap.players[e.owner].name : 'Disponible';
                    return (
                      <div key={h.id} className="flex justify-between py-0.5">
                        <span className="font-medium text-slate-300">{h.name}</span>
                        <span>
                          {own}
                          {e.stage > 0 ? ` · ${stageName(h, e.stage)}` : ''}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="flex-1 space-y-1.5 overflow-y-auto text-xs">
                  {snap.logs.map((l) => {
                    const col =
                      l.kind === 'ok'
                        ? 'text-emerald-300'
                        : l.kind === 'bad'
                          ? 'text-rose-300'
                          : l.kind === 'imp'
                            ? 'text-sky-300'
                            : l.kind === 'warn'
                              ? 'text-amber-300'
                              : 'text-slate-300';
                    return (
                      <div key={l.id} className={`border-b border-slate-800/60 pb-1 ${col}`}>
                        {l.msg}
                      </div>
                    );
                  })}
                </div>

                <div className="mt-3 border-t border-slate-800 pt-3">
                  <button
                    type="button"
                    onClick={() => setQuitConfirmOpen(true)}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/60 bg-rose-950/60 px-3 py-2.5 text-xs font-bold text-rose-200 transition-colors hover:bg-rose-900/70 hover:text-white"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Quitter la partie</span>
                  </button>
                </div>
              </aside>
            </>
          )}

          {/* Quit Game Confirmation Modal */}
          {quitConfirmOpen && (
            <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4">
              <div className="w-full max-w-sm rounded-2xl border border-rose-500/60 bg-[#0d1822] p-5 shadow-2xl">
                <h2 className="font-display text-lg font-bold text-rose-300">
                  Quitter la partie ?
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-300">
                  La partie en cours sera arrêtée et vous retournerez au menu principal.
                </p>
                <div className="mt-5 flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => setQuitConfirmOpen(false)}
                    className="flex-1 rounded-xl border border-slate-600 bg-slate-800 py-2.5 text-sm font-bold text-slate-100 transition-colors hover:bg-slate-700"
                  >
                    Continuer
                  </button>
                  <button
                    type="button"
                    onClick={quitToMenu}
                    className="flex-1 rounded-xl bg-rose-600 py-2.5 text-sm font-bold text-white transition-colors hover:bg-rose-500"
                  >
                    Quitter
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Debtor Choice Modal (User Request #4: Human chooses which hotel to sell) */}
          {snap.debtChoice && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
              <div className="w-full max-w-md rounded-2xl border border-amber-400/70 bg-[#0d1822] p-5 shadow-2xl">
                <h2 className="font-display text-xl font-bold text-amber-300">
                  Découvert — Choisissez un bien à vendre
                </h2>
                <p className="mt-1.5 text-sm text-slate-300">
                  {snap.debtChoice.debtorName}, il vous manque{' '}
                  <strong className="font-mono-num text-rose-300">
                    {snap.debtChoice.debtAmount.toLocaleString('fr-FR')} €
                  </strong>
                  . Sélectionnez quel hôtel mettre aux enchères en premier :
                </p>

                <div className="mt-4 space-y-2">
                  {snap.debtChoice.options.map((opt, idx) => (
                    <button
                      key={opt.hotel.id}
                      type="button"
                      onClick={() => engineRef.current?.chooseDebtProperty(opt.hotel.id)}
                      className="flex w-full items-center justify-between rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-left transition-colors hover:border-amber-400 hover:bg-slate-800"
                    >
                      <div className="flex items-center gap-2.5">
                        {idx < 9 && (
                          <kbd className="hidden rounded bg-slate-800 px-1.5 py-0.5 text-[11px] font-bold text-slate-300 sm:inline-block">
                            {idx + 1}
                          </kbd>
                        )}
                        <div>
                          <div className="text-sm font-bold text-white">{opt.hotel.name}</div>
                          <div className="text-xs text-slate-400">{opt.stageLabel}</div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono-num text-xs font-bold text-amber-300">
                          Base {opt.nominalValue.toLocaleString('fr-FR')} €
                        </div>
                        <div className="text-[11px] text-sky-300">Mettre aux enchères</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Debt Summary Modal */}
          {snap.debtSummary && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
              <div className="w-full max-w-md rounded-2xl border border-slate-600 bg-[#0d1822] p-5 shadow-2xl">
                <h2 className="font-display text-xl font-bold text-amber-300">
                  {snap.debtSummary.title}
                </h2>
                <p className="mt-2 text-sm text-slate-300">{snap.debtSummary.description}</p>
                {snap.debtSummary.sales.length > 0 && (
                  <ul className="mt-3 space-y-1 rounded-lg bg-slate-900/90 p-3 text-xs text-slate-200">
                    {snap.debtSummary.sales.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                )}
                <p className="mt-3 text-sm text-slate-200">
                  Solde final :{' '}
                  <strong className="font-mono-num text-amber-300">
                    {snap.debtSummary.finalMoney.toLocaleString('fr-FR')} €
                  </strong>
                </p>
                <button
                  type="button"
                  onClick={() => engineRef.current?.closeDebtSummary()}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300"
                >
                  <span>Continuer la partie</span>
                  <kbd className="hidden rounded bg-slate-950/15 px-1.5 py-0.5 text-[11px] font-bold text-slate-950 sm:inline-block">
                    Entrée
                  </kbd>
                </button>
              </div>
            </div>
          )}

          {/* Winner Overlay (positioned low & collapsible so the 3D podium, car & fireworks stay unobstructed) */}
          {snap.over && snap.winner && (
            <div className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-3 sm:bottom-6">
              {winnerMinimized ? (
                <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-amber-400/80 bg-[#0d1822]/95 px-3.5 py-2 shadow-2xl">
                  <span
                    className="h-3 w-3 rounded-sm border border-white/60"
                    style={{
                      backgroundColor: `#${snap.winner.color.toString(16).padStart(6, '0')}`,
                    }}
                  />
                  <span className="text-sm font-bold text-amber-300">
                    Victoire : {snap.winner.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setWinnerMinimized(false)}
                    className="ml-2 rounded-lg bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-100 hover:bg-slate-700"
                  >
                    Bilan
                  </button>
                  <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="rounded-lg bg-amber-400 px-3 py-1 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
                  >
                    Rejouer
                  </button>
                </div>
              ) : (
                <div className="pointer-events-auto w-full max-w-md rounded-2xl border border-amber-400 bg-[#0d1822]/95 p-4 text-center shadow-2xl sm:p-5">
                  <div className="flex items-center justify-center gap-2">
                    <span
                      className="h-3.5 w-3.5 rounded-sm border border-white/70"
                      style={{
                        backgroundColor: `#${snap.winner.color.toString(16).padStart(6, '0')}`,
                      }}
                    />
                    <h2 className="font-display text-2xl font-black text-amber-300 sm:text-3xl">
                      Victoire !
                    </h2>
                  </div>
                  <p className="mt-1.5 text-sm text-slate-100 sm:text-base">
                    <strong>{snap.winner.name}</strong> remporte la partie !
                  </p>
                  <p className="mt-1 text-xs text-slate-300 sm:text-sm">
                    Fortune :{' '}
                    <span className="font-mono-num font-bold text-amber-300">
                      {snap.winner.money.toLocaleString('fr-FR')} €
                    </span>{' '}
                    · Complexes : {snap.winner.hotels.length}
                  </p>
                  <div className="mt-4 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setWinnerMinimized(true)}
                      className="flex-1 rounded-xl border border-slate-600 bg-slate-800 py-2 text-xs font-bold text-slate-100 hover:bg-slate-700 sm:text-sm"
                    >
                      Admirer le podium 3D
                    </button>
                    <button
                      type="button"
                      onClick={() => window.location.reload()}
                      className="flex-1 rounded-xl bg-amber-400 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300 sm:text-sm"
                    >
                      Rejouer
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Title Deeds Modal */}
          {deedsOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2.5 sm:p-5">
              <div className="flex max-h-[88vh] w-full max-w-4xl flex-col rounded-2xl border border-slate-700 bg-[#0d1822] p-3 shadow-2xl sm:p-5">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <h2 className="font-display text-xl font-bold text-amber-300">
                    Titres de propriété
                  </h2>
                  <button
                    type="button"
                    onClick={() => setDeedsOpen(false)}
                    className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="mt-3 min-h-0 flex-1 space-y-5 overflow-y-auto pr-1">
                  {[
                    ...snap.players.filter((p) => !p.ai),
                    ...snap.players.filter((p) => p.ai),
                  ].map((owner) => {
                    const ownedHotels = HOTELS.filter(
                      (h) => snap.estates[h.id].owner === owner.id
                    );
                    if (!ownedHotels.length) return null;
                    return (
                      <section key={owner.id} className="space-y-2.5">
                        <div className="flex items-center justify-between border-b border-slate-800/90 pb-1.5">
                          <div className="flex items-center gap-2">
                            <CarBadge color={owner.color} label={owner.name} size="md" />
                            <span className="text-[11px] font-semibold text-slate-400">
                              {owner.ai ? 'IA' : 'Humain'}
                            </span>
                          </div>
                          <span className="text-xs font-bold text-amber-300">
                            {ownedHotels.length} titre{ownedHotels.length > 1 ? 's' : ''}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          {ownedHotels.map((h) => (
                            <TitleDeedCard
                              key={h.id}
                              hotel={h}
                              ownerName={owner.name}
                              ownerColor={owner.color}
                              currentStage={snap.estates[h.id].stage}
                            />
                          ))}
                        </div>
                      </section>
                    );
                  })}

                  {(() => {
                    const freeHotels = HOTELS.filter(
                      (h) => snap.estates[h.id].owner === null
                    );
                    if (!freeHotels.length) return null;
                    return (
                      <section className="space-y-2.5">
                        <div className="flex items-center justify-between border-b border-slate-800/90 pb-1.5">
                          <span className="text-xs font-bold tracking-wider text-slate-300 uppercase">
                            Banque · Sans propriétaire
                          </span>
                          <span className="text-xs font-semibold text-slate-400">
                            {freeHotels.length} disponible{freeHotels.length > 1 ? 's' : ''}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          {freeHotels.map((h) => (
                            <TitleDeedCard
                              key={h.id}
                              hotel={h}
                              ownerName={null}
                              ownerColor={null}
                              currentStage={snap.estates[h.id].stage}
                            />
                          ))}
                        </div>
                      </section>
                    );
                  })()}
                </div>

                <button
                  type="button"
                  onClick={() => setDeedsOpen(false)}
                  className="mt-3 w-full rounded-xl bg-sky-500 py-2 text-sm font-bold text-slate-950 hover:bg-sky-400"
                >
                  Fermer
                </button>
              </div>
            </div>
          )}

          {/* Rules Modal */}
          {helpOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
              <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-[#0d1822] p-5 shadow-2xl">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <h2 className="font-display text-xl font-bold text-amber-300">
                    Règles de la partie
                  </h2>
                  <button
                    type="button"
                    onClick={() => setHelpOpen(false)}
                    className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <div className="mt-3 space-y-2 text-sm leading-relaxed text-slate-300">
                  <p>
                    <strong>Déplacement :</strong> Sens horaire depuis le parking Départ. Un{' '}
                    <strong>6</strong> permet de rejouer. Les cases occupées sont sautées.
                  </p>
                  <p>
                    <strong>Lignes jaunes :</strong> Banque (+2 000 € sauf si 2 joueurs restants sur
                    une partie à plus de 2) et Mairie (achat d&apos;une borne d&apos;entrée par hôtel
                    déjà bâti).
                  </p>
                  <p>
                    <strong>Case Achat &amp; Permis :</strong> Le dé noir spécial (Vert = normal,
                    Rouge = refusé, H = gratuit, ×2 = double) s&apos;applique à l&apos;achat et aux
                    constructions. Un terrain nu adverse peut être racheté à moitié prix avec accord
                    du propriétaire.
                  </p>
                  <p>
                    <strong>Dettes &amp; Enchères :</strong> En cas de découvert, vous choisissez quel
                    hôtel mettre aux enchères en premier pour éponger votre dette.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setHelpOpen(false)}
                  className="mt-4 w-full rounded-xl bg-sky-500 py-2 text-sm font-bold text-slate-950 hover:bg-sky-400"
                >
                  Compris
                </button>
              </div>
            </div>
          )}
        </>
      )}

      <OfflineIndicator />
    </div>
  );
}
