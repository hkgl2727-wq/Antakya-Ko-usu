import { useRef } from 'react';
import { ChevronLeft, ChevronRight, Play, ShoppingBag, Trophy, Volume2, VolumeX } from 'lucide-react';
import {
  CHARACTERS,
  REGIONS,
  type CharacterId,
  type RegionId,
} from '../game/types';

interface TitleOverlayProps {
  selectedCharacter: CharacterId;
  selectedRegion: RegionId;
  bestScore: number;
  vaultGold: number;
  isMuted: boolean;
  onSelectCharacter: (id: CharacterId) => void;
  onSelectRegion: (id: RegionId) => void;
  onStart: () => void;
  onOpenMarket: () => void;
  onToggleMute: () => void;
}

export function TitleOverlay({
  selectedCharacter,
  selectedRegion,
  bestScore,
  vaultGold,
  isMuted,
  onSelectCharacter,
  onSelectRegion,
  onStart,
  onOpenMarket,
  onToggleMute,
}: TitleOverlayProps) {
  const touchStartXRef = useRef<number | null>(null);

  const charIdx = CHARACTERS.findIndex((c) => c.id === selectedCharacter);
  const currentChar = CHARACTERS[charIdx >= 0 ? charIdx : 0];

  const stepCharacter = (delta: -1 | 1) => {
    const nextIdx =
      (charIdx + delta + CHARACTERS.length) % CHARACTERS.length;
    onSelectCharacter(CHARACTERS[nextIdx].id);
  };

  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4 sm:p-8"
      onTouchStart={(e) => {
        if (e.touches.length > 0) {
          touchStartXRef.current = e.touches[0].clientX;
        }
      }}
      onTouchEnd={(e) => {
        if (touchStartXRef.current === null || e.changedTouches.length === 0) {
          return;
        }
        const dx = e.changedTouches[0].clientX - touchStartXRef.current;
        touchStartXRef.current = null;
        if (Math.abs(dx) > 42) {
          stepCharacter(dx < 0 ? 1 : -1);
        }
      }}
    >
      {/* Top Bar: Bespoke SVG Emblem Lockup + Sound Button */}
      <div className="flex items-start justify-between gap-2 sm:gap-4">
        <div className="pointer-events-auto min-w-0 max-w-md">
          <svg
            viewBox="0 0 380 86"
            className="h-11 w-auto drop-shadow-[0_4px_10px_rgba(15,10,6,0.55)] sm:h-20"
            role="img"
            aria-label="Hatay Koşusu 3D"
          >
            {/* Ornamental Hatay Arch Crest */}
            <path
              d="M12 68 V34 C12 18 28 8 44 8 C60 8 76 18 76 34 V68 Z"
              fill="#291b12"
              stroke="#f59e0b"
              strokeWidth="3"
            />
            <path
              d="M22 68 V36 C22 25 32 18 44 18 C56 18 66 25 66 36 V68"
              fill="none"
              stroke="#fde68a"
              strokeWidth="2"
            />
            {/* Runner Silhouette Chevron */}
            <path
              d="M36 52 L44 30 L55 44 L47 44 L44 54 Z"
              fill="#f97316"
            />
            <circle cx="46" cy="24" r="4.5" fill="#fde68a" />
            {/* Title Typography */}
            <text
              x="92"
              y="42"
              fill="#fffaf2"
              fontFamily="Outfit, sans-serif"
              fontWeight="900"
              fontSize="32"
              letterSpacing="1.2"
              stroke="#1a120b"
              strokeWidth="5"
              paintOrder="stroke fill"
            >
              HATAY KOŞUSU
            </text>
            <text
              x="94"
              y="66"
              fill="#fcd34d"
              fontFamily="Plus Jakarta Sans, sans-serif"
              fontWeight="700"
              fontSize="14"
              letterSpacing="2.2"
              stroke="#1a120b"
              strokeWidth="3.5"
              paintOrder="stroke fill"
            >
              ANTAKYA &amp; İSKENDERUN 3D
            </text>
          </svg>
        </div>

        <div className="pointer-events-auto flex shrink-0 flex-wrap items-center justify-end gap-1.5 sm:gap-2">
          <div
            data-testid="title-vault-balance"
            className="flex items-center gap-1.5 rounded-lg border border-amber-400/45 px-2.5 py-2 text-amber-200 shadow-lg sm:gap-2 sm:px-3"
            style={{ backgroundColor: 'rgba(26, 18, 11, 0.88)' }}
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" aria-hidden="true">
              <circle cx="12" cy="12" r="10" fill="#b45309" />
              <circle cx="12" cy="12" r="8.5" fill="#fbbf24" />
              <circle cx="12" cy="12" r="6" fill="none" stroke="#fef08a" strokeWidth="1.5" />
              <path d="M12 7.5 L14.5 12 L12 16.5 L9.5 12 Z" fill="#fef08a" />
            </svg>
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-200/80 sm:text-xs">
              Kasa
            </span>
            <span className="font-display text-sm font-black tabular-nums text-amber-300 sm:text-base">
              {vaultGold.toLocaleString('tr-TR')}
            </span>
          </div>

          {bestScore > 0 && (
            <div
              className="flex items-center gap-1.5 rounded-lg border border-amber-400/40 px-2.5 py-2 text-amber-200 shadow-lg sm:gap-2 sm:px-3"
              style={{ backgroundColor: 'rgba(26, 18, 11, 0.86)' }}
            >
              <Trophy className="h-4 w-4 text-amber-400" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-200/80 sm:text-xs">
                Rekor
              </span>
              <span className="font-display text-sm font-bold tabular-nums text-white sm:text-base">
                {bestScore.toLocaleString('tr-TR')}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={isMuted ? 'Sesi Aç' : 'Sesi Kapat'}
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-amber-200/25 text-amber-100 transition-colors hover:border-amber-300/60 hover:text-white"
            style={{ backgroundColor: 'rgba(26, 18, 11, 0.86)' }}
          >
            {isMuted ? (
              <VolumeX className="h-5 w-5 text-rose-400" />
            ) : (
              <Volume2 className="h-5 w-5 text-amber-300" />
            )}
          </button>
        </div>
      </div>

      {/* Left / Bottom Character & Region Selector Panel */}
      <div className="flex flex-col gap-2 sm:max-w-[430px] sm:gap-3">
        {/* Region Switcher */}
        <div
          className="pointer-events-auto rounded-xl border border-amber-300/25 p-2 shadow-xl sm:p-2.5"
          style={{ backgroundColor: 'rgba(24, 17, 12, 0.88)' }}
        >
          <div className="mb-1.5 flex items-center justify-between px-1 sm:mb-2">
            <span className="text-[11px] font-bold uppercase tracking-widest text-amber-300/90">
              Koşu Rotası Seçimi
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {REGIONS.map((reg) => {
              const active = reg.id === selectedRegion;
              return (
                <button
                  key={reg.id}
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSelectRegion(reg.id);
                  }}
                  aria-pressed={active}
                  className={`cursor-pointer rounded-lg border px-3 py-2 text-left transition-all ${
                    active
                      ? 'border-amber-400 text-white shadow-md'
                      : 'border-white/10 text-amber-100/75 hover:border-white/30 hover:text-white'
                  }`}
                  style={{
                    backgroundColor: active
                      ? reg.id === 'antakya'
                        ? 'rgba(180, 83, 9, 0.82)'
                        : 'rgba(2, 132, 199, 0.82)'
                      : 'rgba(15, 11, 8, 0.55)',
                  }}
                >
                  <div className="font-display text-sm font-bold leading-tight">
                    {reg.id === 'antakya' ? 'Antakya Çarşı' : 'İskenderun Sahil'}
                  </div>
                  <div className="mt-0.5 line-clamp-1 text-[11px] opacity-85">
                    {reg.id === 'antakya'
                      ? 'Tarihi taş kemerler'
                      : 'Palmiye & Akdeniz'}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Character Selector Card */}
        <div
          className="pointer-events-auto rounded-xl border border-amber-300/25 p-4 shadow-2xl"
          style={{ backgroundColor: 'rgba(24, 17, 12, 0.90)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                stepCharacter(-1);
              }}
              aria-label="Önceki Karakter"
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-black/35 text-amber-100 transition-colors hover:border-amber-400 hover:text-white"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>

            <div className="min-w-0 flex-1 text-center">
              <div className="flex items-center justify-center gap-2">
                <span
                  className="inline-block h-3 w-3 rounded-sm"
                  style={{ backgroundColor: currentChar.accentColor }}
                />
                <h2 className="font-display text-2xl font-extrabold tracking-tight text-white">
                  {currentChar.name}
                </h2>
              </div>
              <p className="text-xs font-bold uppercase tracking-widest text-amber-300">
                {currentChar.title}
              </p>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                stepCharacter(1);
              }}
              aria-label="Sonraki Karakter"
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-black/35 text-amber-100 transition-colors hover:border-amber-400 hover:text-white"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          </div>

          <div
            className="mt-3 rounded-lg border border-white/10 px-3 py-2.5"
            style={{ backgroundColor: 'rgba(12, 9, 6, 0.6)' }}
          >
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
              Özel Yetenek · {currentChar.passiveTitle}
            </div>
            <p className="mt-0.5 text-xs leading-relaxed text-amber-50/90">
              {currentChar.passiveDescription}
            </p>
          </div>

          {/* Character Quick Dots */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
            {CHARACTERS.map((char) => {
              const isSelected = char.id === currentChar.id;
              return (
                <button
                  key={char.id}
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSelectCharacter(char.id);
                  }}
                  aria-label={`${char.name} seç`}
                  aria-pressed={isSelected}
                  className={`cursor-pointer rounded px-2 py-1 text-xs font-bold transition-all ${
                    isSelected
                      ? 'text-white ring-2 ring-amber-400'
                      : 'text-amber-100/70 hover:text-white'
                  }`}
                  style={{
                    backgroundColor: isSelected
                      ? char.accentColor
                      : 'rgba(255,255,255,0.08)',
                  }}
                >
                  {char.name}
                </button>
              );
            })}
          </div>

          {/* Primary Start CTA & Market Button */}
          <div className="mt-3 flex gap-2 sm:mt-3.5">
            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onStart();
              }}
              className="font-display flex flex-[1.5] cursor-pointer items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-3 text-base font-black tracking-wide text-stone-950 shadow-lg transition-transform hover:bg-amber-400 active:scale-[0.98] sm:px-6 sm:py-3.5 sm:text-lg"
            >
              <Play className="h-5 w-5 fill-stone-950" />
              KOŞUYA BAŞLA
            </button>

            <button
              type="button"
              data-testid="open-market-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenMarket();
              }}
              className="font-display flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border border-amber-300/45 bg-stone-800 px-3 py-3 text-sm font-black tracking-wide text-amber-200 shadow-lg transition-colors hover:border-amber-300 hover:bg-stone-700 hover:text-white sm:py-3.5 sm:text-base"
            >
              <ShoppingBag className="h-5 w-5 text-amber-400" />
              MARKET
            </button>
          </div>
        </div>

        {/* Single Flat Control Hint Line */}
        <p
          className="w-fit self-center rounded-md px-2.5 py-1 text-center text-[11px] font-semibold tracking-wide text-amber-50 sm:self-start sm:text-left sm:text-xs"
          style={{ backgroundColor: 'rgba(20, 14, 9, 0.78)' }}
        >
          ← → / A D Şerit · ↑ / W Zıpla · ↓ / S Kay · Space / Shift / Çift Dokun: Kaykay · P Duraklat
        </p>
      </div>
    </div>
  );
}
