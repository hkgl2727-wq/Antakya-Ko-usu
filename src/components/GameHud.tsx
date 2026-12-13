import { Music, Pause, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  isMuted: boolean;
  onPause: () => void;
  onToggleMute: () => void;
  onSkipTrack: () => void;
}

export function GameHud({
  hud,
  isMuted,
  onPause,
  onToggleMute,
  onSkipTrack,
}: GameHudProps) {
  const [visibleTrackSeq, setVisibleTrackSeq] = useState<number>(0);

  useEffect(() => {
    const seq = hud.musicTrackSeq ?? 0;
    if (!seq || !hud.musicTrackTitle || isMuted) {
      setVisibleTrackSeq(0);
      return;
    }
    setVisibleTrackSeq(seq);
    const timer = window.setTimeout(() => {
      setVisibleTrackSeq((cur) => (cur === seq ? 0 : cur));
    }, 3200);
    return () => window.clearTimeout(timer);
  }, [hud.musicTrackSeq, hud.musicTrackTitle, isMuted]);

  const showNowPlaying =
    !isMuted &&
    !hud.monumentCard &&
    !hud.culturalCard &&
    Boolean(hud.musicTrackTitle) &&
    visibleTrackSeq > 0 &&
    visibleTrackSeq === (hud.musicTrackSeq ?? 0);
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-5">
      {/* Top Perimeter Cluster */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left: Score, Multiplier, Distance & Coins */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="rounded-lg border border-amber-300/30 px-3.5 py-2 shadow-lg"
            style={{ backgroundColor: 'rgba(22, 16, 11, 0.84)' }}
          >
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-widest text-amber-300/85">
                SKOR
              </span>
              {hud.multiplier > 1 && (
                <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-black text-stone-950 tabular-nums">
                  {hud.multiplier}X
                </span>
              )}
            </div>
            <div className="font-display hud-text-stroke text-2xl font-black leading-none text-white tabular-nums sm:text-3xl">
              {hud.score.toLocaleString('tr-TR')}
            </div>
            <div className="mt-1 flex items-center gap-3 text-xs font-bold text-amber-100/85 tabular-nums">
              <span>{hud.distance} m</span>
              <span className="opacity-40">•</span>
              <span className={hud.speedBoostActive ? 'text-cyan-300' : ''}>
                {hud.speedKmh} km/s
              </span>
            </div>
          </div>

          <div
            className="flex items-center gap-2 rounded-lg border border-amber-300/30 px-3 py-2 shadow-lg"
            style={{ backgroundColor: 'rgba(22, 16, 11, 0.84)' }}
          >
            {/* Bespoke SVG Gold Coin Icon */}
            <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0" aria-hidden="true">
              <circle cx="12" cy="12" r="10" fill="#b45309" />
              <circle cx="12" cy="12" r="8.5" fill="#fbbf24" />
              <circle cx="12" cy="12" r="6" fill="none" stroke="#fef08a" strokeWidth="1.5" />
              <path d="M12 7.5 L14.5 12 L12 16.5 L9.5 12 Z" fill="#fef08a" />
            </svg>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-amber-300/85">
                ALTIN
              </div>
              <div className="font-display text-xl font-extrabold leading-none text-amber-300 tabular-nums">
                {hud.coins}
              </div>
              <div
                data-testid="hud-vault-gold"
                className="mt-0.5 text-[10px] font-bold text-amber-100/80 tabular-nums"
              >
                Kasa: {hud.vaultGold.toLocaleString('tr-TR')}
              </div>
            </div>
          </div>

          {hud.chaseAlert && (
            <div
              className="flex items-center gap-2 rounded-lg border border-rose-400/55 px-3 py-2 shadow-lg"
              style={{ backgroundColor: 'rgba(127, 29, 29, 0.86)' }}
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
                <path
                  d="M4 15 L7 8 L17 8 L20 15 Z"
                  fill="#1d4ed8"
                  stroke="#f8fafc"
                  strokeWidth="1.5"
                />
                <circle cx="12" cy="11.5" r="2.2" fill="#facc15" />
                <rect x="6" y="15" width="12" height="3.5" rx="1" fill="#0f172a" />
              </svg>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-rose-200">
                  Zabıta Peşinde!
                </div>
                <div className="mt-1 h-1.5 w-20 overflow-hidden rounded-full bg-black/40">
                  <div
                    className="h-full bg-rose-400 transition-all duration-100"
                    style={{
                      width: `${Math.round(Math.max(12, Math.min(100, hud.chaseDangerRatio * 100)))}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Kaykay (Double-Tap / Space) Status & Timer Tile */}
          <div
            data-testid="skateboard-hud"
            className={`flex items-center gap-2 rounded-lg border px-3 py-2 shadow-lg ${
              hud.skateboardActive
                ? 'border-purple-400/80'
                : hud.skateboardCooldown > 0
                  ? 'border-white/20'
                  : 'border-purple-300/45'
            }`}
            style={{
              backgroundColor: hud.skateboardActive
                ? 'rgba(76, 29, 149, 0.88)'
                : 'rgba(22, 16, 11, 0.84)',
            }}
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
              <path
                d="M3 13 C5 10 7 11 12 11 C17 11 19 10 21 13"
                fill="none"
                stroke={hud.skateboardActive ? '#38bdf8' : '#c084fc'}
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              <circle cx="7.5" cy="16.5" r="2" fill="#e9d5ff" />
              <circle cx="16.5" cy="16.5" r="2" fill="#e9d5ff" />
            </svg>
            <div className="min-w-[82px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-purple-200">
                  {hud.skateboardActive
                    ? 'KAYKAY'
                    : hud.skateboardCooldown > 0
                      ? 'DOLUYOR'
                      : 'KAYKAY HAZIR'}
                </span>
                {(hud.skateboardActive || hud.skateboardCooldown > 0) && (
                  <span className="text-[11px] font-black tabular-nums text-cyan-300">
                    {hud.skateboardActive
                      ? `${hud.skateboardRemaining.toFixed(1)}s`
                      : `${hud.skateboardCooldown.toFixed(1)}s`}
                  </span>
                )}
              </div>
              {hud.skateboardActive ? (
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-black/40">
                  <div
                    className="h-full bg-gradient-to-r from-purple-400 to-cyan-300 transition-all duration-100"
                    style={{
                      width: `${Math.round(
                        Math.max(
                          0,
                          Math.min(
                            100,
                            (hud.skateboardRemaining / Math.max(0.1, hud.skateboardDuration)) * 100,
                          ),
                        ),
                      )}%`,
                    }}
                  />
                </div>
              ) : hud.skateboardCooldown > 0 ? (
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-black/40">
                  <div
                    className="h-full bg-purple-400/75 transition-all duration-100"
                    style={{
                      width: `${Math.round(
                        Math.max(
                          0,
                          Math.min(
                            100,
                            (1 - hud.skateboardCooldown / Math.max(0.1, hud.skateboardCooldownTotal)) * 100,
                          ),
                        ),
                      )}%`,
                    }}
                  />
                </div>
              ) : (
                <div className="mt-0.5 text-[10px] font-semibold text-purple-100/80">
                  Space / Çift Tık
                </div>
              )}
            </div>
          </div>

          {hud.playMode === 'story' && hud.levelGoal && (
            <div
              data-testid="level-goal-hud"
              className="min-w-[164px] rounded-lg border border-emerald-400/45 px-3 py-2 shadow-lg"
              style={{ backgroundColor: 'rgba(17, 24, 22, 0.88)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-300">
                  Bölüm {hud.levelGoal.level} · {hud.levelGoal.modeTitle}
                </span>
                {hud.levelGoal.timeRemainingSeconds !== null && (
                  <span
                    className={`text-xs font-black tabular-nums ${
                      hud.levelGoal.timeRemainingSeconds <= 8
                        ? 'text-rose-400'
                        : 'text-amber-300'
                    }`}
                  >
                    {hud.levelGoal.timeRemainingSeconds.toFixed(1)}sn
                  </span>
                )}
              </div>
              <div className="font-display mt-0.5 text-sm font-black text-white tabular-nums">
                {hud.levelGoal.finishArchSpawned
                  ? 'Bitiş Kemeri Önde!'
                  : hud.levelGoal.goalText}
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full transition-all duration-100"
                  style={{
                    width: `${Math.round(
                      Math.max(
                        4,
                        Math.min(
                          100,
                          (hud.levelGoal.progressCurrent /
                            Math.max(1, hud.levelGoal.progressTarget)) *
                            100,
                        ),
                      ),
                    )}%`,
                    backgroundColor: hud.levelGoal.accentHex,
                  }}
                />
              </div>
            </div>
          )}

          {hud.starterShieldActive && (
            <div
              data-testid="shield-hud"
              className="flex items-center gap-1.5 rounded-lg border border-cyan-400/75 px-3 py-2 shadow-lg"
              style={{ backgroundColor: 'rgba(8, 51, 68, 0.88)' }}
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
                <path
                  d="M12 3 L19 6 V12 C19 16.5 15.8 19.8 12 21.5 C8.2 19.8 5 16.5 5 12 V6 Z"
                  fill="#06b6d4"
                  stroke="#cffafe"
                  strokeWidth="1.5"
                />
              </svg>
              <span className="text-[10px] font-black uppercase tracking-wider text-cyan-200">
                Kalkan Aktif
              </span>
            </div>
          )}
        </div>

        {/* Top-Right: Next Music, Mute & Pause Icon Buttons + Monument/Cultural Cards */}
        <div className="flex flex-col items-end gap-2.5">
          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              tabIndex={-1}
              data-testid="skip-music-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onSkipTrack();
              }}
              aria-label="Sonraki Müzik [N]"
              title="Sonraki Müzik"
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg border border-amber-200/30 text-amber-100 shadow-lg transition-colors hover:border-amber-300 hover:text-white"
              style={{ backgroundColor: 'rgba(22, 16, 11, 0.84)' }}
            >
              <SkipForward className="h-5 w-5 text-emerald-300" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={isMuted ? 'Sesi Aç [M]' : 'Sesi Kapat [M]'}
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg border border-amber-200/30 text-amber-100 shadow-lg transition-colors hover:border-amber-300 hover:text-white"
              style={{ backgroundColor: 'rgba(22, 16, 11, 0.84)' }}
            >
              {isMuted ? (
                <VolumeX className="h-5 w-5 text-rose-400" />
              ) : (
                <Volume2 className="h-5 w-5 text-amber-300" />
              )}
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              aria-label="Oyunu Duraklat [P]"
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg border border-amber-200/30 text-amber-100 shadow-lg transition-colors hover:border-amber-300 hover:text-white"
              style={{ backgroundColor: 'rgba(22, 16, 11, 0.84)' }}
            >
              <Pause className="h-5 w-5" />
            </button>
          </div>

          {showNowPlaying && (
            <div
              key={hud.musicTrackSeq}
              data-testid="now-playing-toast"
              className="flex max-w-[230px] items-center gap-1.5 rounded-lg border border-emerald-400/35 px-2.5 py-1 shadow-lg"
              style={{ backgroundColor: 'rgba(17, 24, 22, 0.86)' }}
            >
              <Music className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
              <span className="truncate text-[11px] font-bold text-emerald-100">
                {hud.musicTrackTitle}
              </span>
            </div>
          )}

          {/* Mekan Kartı (3 seconds when passing beside a Hatay landmark) */}
          {hud.monumentCard && (
            <aside
              key={hud.monumentCard.kind}
              aria-label="Mekan Kartı"
              className="animate-culture-card w-64 rounded-xl border border-amber-300/45 p-3 shadow-2xl sm:w-72"
              style={{ backgroundColor: 'rgba(22, 16, 11, 0.9)' }}
            >
              <div className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: hud.monumentCard.accentHex }}
                />
                <span className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
                  Mekan Kartı
                </span>
              </div>
              <h3 className="font-display mt-1 text-sm font-extrabold text-white">
                {hud.monumentCard.title}
              </h3>
              <p className="mt-1 text-xs leading-snug text-amber-50/90">
                {hud.monumentCard.fact}
              </p>
            </aside>
          )}

          {/* Cultural Info Card (at distance milestones: 250m, 500m, 750m...) */}
          {!hud.monumentCard && hud.culturalCard && (
            <aside
              key={hud.culturalCard.id}
              aria-label="Kültürel Bilgi Kartı"
              className="animate-culture-card w-64 rounded-xl border border-amber-300/35 p-3 shadow-2xl sm:w-72"
              style={{ backgroundColor: 'rgba(22, 16, 11, 0.88)' }}
            >
              <div className="flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-sm"
                  style={{ backgroundColor: hud.culturalCard.accentHex }}
                />
                <span className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
                  {hud.culturalCard.regionLabel} · {hud.culturalCard.milestoneMeters}m
                </span>
              </div>
              <h3 className="font-display mt-1 text-sm font-extrabold text-white">
                {hud.culturalCard.title}
              </h3>
              <p className="mt-1 text-xs leading-snug text-amber-50/85">
                {hud.culturalCard.fact}
              </p>
            </aside>
          )}
        </div>
      </div>

      {/* Story Level Mission Intro Banner (first 3.4s of level) */}
      {hud.playMode === 'story' &&
        hud.levelGoal &&
        hud.levelGoal.showIntroBanner &&
        !hud.nearMiss &&
        !hud.pickupToast && (
          <div
            data-testid="mission-intro-banner"
            className="fixed left-1/2 top-28 z-25 w-[min(92vw,420px)] -translate-x-1/2 rounded-xl border border-amber-300/45 px-4 py-2.5 text-center shadow-2xl sm:top-24"
            style={{ backgroundColor: 'rgba(20, 14, 10, 0.90)' }}
          >
            <div className="text-[11px] font-black uppercase tracking-widest text-amber-300">
              Bölüm {hud.levelGoal.level} · {hud.levelGoal.themeName}
            </div>
            <div className="font-display mt-0.5 text-base font-black text-white sm:text-lg">
              {hud.levelGoal.modeTitle}
            </div>
            <div className="mt-0.5 text-xs font-bold text-emerald-300">
              Hedef: {hud.levelGoal.goalText}
            </div>
          </div>
        )}

      {/* Transient Near-Miss Notification ("Kıl Payı! +50") */}
      {hud.nearMiss && (
        <div
          key={hud.nearMiss.id}
          className="animate-near-miss fixed left-1/2 top-24 z-30 rounded-lg border border-amber-300/70 px-4 py-1.5 shadow-xl"
          style={{ backgroundColor: 'rgba(180, 83, 9, 0.92)' }}
        >
          <span className="font-display text-base font-black tracking-wide text-amber-100 tabular-nums sm:text-lg">
            {hud.nearMiss.label}
          </span>
        </div>
      )}

      {/* Transient Collectible / Power-Up Pickup Toast */}
      {hud.pickupToast && (
        <div
          key={hud.pickupToast.id}
          data-testid="pickup-toast"
          className="animate-pickup-toast fixed left-1/2 top-24 z-30 rounded-lg border border-white/25 px-3.5 py-1 shadow-lg sm:top-12"
          style={{ backgroundColor: 'rgba(20, 16, 12, 0.9)' }}
        >
          <span
            className="font-display text-sm font-extrabold tracking-wide tabular-nums sm:text-base"
            style={{ color: hud.pickupToast.color }}
          >
            {hud.pickupToast.label}
          </span>
        </div>
      )}

      {/* Bottom-Left Active Power-Up Countdown Bars */}
      <div className="flex flex-col gap-2 sm:max-w-xs">
        {hud.activePowerUps.map((pw) => {
          const pct = Math.max(
            0,
            Math.min(100, (pw.remainingSeconds / pw.totalSeconds) * 100),
          );
          return (
            <div
              key={pw.kind}
              className="rounded-lg border border-white/20 px-3 py-2 shadow-lg"
              style={{ backgroundColor: 'rgba(22, 16, 11, 0.86)' }}
            >
              <div className="flex items-center justify-between gap-3 text-xs font-bold text-white">
                <span>{pw.label}</span>
                <span className="tabular-nums text-amber-300">
                  {pw.remainingSeconds.toFixed(1)}s
                </span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full transition-all duration-100"
                  style={{ width: `${pct}%`, backgroundColor: pw.color }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
