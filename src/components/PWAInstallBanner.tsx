import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState<'ios' | 'android' | null>(null);

  if (isInstalled) {
    return null;
  }

  const handleClick = () => {
    if (isInstallable) {
      void install();
    } else if (isIOS) {
      setShowGuide('ios');
    } else if (isAndroid) {
      setShowGuide('android');
    }
  };

  if (!isInstallable && !isIOS && !isAndroid) {
    return null;
  }

  return (
    <>
      {compact ? (
        <button
          type="button"
          onClick={handleClick}
          title="Installer l'application"
          className="flex h-9 items-center gap-1.5 rounded-lg border border-sky-400/60 bg-sky-500/20 px-2.5 text-xs font-semibold text-sky-200 transition-colors hover:bg-sky-500/30"
        >
          <Download className="h-4 w-4 text-sky-300" />
          <span className="hidden sm:inline">Installer</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-sky-400/50 bg-[#0e2233]/95 px-4 py-2.5 text-sm font-bold text-sky-100 shadow-md transition-colors hover:bg-[#132d44]"
        >
          <Smartphone className="h-4 w-4 text-sky-300" />
          <span>
            {isInstallable
              ? 'Installer l’application (Android / Chrome)'
              : isIOS
                ? 'Installer sur iPhone / iPad'
                : 'Installer sur Android (hors-ligne)'}
          </span>
        </button>
      )}

      {showGuide && (
        <div
          onClick={() => setShowGuide(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-slate-700 bg-[#0e1b24] p-5 text-slate-200 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <h3 className="text-sm font-bold text-amber-300">
                {showGuide === 'ios'
                  ? 'Installer sur iPhone / iPad'
                  : 'Installer sur Android (Chrome)'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {showGuide === 'android' ? (
              <ol className="mt-3 list-decimal space-y-2 pl-4 text-xs leading-relaxed text-slate-300">
                <li>
                  Ouvrez l&apos;application directement dans <strong>Google Chrome</strong> sur Android
                  (hors aperçu intégré si besoin).
                </li>
                <li>
                  Appuyez sur le menu <strong>⋮</strong> en haut à droite de Chrome.
                </li>
                <li>
                  Touchez <strong>Installer l&apos;application</strong> ou{' '}
                  <strong>Ajouter à l&apos;écran d&apos;accueil</strong>. Le jeu fonctionnera en plein écran même hors-ligne.
                </li>
              </ol>
            ) : (
              <ol className="mt-3 list-decimal space-y-2 pl-4 text-xs leading-relaxed text-slate-300">
                <li>
                  Touchez le bouton <strong>Partager</strong> dans la barre Safari.
                </li>
                <li>
                  Faites défiler et touchez <strong>Sur l&apos;écran d&apos;accueil</strong>.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(null)}
              className="mt-4 w-full rounded-lg bg-amber-400 py-2 text-xs font-bold text-slate-950 hover:bg-amber-300"
            >
              Compris
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="pointer-events-none fixed bottom-3 left-3 z-40 flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-slate-950/92 px-3 py-1.5 text-xs font-semibold text-amber-200 shadow-lg">
      <WifiOff className="h-3.5 w-3.5 text-amber-300" />
      <span>Mode hors-ligne</span>
    </div>
  );
};
