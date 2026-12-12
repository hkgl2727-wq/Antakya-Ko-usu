import { Home, Play, RotateCcw, ShoppingBag, Trophy } from 'lucide-react';
import type { RunSummary } from '../game/types';

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onReturnToTitle: () => void;
}

export function PauseModal({
  onResume,
  onRestart,
  onReturnToTitle,
}: PauseModalProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(15, 10, 6, 0.72)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-amber-300/35 p-6 shadow-2xl"
        style={{ backgroundColor: '#1f1610' }}
      >
        <h2
          id="pause-title"
          className="font-display text-center text-2xl font-extrabold text-white"
        >
          Oyun Duraklatıldı
        </h2>
        <p className="mt-1 text-center text-xs font-medium text-amber-200/75">
          Devam etmek için hazır olduğunda koşuya dön.
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onResume();
            }}
            className="font-display flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-amber-500 px-5 py-3 text-base font-black text-stone-950 transition-colors hover:bg-amber-400"
          >
            <Play className="h-5 w-5 fill-stone-950" />
            Devam Et
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            className="font-display flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-amber-300/30 bg-stone-800 px-5 py-3 text-base font-bold text-white transition-colors hover:bg-stone-700"
          >
            <RotateCcw className="h-4 w-4" />
            Tekrar Oyna
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onReturnToTitle();
            }}
            className="font-display flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-white/15 bg-stone-900 px-5 py-3 text-sm font-bold text-amber-100 transition-colors hover:bg-stone-800"
          >
            <Home className="h-4 w-4" />
            Karakter Seç
          </button>
        </div>
      </div>
    </div>
  );
}

interface GameOverModalProps {
  summary: RunSummary;
  vaultGold: number;
  onRestart: () => void;
  onOpenMarket: () => void;
  onReturnToTitle: () => void;
}

export function GameOverModal({
  summary,
  vaultGold,
  onRestart,
  onOpenMarket,
  onReturnToTitle,
}: GameOverModalProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(15, 10, 6, 0.78)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="gameover-title"
    >
      <div
        className="w-full max-w-md rounded-2xl border border-amber-300/40 p-6 shadow-2xl"
        style={{ backgroundColor: '#1f1610' }}
      >
        <div className="text-center">
          {summary.isNewBest && (
            <div className="mb-2 inline-flex items-center gap-1.5 rounded bg-amber-500 px-2.5 py-0.5 text-xs font-black uppercase tracking-wider text-stone-950">
              <Trophy className="h-3.5 w-3.5" />
              Yeni Rekor!
            </div>
          )}
          <h2
            id="gameover-title"
            className="font-display text-3xl font-black tracking-tight text-white"
          >
            {summary.caughtByPolice ? 'Yakalandın!' : 'Oyun Bitti'}
          </h2>
          <p className="mt-1 text-xs font-semibold text-amber-200/75">
            {summary.caughtByPolice
              ? 'Zabıta ve polis köpeği seni yakaladı · '
              : ''}
            {summary.regionId === 'antakya'
              ? 'Antakya Tarihi Çarşı Rotası'
              : 'İskenderun Sahil Rotası'}
          </p>
        </div>

        {/* Stat Tiles */}
        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-amber-400/30 bg-stone-900/90 p-3.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300/80">
              Toplam Skor
            </div>
            <div className="font-display mt-1 text-2xl font-black text-white tabular-nums">
              {summary.score.toLocaleString('tr-TR')}
            </div>
          </div>

          <div className="rounded-xl border border-amber-400/30 bg-stone-900/90 p-3.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300/80">
              Rekor Skor
            </div>
            <div className="font-display mt-1 text-2xl font-black text-amber-300 tabular-nums">
              {summary.bestScore.toLocaleString('tr-TR')}
            </div>
          </div>

          <div className="rounded-xl border border-white/15 bg-stone-900/90 p-3.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-200/70">
              Toplanan Altın · Kasa
            </div>
            <div className="font-display mt-1 text-xl font-extrabold text-amber-400 tabular-nums">
              +{summary.coins}{' '}
              <span className="text-sm font-bold text-amber-200/85">
                ({vaultGold.toLocaleString('tr-TR')})
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-white/15 bg-stone-900/90 p-3.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-200/70">
              Mesafe
            </div>
            <div className="font-display mt-1 text-xl font-extrabold text-white tabular-nums">
              {summary.distance} m
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            className="font-display flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg bg-amber-500 px-5 py-3.5 text-base font-black text-stone-950 transition-colors hover:bg-amber-400"
          >
            <RotateCcw className="h-4 w-4" />
            Tekrar Oyna
          </button>

          <button
            type="button"
            data-testid="gameover-market-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenMarket();
            }}
            className="font-display flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-amber-300/40 bg-stone-800 px-4 py-3.5 text-base font-bold text-amber-200 transition-colors hover:bg-stone-700"
          >
            <ShoppingBag className="h-4 w-4 text-amber-400" />
            Market
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onReturnToTitle();
            }}
            className="font-display flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border border-white/20 bg-stone-800 px-4 py-3.5 text-base font-bold text-white transition-colors hover:bg-stone-700"
          >
            <Home className="h-4 w-4" />
            Karakter Seç
          </button>
        </div>
      </div>
    </div>
  );
}
