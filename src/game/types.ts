export type GameState = 'title' | 'playing' | 'paused' | 'gameover';

export type CharacterId = 'hakan' | 'mert' | 'mehmet' | 'ayse' | 'emre' | 'hamdi';

export type RegionId = 'antakya' | 'iskenderun';

export type ObstacleKind =
  | 'wooden_barrier'
  | 'kunefe_stall'
  | 'hanging_sign'
  | 'green_block'
  | 'dolmus';

export type PowerUpKind = 'doner' | 'kunefe_magnet' | 'nar_elixir';

export type CollectibleKind = 'gold_coin' | 'kebab_meat' | 'kunefe_dessert';

export type MonumentKind =
  | 'habibi_neccar'
  | 'ulu_camii'
  | 'kaptan_pasa'
  | 'uzun_carsi'
  | 'meclis_binasi'
  | 'ataturk_aniti';

export interface CharacterConfig {
  id: CharacterId;
  name: string;
  title: string;
  passiveTitle: string;
  passiveDescription: string;
  accentColor: string;
  secondaryColor: string;
  trailColor?: string;
  // Gameplay passive parameters
  nearMissBonusMultiplier: number; // 1.25 for Hakan
  hasSpeedTrail: boolean; // true for Hakan
  jumpForceMultiplier: number; // 1.15 for Mert
  powerDurationMultiplier: number; // 1.30 for Mehmet
  laneSwitchSpeedMultiplier: number; // 1.45 for Ayşe
  magnetRadiusMultiplier: number; // 1.65 for Ayşe
  multiplierGrowthPerCollectible: number; // 0.08 vs 0.03 default for Emre
}

export interface RegionConfig {
  id: RegionId;
  name: string;
  subtitle: string;
  badgeColor: string;
  skyTopHex: number;
  skyHorizonHex: number;
  fogHex: number;
  sunHex: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
}

export interface CulturalCard {
  id: string;
  milestoneMeters: number;
  title: string;
  regionLabel: string;
  fact: string;
  accentHex: string;
}

export interface ActivePowerUpStatus {
  kind: PowerUpKind;
  label: string;
  remainingSeconds: number;
  totalSeconds: number;
  color: string;
}

export interface NearMissEvent {
  id: number;
  points: number;
  label: string;
}

export interface PickupFeedbackEvent {
  id: number;
  label: string;
  color: string;
}

export interface MonumentCard {
  kind: MonumentKind;
  title: string;
  fact: string;
  accentHex: string;
}

export type SetpieceKind = 'overpass' | 'underpass' | 'river_bridge';

export type OutfitId =
  | 'holiday_knit'
  | 'winter_parka'
  | 'street_track'
  | 'royal_gold';

export type SkateboardSkinId = 'classic' | 'flame' | 'frost' | 'royal';

export type SpecialPerkId =
  | 'starter_shield'
  | 'magnet_coin_boost'
  | 'extended_gear';

export type MarketCategory = 'outfits' | 'skateboards' | 'specials';

export interface MarketOutfitItem {
  id: OutfitId;
  name: string;
  subtitle: string;
  description: string;
  price: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
}

export interface MarketSkateboardItem {
  id: SkateboardSkinId;
  name: string;
  subtitle: string;
  description: string;
  price: number;
  speedBonus: number;
  deckColor: string;
  railColor: string;
  sparkPrimaryHex: number;
  sparkSecondaryHex: number;
}

export interface MarketSpecialItem {
  id: SpecialPerkId;
  name: string;
  subtitle: string;
  description: string;
  price: number;
  consumable: boolean;
  maxCharges: number;
  accentColor: string;
}

export interface MarketSaveState {
  vaultGold: number;
  unlockedOutfits: OutfitId[];
  equippedOutfit: OutfitId;
  unlockedSkateboards: SkateboardSkinId[];
  equippedSkateboard: SkateboardSkinId;
  starterShieldCharges: number;
  ownedPerks: SpecialPerkId[];
  activePerks: SpecialPerkId[];
}

export interface HudSnapshot {
  score: number;
  distance: number;
  coins: number;
  vaultGold: number;
  multiplier: number;
  speedKmh: number;
  speedBoostActive: boolean;
  skateboardActive: boolean;
  skateboardRemaining: number;
  skateboardDuration: number;
  skateboardCooldown: number;
  skateboardCooldownTotal: number;
  starterShieldActive: boolean;
  chaseAlert: boolean;
  chaseDangerRatio: number;
  activePowerUps: ActivePowerUpStatus[];
  nearMiss: NearMissEvent | null;
  pickupToast: PickupFeedbackEvent | null;
  culturalCard: CulturalCard | null;
  monumentCard: MonumentCard | null;
}

export interface RunSummary {
  score: number;
  bestScore: number;
  isNewBest: boolean;
  coins: number;
  vaultGold: number;
  distance: number;
  characterId: CharacterId;
  regionId: RegionId;
  caughtByPolice: boolean;
}

export const LANE_WIDTH = 2.6;
export const LANE_X_POSITIONS: readonly [number, number, number] = [
  -LANE_WIDTH,
  0,
  LANE_WIDTH,
];

export const BASE_RUN_SPEED = 15.5;
export const MAX_RUN_SPEED = 36.0;
export const BASE_FOV = 58;
export const MAX_FOV = 72;

export const CHARACTERS: readonly CharacterConfig[] = [
  {
    id: 'hakan',
    name: 'Hakan',
    title: 'Yılbaşı Vizyoneri',
    passiveTitle: 'Kıl Payı & Kar Işıltısı',
    passiveDescription:
      'Kırmızı-beyaz yılbaşı kazağı, atkı ve şapka ile kıl payı geçişlerde %25 ekstra puan ve kar ışıltısı.',
    accentColor: '#dc2626',
    secondaryColor: '#f8fafc',
    trailColor: '#e0f2fe',
    nearMissBonusMultiplier: 1.25,
    hasSpeedTrail: true,
    jumpForceMultiplier: 1.0,
    powerDurationMultiplier: 1.0,
    laneSwitchSpeedMultiplier: 1.0,
    magnetRadiusMultiplier: 1.0,
    multiplierGrowthPerCollectible: 0.03,
  },
  {
    id: 'mert',
    name: 'Mert',
    title: 'Yılbaşı Neşesi',
    passiveTitle: 'Yaylı Kış Sıçrayışı',
    passiveDescription:
      'Yeşil-kırmızı yılbaşı kazağı ve ponponlu beresi ile daha yüksek ve yaylı zıplama.',
    accentColor: '#16a34a',
    secondaryColor: '#dc2626',
    nearMissBonusMultiplier: 1.0,
    hasSpeedTrail: false,
    jumpForceMultiplier: 1.15,
    powerDurationMultiplier: 1.0,
    laneSwitchSpeedMultiplier: 1.0,
    magnetRadiusMultiplier: 1.0,
    multiplierGrowthPerCollectible: 0.03,
  },
  {
    id: 'mehmet',
    name: 'Mehmet',
    title: 'Kış Muhafızı',
    passiveTitle: 'Uzun Güç Modu',
    passiveDescription:
      'Kar tanesi desenli bordo kabanı ile döner şişi ve güçlendirmeler %30 daha uzun sürer.',
    accentColor: '#9f1239',
    secondaryColor: '#18181b',
    nearMissBonusMultiplier: 1.0,
    hasSpeedTrail: false,
    jumpForceMultiplier: 1.0,
    powerDurationMultiplier: 1.3,
    laneSwitchSpeedMultiplier: 1.0,
    magnetRadiusMultiplier: 1.0,
    multiplierGrowthPerCollectible: 0.03,
  },
  {
    id: 'ayse',
    name: 'Ayşe',
    title: 'Kış Yıldızı',
    passiveTitle: 'Şerit & Mıknatıs Çevikliği',
    passiveDescription:
      'Kar taneli kırmızı-beyaz kombini ile çok hızlı şerit değiştirme ve geniş mıknatıs menzili.',
    accentColor: '#e11d48',
    secondaryColor: '#fff1f2',
    nearMissBonusMultiplier: 1.0,
    hasSpeedTrail: false,
    jumpForceMultiplier: 1.0,
    powerDurationMultiplier: 1.0,
    laneSwitchSpeedMultiplier: 1.5,
    magnetRadiusMultiplier: 1.65,
    multiplierGrowthPerCollectible: 0.03,
  },
  {
    id: 'emre',
    name: 'Emre',
    title: 'Yılbaşı Mucidi',
    passiveTitle: 'Hızlı Çarpan',
    passiveDescription:
      'Çam yeşili ve altın yılbaşı kazağı ile her toplanan ögede skor çarpanını çok hızlı artırır.',
    accentColor: '#15803d',
    secondaryColor: '#facc15',
    nearMissBonusMultiplier: 1.0,
    hasSpeedTrail: false,
    jumpForceMultiplier: 1.0,
    powerDurationMultiplier: 1.0,
    laneSwitchSpeedMultiplier: 1.0,
    magnetRadiusMultiplier: 1.0,
    multiplierGrowthPerCollectible: 0.08,
  },
  {
    id: 'hamdi',
    name: 'Böcek Hamdi',
    title: 'Yılbaşı Böceği',
    passiveTitle: 'Anten Çevikliği',
    passiveDescription:
      'Parlak kestane kabuğu, atkısı ve neşeli antenleriyle hızlı şerit geçişi ve %15 kıl payı bonusu.',
    accentColor: '#7c2d12',
    secondaryColor: '#dc2626',
    nearMissBonusMultiplier: 1.15,
    hasSpeedTrail: false,
    jumpForceMultiplier: 1.12,
    powerDurationMultiplier: 1.1,
    laneSwitchSpeedMultiplier: 1.25,
    magnetRadiusMultiplier: 1.2,
    multiplierGrowthPerCollectible: 0.05,
  },
];

export const REGIONS: readonly RegionConfig[] = [
  {
    id: 'antakya',
    name: 'Antakya Tarihi Çarşı & Cadde',
    subtitle: 'Karlı Antakya taş kemerleri, kırağılı zeytinler ve sıcak kış güneşi',
    badgeColor: '#d97706',
    skyTopHex: 0x3b6ea5,
    skyHorizonHex: 0xf4cfa8,
    fogHex: 0xebd3ba,
    sunHex: 0xffd28a,
    hemiSkyHex: 0xbfe0ff,
    hemiGroundHex: 0x8f6b4a,
  },
  {
    id: 'iskenderun',
    name: 'İskenderun Sahil Rotası',
    subtitle: 'Kar taneleri eşliğinde palmiyeli sahil bandı ve sıcak Akdeniz güneşi',
    badgeColor: '#0284c7',
    skyTopHex: 0x256eb5,
    skyHorizonHex: 0xdff0ff,
    fogHex: 0xd6e9f8,
    sunHex: 0xffe4b5,
    hemiSkyHex: 0xbde3fb,
    hemiGroundHex: 0x8b7e6d,
  },
];

export const CULTURAL_CARDS: readonly CulturalCard[] = [
  {
    id: 'habibi-neccar',
    milestoneMeters: 250,
    title: 'Habib-i Neccar Camii',
    regionLabel: 'Antakya Mirası',
    fact: 'Anadolu sınırları içinde inşa edilen ilk camilerden biri olarak 638 yılından bu yana Antakya kalbinde yükselir.',
    accentHex: '#f59e0b',
  },
  {
    id: 'uzun-carsi',
    milestoneMeters: 500,
    title: 'Tarihi Uzun Çarşı',
    regionLabel: 'Antakya Çarşısı',
    fact: 'Baharat, sabun, bakır işçiliği ve sıcak künefe kokularının birbirine karıştığı asırlık ticaret kalbi.',
    accentHex: '#ea580c',
  },
  {
    id: 'meclis-binasi',
    milestoneMeters: 750,
    title: 'Hatay Meclis Binası',
    regionLabel: 'Cumhuriyet Meydanı',
    fact: '1938-1939 yıllarında Hatay Devleti Millet Meclisi olarak hizmet veren taş mimari şaheser.',
    accentHex: '#d97706',
  },
  {
    id: 'iskenderun-sahil',
    milestoneMeters: 1000,
    title: 'İskenderun Sahil Bandı',
    regionLabel: 'Akdeniz Kıyısı',
    fact: 'Palmiye ağaçlarıyla bezeli kilometrelik yürüyüş yolu ve Amanos Dağları ile kucaklaşan körfez manzarası.',
    accentHex: '#0284c7',
  },
  {
    id: 'st-pierre',
    milestoneMeters: 1250,
    title: 'St. Pierre Kilisesi',
    regionLabel: 'Habib-i Neccar Dağı',
    fact: 'Kayalara oyulmuş mağara kilise, dünyanın en eski hac ve buluşma noktalarından biri olarak kabul edilir.',
    accentHex: '#b45309',
  },
  {
    id: 'arkeoloji-muzesi',
    milestoneMeters: 1500,
    title: 'Hatay Arkeoloji Müzesi',
    regionLabel: 'Mozaik Koleksiyonu',
    fact: 'Dünyanın en zengin Roma dönemi taban mozaik koleksiyonlarından birine ev sahipliği yapar.',
    accentHex: '#0d9488',
  },
];

export const POWERUP_META: Record<
  PowerUpKind,
  { label: string; baseDuration: number; color: string }
> = {
  doner: {
    label: 'Döner Şişi · Dokunulmazlık',
    baseDuration: 7.5,
    color: '#f97316',
  },
  kunefe_magnet: {
    label: 'Künefe Tepsisi · Mıknatıs',
    baseDuration: 9.0,
    color: '#eab308',
  },
  nar_elixir: {
    label: 'Nar Ekşisi İksiri · 2X Skor',
    baseDuration: 10.0,
    color: '#e11d48',
  },
};

export const MONUMENT_META: Record<MonumentKind, MonumentCard> = {
  habibi_neccar: {
    kind: 'habibi_neccar',
    title: 'Habib-i Neccar Camii',
    fact: "Habib-i Neccar Camii — Anadolu'nun ilk camisi, Antakya'nın kalbi.",
    accentHex: '#f59e0b',
  },
  ulu_camii: {
    kind: 'ulu_camii',
    title: 'Antakya Ulu Camii',
    fact: 'Antakya Ulu Camii — Yüzyıllardır ayakta duran tarihi ibadethane.',
    accentHex: '#d97706',
  },
  kaptan_pasa: {
    kind: 'kaptan_pasa',
    title: 'Kaptan Mehmet Paşa Camii',
    fact: "Kaptan Mehmet Paşa Camii — İskenderun'un tarihi sahil mirası.",
    accentHex: '#0284c7',
  },
  uzun_carsi: {
    kind: 'uzun_carsi',
    title: 'Tarihi Uzun Çarşı',
    fact: "Tarihi Uzun Çarşı — Antakya'nın asırlık ticaret ve lezzet durağı.",
    accentHex: '#ea580c',
  },
  meclis_binasi: {
    kind: 'meclis_binasi',
    title: 'Tarihi Hatay Meclis Binası',
    fact: "Tarihi Hatay Meclis Binası — Hatay Devleti'nin simge yapısı.",
    accentHex: '#b45309',
  },
  ataturk_aniti: {
    kind: 'ataturk_aniti',
    title: 'Atatürk Anıtı & Meydanı',
    fact: 'Atatürk Anıtı — Şehrin buluşma noktası.',
    accentHex: '#dc2626',
  },
};
