import test from 'node:test';
import assert from 'node:assert/strict';
import {
  activateSkateboard,
  advanceMultiplier,
  CHASE_DANGER_GAP,
  classifyHitSeverity,
  computeDynamicFov,
  computeNearMissPoints,
  computePowerUpDuration,
  computeRunSpeed,
  computeSurfaceHeightAt,
  computeTrampolineJumpVelocity,
  consumeSkateboardOnHit,
  createInitialChaseState,
  createInitialSkateboardState,
  evaluateObstacleInteraction,
  getCharacterConfig,
  getCollectiblePoints,
  getEffectiveScoreMultiplier,
  getNextCulturalMilestone,
  getObstacleBoundingBox,
  GRAVITY_ACCEL,
  INITIAL_CHASE_GAP,
  loadBestScore,
  MAX_CHASE_GAP,
  NORMAL_JUMP_VELOCITY,
  planSpawnGroup,
  resolveChaseOnCollision,
  saveBestScore,
  SKATEBOARD_COOLDOWN,
  SKATEBOARD_DURATION,
  SKATEBOARD_GRACE_DURATION,
  addGoldToVault,
  consumeStarterShieldForRun,
  createDefaultMarketState,
  equipMarketItem,
  getActiveSpecialModifiers,
  getEquippedSkateboardConfig,
  loadMarketState,
  purchaseMarketItem,
  stepChaseState,
  stepSkateboardState,
} from './rules';
import {
  BASE_FOV,
  BASE_RUN_SPEED,
  LANE_X_POSITIONS,
  MAX_FOV,
  MAX_RUN_SPEED,
} from './types';

test('speed and FOV scale monotonically and clamp to configured bounds', () => {
  assert.equal(computeRunSpeed(0), BASE_RUN_SPEED);
  assert.equal(computeRunSpeed(10000), MAX_RUN_SPEED);
  assert.ok(computeRunSpeed(500) > BASE_RUN_SPEED);

  assert.equal(computeDynamicFov(BASE_RUN_SPEED), BASE_FOV);
  assert.equal(computeDynamicFov(MAX_RUN_SPEED), MAX_FOV);
  assert.ok(computeDynamicFov(25) > BASE_FOV && computeDynamicFov(25) < MAX_FOV);
});

test('character passives apply exact bonuses for Hakan, Mert, Mehmet, Ayşe, Emre', () => {
  const hakan = getCharacterConfig('hakan');
  const mert = getCharacterConfig('mert');
  const mehmet = getCharacterConfig('mehmet');
  const ayse = getCharacterConfig('ayse');
  const emre = getCharacterConfig('emre');

  // Hakan: +25% near-miss bonus (50 -> 63) & speed trail
  assert.equal(computeNearMissPoints(hakan), 63);
  assert.equal(computeNearMissPoints(mert), 50);
  assert.equal(hakan.hasSpeedTrail, true);

  // Mert: higher jump
  assert.ok(mert.jumpForceMultiplier > 1.1);

  // Mehmet: +30% power duration
  assert.ok(
    computePowerUpDuration('doner', mehmet) >
      computePowerUpDuration('doner', hakan),
  );
  assert.equal(
    computePowerUpDuration('nar_elixir', mehmet),
    13,
  );

  // Ayşe: faster lane switching & magnet range
  assert.ok(ayse.laneSwitchSpeedMultiplier > 1.3);
  assert.ok(ayse.magnetRadiusMultiplier > 1.5);

  // Emre: faster multiplier gain per collected coin
  const emreMult = advanceMultiplier(1, emre);
  const hakanMult = advanceMultiplier(1, hakan);
  assert.ok(emreMult > hakanMult);
  assert.equal(getEffectiveScoreMultiplier(2.4, true), 4);

  // Böcek Hamdi: balanced agile winter beetle bonuses
  const hamdi = getCharacterConfig('hamdi');
  assert.equal(hamdi.name, 'Böcek Hamdi');
  assert.equal(computeNearMissPoints(hamdi), 57);
  assert.ok(hamdi.jumpForceMultiplier > 1.05);
  assert.ok(hamdi.laneSwitchSpeedMultiplier > 1.15);
});

test('obstacle collision and near-miss detection distinguish jump, slide, and adjacent lanes', () => {
  const barrier = getObstacleBoundingBox('wooden_barrier', 1, 0);
  // Standing directly in barrier -> hit
  assert.equal(
    evaluateObstacleInteraction(
      { x: 0, y: 0, z: 0, halfWidth: 0.35, height: 1.75, halfDepth: 0.35 },
      barrier,
    ),
    'hit',
  );
  // Jumping closely over barrier -> near_miss
  assert.equal(
    evaluateObstacleInteraction(
      { x: 0, y: 1.2, z: 0, halfWidth: 0.35, height: 1.75, halfDepth: 0.35 },
      barrier,
    ),
    'near_miss',
  );
  // Adjacent lane close pass -> near_miss
  assert.equal(
    evaluateObstacleInteraction(
      { x: 1.6, y: 0, z: 0, halfWidth: 0.35, height: 1.75, halfDepth: 0.35 },
      barrier,
    ),
    'near_miss',
  );

  // High hanging sign: standing hits, sliding passes underneath with near_miss
  const sign = getObstacleBoundingBox('hanging_sign', 1, 0);
  assert.equal(
    evaluateObstacleInteraction(
      { x: 0, y: 0, z: 0, halfWidth: 0.35, height: 1.75, halfDepth: 0.35 },
      sign,
    ),
    'hit',
  );
  assert.equal(
    evaluateObstacleInteraction(
      { x: 0, y: 0, z: 0, halfWidth: 0.34, height: 0.68, halfDepth: 0.34 },
      sign,
    ),
    'near_miss',
  );
});

test('diversified collectibles award distinct scaled points for gold_coin, kebab_meat, and kunefe_dessert', () => {
  assert.equal(getCollectiblePoints('gold_coin', 1), 10);
  assert.equal(getCollectiblePoints('kebab_meat', 1), 35);
  assert.equal(getCollectiblePoints('kunefe_dessert', 1), 50);
  assert.equal(getCollectiblePoints('kebab_meat', 2), 70);
  assert.equal(getCollectiblePoints('kunefe_dessert', 3), 150);
});

test('cultural milestones trigger once in order and localStorage best score persists', () => {
  const shown = new Set<string>();
  assert.equal(getNextCulturalMilestone(100, shown), null);

  const first = getNextCulturalMilestone(260, shown);
  assert.equal(first?.id, 'habibi-neccar');
  shown.add(first!.id);

  assert.equal(getNextCulturalMilestone(300, shown), null);
  const second = getNextCulturalMilestone(510, shown);
  assert.equal(second?.id, 'uzun-carsi');

  const map = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
  assert.equal(loadBestScore(mockStorage), 0);
  assert.deepEqual(saveBestScore(420, mockStorage), {
    bestScore: 420,
    isNewBest: true,
  });
  assert.deepEqual(saveBestScore(300, mockStorage), {
    bestScore: 420,
    isNewBest: false,
  });
  assert.equal(loadBestScore(mockStorage), 420);
});

test('MONUMENT_META defines all 6 Hatay mosques and landmarks with Turkish copy', async () => {
  const { MONUMENT_META } = await import('./types');
  const expected = [
    'habibi_neccar',
    'ulu_camii',
    'kaptan_pasa',
    'uzun_carsi',
    'meclis_binasi',
    'ataturk_aniti',
  ] as const;
  for (const kind of expected) {
    assert.ok(MONUMENT_META[kind], `Missing MONUMENT_META for ${kind}`);
    assert.ok(MONUMENT_META[kind].title.length > 3);
    assert.ok(MONUMENT_META[kind].fact.includes('—'));
  }
});

test('green_block obstacle blocks standing players and clears on jump with near_miss', () => {
  const block = getObstacleBoundingBox('green_block', 1, 0);
  assert.equal(
    evaluateObstacleInteraction(
      { x: 0, y: 0, z: 0, halfWidth: 0.34, height: 1.72, halfDepth: 0.34 },
      block,
    ),
    'hit',
  );
  assert.equal(
    evaluateObstacleInteraction(
      { x: 0, y: 1.15, z: 0, halfWidth: 0.34, height: 1.72, halfDepth: 0.34 },
      block,
    ),
    'near_miss',
  );
});

test('planSpawnGroup always leaves a clear escape lane, avoids duplicate lanes, and balances all obstacle types', () => {
  const seenKinds = new Set<string>();
  let prevStaticLanes: number[] = [];

  for (let i = 1; i <= 80; i++) {
    const plan = planSpawnGroup(i, prevStaticLanes);
    const usedLanes = new Set<number>();

    for (const obs of plan.obstacles) {
      seenKinds.add(obs.kind);
      assert.equal(usedLanes.has(obs.lane), false, `Duplicate lane in pattern ${i}`);
      usedLanes.add(obs.lane);
      assert.notEqual(obs.lane, plan.clearLane, `Clear lane ${plan.clearLane} was blocked in pattern ${i}`);
      if (obs.kind === 'dolmus' && obs.moving) {
        assert.equal(
          prevStaticLanes.includes(obs.lane),
          false,
          `Moving dolmus spawned behind static obstacle in lane ${obs.lane}`,
        );
      }
    }

    assert.ok(usedLanes.size <= 2, 'Never form a 3-lane impenetrable wall');
    assert.ok(plan.collectibles.length >= 1);
    prevStaticLanes = plan.obstacles.filter((o) => !o.moving).map((o) => o.lane);
  }

  for (const required of [
    'kunefe_stall',
    'wooden_barrier',
    'green_block',
    'hanging_sign',
    'dolmus',
  ]) {
    assert.ok(seenKinds.has(required), `Expected obstacle kind ${required} in rotation`);
  }
});

test('trampoline jump velocity yields 2.5x normal jump peak height', () => {
  const normalPeak = (NORMAL_JUMP_VELOCITY * NORMAL_JUMP_VELOCITY) / (2 * GRAVITY_ACCEL);
  const trampVy = computeTrampolineJumpVelocity(1.0);
  const trampPeak = (trampVy * trampVy) / (2 * GRAVITY_ACCEL);
  assert.ok(Math.abs(trampPeak / normalPeak - 2.5) < 0.001);
});

test('police & dog chase opens gap on clean run, closes on stumble, and catches on second stumble or crash', () => {
  let chase = createInitialChaseState();
  assert.equal(chase.gapMeters, INITIAL_CHASE_GAP);

  // Clean running pushes police & dog out off-screen
  for (let i = 0; i < 12; i++) {
    chase = stepChaseState(chase, 1.0, { speedBoostActive: false, donerActive: false });
  }
  assert.equal(chase.gapMeters, MAX_CHASE_GAP);

  // Lateral graze classifies as stumble and brings police close inside danger gap
  const box = getObstacleBoundingBox('green_block', 1, 0);
  const grazeSeverity = classifyHitSeverity(
    { x: 1.02, y: 0, z: 0, halfWidth: 0.34, height: 1.72, halfDepth: 0.34 },
    box,
  );
  assert.equal(grazeSeverity, 'stumble');

  const firstStumble = resolveChaseOnCollision(chase, grazeSeverity);
  assert.equal(firstStumble.caught, false);
  assert.ok(firstStumble.nextState.gapMeters <= CHASE_DANGER_GAP);

  // Second stumble while close -> Yakalandın!
  const secondStumble = resolveChaseOnCollision(firstStumble.nextState, 'stumble');
  assert.equal(secondStumble.caught, true);

  // Direct center hit -> crash -> immediate catch even from far chase gap
  const centerSeverity = classifyHitSeverity(
    { x: 0, y: 0, z: 0, halfWidth: 0.34, height: 1.72, halfDepth: 0.34 },
    box,
  );
  assert.equal(centerSeverity, 'crash');
  assert.equal(resolveChaseOnCollision(chase, centerSeverity).caught, true);
});

test('computeSurfaceHeightAt solves overpass ramp, upper deck, pass-underneath, and river bridge walkways', () => {
  const overpass = { z: -11, rampLane: 0, deckLanes: [0, 1] as const, deckHeight: 2.75 };
  // Mid-ramp on lane 0 (ramp spans z+14=+3 to z+8=-3, so z=-11 puts origin halfway up ramp)
  const midRampY = computeSurfaceHeightAt(LANE_X_POSITIONS[0], 0.8, [overpass], []);
  assert.ok(midRampY > 1.2 && midRampY < 1.5);

  // On upper deck of lane 1 when high enough
  const overpassDeck = { z: 0, rampLane: 0, deckLanes: [0, 1] as const, deckHeight: 2.75 };
  assert.equal(
    computeSurfaceHeightAt(LANE_X_POSITIONS[1], 2.75, [overpassDeck], []),
    2.75,
  );
  // Running underneath lane 1 at ground height remains at y = 0
  assert.equal(
    computeSurfaceHeightAt(LANE_X_POSITIONS[1], 0, [overpassDeck], []),
    0,
  );

  // Stone river bridge: raised side lane vs main deck
  const bridge = { z: 0, raisedLane: 2, deckHeight: 0.42, raisedHeight: 1.08 };
  assert.equal(
    computeSurfaceHeightAt(LANE_X_POSITIONS[1], 0, [], [bridge]),
    0.42,
  );
  assert.equal(
    computeSurfaceHeightAt(LANE_X_POSITIONS[2], 0.5, [], [bridge]),
    1.08,
  );
});

test('skateboard activates for duration, enters cooldown on expiry, and sacrifices on hit with grace protection', () => {
  let sk = createInitialSkateboardState();
  const act1 = activateSkateboard(sk);
  assert.equal(act1.activated, true);
  assert.equal(act1.nextState.activeTimer, SKATEBOARD_DURATION);
  sk = act1.nextState;

  // Cannot re-activate while already active
  assert.equal(activateSkateboard(sk).activated, false);

  // Hitting an obstacle while riding sacrifices the skateboard & starts cooldown + grace
  const hitRes = consumeSkateboardOnHit(sk);
  assert.equal(hitRes.absorbed, true);
  assert.equal(hitRes.nextState.activeTimer, 0);
  assert.equal(hitRes.nextState.cooldownTimer, SKATEBOARD_COOLDOWN);
  assert.equal(hitRes.nextState.graceTimer, SKATEBOARD_GRACE_DURATION);
  sk = hitRes.nextState;

  // Cannot re-activate during cooldown
  assert.equal(activateSkateboard(sk).activated, false);

  // Advance past cooldown -> ready again, then let natural duration expire into cooldown
  sk = stepSkateboardState(sk, SKATEBOARD_COOLDOWN + 0.1);
  assert.equal(sk.cooldownTimer, 0);
  assert.equal(sk.graceTimer, 0);

  const act2 = activateSkateboard(sk);
  assert.equal(act2.activated, true);
  sk = stepSkateboardState(act2.nextState, SKATEBOARD_DURATION + 0.1);
  assert.equal(sk.activeTimer, 0);
  assert.equal(sk.cooldownTimer, SKATEBOARD_COOLDOWN);
});

test('gold vault accumulates persistently and reloads intact from storage', () => {
  const map = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };

  let market = loadMarketState(mockStorage);
  assert.equal(market.vaultGold, 0);
  assert.equal(market.equippedOutfit, 'holiday_knit');
  assert.equal(market.equippedSkateboard, 'classic');

  market = addGoldToVault(market, 45, mockStorage);
  market = addGoldToVault(market, 80, mockStorage);
  assert.equal(market.vaultGold, 125);

  const reloaded = loadMarketState(mockStorage);
  assert.equal(reloaded.vaultGold, 125);
});

test('market blocks unaffordable purchases with Turkish message and supports buy -> equip flow across all categories', () => {
  const map = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };

  let state = createDefaultMarketState();

  // Attempting to buy with 0 gold returns insufficient_gold and keeps balance 0
  const failBuy = purchaseMarketItem(state, 'outfits', 'winter_parka', mockStorage);
  assert.equal(failBuy.status, 'insufficient_gold');
  assert.equal(failBuy.message, 'Yeterli altın yok!');
  assert.equal(failBuy.nextState.vaultGold, 0);
  assert.equal(failBuy.nextState.unlockedOutfits.includes('winter_parka'), false);

  // Add 500 gold -> buy outfit, skateboard, and special perks
  state = addGoldToVault(state, 500, mockStorage);

  const buyOutfit = purchaseMarketItem(state, 'outfits', 'royal_gold', mockStorage);
  assert.equal(buyOutfit.status, 'purchased');
  state = buyOutfit.nextState;
  assert.equal(state.vaultGold, 280);
  assert.equal(state.equippedOutfit, 'royal_gold');
  assert.equal(state.unlockedOutfits.includes('royal_gold'), true);

  // Equip back to starter outfit then back to royal_gold
  state = equipMarketItem(state, 'outfits', 'holiday_knit', mockStorage).nextState;
  assert.equal(state.equippedOutfit, 'holiday_knit');
  state = equipMarketItem(state, 'outfits', 'royal_gold', mockStorage).nextState;
  assert.equal(state.equippedOutfit, 'royal_gold');

  // Buy flame skateboard
  const buyBoard = purchaseMarketItem(state, 'skateboards', 'flame', mockStorage);
  assert.equal(buyBoard.status, 'purchased');
  state = buyBoard.nextState;
  assert.equal(state.vaultGold, 200);
  assert.equal(state.equippedSkateboard, 'flame');
  assert.ok(getEquippedSkateboardConfig('flame').speedBonus > 0);

  // Buy starter shield charge & magnet_coin_boost perk
  const buyShield = purchaseMarketItem(state, 'specials', 'starter_shield', mockStorage);
  assert.equal(buyShield.status, 'purchased');
  state = buyShield.nextState;
  assert.equal(state.starterShieldCharges, 1);
  assert.equal(state.vaultGold, 150);

  const buyPerk = purchaseMarketItem(state, 'specials', 'magnet_coin_boost', mockStorage);
  assert.equal(buyPerk.status, 'purchased');
  state = buyPerk.nextState;
  assert.equal(state.vaultGold, 40);
  assert.equal(state.activePerks.includes('magnet_coin_boost'), true);

  const mods = getActiveSpecialModifiers(state);
  assert.equal(mods.extraVaultCoinPerPickup, 1);
  assert.ok(mods.magnetRangeMultiplier > 1.3);

  // Consuming starter shield decrements stored charges and persists
  const shieldUse = consumeStarterShieldForRun(state, mockStorage);
  assert.equal(shieldUse.shieldActivated, true);
  assert.equal(shieldUse.nextState.starterShieldCharges, 0);

  // Reloading from storage restores everything accurately
  const persisted = loadMarketState(mockStorage);
  assert.equal(persisted.vaultGold, 40);
  assert.equal(persisted.equippedOutfit, 'royal_gold');
  assert.equal(persisted.equippedSkateboard, 'flame');
  assert.equal(persisted.starterShieldCharges, 0);
  assert.equal(persisted.activePerks.includes('magnet_coin_boost'), true);
});

