/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { MarketModal } from './components/MarketModal';
import { GameOverModal, PauseModal } from './components/Modals';
import { TitleOverlay } from './components/TitleOverlay';
import { SoundEngine } from './game/audio';
import { RunnerEngine } from './game/engine';
import {
  SKATEBOARD_COOLDOWN,
  SKATEBOARD_DURATION,
  equipMarketItem,
  loadBestScore,
  loadMarketState,
  purchaseMarketItem,
  saveMarketState,
} from './game/rules';
import type {
  CharacterId,
  GameState,
  HudSnapshot,
  MarketCategory,
  MarketSaveState,
  RegionId,
  RunSummary,
} from './game/types';

function loadInitialMarketState(): MarketSaveState {
  const loaded = loadMarketState();
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const testVault = params.get('test_vault');
    if (testVault !== null) {
      const parsed = Number.parseInt(testVault, 10);
      if (
        Number.isFinite(parsed) &&
        parsed >= 0 &&
        window.sessionStorage.getItem('hatay_test_vault_seeded') !== testVault
      ) {
        window.sessionStorage.setItem('hatay_test_vault_seeded', testVault);
        return saveMarketState({ ...loaded, vaultGold: parsed });
      }
    }
  }
  return loaded;
}

const INITIAL_HUD: HudSnapshot = {
  score: 0,
  distance: 0,
  coins: 0,
  vaultGold: 0,
  multiplier: 1,
  speedKmh: 50,
  speedBoostActive: false,
  chaseAlert: true,
  chaseDangerRatio: 0.72,
  skateboardActive: false,
  skateboardRemaining: 0,
  skateboardDuration: SKATEBOARD_DURATION,
  skateboardCooldown: 0,
  skateboardCooldownTotal: SKATEBOARD_COOLDOWN,
  starterShieldActive: false,
  activePowerUps: [],
  nearMiss: null,
  pickupToast: null,
  culturalCard: null,
  monumentCard: null,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RunnerEngine | null>(null);
  const soundRef = useRef<SoundEngine | null>(null);

  const [gameState, setGameState] = useState<GameState>('title');
  const [selectedCharacter, setSelectedCharacter] =
    useState<CharacterId>('hakan');
  const [selectedRegion, setSelectedRegion] = useState<RegionId>('antakya');
  const [bestScore, setBestScore] = useState<number>(() => loadBestScore());
  const [marketState, setMarketState] = useState<MarketSaveState>(() =>
    loadInitialMarketState(),
  );
  const [marketOpen, setMarketOpen] = useState(false);
  const [marketFeedback, setMarketFeedback] = useState<{
    tone: 'error' | 'success';
    message: string;
  } | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [hud, setHud] = useState<HudSnapshot>(() => ({
    ...INITIAL_HUD,
    vaultGold: loadMarketState().vaultGold,
  }));
  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);

  useEffect(() => {
    document.body.dataset.state = gameState;
  }, [gameState]);

  const handleToggleMute = useCallback(() => {
    if (!soundRef.current) return;
    const nextMuted = soundRef.current.toggleMute();
    setIsMuted(nextMuted);
  }, []);

  const handleStart = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    setMarketOpen(false);
    setRunSummary(null);
    setHud((prev) => ({
      ...INITIAL_HUD,
      vaultGold: prev.vaultGold,
    }));
    setGameState('playing');
    document.body.dataset.state = 'playing';
    engine.startRun();
  }, []);

  const handlePause = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const current = engine.getState();
    if (current === 'playing') {
      engine.pauseRun();
      setGameState('paused');
    } else if (current === 'paused') {
      engine.resumeRun();
      setGameState('playing');
    }
  }, []);

  const handleResume = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.resumeRun();
    setGameState('playing');
  }, []);

  const handleReturnToTitle = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.returnToTitle();
    setRunSummary(null);
    setBestScore(loadBestScore());
    setGameState('title');
  }, []);

  const handleOpenMarket = useCallback(() => {
    setMarketFeedback(null);
    setMarketOpen(true);
  }, []);

  const handleBuyMarketItem = useCallback(
    (category: MarketCategory, itemId: string) => {
      const res = purchaseMarketItem(marketState, category, itemId);
      setMarketState(res.nextState);
      engineRef.current?.setMarketState(res.nextState);
      if (res.status === 'insufficient_gold') {
        setMarketFeedback({ tone: 'error', message: res.message });
      } else {
        setMarketFeedback({ tone: 'success', message: res.message });
      }
    },
    [marketState],
  );

  const handleEquipMarketItem = useCallback(
    (category: MarketCategory, itemId: string) => {
      const res = equipMarketItem(marketState, category, itemId);
      setMarketState(res.nextState);
      engineRef.current?.setMarketState(res.nextState);
      setMarketFeedback({ tone: 'success', message: res.message });
    },
    [marketState],
  );

  const callbacksRef = useRef({
    onStart: handleStart,
    onPause: handlePause,
    onToggleMute: handleToggleMute,
  });
  callbacksRef.current = {
    onStart: handleStart,
    onPause: handlePause,
    onToggleMute: handleToggleMute,
  };

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const sound = new SoundEngine();
    soundRef.current = sound;

    const engine = new RunnerEngine(mountEl, sound, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onMarketStateChange: (nextMarket) => setMarketState(nextMarket),
      onGameOver: (summary) => {
        setRunSummary(summary);
        setBestScore(summary.bestScore);
        setGameState('gameover');
      },
      onPauseRequest: () => callbacksRef.current.onPause(),
      onMuteToggleRequest: () => callbacksRef.current.onToggleMute(),
      onStartFromTitleRequest: () => {
        if (!marketOpenRef.current) {
          callbacksRef.current.onStart();
        }
      },
    });
    engine.setMarketState(marketStateRef.current);
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      setGameState('playing');
      document.body.dataset.state = 'playing';
      engine.startRun();
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const marketOpenRef = useRef(marketOpen);
  marketOpenRef.current = marketOpen;
  const marketStateRef = useRef(marketState);
  marketStateRef.current = marketState;

  const handleSelectCharacter = (id: CharacterId) => {
    setSelectedCharacter(id);
    engineRef.current?.selectCharacter(id);
  };

  const handleSelectRegion = (id: RegionId) => {
    setSelectedRegion(id);
    engineRef.current?.selectRegion(id);
  };

  return (
    <main className="relative h-full w-full overflow-hidden bg-[#1a120b]">
      {/* Isolated WebGL Canvas Mount */}
      <div
        ref={canvasMountRef}
        data-testid="game-canvas-mount"
        className="absolute inset-0 h-full w-full"
      />

      {gameState === 'title' && (
        <TitleOverlay
          selectedCharacter={selectedCharacter}
          selectedRegion={selectedRegion}
          bestScore={bestScore}
          vaultGold={marketState.vaultGold}
          isMuted={isMuted}
          onSelectCharacter={handleSelectCharacter}
          onSelectRegion={handleSelectRegion}
          onStart={handleStart}
          onOpenMarket={handleOpenMarket}
          onToggleMute={handleToggleMute}
        />
      )}

      {gameState === 'playing' && (
        <GameHud
          hud={hud}
          isMuted={isMuted}
          onPause={handlePause}
          onToggleMute={handleToggleMute}
        />
      )}

      {gameState === 'paused' && (
        <PauseModal
          onResume={handleResume}
          onRestart={handleStart}
          onReturnToTitle={handleReturnToTitle}
        />
      )}

      {gameState === 'gameover' && runSummary && (
        <GameOverModal
          summary={runSummary}
          vaultGold={marketState.vaultGold}
          onRestart={handleStart}
          onOpenMarket={handleOpenMarket}
          onReturnToTitle={handleReturnToTitle}
        />
      )}

      {marketOpen && (
        <MarketModal
          marketState={marketState}
          feedback={marketFeedback}
          onBuy={handleBuyMarketItem}
          onEquip={handleEquipMarketItem}
          onClose={() => setMarketOpen(false)}
        />
      )}
    </main>
  );
}
