import { useEffect, useState } from 'react';
import { Check, Shield, ShoppingBag, Sparkles, X } from 'lucide-react';
import {
  MARKET_OUTFITS,
  MARKET_SKATEBOARDS,
  MARKET_SPECIALS,
} from '../game/rules';
import type {
  MarketCategory,
  MarketSaveState,
  OutfitId,
  SkateboardSkinId,
  SpecialPerkId,
} from '../game/types';

interface MarketFeedback {
  tone: 'error' | 'success';
  message: string;
}

interface MarketModalProps {
  marketState: MarketSaveState;
  feedback: MarketFeedback | null;
  onBuy: (category: MarketCategory, itemId: string) => void;
  onEquip: (category: MarketCategory, itemId: string) => void;
  onClose: () => void;
}

function GoldCoinSvg({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="#b45309" />
      <circle cx="12" cy="12" r="8.5" fill="#fbbf24" />
      <circle cx="12" cy="12" r="6" fill="none" stroke="#fef08a" strokeWidth="1.5" />
      <path d="M12 7.5 L14.5 12 L12 16.5 L9.5 12 Z" fill="#fef08a" />
    </svg>
  );
}

function OutfitPreviewSvg({
  primary,
  secondary,
  accent,
}: {
  primary: string;
  secondary: string;
  accent: string;
}) {
  return (
    <svg viewBox="0 0 64 64" className="h-14 w-14 shrink-0" aria-hidden="true">
      <rect x="6" y="6" width="52" height="52" rx="12" fill="#140e0a" stroke="#ffffff1f" />
      <path
        d="M21 18 L27 14 H37 L43 18 L51 27 L45 34 L41 30 V48 H23 V30 L19 34 L13 27 Z"
        fill={primary}
        stroke={secondary}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <rect x="24" y="29" width="16" height="5" rx="1.5" fill={accent} />
      <path d="M27 14 Q32 20 37 14" fill="none" stroke={secondary} strokeWidth="2.5" />
    </svg>
  );
}

function SkateboardPreviewSvg({
  deck,
  rail,
}: {
  deck: string;
  rail: string;
}) {
  return (
    <svg viewBox="0 0 64 64" className="h-14 w-14 shrink-0" aria-hidden="true">
      <rect x="6" y="6" width="52" height="52" rx="12" fill="#140e0a" stroke="#ffffff1f" />
      <g transform="rotate(-18 32 32)">
        <rect x="10" y="26" width="44" height="9" rx="4.5" fill={deck} stroke={rail} strokeWidth="2.2" />
        <line x1="18" y1="30.5" x2="46" y2="30.5" stroke={rail} strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="21" cy="39" r="3.5" fill="#e2e8f0" stroke={rail} strokeWidth="1.5" />
        <circle cx="43" cy="39" r="3.5" fill="#e2e8f0" stroke={rail} strokeWidth="1.5" />
      </g>
    </svg>
  );
}

function SpecialPreviewSvg({ id, color }: { id: SpecialPerkId; color: string }) {
  return (
    <svg viewBox="0 0 64 64" className="h-14 w-14 shrink-0" aria-hidden="true">
      <rect x="6" y="6" width="52" height="52" rx="12" fill="#140e0a" stroke="#ffffff1f" />
      {id === 'starter_shield' ? (
        <path
          d="M32 14 L46 20 V33 C46 42 39 48 32 51 C25 48 18 42 18 33 V20 Z"
          fill="#083344"
          stroke={color}
          strokeWidth="2.6"
        />
      ) : id === 'magnet_coin_boost' ? (
        <path
          d="M20 20 V34 C20 41 25 46 32 46 C39 46 44 41 44 34 V20 H37 V34 C37 37 35 39 32 39 C29 39 27 37 27 34 V20 Z"
          fill={color}
          stroke="#fef3c7"
          strokeWidth="1.8"
        />
      ) : (
        <g>
          <circle cx="32" cy="33" r="14" fill="#2e1065" stroke={color} strokeWidth="2.5" />
          <path d="M32 24 V33 L38 37" fill="none" stroke="#fde68a" strokeWidth="2.6" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}

const TABS: ReadonlyArray<{ id: MarketCategory; label: string }> = [
  { id: 'outfits', label: 'Kıyafetler' },
  { id: 'skateboards', label: 'Kaykaylar' },
  { id: 'specials', label: 'Özel Çeşitler' },
];

export function MarketModal({
  marketState,
  feedback,
  onBuy,
  onEquip,
  onClose,
}: MarketModalProps) {
  const [activeTab, setActiveTab] = useState<MarketCategory>('outfits');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const renderActionButton = (
    unlocked: boolean,
    equipped: boolean,
    price: number,
    testId: string,
    onPurchase: () => void,
    onActivate: () => void,
  ) => {
    if (equipped) {
      return (
        <button
          type="button"
          data-testid={testId}
          aria-pressed="true"
          disabled
          className="font-display flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-400/60 bg-emerald-900/75 px-3 py-2 text-sm font-black text-emerald-200"
        >
          <Check className="h-4 w-4" />
          Kuşanıldı · Aktif
        </button>
      );
    }
    if (unlocked) {
      return (
        <button
          type="button"
          data-testid={testId}
          onClick={(e) => {
            e.currentTarget.blur();
            onActivate();
          }}
          className="font-display flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-amber-300/60 bg-amber-500/20 px-3 py-2 text-sm font-extrabold text-amber-200 transition-colors hover:bg-amber-500/35"
        >
          Kuşan
        </button>
      );
    }
    const canAfford = marketState.vaultGold >= price;
    return (
      <button
        type="button"
        data-testid={testId}
        onClick={(e) => {
          e.currentTarget.blur();
          onPurchase();
        }}
        className={`font-display flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-black transition-colors ${
          canAfford
            ? 'bg-amber-500 text-stone-950 hover:bg-amber-400'
            : 'border border-amber-300/30 bg-stone-800 text-amber-200 hover:bg-stone-700'
        }`}
      >
        <GoldCoinSvg className="h-4 w-4 shrink-0" />
        <span>Satın Al · {price}</span>
      </button>
    );
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-5"
      style={{ backgroundColor: 'rgba(12, 8, 5, 0.84)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="market-title"
      data-testid="market-modal"
    >
      <div
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-amber-300/35 shadow-2xl"
        style={{ backgroundColor: '#1f1610' }}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200/15 px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="market-title"
                className="font-display text-xl font-black tracking-tight text-white sm:text-2xl"
              >
                Hatay Market
              </h2>
              <p className="text-xs font-medium text-amber-200/75">
                Altın kasandan harca, hemen kuşan ve koşuya devam et
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div
              data-testid="market-vault-balance"
              className="flex items-center gap-2 rounded-lg border border-amber-400/45 bg-stone-900 px-3 py-2"
            >
              <GoldCoinSvg className="h-5 w-5 shrink-0" />
              <div className="leading-none">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300/80">
                  Kasa
                </div>
                <div className="font-display text-lg font-black text-amber-300 tabular-nums">
                  {marketState.vaultGold.toLocaleString('tr-TR')}
                </div>
              </div>
            </div>

            <button
              type="button"
              data-testid="close-market-btn"
              aria-label="Marketi Kapat"
              onClick={(e) => {
                e.currentTarget.blur();
                onClose();
              }}
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-stone-800 text-amber-100 transition-colors hover:border-amber-300/50 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Category Tabs */}
        <div
          role="tablist"
          aria-label="Market Kategorileri"
          className="grid grid-cols-3 gap-2 border-b border-amber-200/10 bg-stone-950/40 px-4 py-2.5 sm:px-6"
        >
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`market-tab-${tab.id}`}
                onClick={(e) => {
                  e.currentTarget.blur();
                  setActiveTab(tab.id);
                }}
                className={`font-display min-h-[42px] cursor-pointer rounded-lg border px-2 py-2 text-xs font-extrabold transition-colors sm:text-sm ${
                  active
                    ? 'border-amber-400 bg-amber-500 text-stone-950 shadow'
                    : 'border-white/10 bg-stone-900/70 text-amber-100/80 hover:border-white/25 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Feedback Banner (Insufficient Gold Warning / Purchase Success) */}
        {feedback && (
          <div
            role="status"
            data-testid="market-feedback"
            className={`mx-4 mt-3 rounded-lg border px-3.5 py-2 text-center text-xs font-extrabold sm:mx-6 sm:text-sm ${
              feedback.tone === 'error'
                ? 'border-rose-400/60 bg-rose-950/80 text-rose-200'
                : 'border-emerald-400/55 bg-emerald-950/80 text-emerald-200'
            }`}
          >
            {feedback.message}
          </div>
        )}

        {/* Scrollable Product Grid */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
          {activeTab === 'outfits' && (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {MARKET_OUTFITS.map((item) => {
                const unlocked = marketState.unlockedOutfits.includes(
                  item.id as OutfitId,
                );
                const equipped = marketState.equippedOutfit === item.id;
                return (
                  <article
                    key={item.id}
                    className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
                      equipped
                        ? 'border-emerald-400/60 bg-stone-900'
                        : 'border-white/12 bg-stone-900/80'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <OutfitPreviewSvg
                        primary={item.primaryColor}
                        secondary={item.secondaryColor}
                        accent={item.accentColor}
                      />
                      <div className="min-w-0 flex-1">
                        <h3 className="font-display text-base font-black text-white">
                          {item.name}
                        </h3>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300/90">
                          {item.subtitle}
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-amber-50/80">
                          {item.description}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4">
                      {renderActionButton(
                        unlocked,
                        equipped,
                        item.price,
                        `buy-outfit-${item.id}`,
                        () => onBuy('outfits', item.id),
                        () => onEquip('outfits', item.id),
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {activeTab === 'skateboards' && (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {MARKET_SKATEBOARDS.map((item) => {
                const unlocked = marketState.unlockedSkateboards.includes(
                  item.id as SkateboardSkinId,
                );
                const equipped = marketState.equippedSkateboard === item.id;
                return (
                  <article
                    key={item.id}
                    className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
                      equipped
                        ? 'border-emerald-400/60 bg-stone-900'
                        : 'border-white/12 bg-stone-900/80'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <SkateboardPreviewSvg
                        deck={item.deckColor}
                        rail={item.railColor}
                      />
                      <div className="min-w-0 flex-1">
                        <h3 className="font-display text-base font-black text-white">
                          {item.name}
                        </h3>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-purple-300">
                          {item.subtitle}
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-amber-50/80">
                          {item.description}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4">
                      {renderActionButton(
                        unlocked,
                        equipped,
                        item.price,
                        `buy-skateboard-${item.id}`,
                        () => onBuy('skateboards', item.id),
                        () => onEquip('skateboards', item.id),
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {activeTab === 'specials' && (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {MARKET_SPECIALS.map((item) => {
                const isShield = item.id === 'starter_shield';
                const owned = isShield
                  ? marketState.starterShieldCharges > 0
                  : marketState.ownedPerks.includes(item.id);
                const active = isShield
                  ? marketState.starterShieldCharges > 0
                  : marketState.activePerks.includes(item.id);
                const full =
                  isShield &&
                  marketState.starterShieldCharges >= item.maxCharges;
                const canAfford = marketState.vaultGold >= item.price;

                return (
                  <article
                    key={item.id}
                    className={`flex flex-col justify-between rounded-xl border p-4 ${
                      active
                        ? 'border-cyan-400/55 bg-stone-900'
                        : 'border-white/12 bg-stone-900/80'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <SpecialPreviewSvg id={item.id} color={item.accentColor} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-display text-base font-black text-white">
                            {item.name}
                          </h3>
                          {isShield && (
                            <span className="rounded bg-cyan-950 px-2 py-0.5 text-xs font-black text-cyan-300 tabular-nums">
                              {marketState.starterShieldCharges}/{item.maxCharges}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300/90">
                          {item.subtitle}
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-amber-50/80">
                          {item.description}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4">
                      {isShield ? (
                        full ? (
                          <button
                            type="button"
                            disabled
                            data-testid={`buy-special-${item.id}`}
                            className="font-display flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-lg border border-cyan-400/50 bg-cyan-950/70 px-3 py-2 text-sm font-black text-cyan-200"
                          >
                            <Shield className="h-4 w-4" />
                            Kalkan Dolu (3/3)
                          </button>
                        ) : (
                          <button
                            type="button"
                            data-testid={`buy-special-${item.id}`}
                            onClick={(e) => {
                              e.currentTarget.blur();
                              onBuy('specials', item.id);
                            }}
                            className={`font-display flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-black transition-colors ${
                              canAfford
                                ? 'bg-amber-500 text-stone-950 hover:bg-amber-400'
                                : 'border border-amber-300/30 bg-stone-800 text-amber-200 hover:bg-stone-700'
                            }`}
                          >
                            <GoldCoinSvg className="h-4 w-4 shrink-0" />
                            <span>Satın Al · {item.price}</span>
                          </button>
                        )
                      ) : !owned ? (
                        <button
                          type="button"
                          data-testid={`buy-special-${item.id}`}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            onBuy('specials', item.id);
                          }}
                          className={`font-display flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-black transition-colors ${
                            canAfford
                              ? 'bg-amber-500 text-stone-950 hover:bg-amber-400'
                              : 'border border-amber-300/30 bg-stone-800 text-amber-200 hover:bg-stone-700'
                          }`}
                        >
                          <GoldCoinSvg className="h-4 w-4 shrink-0" />
                          <span>Satın Al · {item.price}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          data-testid={`buy-special-${item.id}`}
                          aria-pressed={active}
                          onClick={(e) => {
                            e.currentTarget.blur();
                            onEquip('specials', item.id);
                          }}
                          className={`font-display flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-black transition-colors ${
                            active
                              ? 'border-emerald-400/60 bg-emerald-900/75 text-emerald-200 hover:bg-emerald-900'
                              : 'border-amber-300/50 bg-amber-500/20 text-amber-200 hover:bg-amber-500/35'
                          }`}
                        >
                          {active ? (
                            <>
                              <Check className="h-4 w-4" />
                              Kuşanıldı · Aktif
                            </>
                          ) : (
                            <>
                              <Sparkles className="h-4 w-4" />
                              Aktif Et
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
