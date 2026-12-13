import { useEffect, useState } from 'react';
import { Check, Coins, Lock, Shield, Sparkles, User, Users, X, Zap } from 'lucide-react';
import {
  MARKET_OUTFITS,
  MARKET_SKATEBOARDS,
  MARKET_SPECIALS,
} from '../game/rules';
import {
  CHARACTERS,
  type CharacterConfig,
  type MarketCategory,
  type MarketOutfitItem,
  type MarketSaveState,
  type MarketSkateboardItem,
} from '../game/types';

interface MarketModalProps {
  marketState: MarketSaveState;
  initialCategory?: MarketCategory;
  feedback: { tone: 'error' | 'success'; message: string } | null;
  onBuy: (category: MarketCategory, itemId: string) => void;
  onEquip: (category: MarketCategory, itemId: string) => void;
  onClose: () => void;
}

function CharacterPreviewSvg({ char }: { char: CharacterConfig }) {
  const isBeetle = char.id === 'hamdi';
  const isFemale = char.gender === 'female';
  const hasBeanie = ['ahmet', 'elif', 'kerem'].includes(char.id);
  const hasSantaCap = ['furkan', 'busra', 'hatice', 'emre'].includes(char.id);
  const hasCrown = char.id === 'arda';
  const hasVisor = char.id === 'ece';
  const hasSailorCap = ['burak', 'can'].includes(char.id);

  if (isBeetle) {
    return (
      <svg viewBox="0 0 80 80" className="h-16 w-16 shrink-0" aria-hidden="true">
        <rect x="4" y="4" width="72" height="72" rx="14" fill="#1b1410" />
        {/* Antennae */}
        <path d="M32 22 Q24 10 18 14" stroke="#4a210c" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d="M48 22 Q56 10 62 14" stroke="#4a210c" strokeWidth="3" fill="none" strokeLinecap="round" />
        <circle cx="18" cy="14" r="3" fill="#fbbf24" />
        <circle cx="62" cy="14" r="3" fill="#fbbf24" />
        {/* Shell & Body */}
        <ellipse cx="40" cy="48" rx="18" ry="20" fill="#7c2d12" stroke="#4a210c" strokeWidth="2" />
        <circle cx="40" cy="29" r="11" fill="#52250e" />
        {/* Eyes */}
        <circle cx="35.5" cy="28" r="3.2" fill="#ffffff" />
        <circle cx="44.5" cy="28" r="3.2" fill="#ffffff" />
        <circle cx="36" cy="28" r="1.7" fill="#0f172a" />
        <circle cx="44" cy="28" r="1.7" fill="#0f172a" />
        {/* Red-white scarf */}
        <rect x="27" y="37" width="26" height="6" rx="3" fill="#dc2626" />
        <rect x="33" y="37" width="5" height="6" fill="#f8fafc" />
        <rect x="43" y="37" width="5" height="6" fill="#f8fafc" />
        <path d="M45 40 L51 54 L44 55 L41 42 Z" fill="#dc2626" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 80 80" className="h-16 w-16 shrink-0" aria-hidden="true">
      <rect x="4" y="4" width="72" height="72" rx="14" fill="#171311" />
      {/* Back/long hair for female characters */}
      {isFemale && (
        <>
          <path d="M25 28 Q23 48 27 52 L53 52 Q57 48 55 28 Z" fill={char.hairColor} />
          <circle cx="53" cy="30" r="6" fill={char.hairColor} />
        </>
      )}
      {/* Torso */}
      <path d="M22 68 L26 42 L54 42 L58 68 Z" fill={char.accentColor} />
      <rect x="35" y="42" width="10" height="26" fill={char.secondaryColor} opacity="0.88" />
      <rect x="26" y="42" width="28" height="5" rx="2" fill={char.secondaryColor} />
      {/* Head */}
      <circle cx="40" cy="28" r="11" fill="#f1c29b" />
      {/* Hair crown */}
      <path d="M29 27 Q31 15 40 15 Q49 15 51 27 Q45 22 40 22 Q35 22 29 27 Z" fill={char.hairColor} />
      {/* Eyes & Smile */}
      <circle cx="36" cy="28" r="1.5" fill="#1e293b" />
      <circle cx="44" cy="28" r="1.5" fill="#1e293b" />
      <path d="M36 33 Q40 36 44 33" stroke={isFemale ? '#be185d' : '#9a3412'} strokeWidth="1.6" fill="none" strokeLinecap="round" />
      {/* Beard for Furkan */}
      {char.id === 'furkan' && (
        <path d="M31 32 Q40 42 49 32 Q46 39 40 39 Q34 39 31 32 Z" fill="#1f1916" />
      )}
      {/* Glasses for Emre */}
      {char.id === 'emre' && (
        <g stroke="#111827" strokeWidth="1.4" fill="none">
          <circle cx="36" cy="28" r="3.2" />
          <circle cx="44" cy="28" r="3.2" />
          <line x1="39.2" y1="28" x2="40.8" y2="28" />
        </g>
      )}
      {/* Headwear */}
      {hasSantaCap && (
        <g>
          <path d="M29 21 L41 7 L51 21 Z" fill={char.accentColor} />
          <rect x="28" y="19" width="24" height="4" rx="2" fill={char.secondaryColor} />
          <circle cx="41" cy="7" r="3" fill={char.secondaryColor} />
        </g>
      )}
      {hasBeanie && (
        <g>
          <path d="M29 22 Q40 10 51 22 Z" fill={char.accentColor} />
          <rect x="28" y="19" width="24" height="4.5" rx="2" fill={char.secondaryColor} />
          <circle cx="40" cy="11" r="3.2" fill="#f8fafc" />
        </g>
      )}
      {hasSailorCap && (
        <g>
          <rect x="29" y="14" width="22" height="7" rx="2" fill={char.accentColor} />
          <rect x="28" y="19" width="24" height="3" fill={char.secondaryColor} />
        </g>
      )}
      {hasVisor && (
        <rect x="31" y="25.5" width="18" height="4.5" rx="2" fill="#e879f9" opacity="0.85" />
      )}
      {hasCrown && (
        <path d="M30 19 L33 11 L37 16 L40 9 L43 16 L47 11 L50 19 Z" fill="#facc15" />
      )}
    </svg>
  );
}

function OutfitPreviewSvg({ outfit }: { outfit: MarketOutfitItem }) {
  return (
    <svg viewBox="0 0 80 80" className="h-16 w-16 shrink-0" aria-hidden="true">
      <rect x="4" y="4" width="72" height="72" rx="14" fill="#16120f" />
      <path
        d="M22 24 L31 18 L49 18 L58 24 L65 44 L54 47 L51 35 L51 64 L29 64 L29 35 L26 47 L15 44 Z"
        fill={outfit.primaryColor}
        stroke={outfit.secondaryColor}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <rect x="36" y="20" width="8" height="44" fill={outfit.secondaryColor} opacity="0.9" />
      <path d="M31 18 Q40 26 49 18" fill="none" stroke={outfit.accentColor} strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  );
}

function SkateboardPreviewSvg({ board }: { board: MarketSkateboardItem }) {
  return (
    <svg viewBox="0 0 80 80" className="h-16 w-16 shrink-0" aria-hidden="true">
      <rect x="4" y="4" width="72" height="72" rx="14" fill="#14111c" />
      <g transform="rotate(-28 40 40)">
        <rect
          x="12"
          y="33"
          width="56"
          height="14"
          rx="7"
          fill={board.deckColor}
          stroke={board.railColor}
          strokeWidth="2.5"
        />
        <line x1="20" y1="40" x2="60" y2="40" stroke={board.railColor} strokeWidth="3" strokeLinecap="round" />
        <circle cx="24" cy="49" r="4.5" fill={board.railColor} />
        <circle cx="56" cy="49" r="4.5" fill={board.railColor} />
      </g>
    </svg>
  );
}

export function MarketModal({
  marketState,
  initialCategory = 'characters',
  feedback,
  onBuy,
  onEquip,
  onClose,
}: MarketModalProps) {
  const [activeTab, setActiveTab] = useState<MarketCategory>(initialCategory);

  useEffect(() => {
    setActiveTab(initialCategory);
  }, [initialCategory]);

  const tabClass = (tab: MarketCategory) =>
    `flex-1 cursor-pointer rounded-lg px-2.5 py-2 text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 ${
      activeTab === tab
        ? 'bg-amber-500 text-stone-950 shadow'
        : 'text-amber-100/80 hover:bg-stone-800 hover:text-white'
    }`;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3 sm:p-5"
      style={{ backgroundColor: 'rgba(12, 9, 6, 0.82)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="market-modal-title"
      data-testid="market-modal"
    >
      <div
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-amber-400/40 shadow-2xl"
        style={{ backgroundColor: '#1b140f' }}
      >
        {/* Header & Permanent Vault Gold */}
        <div className="flex items-center justify-between gap-3 border-b border-amber-300/20 px-5 py-4">
          <div className="min-w-0">
            <h2
              id="market-modal-title"
              className="font-display text-xl font-black tracking-tight text-white sm:text-2xl"
            >
              Hatay Pazarı &amp; Market
            </h2>
            <p className="text-xs font-medium text-amber-200/75">
              20 Karakter · 12 Kostüm · 12 Kaykay · Kalıcı Altın Kasası
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div
              data-testid="market-vault-gold"
              className="flex items-center gap-2 rounded-lg border border-amber-400/45 bg-stone-900 px-3 py-1.5"
            >
              <Coins className="h-4 w-4 text-amber-400" />
              <span className="font-display text-base font-black text-amber-300 tabular-nums">
                {marketState.vaultGold.toLocaleString('tr-TR')}
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Marketi Kapat"
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-stone-800 text-amber-100 transition-colors hover:bg-stone-700 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="flex gap-1.5 overflow-x-auto border-b border-white/10 bg-stone-900/70 p-2">
          <button
            type="button"
            data-testid="market-tab-characters"
            onClick={() => setActiveTab('characters')}
            className={tabClass('characters')}
          >
            <span className="inline-flex items-center justify-center gap-1.5">
              <Users className="h-3.5 w-3.5" />
              Karakterler ({CHARACTERS.length})
            </span>
          </button>

          <button
            type="button"
            data-testid="market-tab-outfits"
            onClick={() => setActiveTab('outfits')}
            className={tabClass('outfits')}
          >
            <span className="inline-flex items-center justify-center gap-1.5">
              <User className="h-3.5 w-3.5" />
              Kostümler ({MARKET_OUTFITS.length})
            </span>
          </button>

          <button
            type="button"
            data-testid="market-tab-skateboards"
            onClick={() => setActiveTab('skateboards')}
            className={tabClass('skateboards')}
          >
            <span className="inline-flex items-center justify-center gap-1.5">
              <Zap className="h-3.5 w-3.5" />
              Kaykaylar ({MARKET_SKATEBOARDS.length})
            </span>
          </button>

          <button
            type="button"
            data-testid="market-tab-specials"
            onClick={() => setActiveTab('specials')}
            className={tabClass('specials')}
          >
            <span className="inline-flex items-center justify-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5" />
              Özel Çeşitler ({MARKET_SPECIALS.length})
            </span>
          </button>
        </div>

        {/* Feedback Banner */}
        {feedback && (
          <div
            data-testid="market-feedback"
            className={`mx-4 mt-3 rounded-lg border px-3.5 py-2 text-xs font-bold ${
              feedback.tone === 'error'
                ? 'border-red-400/50 bg-red-950/75 text-red-100'
                : 'border-emerald-400/50 bg-emerald-950/75 text-emerald-100'
            }`}
          >
            {feedback.message}
          </div>
        )}

        {/* Scrollable Items List */}
        <div className="flex-1 overflow-y-auto p-4">
          {activeTab === 'characters' && (
            <div className="grid gap-3 sm:grid-cols-2">
              {CHARACTERS.map((char) => {
                const owned = marketState.unlockedCharacters.includes(char.id);
                const equipped = marketState.equippedCharacter === char.id;
                const affordable = marketState.vaultGold >= char.price;

                return (
                  <div
                    key={char.id}
                    data-testid={`market-card-character-${char.id}`}
                    className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                      equipped
                        ? 'border-amber-400 bg-amber-950/25'
                        : 'border-white/15 bg-stone-900/80'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <CharacterPreviewSvg char={char} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <h3 className="font-display truncate text-base font-extrabold text-white">
                            {char.name}
                          </h3>
                          <span className="text-[11px] font-bold text-amber-300/80 shrink-0">
                            {char.gender === 'female'
                              ? 'Kadın'
                              : char.gender === 'special'
                                ? 'Özel'
                                : 'Erkek'}
                          </span>
                        </div>
                        <div className="text-xs font-bold text-amber-300">
                          &ldquo;{char.title}&rdquo; · {char.passiveTitle}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-amber-100/75">
                          {char.passiveDescription}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
                      {owned ? (
                        <>
                          <span className="text-xs font-bold text-emerald-300">
                            {equipped ? 'Seçili Karakter' : 'Açık'}
                          </span>
                          <button
                            type="button"
                            data-testid={`market-equip-character-${char.id}`}
                            disabled={equipped}
                            onClick={() => onEquip('characters', char.id)}
                            className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-black transition-colors whitespace-nowrap ${
                              equipped
                                ? 'cursor-default bg-emerald-500/25 text-emerald-200'
                                : 'bg-amber-500 text-stone-950 hover:bg-amber-400'
                            }`}
                          >
                            <Check className="h-3.5 w-3.5" />
                            {equipped ? 'Seçili' : 'Seç & Kuşan'}
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="flex items-center gap-1.5 text-sm font-black text-amber-300 tabular-nums">
                            <Coins className="h-4 w-4 text-amber-400" />
                            {char.price} Altın
                          </span>
                          <button
                            type="button"
                            data-testid={`market-buy-character-${char.id}`}
                            onClick={() => onBuy('characters', char.id)}
                            className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-black transition-colors whitespace-nowrap ${
                              affordable
                                ? 'bg-amber-500 text-stone-950 hover:bg-amber-400'
                                : 'border border-amber-400/35 bg-stone-800 text-amber-200/75 hover:bg-stone-700'
                            }`}
                          >
                            {!affordable && <Lock className="h-3.5 w-3.5" />}
                            Aç &amp; Kuşan
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'outfits' && (
            <div className="grid gap-3 sm:grid-cols-2">
              {MARKET_OUTFITS.map((item) => {
                const owned = marketState.unlockedOutfits.includes(item.id);
                const equipped = marketState.equippedOutfit === item.id;
                const affordable = marketState.vaultGold >= item.price;

                return (
                  <div
                    key={item.id}
                    data-testid={`market-card-outfit-${item.id}`}
                    className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                      equipped
                        ? 'border-amber-400 bg-amber-950/25'
                        : 'border-white/15 bg-stone-900/80'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <OutfitPreviewSvg outfit={item} />
                      <div className="min-w-0 flex-1">
                        <h3 className="font-display text-base font-extrabold text-white">
                          {item.name}
                        </h3>
                        <div className="text-xs font-bold text-amber-300">
                          {item.subtitle}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-amber-100/75">
                          {item.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
                      {owned ? (
                        <>
                          <span className="text-xs font-bold text-emerald-300">
                            {equipped ? 'Kuşanıldı' : 'Sahip Olunan'}
                          </span>
                          <button
                            type="button"
                            data-testid={`market-equip-outfit-${item.id}`}
                            disabled={equipped}
                            onClick={() => onEquip('outfits', item.id)}
                            className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-black transition-colors ${
                              equipped
                                ? 'cursor-default bg-emerald-500/25 text-emerald-200'
                                : 'bg-amber-500 text-stone-950 hover:bg-amber-400'
                            }`}
                          >
                            <Check className="h-3.5 w-3.5" />
                            {equipped ? 'Seçili' : 'Kuşan'}
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="flex items-center gap-1.5 text-sm font-black text-amber-300 tabular-nums">
                            <Coins className="h-4 w-4 text-amber-400" />
                            {item.price} Altın
                          </span>
                          <button
                            type="button"
                            data-testid={`market-buy-outfit-${item.id}`}
                            onClick={() => onBuy('outfits', item.id)}
                            className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-black transition-colors ${
                              affordable
                                ? 'bg-amber-500 text-stone-950 hover:bg-amber-400'
                                : 'border border-amber-400/35 bg-stone-800 text-amber-200/75 hover:bg-stone-700'
                            }`}
                          >
                            {!affordable && <Lock className="h-3.5 w-3.5" />}
                            Satın Al
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'skateboards' && (
            <div className="grid gap-3 sm:grid-cols-2">
              {MARKET_SKATEBOARDS.map((item) => {
                const owned = marketState.unlockedSkateboards.includes(item.id);
                const equipped = marketState.equippedSkateboard === item.id;
                const affordable = marketState.vaultGold >= item.price;

                return (
                  <div
                    key={item.id}
                    data-testid={`market-card-skateboard-${item.id}`}
                    className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                      equipped
                        ? 'border-amber-400 bg-amber-950/25'
                        : 'border-white/15 bg-stone-900/80'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <SkateboardPreviewSvg board={item} />
                      <div className="min-w-0 flex-1">
                        <h3 className="font-display text-base font-extrabold text-white">
                          {item.name}
                        </h3>
                        <div className="text-xs font-bold text-purple-300">
                          {item.subtitle}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-amber-100/75">
                          {item.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
                      {owned ? (
                        <>
                          <span className="text-xs font-bold text-emerald-300">
                            {equipped ? 'Kuşanıldı' : 'Sahip Olunan'}
                          </span>
                          <button
                            type="button"
                            data-testid={`market-equip-skateboard-${item.id}`}
                            disabled={equipped}
                            onClick={() => onEquip('skateboards', item.id)}
                            className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-black transition-colors ${
                              equipped
                                ? 'cursor-default bg-emerald-500/25 text-emerald-200'
                                : 'bg-amber-500 text-stone-950 hover:bg-amber-400'
                            }`}
                          >
                            <Check className="h-3.5 w-3.5" />
                            {equipped ? 'Seçili' : 'Kuşan'}
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="flex items-center gap-1.5 text-sm font-black text-amber-300 tabular-nums">
                            <Coins className="h-4 w-4 text-amber-400" />
                            {item.price} Altın
                          </span>
                          <button
                            type="button"
                            data-testid={`market-buy-skateboard-${item.id}`}
                            onClick={() => onBuy('skateboards', item.id)}
                            className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-black transition-colors ${
                              affordable
                                ? 'bg-amber-500 text-stone-950 hover:bg-amber-400'
                                : 'border border-amber-400/35 bg-stone-800 text-amber-200/75 hover:bg-stone-700'
                            }`}
                          >
                            {!affordable && <Lock className="h-3.5 w-3.5" />}
                            Satın Al
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'specials' && (
            <div className="grid gap-3">
              {MARKET_SPECIALS.map((item) => {
                const isShield = item.id === 'starter_shield';
                const owned = !isShield && marketState.ownedPerks.includes(item.id);
                const active = !isShield && marketState.activePerks.includes(item.id);
                const shieldCount = marketState.starterShieldCharges;
                const shieldFull = isShield && shieldCount >= item.maxCharges;
                const affordable = marketState.vaultGold >= item.price;

                return (
                  <div
                    key={item.id}
                    data-testid={`market-card-special-${item.id}`}
                    className={`flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center ${
                      active || (isShield && shieldCount > 0)
                        ? 'border-cyan-400/55 bg-cyan-950/20'
                        : 'border-white/15 bg-stone-900/80'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-stone-950"
                        style={{ color: item.accentColor }}
                      >
                        {isShield ? (
                          <Shield className="h-6 w-6" />
                        ) : (
                          <Sparkles className="h-6 w-6" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-display text-base font-extrabold text-white">
                          {item.name}
                        </h3>
                        <div className="text-xs font-bold text-cyan-300">
                          {item.subtitle}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-amber-100/75">
                          {item.description}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-2.5 sm:shrink-0 sm:border-t-0 sm:pt-0">
                      {isShield ? (
                        <>
                          <div className="text-right">
                            <div className="text-[11px] font-bold text-cyan-200 tabular-nums">
                              Stok: {shieldCount}/{item.maxCharges}
                            </div>
                            <div className="flex items-center gap-1 text-xs font-black text-amber-300 tabular-nums">
                              <Coins className="h-3.5 w-3.5 text-amber-400" />
                              {item.price} Altın
                            </div>
                          </div>
                          <button
                            type="button"
                            data-testid={`market-buy-special-${item.id}`}
                            disabled={shieldFull}
                            onClick={() => onBuy('specials', item.id)}
                            className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-black transition-colors whitespace-nowrap ${
                              shieldFull
                                ? 'cursor-default bg-emerald-500/25 text-emerald-200'
                                : affordable
                                  ? 'bg-amber-500 text-stone-950 hover:bg-amber-400'
                                  : 'border border-amber-400/35 bg-stone-800 text-amber-200/75 hover:bg-stone-700'
                            }`}
                          >
                            {shieldFull ? 'Stok Dolu' : 'Kalkan Al'}
                          </button>
                        </>
                      ) : owned ? (
                        <button
                          type="button"
                          data-testid={`market-toggle-special-${item.id}`}
                          onClick={() => onEquip('specials', item.id)}
                          className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-black transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-emerald-500 text-stone-950 hover:bg-emerald-400'
                              : 'border border-white/20 bg-stone-800 text-white hover:bg-stone-700'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                          {active ? 'Aktif' : 'Etkinleştir'}
                        </button>
                      ) : (
                        <>
                          <span className="flex items-center gap-1.5 text-sm font-black text-amber-300 tabular-nums whitespace-nowrap">
                            <Coins className="h-4 w-4 text-amber-400" />
                            {item.price} Altın
                          </span>
                          <button
                            type="button"
                            data-testid={`market-buy-special-${item.id}`}
                            onClick={() => onBuy('specials', item.id)}
                            className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-black transition-colors whitespace-nowrap ${
                              affordable
                                ? 'bg-amber-500 text-stone-950 hover:bg-amber-400'
                                : 'border border-amber-400/35 bg-stone-800 text-amber-200/75 hover:bg-stone-700'
                            }`}
                          >
                            {!affordable && <Lock className="h-3.5 w-3.5" />}
                            Satın Al
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
