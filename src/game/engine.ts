import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { SoundEngine } from './audio';
import {
  buildAntakyaBuilding,
  buildBougainvilleaWall,
  buildCharacterRig,
  buildCloudCluster,
  buildCoastalLamp,
  buildCollectibleModel,
  buildDistantShoreline,
  buildFestivePineTree,
  buildIskenderunBuilding,
  buildMonumentModel,
  buildObstacleModel,
  buildOliveTree,
  buildOverpassModel,
  buildPalmTree,
  buildPoliceDogRig,
  buildPoliceOfficerRig,
  buildPowerUpModel,
  buildRiverRailing,
  buildSkyDome,
  buildSpeedPadModel,
  buildStoneClockTower,
  buildStoneRiverBridgeModel,
  buildTrampolineModel,
  buildUnderpassTunnelModel,
  buildWaterfrontTerrace,
  type CharacterRig,
  type PoliceDogRig,
  type PoliceRig,
  type TrampolineRig,
} from './models';
import {
  CHASE_DANGER_GAP,
  GRAVITY_ACCEL,
  MAX_CHASE_GAP,
  NORMAL_JUMP_VELOCITY,
  SKATEBOARD_COOLDOWN,
  SKATEBOARD_DURATION,
  activateSkateboard,
  addGoldToVault,
  advanceMultiplier,
  classifyHitSeverity,
  computeDynamicFov,
  computeNearMissPoints,
  computePowerUpDuration,
  computeRunSpeed,
  computeSurfaceHeightAt,
  computeTrampolineJumpVelocity,
  consumeSkateboardOnHit,
  consumeStarterShieldForRun,
  createInitialChaseState,
  createInitialSkateboardState,
  evaluateObstacleInteraction,
  getActiveSpecialModifiers,
  getCharacterConfig,
  getCollectiblePoints,
  getEffectiveScoreMultiplier,
  getEquippedSkateboardConfig,
  getNextCulturalMilestone,
  getObstacleBoundingBox,
  loadMarketState,
  planSpawnGroup,
  resolveChaseOnCollision,
  saveBestScore,
  stepChaseState,
  stepSkateboardState,
  type BridgeSurface,
  type ChaseState,
  type OverpassSurface,
  type SkateboardState,
} from './rules';
import { createProceduralTexturePack, type ProceduralTexturePack } from './textures';
import {
  BASE_FOV,
  BASE_RUN_SPEED,
  CHARACTERS,
  LANE_X_POSITIONS,
  MONUMENT_META,
  POWERUP_META,
  REGIONS,
  type ActivePowerUpStatus,
  type CharacterId,
  type CollectibleKind,
  type CulturalCard,
  type GameState,
  type HudSnapshot,
  type MarketSaveState,
  type MonumentCard,
  type MonumentKind,
  type NearMissEvent,
  type ObstacleKind,
  type PickupFeedbackEvent,
  type PowerUpKind,
  type RegionId,
  type RunSummary,
} from './types';

interface PooledObstacle {
  kind: ObstacleKind;
  mesh: THREE.Group;
  active: boolean;
  lane: number;
  baseY: number;
  z: number;
  speedOffset: number;
  nearMissAwarded: boolean;
  smashed: boolean;
  smashVx: number;
  smashVy: number;
  smashVz: number;
  smashRot: number;
}

interface PooledCollectible {
  kind: CollectibleKind;
  mesh: THREE.Group;
  active: boolean;
  lane: number;
  baseY: number;
  x: number;
  y: number;
  z: number;
  magnetized: boolean;
}

interface PooledPowerUp {
  kind: PowerUpKind;
  mesh: THREE.Group;
  active: boolean;
  lane: number;
  z: number;
}

interface PooledSpeedPad {
  mesh: THREE.Group;
  active: boolean;
  lane: number;
  z: number;
  triggered: boolean;
}

interface PooledTrampoline {
  rig: TrampolineRig;
  active: boolean;
  lane: number;
  z: number;
  triggered: boolean;
  bounceAnim: number;
}

interface PooledOverpass extends OverpassSurface {
  mesh: THREE.Group;
  active: boolean;
}

interface PooledUnderpass {
  mesh: THREE.Group;
  active: boolean;
  z: number;
}

interface PooledBridge extends BridgeSurface {
  mesh: THREE.Group;
  active: boolean;
}

interface PooledMonument {
  kind: MonumentKind;
  mesh: THREE.Group;
  active: boolean;
  z: number;
  cardShown: boolean;
}

interface TrackChunk {
  group: THREE.Group;
  antakyaDecor: THREE.Group;
  iskenderunDecor: THREE.Group;
  leftTrees: THREE.Object3D[];
  rightSideProps: THREE.Object3D[];
  roadsideWalls: THREE.Object3D[];
  z: number;
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

const CHUNK_LENGTH = 24;
const CHUNK_COUNT = 7;
const PARTICLE_COUNT = 140;
const SNOW_COUNT = 260;
const MONUMENT_ORDER: readonly MonumentKind[] = [
  'habibi_neccar',
  'ulu_camii',
  'kaptan_pasa',
  'meclis_binasi',
  'ataturk_aniti',
];
const POWERUP_KINDS: readonly PowerUpKind[] = [
  'doner',
  'kunefe_magnet',
  'nar_elixir',
];
const ARCH_INTERVAL_METERS = 88;
const SETPIECE_INTERVAL_METERS = 64;

// Pre-allocated scratch math objects (zero GC in render loop)
const _mat4 = new THREE.Matrix4();
const _vec3 = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scaleVec = new THREE.Vector3();

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onGameOver: (summary: RunSummary) => void;
  onPauseRequest: () => void;
  onMuteToggleRequest: () => void;
  onStartFromTitleRequest: () => void;
  onMarketStateChange?: (state: MarketSaveState) => void;
}

export class RunnerEngine {
  private container: HTMLElement;
  private sound: SoundEngine;
  private callbacks: EngineCallbacks;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private dirLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private skyMat!: THREE.ShaderMaterial;
  private skyMesh!: THREE.Mesh;
  private clouds: THREE.Group[] = [];
  private textures!: ProceduralTexturePack;
  private isSoftwareGl = false;

  private clock = new THREE.Clock();
  private smoothedDt = 1 / 60;
  private frameId = 0;
  private isTimerFrame = false;
  private disposed = false;

  private gameState: GameState = 'title';
  private characterId: CharacterId = 'hakan';
  private regionId: RegionId = 'antakya';

  // Character rigs cache
  private characterRigs = new Map<CharacterId, CharacterRig>();
  private activeRig!: CharacterRig;
  private playerShadow!: THREE.Mesh;
  private policeRig!: PoliceRig;
  private policeDogRig!: PoliceDogRig;
  private policeShadow!: THREE.Mesh;
  private policeDogShadow!: THREE.Mesh;

  // World & Pools
  private roadMat!: THREE.MeshStandardMaterial;
  private chunks: TrackChunk[] = [];
  private seaPlane!: THREE.Mesh;
  private groundPlane!: THREE.Mesh;
  private obstaclePool: PooledObstacle[] = [];
  private coinPool: PooledCollectible[] = [];
  private powerUpPool: PooledPowerUp[] = [];
  private speedPadPool: PooledSpeedPad[] = [];
  private trampolinePool: PooledTrampoline[] = [];
  private overpassPool: PooledOverpass[] = [];
  private underpassPool: PooledUnderpass[] = [];
  private bridgePool: PooledBridge[] = [];
  private activeOverpassesBuf: OverpassSurface[] = [];
  private activeBridgesBuf: BridgeSurface[] = [];
  private monumentPool: PooledMonument[] = [];
  private archPool: PooledMonument[] = [];
  private monumentCursor = 0;
  private nextMonumentZ = -68;
  private nextArchZ = -32;
  private nextSetpieceZ = -84;
  private setpieceCursor = 0;
  private lastStaticObstacleLanes: number[] = [];
  private particleMesh!: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;
  private snowPoints!: THREE.Points;
  private snowPositions!: Float32Array;
  private snowSpeeds!: Float32Array;
  private snowDrifts!: Float32Array;

  // Player kinematics
  private targetLane = 1;
  private playerX = 0;
  private playerTilt = 0;
  private camLookX = 0;
  private playerY = 0;
  private playerVy = 0;
  private currentFloorY = 0;
  private isGrounded = true;
  private slideTimer = 0;
  private jumpBufferTimer = 0;
  private trampolineFlipTimer = 0;
  private squashX = 1;
  private squashY = 1;
  private runPhase = 0;
  private prevStepSign = 1;
  private titleSpinAngle = 0.35;

  // Police & Dog Chase state
  private chaseState: ChaseState = createInitialChaseState();
  private policeX = -0.45;
  private dogX = 0.68;
  private stumbleWobbleTimer = 0;
  private stumbleSlowTimer = 0;
  private stumbleGraceCooldown = 0;
  private caughtByPolice = false;
  private chaseStepTimer = 0;

  // Double-tap Skateboard & Market state
  private marketState: MarketSaveState = loadMarketState();
  private starterShieldActive = false;
  private currentSkateDuration = SKATEBOARD_DURATION;
  private skateboardState: SkateboardState = createInitialSkateboardState();
  private skateTrailCooldown = 0;
  private lastTapTime = 0;
  private lastTapX = 0;
  private lastTapY = 0;

  // Run telemetry & rules state
  private distance = 0;
  private score = 0;
  private coins = 0;
  private multiplier = 1.0;
  private currentSpeed = BASE_RUN_SPEED;
  private speedBoostTimer = 0;
  private nextSpawnZ = -26;
  private spawnPatternIndex = 0;

  // Power-ups
  private powerTimers: Record<PowerUpKind, number> = {
    doner: 0,
    kunefe_magnet: 0,
    nar_elixir: 0,
  };
  private powerTotals: Record<PowerUpKind, number> = {
    doner: 1,
    kunefe_magnet: 1,
    nar_elixir: 1,
  };

  // Juice / Camera / Cards
  private trauma = 0;
  private hitstopTimer = 0;
  private dyingTimer = 0;
  private isDying = false;
  private trailCooldown = 0;
  private slideParticleCooldown = 0;
  private nearMissSeq = 0;
  private activeNearMiss: NearMissEvent | null = null;
  private nearMissTimer = 0;
  private pickupToastSeq = 0;
  private activePickupToast: PickupFeedbackEvent | null = null;
  private pickupToastTimer = 0;
  private shownMilestones = new Set<string>();
  private activeCulturalCard: CulturalCard | null = null;
  private culturalCardTimer = 0;
  private activeMonumentCard: MonumentCard | null = null;
  private monumentCardTimer = 0;
  private hudSyncTimer = 0;

  // Touch swipe state
  private touchStartX = 0;
  private touchStartY = 0;
  private touchHandled = false;
  private resizeObserver: ResizeObserver | null = null;

  constructor(
    container: HTMLElement,
    sound: SoundEngine,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.sound = sound;
    this.callbacks = callbacks;

    this.initRendererAndScene();
    this.initCharacterRigs();
    this.initTrackAndPools();
    this.applyRegionTheme(this.regionId);
    this.selectCharacter(this.characterId);
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Render frame 0 immediately so first paint is never black
    this.updateTitleShowcase(0);
    this.renderer.render(this.scene, this.camera);

    this.clock.start();
    this.scheduleNextFrame();
  }

  private detectSoftwareGl(): boolean {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2') || probe.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) || '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private initRendererAndScene(): void {
    this.isSoftwareGl = this.detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    // Gradient sky dome + soft drifting clouds
    const sky = buildSkyDome();
    this.skyMesh = sky.mesh;
    this.skyMat = sky.material;
    this.scene.add(this.skyMesh);

    for (let i = 0; i < 8; i++) {
      const cloud = buildCloudCluster();
      cloud.position.set(
        (i % 2 === 0 ? -1 : 1) * (18 + (i * 11) % 35),
        28 + (i % 3) * 6,
        -30 - i * 18,
      );
      cloud.scale.setScalar(1.3 + (i % 3) * 0.45);
      this.scene.add(cloud);
      this.clouds.push(cloud);
    }

    // Mandatory studio PBR environment map
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(BASE_FOV, width / height, 0.2, 240);
    this.camera.position.set(0, 4.2, 7.6);

    // 3-point warm sunlight + cool hemisphere sky fill lighting rig
    this.hemiLight = new THREE.HemisphereLight(0xf7c594, 0x6b472d, 0.88);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xffd28a, 2.15);
    this.dirLight.position.set(16, 24, 14);
    this.dirLight.target.position.set(0, 0, -10);
    if (!this.isSoftwareGl) {
      this.dirLight.castShadow = true;
      this.dirLight.shadow.mapSize.set(1024, 1024);
      this.dirLight.shadow.radius = 2.0;
      this.dirLight.shadow.camera.near = 2;
      this.dirLight.shadow.camera.far = 75;
      this.dirLight.shadow.camera.left = -14;
      this.dirLight.shadow.camera.right = 14;
      this.dirLight.shadow.camera.top = 16;
      this.dirLight.shadow.camera.bottom = -26;
      this.dirLight.shadow.bias = -0.00045;
      this.dirLight.shadow.normalBias = 0.022;
    }
    this.scene.add(this.dirLight);
    this.scene.add(this.dirLight.target);

    const rimLight = new THREE.DirectionalLight(0xbae6fd, 0.58);
    rimLight.position.set(-16, 14, -24);
    this.scene.add(rimLight);

    this.textures = createProceduralTexturePack(
      this.renderer.capabilities.getMaxAnisotropy(),
    );
  }

  private initCharacterRigs(): void {
    for (const char of CHARACTERS) {
      const rig = buildCharacterRig(char.id, this.textures);
      rig.applyOutfit(this.marketState.equippedOutfit);
      rig.applySkateboardSkin(this.marketState.equippedSkateboard);
      rig.root.visible = false;
      this.scene.add(rig.root);
      this.characterRigs.set(char.id, rig);
    }

    const shadowGeo = new THREE.CircleGeometry(0.68, 20);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.textures.contactShadowTex,
      transparent: true,
      opacity: 0.54,
      depthWrite: false,
    });
    this.playerShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.playerShadow.position.set(0, 0.02, 0);
    this.scene.add(this.playerShadow);

    // Police Officer & Police Dog rigs (shown during active chase)
    this.policeRig = buildPoliceOfficerRig(this.textures);
    this.policeRig.root.visible = false;
    this.scene.add(this.policeRig.root);

    this.policeDogRig = buildPoliceDogRig();
    this.policeDogRig.root.visible = false;
    this.scene.add(this.policeDogRig.root);

    this.policeShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.policeShadow.visible = false;
    this.scene.add(this.policeShadow);

    this.policeDogShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.policeDogShadow.visible = false;
    this.scene.add(this.policeDogShadow);
  }

  private initTrackAndPools(): void {
    // Right-hand town & road ground terrain (ends cleanly at x = -7.2 so left river stays open)
    const groundGeo = new THREE.PlaneGeometry(200, 300);
    groundGeo.rotateX(-Math.PI / 2);
    const groundTex = this.textures.sidewalkTex.clone();
    groundTex.wrapS = THREE.RepeatWrapping;
    groundTex.wrapT = THREE.RepeatWrapping;
    groundTex.repeat.set(40, 60);
    groundTex.needsUpdate = true;
    const groundBump = this.textures.sidewalkBump.clone();
    groundBump.wrapS = THREE.RepeatWrapping;
    groundBump.wrapT = THREE.RepeatWrapping;
    groundBump.repeat.set(40, 60);
    groundBump.needsUpdate = true;
    const groundMat = new THREE.MeshStandardMaterial({
      map: groundTex,
      bumpMap: groundBump,
      bumpScale: 0.03,
      color: 0xc8b292,
      roughness: 0.9,
      metalness: 0.02,
    });
    this.groundPlane = new THREE.Mesh(groundGeo, groundMat);
    this.groundPlane.position.set(92.8, -0.04, -100);
    this.groundPlane.receiveShadow = true;
    this.scene.add(this.groundPlane);

    // Continuous shimmering water plane along the LEFT flank (Asi Nehri in Antakya / Akdeniz in İskenderun)
    const seaGeo = new THREE.PlaneGeometry(90, 300);
    seaGeo.rotateX(-Math.PI / 2);
    const seaMat = new THREE.MeshStandardMaterial({
      map: this.textures.seaWaterTex,
      bumpMap: this.textures.seaWaterBump,
      bumpScale: 0.055,
      color: 0xffffff,
      roughness: 0.16,
      metalness: 0.28,
    });
    this.seaPlane = new THREE.Mesh(seaGeo, seaMat);
    this.seaPlane.position.set(-52, -0.22, -100);
    this.seaPlane.visible = true;
    this.scene.add(this.seaPlane);

    // Track segments & scenery chunks
    const roadGeo = new THREE.PlaneGeometry(9.2, CHUNK_LENGTH);
    roadGeo.rotateX(-Math.PI / 2);
    const sidewalkGeo = new THREE.BoxGeometry(2.6, 0.16, CHUNK_LENGTH);
    const sidewalkMat = new THREE.MeshStandardMaterial({
      map: this.textures.sidewalkTex,
      bumpMap: this.textures.sidewalkBump,
      bumpScale: 0.04,
      color: 0xffffff,
      roughness: 0.84,
      metalness: 0.03,
    });
    const quayWallGeo = new THREE.BoxGeometry(0.48, 0.74, CHUNK_LENGTH);
    const quayWallMat = new THREE.MeshStandardMaterial({
      map: this.textures.habibiStoneTex,
      bumpMap: this.textures.stoneWallBump,
      bumpScale: 0.04,
      color: 0xffffff,
      roughness: 0.85,
      metalness: 0.03,
    });

    this.roadMat = new THREE.MeshStandardMaterial({
      map: this.textures.stoneRoadTex,
      bumpMap: this.textures.stoneRoadBump,
      bumpScale: 0.045,
      color: 0xffffff,
      roughness: 0.82,
      metalness: 0.04,
    });

    for (let i = 0; i < CHUNK_COUNT; i++) {
      const group = new THREE.Group();
      const road = new THREE.Mesh(roadGeo, this.roadMat);
      road.position.y = 0.005;
      road.receiveShadow = true;
      group.add(road);

      for (const sx of [-5.9, 5.9]) {
        const sw = new THREE.Mesh(sidewalkGeo, sidewalkMat);
        sw.position.set(sx, 0.08, 0);
        sw.receiveShadow = true;
        group.add(sw);
      }

      // Left riverbank quay stone wall + wrought-iron & stone railing + opposite shore skyline
      const quayWall = new THREE.Mesh(quayWallGeo, quayWallMat);
      quayWall.position.set(-7.04, -0.14, 0);
      quayWall.receiveShadow = true;
      group.add(quayWall);

      const riverRailing = buildRiverRailing(this.textures, CHUNK_LENGTH);
      riverRailing.position.set(-7.0, 0.16, 0);
      group.add(riverRailing);

      const distantShore = buildDistantShoreline(this.textures, CHUNK_LENGTH, i);
      group.add(distantShore);

      const leftTrees: THREE.Object3D[] = [riverRailing];
      const rightSideProps: THREE.Object3D[] = [];
      const roadsideWalls: THREE.Object3D[] = [];

      if (i % 2 === 0) {
        const leftLamp = buildCoastalLamp();
        leftLamp.position.set(-6.55, 0.16, -5.5);
        leftLamp.rotation.y = 0;
        group.add(leftLamp);
        leftTrees.push(leftLamp);
      }

      // Balanced left & right scenery: keep riverfront/railing open on left, add balanced sidewalk trees
      // and occasional riverside stone terraces (clock tower / historic building) so structures aren't all piled on right
      const antakyaDecor = new THREE.Group();
      const iskenderunDecor = new THREE.Group();

      // Left sidewalk trees (staggered so left river view stays open and airy)
      if (i % 2 === 0) {
        const treeZ = i === 2 ? -6.8 : 4.2;
        const leftTreeA =
          i % 4 === 0 ? buildOliveTree(this.textures) : buildFestivePineTree();
        leftTreeA.position.set(-5.95, 0.16, treeZ);
        antakyaDecor.add(leftTreeA);
        leftTrees.push(leftTreeA);

        const leftTreeI =
          i % 4 === 0 ? buildPalmTree(this.textures) : buildFestivePineTree();
        leftTreeI.position.set(-5.95, 0.16, treeZ);
        iskenderunDecor.add(leftTreeI);
        leftTrees.push(leftTreeI);
      } else {
        const leftPineA = buildFestivePineTree();
        leftPineA.position.set(-5.95, 0.16, -3.5);
        antakyaDecor.add(leftPineA);
        leftTrees.push(leftPineA);

        const leftOliveI = buildOliveTree(this.textures);
        leftOliveI.position.set(-5.95, 0.16, -3.5);
        iskenderunDecor.add(leftOliveI);
        leftTrees.push(leftOliveI);
      }

      // Left waterfront stone terrace piers on chunks 2 and 5 (clock tower & historic building balancing left/right)
      if (i === 2 || i === 5) {
        const leftTerraceA = buildWaterfrontTerrace(this.textures, 6.4, 9.2);
        leftTerraceA.position.set(-11.4, 0, 0);
        antakyaDecor.add(leftTerraceA);

        const leftTerraceI = buildWaterfrontTerrace(this.textures, 6.4, 9.2);
        leftTerraceI.position.set(-11.4, 0, 0);
        iskenderunDecor.add(leftTerraceI);

        if (i === 2) {
          const leftClockA = buildStoneClockTower(this.textures);
          leftClockA.position.set(-11.4, 0.16, 0);
          antakyaDecor.add(leftClockA);

          const leftClockI = buildStoneClockTower(this.textures);
          leftClockI.position.set(-11.4, 0.16, 0);
          iskenderunDecor.add(leftClockI);
        } else {
          const leftHouseA = buildAntakyaBuilding(this.textures, i);
          leftHouseA.rotation.y = Math.PI; // Awning faces +X toward street
          leftHouseA.position.set(-11.6, 0.16, 0);
          antakyaDecor.add(leftHouseA);

          const leftHouseI = buildIskenderunBuilding(this.textures, i);
          leftHouseI.rotation.y = Math.PI;
          leftHouseI.position.set(-11.6, 0.16, 0);
          iskenderunDecor.add(leftHouseI);
        }
      }

      // Right sidewalk trees & lamps + right-side second-row skyline (leaving x = 8.4..17.6 clear for mosques/monuments)
      if (i === 4) {
        const rightClockA = buildStoneClockTower(this.textures);
        rightClockA.position.set(20.6, 0, -2.5);
        antakyaDecor.add(rightClockA);

        const rightClockI = buildStoneClockTower(this.textures);
        rightClockI.position.set(20.6, 0, -2.5);
        iskenderunDecor.add(rightClockI);
      } else {
        const backBldA = buildAntakyaBuilding(this.textures, i + 1);
        backBldA.position.set(22.2, 0, (i % 2 === 0 ? 1 : -1) * 2.5);
        antakyaDecor.add(backBldA);

        const backBldI = buildIskenderunBuilding(this.textures, i + 1);
        backBldI.position.set(22.2, 0, (i % 2 === 0 ? 1 : -1) * 2.5);
        iskenderunDecor.add(backBldI);
      }

      if (i % 3 === 0) {
        const wallR = buildBougainvilleaWall(this.textures);
        wallR.position.set(19.0, 0, 5.2);
        antakyaDecor.add(wallR);

        const wallRI = buildBougainvilleaWall(this.textures);
        wallRI.position.set(19.0, 0, 5.2);
        iskenderunDecor.add(wallRI);
      }

      // Close roadside stone wall displaying purple "Yapımcı HAKAN GÜL" clearly beside the sidewalk
      if (i % 2 === 1) {
        const closeWallA = buildBougainvilleaWall(this.textures);
        closeWallA.position.set(8.45, 0.16, -0.4);
        antakyaDecor.add(closeWallA);
        roadsideWalls.push(closeWallA);

        const closeWallI = buildBougainvilleaWall(this.textures);
        closeWallI.position.set(8.45, 0.16, -0.4);
        iskenderunDecor.add(closeWallI);
        roadsideWalls.push(closeWallI);
      }

      if (i % 2 === 1) {
        const oliveR = buildOliveTree(this.textures);
        oliveR.position.set(7.65, 0.16, 6.0);
        antakyaDecor.add(oliveR);
        rightSideProps.push(oliveR);

        const palmR_I = buildPalmTree(this.textures);
        palmR_I.position.set(7.65, 0.16, 6.0);
        iskenderunDecor.add(palmR_I);
        rightSideProps.push(palmR_I);
      } else {
        const palmR = buildPalmTree(this.textures);
        palmR.position.set(7.65, 0.16, 6.2);
        antakyaDecor.add(palmR);
        rightSideProps.push(palmR);

        const festivePineR = buildFestivePineTree();
        festivePineR.position.set(7.65, 0.16, -2.8);
        antakyaDecor.add(festivePineR);
        rightSideProps.push(festivePineR);

        const oliveI = buildOliveTree(this.textures);
        oliveI.position.set(7.65, 0.16, 5.4);
        iskenderunDecor.add(oliveI);
        rightSideProps.push(oliveI);

        const festivePineI = buildFestivePineTree();
        festivePineI.position.set(7.65, 0.16, -2.8);
        iskenderunDecor.add(festivePineI);
        rightSideProps.push(festivePineI);
      }

      const antakyaLamp = buildCoastalLamp();
      antakyaLamp.position.set(7.35, 0.16, -7.2);
      antakyaLamp.rotation.y = Math.PI;
      antakyaDecor.add(antakyaLamp);
      rightSideProps.push(antakyaLamp);
      group.add(antakyaDecor);

      const lamp = buildCoastalLamp();
      lamp.position.set(7.35, 0.16, -6.8);
      lamp.rotation.y = Math.PI;
      iskenderunDecor.add(lamp);
      rightSideProps.push(lamp);

      iskenderunDecor.visible = false;
      group.add(iskenderunDecor);

      const z = 12 - i * CHUNK_LENGTH;
      group.position.set(0, 0, z);
      this.scene.add(group);
      this.chunks.push({
        group,
        antakyaDecor,
        iskenderunDecor,
        leftTrees,
        rightSideProps,
        roadsideWalls,
        z,
      });
    }

    // Iconic Hatay Monuments Pool (spawned along the route on the right plaza without overlapping buildings)
    for (const kind of MONUMENT_ORDER) {
      const mesh = buildMonumentModel(kind, this.textures);
      mesh.visible = false;
      this.scene.add(mesh);
      this.monumentPool.push({
        kind,
        mesh,
        active: false,
        z: 0,
        cardShown: false,
      });
    }

    // Dedicated Wide "UZUN ÇARŞI" Stone Arches spanning over the road at regular intervals
    for (let i = 0; i < 3; i++) {
      const mesh = buildMonumentModel('uzun_carsi', this.textures);
      mesh.visible = false;
      this.scene.add(mesh);
      this.archPool.push({
        kind: 'uzun_carsi',
        mesh,
        active: false,
        z: 0,
        cardShown: false,
      });
    }

    // Obstacle Pool (dolmuş untouched; added green_block)
    const obstacleCounts: Record<ObstacleKind, number> = {
      wooden_barrier: 7,
      kunefe_stall: 6,
      hanging_sign: 5,
      green_block: 6,
      dolmus: 5,
    };
    (Object.keys(obstacleCounts) as ObstacleKind[]).forEach((kind) => {
      for (let i = 0; i < obstacleCounts[kind]; i++) {
        const mesh = buildObstacleModel(kind, this.textures, this.regionId);
        mesh.visible = false;
        this.scene.add(mesh);
        this.obstaclePool.push({
          kind,
          mesh,
          active: false,
          lane: 1,
          baseY: 0,
          z: 0,
          speedOffset: 0,
          nearMissAwarded: false,
          smashed: false,
          smashVx: 0,
          smashVy: 0,
          smashVz: 0,
          smashRot: 0,
        });
      }
    });

    // Diversified Collectibles Pool (Gold Coins, Grilled Meat / Döner Skewers, Golden Künefe Trays)
    const collectibleCounts: Record<CollectibleKind, number> = {
      gold_coin: 42,
      kebab_meat: 42,
      kunefe_dessert: 16,
    };
    (Object.keys(collectibleCounts) as CollectibleKind[]).forEach((kind) => {
      for (let i = 0; i < collectibleCounts[kind]; i++) {
        const mesh = buildCollectibleModel(kind, this.textures);
        mesh.visible = false;
        this.scene.add(mesh);
        this.coinPool.push({
          kind,
          mesh,
          active: false,
          lane: 1,
          baseY: 0.85,
          x: 0,
          y: 0.85,
          z: 0,
          magnetized: false,
        });
      }
    });

    // Power-Up Pool
    const pKinds: PowerUpKind[] = ['doner', 'kunefe_magnet', 'nar_elixir'];
    for (const kind of pKinds) {
      for (let i = 0; i < 2; i++) {
        const mesh = buildPowerUpModel(kind, this.textures);
        mesh.visible = false;
        this.scene.add(mesh);
        this.powerUpPool.push({
          kind,
          mesh,
          active: false,
          lane: 1,
          z: 0,
        });
      }
    }

    // Speed Pad Pool
    for (let i = 0; i < 4; i++) {
      const mesh = buildSpeedPadModel(this.textures);
      mesh.visible = false;
      this.scene.add(mesh);
      this.speedPadPool.push({
        mesh,
        active: false,
        lane: 1,
        z: 0,
        triggered: false,
      });
    }

    // Trampoline High-Jump Pool
    for (let i = 0; i < 4; i++) {
      const rig = buildTrampolineModel();
      rig.group.visible = false;
      this.scene.add(rig.group);
      this.trampolinePool.push({
        rig,
        active: false,
        lane: 1,
        z: 0,
        triggered: false,
        bounceAnim: 0,
      });
    }

    // Overpass + Ramp Setpiece Pool (3 pre-built lane configurations)
    const overpassConfigs: Array<{ rampLane: number; deckLanes: readonly [number, number] }> = [
      { rampLane: 0, deckLanes: [0, 1] },
      { rampLane: 2, deckLanes: [1, 2] },
      { rampLane: 1, deckLanes: [0, 1] },
    ];
    for (const cfg of overpassConfigs) {
      const mesh = buildOverpassModel(this.textures, cfg.rampLane, cfg.deckLanes);
      mesh.visible = false;
      this.scene.add(mesh);
      this.overpassPool.push({
        mesh,
        active: false,
        z: 0,
        rampLane: cfg.rampLane,
        deckLanes: cfg.deckLanes,
        deckHeight: 2.75,
      });
    }

    // Underpass Stone Tunnel Pool
    for (let i = 0; i < 2; i++) {
      const mesh = buildUnderpassTunnelModel(this.textures);
      mesh.visible = false;
      this.scene.add(mesh);
      this.underpassPool.push({
        mesh,
        active: false,
        z: 0,
      });
    }

    // Historic Stone River Bridge Pool
    for (const raisedLane of [0, 2]) {
      const mesh = buildStoneRiverBridgeModel(this.textures, raisedLane);
      mesh.visible = false;
      this.scene.add(mesh);
      this.bridgePool.push({
        mesh,
        active: false,
        z: 0,
        raisedLane,
        deckHeight: 0.42,
        raisedHeight: 1.08,
      });
    }

    // Pooled InstancedMesh Particle Ring Buffer (smooth spheres instead of boxes)
    const pGeo = new THREE.SphereGeometry(0.085, 8, 6);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, PARTICLE_COUNT);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.scene.add(this.particleMesh);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 0,
        color: new THREE.Color(0xffffff),
      });
      _mat4.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, this.particles[i].color);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }

    // Continuous Winter Snowfall (THREE.Points)
    this.initSnowParticles();

    // Pre-place first landmark visible in the title vista
    this.placeFirstTitleLandmark();
  }

  private initSnowParticles(): void {
    this.snowPositions = new Float32Array(SNOW_COUNT * 3);
    this.snowSpeeds = new Float32Array(SNOW_COUNT);
    this.snowDrifts = new Float32Array(SNOW_COUNT);

    for (let i = 0; i < SNOW_COUNT; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 72;
      this.snowPositions[i * 3 + 1] = 0.2 + Math.random() * 23.8;
      this.snowPositions[i * 3 + 2] = -90 + Math.random() * 104;
      this.snowSpeeds[i] = 2.6 + Math.random() * 2.8;
      this.snowDrifts[i] = Math.random() * Math.PI * 2;
    }

    const snowGeo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(this.snowPositions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    snowGeo.setAttribute('position', posAttr);

    const snowMat = new THREE.PointsMaterial({
      map: this.textures.snowFlakeTex,
      size: 0.44,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      color: 0xffffff,
      fog: true,
    });

    this.snowPoints = new THREE.Points(snowGeo, snowMat);
    this.snowPoints.castShadow = false;
    this.snowPoints.receiveShadow = false;
    this.snowPoints.frustumCulled = false;
    this.scene.add(this.snowPoints);
  }

  private placeFirstTitleLandmark(): void {
    for (const mon of this.monumentPool) {
      mon.active = false;
      mon.mesh.visible = false;
      mon.cardShown = false;
    }
    for (const arch of this.archPool) {
      arch.active = false;
      arch.mesh.visible = false;
      arch.cardShown = false;
    }

    // Place prominent Uzun Çarşı stone arch directly over the road in the title vista & opening run
    const firstArch = this.archPool[0];
    if (firstArch) {
      firstArch.active = true;
      firstArch.z = -32;
      firstArch.cardShown = false;
      firstArch.mesh.visible = true;
      firstArch.mesh.position.set(0, 0, -32);
      firstArch.mesh.rotation.set(0, 0, 0);
    }
    const secondArch = this.archPool[1];
    if (secondArch) {
      secondArch.active = true;
      secondArch.z = -32 - ARCH_INTERVAL_METERS;
      secondArch.cardShown = false;
      secondArch.mesh.visible = true;
      secondArch.mesh.position.set(0, 0, -32 - ARCH_INTERVAL_METERS);
      secondArch.mesh.rotation.set(0, 0, 0);
    }
    this.nextArchZ = -32 - ARCH_INTERVAL_METERS * 2;

    const primaryKind: MonumentKind =
      this.regionId === 'iskenderun' ? 'kaptan_pasa' : 'habibi_neccar';
    const mosque = this.monumentPool.find((m) => m.kind === primaryKind);
    if (mosque) {
      mosque.active = true;
      mosque.z = -72;
      mosque.cardShown = false;
      mosque.mesh.visible = true;
      mosque.mesh.position.set(13.8, 0, -72);
      mosque.mesh.rotation.y = 0; // Portico & facade signs face -X (toward road)
    }
    this.monumentCursor = 1;
    this.nextMonumentZ = -138;
    this.syncLeftTreeArchClearance();
  }

  private syncLeftTreeArchClearance(): void {
    for (const chunk of this.chunks) {
      for (const tree of chunk.leftTrees) {
        const worldZ = chunk.z + tree.position.z;
        let blocked = false;
        for (const arch of this.archPool) {
          if (arch.active && Math.abs(worldZ - arch.z) < 3.8) {
            blocked = true;
            break;
          }
        }
        if (!blocked) {
          for (const tun of this.underpassPool) {
            if (tun.active && Math.abs(worldZ - tun.z) < 13.5) {
              blocked = true;
              break;
            }
          }
        }
        if (!blocked) {
          for (const br of this.bridgePool) {
            if (br.active && Math.abs(worldZ - br.z) < 12.5) {
              blocked = true;
              break;
            }
          }
        }
        tree.visible = !blocked;
      }

      for (const prop of chunk.rightSideProps) {
        const worldZ = chunk.z + prop.position.z;
        let blocked = false;
        for (const tun of this.underpassPool) {
          if (tun.active && Math.abs(worldZ - tun.z) < 13.5) {
            blocked = true;
            break;
          }
        }
        if (!blocked) {
          for (const br of this.bridgePool) {
            if (br.active && Math.abs(worldZ - br.z) < 12.5) {
              blocked = true;
              break;
            }
          }
        }
        prop.visible = !blocked;
      }

      for (const wall of chunk.roadsideWalls) {
        const worldZ = chunk.z + wall.position.z;
        let blocked = false;
        for (const mon of this.monumentPool) {
          if (mon.active && Math.abs(worldZ - mon.z) < 10.5) {
            blocked = true;
            break;
          }
        }
        if (!blocked) {
          for (const arch of this.archPool) {
            if (arch.active && Math.abs(worldZ - arch.z) < 5.0) {
              blocked = true;
              break;
            }
          }
        }
        if (!blocked) {
          for (const tun of this.underpassPool) {
            if (tun.active && Math.abs(worldZ - tun.z) < 13.5) {
              blocked = true;
              break;
            }
          }
        }
        if (!blocked) {
          for (const br of this.bridgePool) {
            if (br.active && Math.abs(worldZ - br.z) < 12.5) {
              blocked = true;
              break;
            }
          }
        }
        wall.visible = !blocked;
      }
    }
  }

  public selectCharacter(id: CharacterId): void {
    this.characterId = id;
    for (const [cid, rig] of this.characterRigs.entries()) {
      rig.root.visible = cid === id;
      if (cid === id) {
        this.activeRig = rig;
      }
    }
    this.syncCharacterTransform();
  }

  public selectRegion(id: RegionId): void {
    if (this.regionId === id) return;
    this.regionId = id;
    this.applyRegionTheme(id);
    if (this.gameState === 'title') {
      this.placeFirstTitleLandmark();
    }
  }

  private applyRegionTheme(id: RegionId): void {
    const region = REGIONS.find((r) => r.id === id) ?? REGIONS[0];
    this.scene.background = new THREE.Color(region.skyHorizonHex);
    this.skyMat.uniforms.topColor.value.setHex(region.skyTopHex);
    this.skyMat.uniforms.horizonColor.value.setHex(region.skyHorizonHex);
    this.scene.fog = new THREE.FogExp2(
      region.fogHex,
      id === 'antakya' ? 0.0085 : 0.0068,
    );
    this.dirLight.color.setHex(region.sunHex);
    this.hemiLight.color.setHex(region.hemiSkyHex);
    this.hemiLight.groundColor.setHex(region.hemiGroundHex);

    const groundMat = this.groundPlane.material as THREE.MeshStandardMaterial;
    groundMat.color.setHex(id === 'antakya' ? 0xc8b292 : 0xbccbd8);
    this.seaPlane.visible = true;
    const seaMat = this.seaPlane.material as THREE.MeshStandardMaterial;
    seaMat.color.setHex(id === 'antakya' ? 0x99d5c9 : 0xffffff);

    const roadTex =
      id === 'antakya'
        ? this.textures.stoneRoadTex
        : this.textures.coastalTileTex;
    const roadBump =
      id === 'antakya'
        ? this.textures.stoneRoadBump
        : this.textures.coastalTileBump;
    this.roadMat.map = roadTex;
    this.roadMat.bumpMap = roadBump;
    this.roadMat.needsUpdate = true;

    for (const chunk of this.chunks) {
      chunk.antakyaDecor.visible = id === 'antakya';
      chunk.iskenderunDecor.visible = id === 'iskenderun';
    }

    for (const obs of this.obstaclePool) {
      if (obs.kind === 'dolmus') {
        const wasVisible = obs.mesh.visible;
        const pos = obs.mesh.position.clone();
        this.scene.remove(obs.mesh);
        obs.mesh = buildObstacleModel('dolmus', this.textures, id);
        obs.mesh.visible = wasVisible;
        obs.mesh.position.copy(pos);
        this.scene.add(obs.mesh);
      }
    }
  }

  public getState(): GameState {
    return this.gameState;
  }

  public setMarketState(next: MarketSaveState): void {
    this.marketState = next;
    for (const rig of this.characterRigs.values()) {
      rig.applyOutfit(next.equippedOutfit);
      rig.applySkateboardSkin(next.equippedSkateboard);
    }
    if (this.gameState === 'playing') {
      this.emitHud();
    }
  }

  public startRun(): void {
    this.sound.unlock();
    this.resetWorldForRun();

    const shieldRes = consumeStarterShieldForRun(this.marketState);
    if (shieldRes.shieldActivated) {
      this.marketState = shieldRes.nextState;
      this.starterShieldActive = true;
      this.callbacks.onMarketStateChange?.(this.marketState);
      this.emitPickupToast('Koruma Kalkanı Aktif!', '#22d3ee');
    } else {
      this.starterShieldActive = false;
    }

    this.gameState = 'playing';
    this.titleSpinAngle = 0;
    this.clock.getDelta();
    this.sound.playPoliceWhistle();
    this.sound.playDogBark();
    this.syncPoliceTransform(0.016);
    this.emitHud();
  }

  public pauseRun(): void {
    if (this.gameState !== 'playing' || this.isDying) return;
    this.gameState = 'paused';
  }

  public resumeRun(): void {
    if (this.gameState !== 'paused') return;
    this.sound.unlock();
    this.clock.getDelta();
    this.gameState = 'playing';
  }

  public returnToTitle(): void {
    this.resetWorldForRun();
    this.gameState = 'title';
    this.titleSpinAngle = 0.35;
    this.policeRig.root.visible = false;
    this.policeDogRig.root.visible = false;
    this.policeShadow.visible = false;
    this.policeDogShadow.visible = false;
    this.emitHud();
  }

  private resetWorldForRun(): void {
    this.targetLane = 1;
    this.playerX = 0;
    this.playerTilt = 0;
    this.camLookX = 0;
    this.playerY = 0;
    this.playerVy = 0;
    this.currentFloorY = 0;
    this.isGrounded = true;
    this.slideTimer = 0;
    this.jumpBufferTimer = 0;
    this.trampolineFlipTimer = 0;
    this.squashX = 1;
    this.squashY = 1;
    this.runPhase = 0;
    this.prevStepSign = 1;

    this.chaseState = createInitialChaseState();
    this.policeX = -0.45;
    this.dogX = 0.68;
    this.stumbleWobbleTimer = 0;
    this.stumbleSlowTimer = 0;
    this.stumbleGraceCooldown = 0;
    this.caughtByPolice = false;
    this.chaseStepTimer = 0;
    this.starterShieldActive = false;
    this.currentSkateDuration = getActiveSpecialModifiers(this.marketState).skateboardDuration;
    this.skateboardState = createInitialSkateboardState();
    this.skateTrailCooldown = 0;

    this.distance = 0;
    this.score = 0;
    this.coins = 0;
    this.multiplier = 1.0;
    this.currentSpeed = BASE_RUN_SPEED;
    this.speedBoostTimer = 0;
    this.nextSpawnZ = -26;
    this.spawnPatternIndex = 0;
    this.nextSetpieceZ = -72;
    this.setpieceCursor = 0;
    this.lastStaticObstacleLanes = [];

    this.powerTimers = { doner: 0, kunefe_magnet: 0, nar_elixir: 0 };
    this.trauma = 0;
    this.hitstopTimer = 0;
    this.dyingTimer = 0;
    this.isDying = false;
    this.activeNearMiss = null;
    this.nearMissTimer = 0;
    this.activePickupToast = null;
    this.pickupToastTimer = 0;
    this.shownMilestones.clear();
    this.activeCulturalCard = null;
    this.culturalCardTimer = 0;
    this.activeMonumentCard = null;
    this.monumentCardTimer = 0;
    this.dirLight.intensity = 2.15;
    this.hemiLight.intensity = 0.88;

    for (let i = 0; i < this.chunks.length; i++) {
      this.chunks[i].z = 12 - i * CHUNK_LENGTH;
      this.chunks[i].group.position.z = this.chunks[i].z;
    }
    for (const mon of this.monumentPool) {
      mon.active = false;
      mon.mesh.visible = false;
      mon.cardShown = false;
    }
    for (const arch of this.archPool) {
      arch.active = false;
      arch.mesh.visible = false;
      arch.cardShown = false;
    }
    for (const ov of this.overpassPool) {
      ov.active = false;
      ov.mesh.visible = false;
    }
    for (const tun of this.underpassPool) {
      tun.active = false;
      tun.mesh.visible = false;
    }
    for (const br of this.bridgePool) {
      br.active = false;
      br.mesh.visible = false;
    }
    this.placeFirstTitleLandmark();

    for (const obs of this.obstaclePool) {
      obs.active = false;
      obs.mesh.visible = false;
      obs.mesh.rotation.set(0, 0, 0);
    }
    for (const coin of this.coinPool) {
      coin.active = false;
      coin.mesh.visible = false;
      coin.magnetized = false;
    }
    for (const p of this.powerUpPool) {
      p.active = false;
      p.mesh.visible = false;
    }
    for (const pad of this.speedPadPool) {
      pad.active = false;
      pad.mesh.visible = false;
      pad.triggered = false;
    }
    for (const tramp of this.trampolinePool) {
      tramp.active = false;
      tramp.rig.group.visible = false;
      tramp.triggered = false;
      tramp.bounceAnim = 0;
      tramp.rig.pad.position.y = 0.36;
      tramp.rig.pad.scale.set(0.96, 0.12, 0.96);
    }
    for (const pt of this.particles) {
      pt.active = false;
    }

    const testSetpiece =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('test_setpiece')
        : null;
    if (testSetpiece === 'trampoline') {
      this.activateTrampoline(1, -9);
      const airX = LANE_X_POSITIONS[1];
      for (let i = 0; i < 5; i++) {
        const t = i / 4;
        const arcY = 3.6 + 4 * t * (1 - t) * 2.75;
        this.spawnSingleCollectibleAt(
          1,
          airX,
          arcY,
          -13 - i * 2.8,
          i === 2 ? 'kunefe_dessert' : 'kebab_meat',
        );
      }
      this.nextSpawnZ = -34;
    } else if (testSetpiece === 'overpass') {
      const ov = this.overpassPool.find((o) => !o.active && o.rampLane === 1) ?? this.overpassPool[0];
      if (ov) {
        const spZ = -21;
        ov.active = true;
        ov.z = spZ;
        ov.mesh.visible = true;
        ov.mesh.position.set(0, 0, spZ);
        const rampX = LANE_X_POSITIONS[ov.rampLane];
        for (let i = 0; i < 4; i++) {
          const t = (i + 0.5) / 4;
          this.spawnSingleCollectibleAt(
            ov.rampLane,
            rampX,
            ov.deckHeight * t + 0.85,
            spZ + 14 - t * 6,
            i % 2 === 0 ? 'kebab_meat' : 'gold_coin',
          );
        }
        const deckLane = ov.deckLanes[1];
        const deckX = LANE_X_POSITIONS[deckLane];
        for (let i = 0; i < 5; i++) {
          this.spawnSingleCollectibleAt(
            deckLane,
            deckX,
            ov.deckHeight + 0.85,
            spZ + 6.5 - i * 3.1,
            i === 2 ? 'kunefe_dessert' : 'kebab_meat',
          );
        }
        this.activateObstacle('wooden_barrier', ov.deckLanes[0], spZ + 1.5, false);
        this.nextSpawnZ = -48;
      }
    } else if (testSetpiece === 'underpass') {
      const tun = this.underpassPool[0];
      if (tun) {
        const spZ = -18;
        tun.active = true;
        tun.z = spZ;
        tun.mesh.visible = true;
        tun.mesh.position.set(0, 0, spZ);
        this.spawnCollectibleLine(1, spZ + 7.5, 5, 3.4, 0.9, 'desserts');
        this.activateObstacle('green_block', 2, spZ - 1.5, false);
        this.syncLeftTreeArchClearance();
        this.nextSpawnZ = -46;
      }
    } else if (testSetpiece === 'bridge') {
      const br = this.bridgePool[0];
      if (br) {
        const spZ = -18;
        br.active = true;
        br.z = spZ;
        br.mesh.visible = true;
        br.mesh.position.set(0, 0, spZ);
        const rx = LANE_X_POSITIONS[br.raisedLane];
        for (let i = 0; i < 5; i++) {
          this.spawnSingleCollectibleAt(
            br.raisedLane,
            rx,
            br.raisedHeight + 0.85,
            spZ + 6.5 - i * 3.2,
            i % 2 === 0 ? 'kebab_meat' : 'kunefe_dessert',
          );
        }
        this.activateObstacle('kunefe_stall', 1, spZ, false, br.deckHeight);
        this.spawnCollectibleLine(2, spZ + 5.5, 4, 3.2, br.deckHeight + 0.85, 'coins');
        this.syncLeftTreeArchClearance();
        this.nextSpawnZ = -46;
      }
    } else if (testSetpiece === 'crash') {
      this.activateObstacle('kunefe_stall', 1, -8, false);
      this.nextSpawnZ = -34;
    } else if (testSetpiece === 'skateboard') {
      this.activateObstacle('kunefe_stall', 1, -8, false);
      this.activateObstacle('wooden_barrier', 1, -24, false);
      this.nextSpawnZ = -42;
    }

    this.camera.fov = BASE_FOV;
    this.camera.updateProjectionMatrix();
    this.syncCharacterTransform();
  }

  public shiftLane(delta: -1 | 1): void {
    if (this.gameState !== 'playing' || this.isDying) return;
    const next = Math.max(0, Math.min(2, this.targetLane + delta));
    if (next !== this.targetLane) {
      this.targetLane = next;
      this.sound.playLaneSwitch();
    }
  }

  public triggerJump(): void {
    if (this.gameState !== 'playing' || this.isDying) return;
    this.jumpBufferTimer = 0.13;
  }

  public triggerSlide(): void {
    if (this.gameState !== 'playing' || this.isDying) return;
    if (!this.isGrounded) {
      this.playerVy = Math.min(this.playerVy, -26);
    }
    if (this.slideTimer <= 0.1) {
      this.sound.playSlide();
    }
    this.slideTimer = 0.85;
    this.squashX = 1.24;
    this.squashY = 0.65;
  }

  public triggerSkateboard(): void {
    if (this.gameState !== 'playing' || this.isDying) return;
    const mods = getActiveSpecialModifiers(this.marketState);
    this.currentSkateDuration = mods.skateboardDuration;
    const { nextState, activated } = activateSkateboard(
      this.skateboardState,
      this.currentSkateDuration,
    );
    if (!activated) return;
    this.skateboardState = nextState;
    this.slideTimer = 0;
    this.squashX = 1.18;
    this.squashY = 0.84;
    this.sound.playSkateboardDeploy();
    const boardCfg = getEquippedSkateboardConfig(this.marketState.equippedSkateboard);
    this.spawnBurst(
      this.playerX,
      this.playerY + 0.18,
      0,
      12,
      boardCfg.sparkPrimaryHex,
      5.2,
    );
    this.spawnBurst(
      this.playerX,
      this.playerY + 0.14,
      0.2,
      8,
      boardCfg.sparkSecondaryHex,
      4.4,
    );
    this.emitPickupToast(
      `${boardCfg.name}! ${this.currentSkateDuration.toFixed(1)}sn`,
      boardCfg.railColor,
    );
    this.emitHud();
  }

  private performJumpNow(): void {
    const char = getCharacterConfig(this.characterId);
    const baseJumpVy = NORMAL_JUMP_VELOCITY * char.jumpForceMultiplier;
    this.playerVy = baseJumpVy;
    this.isGrounded = false;
    this.slideTimer = 0;
    this.jumpBufferTimer = 0;
    this.trampolineFlipTimer = 0;
    this.squashX = 0.82;
    this.squashY = 1.22;
    this.sound.playJump();
    this.spawnBurst(this.playerX, this.currentFloorY + 0.15, 0, 6, 0xe7d3b5, 2.8);
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: number,
    speed = 4.5,
  ): void {
    for (let i = 0; i < count; i++) {
      const slot = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_COUNT;
      slot.active = true;
      slot.x = x + (Math.random() - 0.5) * 0.35;
      slot.y = y + (Math.random() - 0.5) * 0.25;
      slot.z = z + (Math.random() - 0.5) * 0.35;
      const angle = Math.random() * Math.PI * 2;
      const spd = (0.4 + Math.random() * 0.8) * speed;
      slot.vx = Math.cos(angle) * spd;
      slot.vy = 1.5 + Math.random() * speed * 0.9;
      slot.vz = Math.sin(angle) * spd;
      slot.maxLife = 0.35 + Math.random() * 0.3;
      slot.life = slot.maxLife;
      slot.scale = 0.7 + Math.random() * 0.8;
      slot.color.setHex(colorHex);
    }
  }

  private spawnNextMonumentIfNeeded(): void {
    while (this.nextMonumentZ > -145) {
      const kind = MONUMENT_ORDER[this.monumentCursor % MONUMENT_ORDER.length];
      this.monumentCursor++;
      const slot = this.monumentPool.find((m) => !m.active && m.kind === kind);
      if (slot) {
        slot.active = true;
        slot.z = this.nextMonumentZ;
        slot.cardShown = false;
        slot.mesh.visible = true;
        const xOffset = kind === 'ataturk_aniti' ? 12.6 : 13.8;
        slot.mesh.position.set(xOffset, 0, slot.z);
        slot.mesh.rotation.y = 0;
      }
      this.nextMonumentZ -= 68;
    }

    while (this.nextArchZ > -145) {
      const slot = this.archPool.find((a) => !a.active);
      if (slot) {
        slot.active = true;
        slot.z = this.nextArchZ;
        slot.cardShown = false;
        slot.mesh.visible = true;
        slot.mesh.position.set(0, 0, slot.z);
        slot.mesh.rotation.set(0, 0, 0);
      }
      this.nextArchZ -= ARCH_INTERVAL_METERS;
    }
  }

  private isNearActiveArch(z: number, minGap = 5.5): boolean {
    for (const arch of this.archPool) {
      if (arch.active && Math.abs(arch.z - z) < minGap) {
        return true;
      }
    }
    return false;
  }

  private isInsideSetpieceFootprint(z: number, pad = 16): boolean {
    for (const ov of this.overpassPool) {
      if (ov.active && Math.abs(ov.z - z) < pad) return true;
    }
    for (const tun of this.underpassPool) {
      if (tun.active && Math.abs(tun.z - z) < pad) return true;
    }
    for (const br of this.bridgePool) {
      if (br.active && Math.abs(br.z - z) < pad) return true;
    }
    return false;
  }

  private spawnNextSetpieceIfNeeded(): void {
    while (this.nextSetpieceZ > -135) {
      let spZ = this.nextSetpieceZ;
      if (this.isNearActiveArch(spZ, 17)) {
        spZ -= 22;
      }

      const kindIdx = this.setpieceCursor % 3;
      this.setpieceCursor++;

      if (kindIdx === 0) {
        // 1. Overpass + Front Ramp (Üst Geçit)
        const ov = this.overpassPool.find((o) => !o.active);
        if (ov) {
          ov.active = true;
          ov.z = spZ;
          ov.mesh.visible = true;
          ov.mesh.position.set(0, 0, spZ);

          // Collectibles climbing up the front ramp and along the elevated deck
          const rampX = LANE_X_POSITIONS[ov.rampLane];
          for (let i = 0; i < 4; i++) {
            const t = (i + 0.5) / 4;
            const rz = spZ + 14 - t * 6;
            const ry = ov.deckHeight * t + 0.85;
            this.spawnSingleCollectibleAt(
              ov.rampLane,
              rampX,
              ry,
              rz,
              i % 2 === 0 ? 'kebab_meat' : 'gold_coin',
            );
          }
          const deckLane = ov.deckLanes[0] === ov.rampLane ? ov.deckLanes[0] : ov.deckLanes[1];
          const deckX = LANE_X_POSITIONS[deckLane];
          for (let i = 0; i < 5; i++) {
            const dz = spZ + 6.5 - i * 3.1;
            const dy = ov.deckHeight + 0.85;
            this.spawnSingleCollectibleAt(
              deckLane,
              deckX,
              dy,
              dz,
              i === 2 ? 'kunefe_dessert' : 'kebab_meat',
            );
          }

          // Underneath obstacles in ground lane so running on the overpass sails safely over them
          const groundLane = ov.deckLanes[0];
          this.activateObstacle('wooden_barrier', groundLane, spZ + 1.5, false);
          const openGroundLane = ov.deckLanes.includes(0) ? 2 : 0;
          this.spawnCollectibleLine(openGroundLane, spZ + 6, 4, 3.0, 0.85, 'coins');
        }
      } else if (kindIdx === 1) {
        // 2. Underpass Stone Tunnel (Alt Geçit / Tünel)
        const tun = this.underpassPool.find((t) => !t.active);
        if (tun) {
          tun.active = true;
          tun.z = spZ;
          tun.mesh.visible = true;
          tun.mesh.position.set(0, 0, spZ);

          // Bonus collectibles glowing inside the vaulted stone tunnel
          const bonusLane = this.setpieceCursor % 3;
          const obstacleLane = (bonusLane + 1) % 3;
          this.spawnCollectibleLine(bonusLane, spZ + 7.5, 5, 3.4, 0.9, 'desserts');
          this.activateObstacle('green_block', obstacleLane, spZ - 1.5, false);
        }
      } else {
        // 3. Historic Stone River Bridge (Tarihi Taş Köprü)
        const br = this.bridgePool.find((b) => !b.active);
        if (br) {
          br.active = true;
          br.z = spZ;
          br.mesh.visible = true;
          br.mesh.position.set(0, 0, spZ);

          // Raised side promenade collectibles + main bridge lane obstacle
          const rx = LANE_X_POSITIONS[br.raisedLane];
          for (let i = 0; i < 5; i++) {
            const bz = spZ + 6.5 - i * 3.2;
            this.spawnSingleCollectibleAt(
              br.raisedLane,
              rx,
              br.raisedHeight + 0.85,
              bz,
              i % 2 === 0 ? 'kebab_meat' : 'kunefe_dessert',
            );
          }
          const mainObsLane = 1;
          this.activateObstacle('kunefe_stall', mainObsLane, spZ, false, br.deckHeight);
          const altLane = br.raisedLane === 0 ? 2 : 0;
          this.spawnCollectibleLine(altLane, spZ + 5.5, 4, 3.2, br.deckHeight + 0.85, 'coins');
        }
      }

      this.nextSetpieceZ = spZ - SETPIECE_INTERVAL_METERS;
    }
  }

  private spawnSingleCollectibleAt(
    lane: number,
    x: number,
    y: number,
    z: number,
    kind: CollectibleKind,
  ): void {
    const item = this.pickCollectibleSlot(kind);
    if (!item) return;
    item.active = true;
    item.lane = lane;
    item.baseY = y;
    item.x = x;
    item.y = y;
    item.z = z;
    item.magnetized = false;
    item.mesh.visible = true;
    item.mesh.position.set(x, y, z);
  }

  private spawnPattern(): void {
    const cursorZ = this.nextSpawnZ;
    this.spawnPatternIndex++;
    const isIntro = this.spawnPatternIndex <= 1;

    if (isIntro) {
      this.spawnCollectibleLine(1, cursorZ, 5, 2.1, 0.85, 'meat_line');
      this.nextSpawnZ = cursorZ - 14;
      return;
    }

    if (this.isInsideSetpieceFootprint(cursorZ, 17)) {
      this.nextSpawnZ = cursorZ - 16;
      return;
    }

    const plan = planSpawnGroup(
      this.spawnPatternIndex,
      this.lastStaticObstacleLanes,
    );
    const nextStaticLanes: number[] = [];

    for (const obs of plan.obstacles) {
      const oz = cursorZ + obs.zOffset;
      if (this.isInsideSetpieceFootprint(oz, 15)) continue;
      // Never place an overhead hanging sign directly inside a wide Uzun Çarşı stone arch
      const resolvedKind =
        obs.kind === 'hanging_sign' && this.isNearActiveArch(oz)
          ? 'wooden_barrier'
          : obs.kind;
      this.activateObstacle(resolvedKind, obs.lane, oz, obs.moving);
      if (!obs.moving) {
        nextStaticLanes.push(obs.lane);
      }
    }
    this.lastStaticObstacleLanes = nextStaticLanes;

    for (const col of plan.collectibles) {
      const cz = cursorZ + col.zOffset;
      if (this.isInsideSetpieceFootprint(cz, 14)) continue;
      if (col.shape === 'arc') {
        this.spawnCollectibleArc(
          col.lane,
          cz,
          col.count,
          col.peakHeight,
          col.mode === 'meat_arc' ? 'kebab_meat' : 'kunefe_dessert',
          col.mode === 'meat_arc',
        );
      } else if (col.shape === 'slide_line') {
        this.spawnCollectibleLine(
          col.lane,
          cz,
          col.count,
          2.0,
          col.peakHeight,
          col.mode,
        );
      } else {
        this.spawnCollectibleLine(
          col.lane,
          cz,
          col.count,
          2.1,
          col.peakHeight,
          col.mode,
        );
      }
    }

    if (this.spawnPatternIndex % 3 === 2 && !this.isInsideSetpieceFootprint(cursorZ - 6, 15)) {
      // Spawn a colorful Trampoline in the open lane + high-altitude airborne bonus trail!
      this.activateTrampoline(plan.clearLane, cursorZ - 5.5);
      const airX = LANE_X_POSITIONS[plan.clearLane];
      for (let i = 0; i < 5; i++) {
        const t = i / 4;
        const arcY = 3.6 + 4 * t * (1 - t) * 2.75;
        const az = cursorZ - 9.5 - i * 2.8;
        this.spawnSingleCollectibleAt(
          plan.clearLane,
          airX,
          arcY,
          az,
          i === 2 ? 'kunefe_dessert' : 'kebab_meat',
        );
      }
    } else if (this.spawnPatternIndex % 5 === 0) {
      const chosen =
        POWERUP_KINDS[Math.floor(this.spawnPatternIndex / 5) % POWERUP_KINDS.length];
      this.activatePowerUp(chosen, plan.powerUpLane, cursorZ - 7.5);
    } else if (this.spawnPatternIndex % 3 === 0) {
      // Spawn a road Speed Strip in the guaranteed clear lane!
      this.activateSpeedPad(plan.clearLane, cursorZ - 6.0);
    }

    const gap = Math.max(18, 25 - (this.currentSpeed - BASE_RUN_SPEED) * 0.28);
    this.nextSpawnZ = cursorZ - gap;
  }

  private activateTrampoline(lane: number, z: number): void {
    const slot = this.trampolinePool.find((t) => !t.active);
    if (!slot) return;
    slot.active = true;
    slot.lane = lane;
    slot.z = z;
    slot.triggered = false;
    slot.bounceAnim = 0;
    slot.rig.group.visible = true;
    slot.rig.group.position.set(LANE_X_POSITIONS[lane], 0, z);
    slot.rig.pad.position.y = 0.36;
    slot.rig.pad.scale.set(0.96, 0.12, 0.96);
  }

  private activateObstacle(
    kind: ObstacleKind,
    lane: number,
    z: number,
    moving = false,
    baseY = 0,
  ): void {
    const slot = this.obstaclePool.find((o) => !o.active && o.kind === kind);
    if (!slot) return;
    slot.active = true;
    slot.lane = lane;
    slot.baseY = baseY;
    slot.z = z;
    slot.nearMissAwarded = false;
    slot.smashed = false;
    slot.speedOffset = kind === 'dolmus' && moving ? 8.5 : 0;
    slot.mesh.visible = true;
    slot.mesh.position.set(LANE_X_POSITIONS[lane], baseY, z);
    slot.mesh.rotation.set(0, 0, 0);
  }

  private activateSpeedPad(lane: number, z: number): void {
    const slot = this.speedPadPool.find((p) => !p.active);
    if (!slot) return;
    slot.active = true;
    slot.lane = lane;
    slot.z = z;
    slot.triggered = false;
    slot.mesh.visible = true;
    slot.mesh.position.set(LANE_X_POSITIONS[lane], 0, z);
  }

  private pickCollectibleSlot(preferred: CollectibleKind): PooledCollectible | undefined {
    return (
      this.coinPool.find((c) => !c.active && c.kind === preferred) ??
      this.coinPool.find((c) => !c.active)
    );
  }

  private spawnCollectibleLine(
    lane: number,
    startZ: number,
    count: number,
    stepZ: number,
    y: number,
    mode: 'coins' | 'meat_skewers' | 'meat_line' | 'meat_arc' | 'desserts' | 'mixed',
  ): void {
    for (let i = 0; i < count; i++) {
      let desired: CollectibleKind = 'gold_coin';
      if (mode === 'meat_line') {
        desired = i % 3 === 2 ? 'gold_coin' : 'kebab_meat';
      } else if (mode === 'meat_skewers' || mode === 'meat_arc') {
        desired = i % 2 === 0 ? 'kebab_meat' : 'gold_coin';
      } else if (mode === 'desserts') {
        desired = i % 2 === 0 ? 'kunefe_dessert' : 'gold_coin';
      } else if (mode === 'mixed') {
        desired =
          i % 3 === 0
            ? 'kebab_meat'
            : i % 4 === 3
              ? 'kunefe_dessert'
              : 'gold_coin';
      }

      const item = this.pickCollectibleSlot(desired);
      if (!item) return;
      item.active = true;
      item.lane = lane;
      item.baseY = y;
      item.x = LANE_X_POSITIONS[lane];
      item.y = y;
      item.z = startZ - i * stepZ;
      item.magnetized = false;
      item.mesh.visible = true;
      item.mesh.position.set(item.x, item.y, item.z);
    }
  }

  private spawnCollectibleArc(
    lane: number,
    centerZ: number,
    count: number,
    peakHeight: number,
    peakKind: CollectibleKind = 'kebab_meat',
    allMeat = true,
  ): void {
    const span = 5.4;
    const mid = Math.floor(count / 2);
    for (let i = 0; i < count; i++) {
      const desired: CollectibleKind = allMeat
        ? i === mid
          ? peakKind
          : i % 2 === 0
            ? 'kebab_meat'
            : 'gold_coin'
        : i === mid
          ? peakKind
          : 'gold_coin';
      const item = this.pickCollectibleSlot(desired);
      if (!item) return;
      const t = count === 1 ? 0.5 : i / (count - 1);
      const parabola = 4 * t * (1 - t);
      const y = 0.85 + parabola * (peakHeight - 0.55);
      item.active = true;
      item.lane = lane;
      item.baseY = y;
      item.x = LANE_X_POSITIONS[lane];
      item.y = y;
      item.z = centerZ + span * 0.5 - t * span;
      item.magnetized = false;
      item.mesh.visible = true;
      item.mesh.position.set(item.x, item.y, item.z);
    }
  }

  private activatePowerUp(kind: PowerUpKind, lane: number, z: number): void {
    const slot = this.powerUpPool.find((p) => !p.active && p.kind === kind);
    if (!slot) return;
    slot.active = true;
    slot.lane = lane;
    slot.z = z;
    slot.mesh.visible = true;
    slot.mesh.position.set(LANE_X_POSITIONS[lane], 0.2, z);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.isTimerFrame = false;
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    try {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (this.disposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            this.isTimerFrame = true;
            this.frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            this.isTimerFrame = true;
            this.frameId = window.setTimeout(cb, 80);
          }
        };
        this.isTimerFrame = true;
        this.frameId = window.setTimeout(poll, 5);
        return;
      }
    } catch {
      // Fallback below
    }
    this.isTimerFrame = true;
    this.frameId = window.setTimeout(cb, 80);
  }

  private tick(): void {
    if (this.disposed) return;
    const rawDt = this.clock.getDelta();
    const clampedDt = Math.min(Math.max(rawDt, 0.001), 0.05);
    // Smooth dt spikes to completely eliminate frame-pacing jitter
    this.smoothedDt = THREE.MathUtils.lerp(this.smoothedDt, clampedDt, 0.45);
    const dt = this.isSoftwareGl ? clampedDt : this.smoothedDt;

    if (this.gameState === 'title') {
      this.updateTitleShowcase(dt);
      this.updateSnow(dt, 0);
    } else if (this.gameState === 'playing') {
      this.updatePlaying(dt);
      this.updateSnow(dt, this.isDying ? 0 : this.currentSpeed * dt * 0.45);
    }

    // Drift sky clouds gently
    for (let i = 0; i < this.clouds.length; i++) {
      this.clouds[i].position.x += dt * (0.45 + (i % 3) * 0.2);
      if (this.clouds[i].position.x > 70) {
        this.clouds[i].position.x = -70;
      }
    }

    this.updateParticles(dt);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }

  private updateSnow(dt: number, forwardTravel: number): void {
    const t = this.runPhase * 0.5;
    for (let i = 0; i < SNOW_COUNT; i++) {
      const idx = i * 3;
      const phase = this.snowDrifts[i];
      let x =
        this.snowPositions[idx] +
        Math.sin(t + phase) * 1.15 * dt;
      let y = this.snowPositions[idx + 1] - this.snowSpeeds[i] * dt;
      let z = this.snowPositions[idx + 2] + forwardTravel;

      if (y < 0.1) {
        y = 23.5 + (i % 5) * 0.2;
        x = (Math.random() - 0.5) * 72;
      }
      if (z > 14) {
        z -= 104;
      }

      this.snowPositions[idx] = x;
      this.snowPositions[idx + 1] = y;
      this.snowPositions[idx + 2] = z;
    }
    const posAttr = this.snowPoints.geometry.getAttribute(
      'position',
    ) as THREE.BufferAttribute;
    posAttr.needsUpdate = true;
  }

  private updateTitleShowcase(dt: number): void {
    this.titleSpinAngle += dt * 0.72;
    this.runPhase += dt * 2.2;
    const isPortrait = this.camera.aspect < 0.85;
    const heroX = isPortrait ? 0 : 1.25;
    const heroZ = isPortrait ? 1.7 : 1.5;

    this.activeRig.root.position.set(heroX, 0, heroZ);
    this.activeRig.root.rotation.set(0, Math.PI + this.titleSpinAngle, 0);
    this.activeRig.visual.visible = true;
    this.activeRig.visual.scale.set(1, 1, 1);
    this.activeRig.visual.rotation.set(0, 0, 0);
    this.activeRig.torso.rotation.set(0, 0, 0);
    this.activeRig.skateboard.visible = false;
    const isHamdi = this.characterId === 'hamdi';
    this.activeRig.visual.position.y = isHamdi
      ? Math.abs(Math.sin(this.runPhase * 1.15)) * 0.055
      : Math.sin(this.runPhase) * 0.03;
    this.activeRig.head.rotation.y = 0;
    this.activeRig.head.rotation.z = isHamdi
      ? Math.sin(this.runPhase * 1.1) * 0.07
      : 0;
    if (this.activeRig.leftAntenna && this.activeRig.rightAntenna) {
      this.activeRig.leftAntenna.rotation.x =
        0.22 + Math.sin(this.runPhase * 1.8) * 0.18;
      this.activeRig.rightAntenna.rotation.x =
        0.22 + Math.cos(this.runPhase * 1.8) * 0.18;
      this.activeRig.leftAntenna.rotation.z =
        0.28 + Math.cos(this.runPhase * 1.4) * 0.12;
      this.activeRig.rightAntenna.rotation.z =
        -0.28 - Math.sin(this.runPhase * 1.4) * 0.12;
    }
    this.activeRig.leftArm.rotation.set(
      Math.sin(this.runPhase) * (isHamdi ? 0.22 : 0.12),
      0,
      -0.08,
    );
    this.activeRig.rightArm.rotation.set(
      -Math.sin(this.runPhase) * (isHamdi ? 0.22 : 0.12),
      0,
      0.08,
    );
    this.activeRig.leftElbow.rotation.x = -0.32;
    this.activeRig.rightElbow.rotation.x = -0.32;
    this.activeRig.leftLeg.rotation.x = 0;
    this.activeRig.rightLeg.rotation.x = 0;
    this.activeRig.leftKnee.rotation.x = 0.06;
    this.activeRig.rightKnee.rotation.x = 0.06;
    this.activeRig.auraMesh.visible = false;
    this.activeRig.magnetRing.visible = false;

    this.playerShadow.position.set(heroX, 0.02, heroZ);
    this.playerShadow.scale.setScalar(1);

    this.textures.seaWaterTex.offset.y -= dt * 0.08;
    this.textures.seaWaterBump.offset.y -= dt * 0.08;

    if (isPortrait) {
      this.camera.position.set(0, 1.9, 6.8);
      this.camera.lookAt(0, 0.3, 0);
    } else {
      this.camera.position.set(0.35, 2.05, 5.45);
      this.camera.lookAt(0.45, 1.15, 0.5);
    }
  }

  private updatePlaying(dt: number): void {
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateCamera(dt);
      return;
    }

    if (this.isDying) {
      this.dyingTimer -= dt;
      this.trauma = Math.max(0, this.trauma - dt * 1.4);
      this.activeRig.visual.rotation.x = THREE.MathUtils.damp(
        this.activeRig.visual.rotation.x,
        -1.25,
        10,
        dt,
      );
      this.syncPoliceTransform(dt);
      this.updateCamera(dt);
      if (this.dyingTimer <= 0) {
        this.finishGameOver();
      }
      return;
    }

    const char = getCharacterConfig(this.characterId);

    // 1. Speed & Speed Boost Pad & Stumble Recovery & Distance & Score
    if (this.speedBoostTimer > 0) {
      this.speedBoostTimer = Math.max(0, this.speedBoostTimer - dt);
    }
    if (this.stumbleSlowTimer > 0) {
      this.stumbleSlowTimer = Math.max(0, this.stumbleSlowTimer - dt);
    }
    if (this.stumbleWobbleTimer > 0) {
      this.stumbleWobbleTimer = Math.max(0, this.stumbleWobbleTimer - dt);
    }
    if (this.stumbleGraceCooldown > 0) {
      this.stumbleGraceCooldown = Math.max(0, this.stumbleGraceCooldown - dt);
    }

    this.skateboardState = stepSkateboardState(this.skateboardState, dt);
    const isSkateActive = this.skateboardState.activeTimer > 0;
    const boardCfg = getEquippedSkateboardConfig(this.marketState.equippedSkateboard);
    const specialMods = getActiveSpecialModifiers(this.marketState);

    const baseSpeed = computeRunSpeed(this.distance);
    let targetSpeed = baseSpeed;
    if (this.speedBoostTimer > 0) {
      targetSpeed += 10.5;
    } else if (isSkateActive) {
      targetSpeed += 5.5 + boardCfg.speedBonus;
    }
    if (this.stumbleSlowTimer > 0) {
      targetSpeed *= 0.78;
    }
    this.currentSpeed = THREE.MathUtils.damp(
      this.currentSpeed,
      targetSpeed,
      8,
      dt,
    );
    const travel = this.currentSpeed * dt;
    this.distance += travel;

    const isNarActive = this.powerTimers.nar_elixir > 0;
    const effectiveMult = getEffectiveScoreMultiplier(
      this.multiplier,
      isNarActive,
    );
    this.score += travel * 2.5 * effectiveMult;

    // Step Police & Dog Chase state (clean speed gradually opens gap until off-screen)
    this.chaseState = stepChaseState(this.chaseState, dt, {
      speedBoostActive: this.speedBoostTimer > 0,
      donerActive: this.powerTimers.doner > 0,
    });
    if (this.chaseState.gapMeters < 4.5) {
      this.chaseStepTimer -= dt;
      if (this.chaseStepTimer <= 0) {
        this.chaseStepTimer = 0.24;
        this.sound.playChaseStep();
      }
    }

    // 2. Power-Up Countdowns
    for (let i = 0; i < POWERUP_KINDS.length; i++) {
      const k = POWERUP_KINDS[i];
      if (this.powerTimers[k] > 0) {
        this.powerTimers[k] = Math.max(0, this.powerTimers[k] - dt);
      }
    }

    // 3. Transient UI Timers
    if (this.nearMissTimer > 0) {
      this.nearMissTimer -= dt;
      if (this.nearMissTimer <= 0) {
        this.activeNearMiss = null;
      }
    }
    if (this.pickupToastTimer > 0) {
      this.pickupToastTimer -= dt;
      if (this.pickupToastTimer <= 0) {
        this.activePickupToast = null;
      }
    }
    if (this.culturalCardTimer > 0) {
      this.culturalCardTimer -= dt;
      if (this.culturalCardTimer <= 0) {
        this.activeCulturalCard = null;
      }
    }
    if (this.monumentCardTimer > 0) {
      this.monumentCardTimer -= dt;
      if (this.monumentCardTimer <= 0) {
        this.activeMonumentCard = null;
      }
    }
    const nextCard = getNextCulturalMilestone(
      this.distance,
      this.shownMilestones,
    );
    if (nextCard) {
      this.shownMilestones.add(nextCard.id);
      this.activeCulturalCard = nextCard;
      this.culturalCardTimer = 3.2;
    }

    // 4. Scroll Setpieces (Overpass, Underpass Tunnel, Stone River Bridge) first so floor height is current
    this.nextSetpieceZ += travel;
    this.spawnNextSetpieceIfNeeded();

    this.activeOverpassesBuf.length = 0;
    for (const ov of this.overpassPool) {
      if (!ov.active) continue;
      ov.z += travel;
      ov.mesh.position.z = ov.z;
      if (ov.z > 24) {
        ov.active = false;
        ov.mesh.visible = false;
      } else {
        this.activeOverpassesBuf.push(ov);
      }
    }

    let insideTunnel = false;
    for (const tun of this.underpassPool) {
      if (!tun.active) continue;
      tun.z += travel;
      tun.mesh.position.z = tun.z;
      if (Math.abs(tun.z) < 12.2) {
        insideTunnel = true;
      }
      if (tun.z > 26) {
        tun.active = false;
        tun.mesh.visible = false;
      }
    }
    // Smooth warm dimmed tunnel lighting when running inside Alt Geçit / Tünel
    this.dirLight.intensity = THREE.MathUtils.damp(
      this.dirLight.intensity,
      insideTunnel ? 0.72 : 2.15,
      9,
      dt,
    );
    this.hemiLight.intensity = THREE.MathUtils.damp(
      this.hemiLight.intensity,
      insideTunnel ? 0.56 : 0.88,
      9,
      dt,
    );

    this.activeBridgesBuf.length = 0;
    for (const br of this.bridgePool) {
      if (!br.active) continue;
      br.z += travel;
      br.mesh.position.z = br.z;
      if (br.z > 26) {
        br.active = false;
        br.mesh.visible = false;
      } else {
        this.activeBridgesBuf.push(br);
      }
    }

    // 5. Player Lane, Surface Height (Overpasses + Bridges), Jump Gravity & Flip
    const targetX = LANE_X_POSITIONS[this.targetLane];
    const laneLambda =
      14 * char.laneSwitchSpeedMultiplier * (isSkateActive ? 1.25 : 1);
    this.playerX = THREE.MathUtils.damp(this.playerX, targetX, laneLambda, dt);
    const wobbleOffset =
      this.stumbleWobbleTimer > 0
        ? Math.sin(this.stumbleWobbleTimer * 28) * 0.24
        : 0;
    const desiredTilt = THREE.MathUtils.clamp(
      (this.playerX - targetX) * 0.16 + wobbleOffset,
      -0.38,
      0.38,
    );
    this.playerTilt = THREE.MathUtils.damp(
      this.playerTilt,
      desiredTilt,
      14,
      dt,
    );

    const floorY = computeSurfaceHeightAt(
      this.playerX,
      this.playerY,
      this.activeOverpassesBuf,
      this.activeBridgesBuf,
    );
    this.currentFloorY = floorY;

    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer -= dt;
      if (this.isGrounded) {
        this.performJumpNow();
      }
    }

    if (this.isGrounded) {
      if (this.playerY > floorY + 0.14) {
        // Stepped off the end of an overpass deck — glide smoothly down with gravity
        this.isGrounded = false;
        this.playerVy = Math.min(0, this.playerVy);
      } else {
        this.playerY = floorY;
      }
    }

    if (!this.isGrounded) {
      this.playerVy -= GRAVITY_ACCEL * dt;
      this.playerY += this.playerVy * dt;
      if (this.playerY <= floorY && this.playerVy <= 0) {
        this.playerY = floorY;
        this.playerVy = 0;
        this.isGrounded = true;
        this.trampolineFlipTimer = 0;
        this.squashX = 1.24;
        this.squashY = 0.76;
        this.spawnBurst(this.playerX, floorY + 0.1, 0, 5, 0xe7d3b5, 2.4);
      }
    }

    if (this.trampolineFlipTimer > 0) {
      this.trampolineFlipTimer = Math.max(0, this.trampolineFlipTimer - dt);
    }

    if (this.slideTimer > 0) {
      this.slideTimer = Math.max(0, this.slideTimer - dt);
    }

    this.squashX = THREE.MathUtils.damp(this.squashX, 1, 14, dt);
    this.squashY = THREE.MathUtils.damp(this.squashY, 1, 14, dt);

    // 6. Character Running Gait, Police & Dog Chase Transform, Dust & Sparks
    this.runPhase += travel * 0.72;
    const stepSign = Math.sin(this.runPhase) >= 0 ? 1 : -1;
    if (
      this.isGrounded &&
      this.slideTimer <= 0 &&
      !isSkateActive &&
      stepSign !== this.prevStepSign
    ) {
      this.prevStepSign = stepSign;
      this.spawnBurst(
        this.playerX + stepSign * 0.14,
        this.currentFloorY + 0.08,
        0.12,
        2,
        0xd6bfa3,
        1.5,
      );
    }

    if (this.isGrounded && isSkateActive && this.slideTimer <= 0) {
      this.skateTrailCooldown -= dt;
      if (this.skateTrailCooldown <= 0) {
        this.skateTrailCooldown = 0.045;
        this.spawnBurst(
          this.playerX + (Math.random() - 0.5) * 0.16,
          this.currentFloorY + 0.07,
          0.36,
          1,
          Math.random() < 0.5
            ? boardCfg.sparkPrimaryHex
            : boardCfg.sparkSecondaryHex,
          1.7,
        );
      }
    }

    if (this.isGrounded && this.slideTimer > 0) {
      this.slideParticleCooldown -= dt;
      if (this.slideParticleCooldown <= 0) {
        this.slideParticleCooldown = 0.032;
        this.spawnBurst(this.playerX, this.currentFloorY + 0.1, 0.45, 2, 0xe0f2fe, 2.3);
        this.spawnBurst(this.playerX, this.currentFloorY + 0.08, 0.35, 1, 0xffffff, 1.8);
      }
    }

    this.syncCharacterTransform(this.playerTilt);
    this.syncPoliceTransform(dt);

    if (char.hasSpeedTrail || this.speedBoostTimer > 0) {
      this.trailCooldown -= dt;
      if (this.trailCooldown <= 0) {
        this.trailCooldown = 0.04;
        const trailColor =
          this.speedBoostTimer > 0
            ? 0x38bdf8
            : Math.random() < 0.5
              ? 0xe0f2fe
              : 0xfef08a;
        this.spawnBurst(
          this.playerX,
          this.playerY + 0.7,
          0.35,
          1,
          trailColor,
          1.6,
        );
      }
    }

    // 7. Scroll Track Chunks, Sea & Roadside Monuments
    this.textures.seaWaterTex.offset.y -= dt * 0.25;
    this.textures.seaWaterBump.offset.y -= dt * 0.25;
    for (const chunk of this.chunks) {
      chunk.z += travel;
      if (chunk.z > 24) {
        chunk.z -= CHUNK_COUNT * CHUNK_LENGTH;
      }
      chunk.group.position.z = chunk.z;
    }

    this.nextMonumentZ += travel;
    this.nextArchZ += travel;
    this.spawnNextMonumentIfNeeded();

    for (const mon of this.monumentPool) {
      if (!mon.active) continue;
      mon.z += travel;
      mon.mesh.position.z = mon.z;

      if (!mon.cardShown && mon.z >= -16 && mon.z <= 4) {
        mon.cardShown = true;
        this.activeMonumentCard = MONUMENT_META[mon.kind];
        this.monumentCardTimer = 3.0;
      }

      if (mon.z > 26) {
        mon.active = false;
        mon.mesh.visible = false;
      }
    }

    for (const arch of this.archPool) {
      if (!arch.active) continue;
      arch.z += travel;
      arch.mesh.position.z = arch.z;

      if (!arch.cardShown && arch.z >= -14 && arch.z <= 4) {
        arch.cardShown = true;
        this.activeMonumentCard = MONUMENT_META.uzun_carsi;
        this.monumentCardTimer = 2.8;
      }

      if (arch.z > 24) {
        arch.active = false;
        arch.mesh.visible = false;
      }
    }
    this.syncLeftTreeArchClearance();

    // 8. Spawn New Patterns Ahead
    this.nextSpawnZ += travel;
    while (this.nextSpawnZ > -130) {
      this.spawnPattern();
    }

    // 9. Speed Boost Pads & Trampolines
    for (const pad of this.speedPadPool) {
      if (!pad.active) continue;
      pad.z += travel;
      pad.mesh.position.z = pad.z;
      if (pad.z > 12) {
        pad.active = false;
        pad.mesh.visible = false;
        continue;
      }
      if (!pad.triggered && this.playerY < 0.7) {
        const dx = Math.abs(LANE_X_POSITIONS[pad.lane] - this.playerX);
        const dz = Math.abs(pad.z);
        if (dx < 1.0 && dz < 2.2) {
          pad.triggered = true;
          this.speedBoostTimer = 2.4;
          const speedPts = 40 * effectiveMult;
          this.score += speedPts;
          this.sound.playPowerUp();
          this.emitPickupToast(`+Hız Artışı! +${speedPts}`, '#38bdf8');
          this.spawnBurst(this.playerX, 0.3, 0, 10, 0x38bdf8, 5.0);
        }
      }
    }

    for (const tramp of this.trampolinePool) {
      if (!tramp.active) continue;
      tramp.z += travel;
      tramp.rig.group.position.z = tramp.z;

      if (tramp.bounceAnim > 0) {
        tramp.bounceAnim = Math.max(0, tramp.bounceAnim - dt * 4.5);
        const springPhase = Math.sin(tramp.bounceAnim * Math.PI * 3);
        tramp.rig.pad.position.y = 0.36 + springPhase * 0.14 * tramp.bounceAnim;
        tramp.rig.pad.scale.set(
          0.96 + 0.14 * tramp.bounceAnim,
          0.12 - 0.04 * springPhase * tramp.bounceAnim,
          0.96 + 0.14 * tramp.bounceAnim,
        );
      }

      if (tramp.z > 12) {
        tramp.active = false;
        tramp.rig.group.visible = false;
        continue;
      }

      if (!tramp.triggered && this.playerY < 1.4) {
        const dx = Math.abs(LANE_X_POSITIONS[tramp.lane] - this.playerX);
        const dz = Math.abs(tramp.z);
        if (dx < 1.15 && dz < 1.45) {
          tramp.triggered = true;
          tramp.bounceAnim = 1.0;
          this.playerVy = computeTrampolineJumpVelocity(char.jumpForceMultiplier);
          this.isGrounded = false;
          this.slideTimer = 0;
          this.jumpBufferTimer = 0;
          this.trampolineFlipTimer = 1.05;
          this.squashX = 0.78;
          this.squashY = 1.28;
          const trampPts = 60 * effectiveMult;
          this.score += trampPts;
          this.sound.playTrampolineBounce();
          this.emitPickupToast(`Süper Zıplama! +${trampPts}`, '#22d3ee');
          this.spawnBurst(this.playerX, 0.45, 0, 14, 0x22d3ee, 6.2);
        }
      }
    }

    // 10. Update Obstacles + Collision + Stumble / Police Catch + Near-Miss
    const isSliding = this.slideTimer > 0 && this.isGrounded;
    const isDonerActive = this.powerTimers.doner > 0;
    const playerCollider = {
      x: this.playerX,
      y: this.playerY,
      z: 0,
      halfWidth: 0.34,
      height: isSliding ? 0.68 : 1.72,
      halfDepth: 0.34,
    };

    for (const obs of this.obstaclePool) {
      if (!obs.active) continue;

      if (obs.smashed) {
        obs.mesh.position.x += obs.smashVx * dt;
        obs.mesh.position.y += obs.smashVy * dt;
        obs.mesh.position.z += obs.smashVz * dt;
        obs.smashVy -= 28 * dt;
        obs.mesh.rotation.x += obs.smashRot * dt;
        obs.mesh.rotation.z += obs.smashRot * 0.7 * dt;
        if (obs.mesh.position.y < -4 || obs.mesh.position.z > 18) {
          obs.active = false;
          obs.mesh.visible = false;
        }
        continue;
      }

      obs.z += travel + obs.speedOffset * dt;
      obs.mesh.position.z = obs.z;

      if (obs.z > 14) {
        obs.active = false;
        obs.mesh.visible = false;
        continue;
      }

      const rawBox = getObstacleBoundingBox(obs.kind, obs.lane, obs.z);
      const box =
        obs.baseY > 0
          ? {
              ...rawBox,
              minY: rawBox.minY + obs.baseY,
              maxY: rawBox.maxY + obs.baseY,
            }
          : rawBox;
      const outcome = evaluateObstacleInteraction(playerCollider, box);

      if (outcome === 'hit') {
        if (isDonerActive) {
          obs.smashed = true;
          obs.smashVx = (obs.lane - 1) * 7 + (Math.random() - 0.5) * 8;
          obs.smashVy = 14;
          obs.smashVz = -24;
          obs.smashRot = 8;
          this.score += 100 * effectiveMult;
          this.trauma = Math.min(1, this.trauma + 0.35);
          this.hitstopTimer = 0.035;
          this.sound.playSmash();
          this.spawnBurst(box.x, 1.0, obs.z, 16, 0xf97316, 7.5);
        } else if (
          this.skateboardState.graceTimer > 0 ||
          this.stumbleGraceCooldown > 0
        ) {
          continue;
        } else if (this.skateboardState.activeTimer > 0) {
          // Skateboard Shield Sacrifice: breaks skateboard cleanly and protects runner!
          const { nextState: skateNext } = consumeSkateboardOnHit(
            this.skateboardState,
          );
          this.skateboardState = skateNext;
          obs.smashed = true;
          obs.smashVx = (obs.lane - 1) * 6 + (Math.random() - 0.5) * 6;
          obs.smashVy = 11;
          obs.smashVz = -20;
          obs.smashRot = 6.5;
          this.trauma = Math.min(1, this.trauma + 0.62);
          this.hitstopTimer = 0.045;
          this.sound.playSkateboardBreak();
          this.spawnBurst(this.playerX, this.playerY + 0.45, 0, 18, boardCfg.sparkPrimaryHex, 6.8);
          this.spawnBurst(this.playerX, this.playerY + 0.35, 0, 12, boardCfg.sparkSecondaryHex, 5.8);
          this.emitPickupToast('Kaykay Kırıldı! Korundun!', '#c084fc');
        } else if (this.starterShieldActive) {
          this.starterShieldActive = false;
          this.stumbleGraceCooldown = 1.25;
          obs.smashed = true;
          obs.smashVx = (obs.lane - 1) * 6 + (Math.random() - 0.5) * 6;
          obs.smashVy = 11.5;
          obs.smashVz = -20;
          obs.smashRot = 6.5;
          this.trauma = Math.min(1, this.trauma + 0.55);
          this.hitstopTimer = 0.045;
          this.sound.playSkateboardBreak();
          this.spawnBurst(this.playerX, this.playerY + 0.85, 0, 20, 0x22d3ee, 6.8);
          this.emitPickupToast('Koruma Kalkanı Seni Kurtardı!', '#22d3ee');
        } else {
          const severity = classifyHitSeverity(playerCollider, box);
          const { nextState, caught } = resolveChaseOnCollision(
            this.chaseState,
            severity,
          );
          this.chaseState = nextState;

          if (caught) {
            this.caughtByPolice = true;
            this.trauma = 1.0;
            this.hitstopTimer = 0.065;
            this.isDying = true;
            this.dyingTimer = 0.55;
            this.sound.playCrash();
            this.sound.playPoliceWhistle();
            this.sound.playDogBark();
            this.spawnBurst(this.playerX, this.playerY + 1.0, 0, 22, 0xef4444, 8.0);
            break;
          } else {
            obs.nearMissAwarded = true;
            this.stumbleGraceCooldown = 0.55;
            this.stumbleWobbleTimer = 0.55;
            this.stumbleSlowTimer = 1.25;
            this.trauma = Math.min(1, this.trauma + 0.45);
            this.hitstopTimer = 0.035;
            this.sound.playCrash();
            this.sound.playPoliceWhistle();
            this.sound.playDogBark();
            this.emitPickupToast('Tökezledin! Zabıta Dibinde!', '#f87171');
            this.spawnBurst(this.playerX, this.playerY + 0.6, 0, 12, 0xfbbf24, 5.2);
          }
        }
      } else if (outcome === 'near_miss' && !obs.nearMissAwarded) {
        obs.nearMissAwarded = true;
        const pts = computeNearMissPoints(char);
        this.score += pts * effectiveMult;
        this.nearMissSeq++;
        this.activeNearMiss = {
          id: this.nearMissSeq,
          points: pts * effectiveMult,
          label: `Kıl Payı! +${pts * effectiveMult}`,
        };
        this.nearMissTimer = 1.1;
        this.sound.playNearMiss();
      }
    }

    // 10. Update Coins + Magnet Pull
    const magnetActive = this.powerTimers.kunefe_magnet > 0;
    const magnetRange =
      9.5 * char.magnetRadiusMultiplier * specialMods.magnetRangeMultiplier;
    const magnetRangeSq = magnetRange * magnetRange;

    for (const coin of this.coinPool) {
      if (!coin.active) continue;
      coin.z += travel;

      if (magnetActive) {
        const dx = this.playerX - coin.x;
        const dy = this.playerY + 0.9 - coin.y;
        const dz = 0 - coin.z;
        const distSq = dx * dx + dy * dy + dz * dz;
        if (distSq < magnetRangeSq) {
          coin.magnetized = true;
        }
      }

      if (coin.magnetized) {
        coin.x = THREE.MathUtils.damp(coin.x, this.playerX, 16, dt);
        coin.y = THREE.MathUtils.damp(coin.y, this.playerY + 0.9, 16, dt);
        coin.z = THREE.MathUtils.damp(coin.z, 0, 16, dt);
      }

      coin.mesh.position.set(coin.x, coin.y, coin.z);
      coin.mesh.rotation.y += dt * 3.8;

      if (coin.z > 12) {
        coin.active = false;
        coin.mesh.visible = false;
        continue;
      }

      const cdx = Math.abs(coin.x - this.playerX);
      const cdy = Math.abs(coin.y - (this.playerY + (isSliding ? 0.45 : 0.9)));
      const cdz = Math.abs(coin.z);
      if (cdx < 0.95 && cdy < 1.15 && cdz < 0.95) {
        coin.active = false;
        coin.mesh.visible = false;

        const pts = getCollectiblePoints(coin.kind, effectiveMult);
        this.score += pts;
        this.multiplier = advanceMultiplier(this.multiplier, char);

        if (coin.kind === 'gold_coin') {
          const goldGain = 1 + specialMods.extraVaultCoinPerPickup;
          this.coins += goldGain;
          this.marketState = addGoldToVault(this.marketState, goldGain);
          this.callbacks.onMarketStateChange?.(this.marketState);
          this.sound.playCoin();
          this.spawnBurst(coin.x, coin.y, coin.z, 5, 0xfbbf24, 3.2);
          this.emitPickupToast(
            goldGain > 1 ? `+${goldGain} Altın · +${pts}` : `+Altın · +${pts}`,
            '#fcd34d',
          );
        } else if (coin.kind === 'kebab_meat') {
          this.multiplier = advanceMultiplier(this.multiplier, char);
          this.sound.playMeatPickup();
          this.spawnBurst(coin.x, coin.y, coin.z, 8, 0xf97316, 4.2);
          this.emitPickupToast(`+Et Şiş · +${pts}`, '#fb923c');
        } else {
          this.multiplier = advanceMultiplier(this.multiplier, char);
          this.sound.playSweetPickup();
          this.spawnBurst(coin.x, coin.y, coin.z, 8, 0x34d399, 4.2);
          this.emitPickupToast(`+Künefe · +${pts}`, '#6ee7b7');
        }
      }
    }

    // 11. Update Power-Ups
    for (const p of this.powerUpPool) {
      if (!p.active) continue;
      p.z += travel;
      p.mesh.position.z = p.z;
      p.mesh.position.y = 0.28 + Math.sin(this.runPhase * 0.45) * 0.16;
      p.mesh.rotation.y += dt * 2.6;

      if (p.z > 12) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }

      const pdx = Math.abs(LANE_X_POSITIONS[p.lane] - this.playerX);
      const pdz = Math.abs(p.z);
      if (pdx < 1.05 && pdz < 1.1) {
        p.active = false;
        p.mesh.visible = false;
        const dur =
          computePowerUpDuration(p.kind, char) *
          specialMods.powerDurationMultiplier;
        this.powerTimers[p.kind] = dur;
        this.powerTotals[p.kind] = dur;
        this.multiplier = advanceMultiplier(this.multiplier, char);
        this.sound.playPowerUp();
        const burstColor =
          p.kind === 'doner'
            ? 0xf97316
            : p.kind === 'kunefe_magnet'
              ? 0xfacc15
              : 0xf43f5e;
        const toastLabel =
          p.kind === 'doner'
            ? '+Döner · Dokunulmazlık!'
            : p.kind === 'kunefe_magnet'
              ? '+Künefe Mıknatıs!'
              : '+Nar Ekşisi · 2X Skor!';
        const toastColor =
          p.kind === 'doner'
            ? '#fb923c'
            : p.kind === 'kunefe_magnet'
              ? '#facc15'
              : '#fb7185';
        this.emitPickupToast(toastLabel, toastColor);
        this.spawnBurst(this.playerX, this.playerY + 1.0, 0, 14, burstColor, 5.5);
      }
    }

    // 12. Camera & Dynamic FOV
    this.trauma = Math.max(0, this.trauma - dt * 2.2);
    this.updateCamera(dt);

    // 13. Throttled HUD update (~12Hz)
    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.08) {
      this.hudSyncTimer = 0;
      this.emitHud();
    }
  }

  private syncCharacterTransform(lateralTilt = 0): void {
    const rig = this.activeRig;
    rig.root.position.set(this.playerX, this.playerY, 0);
    rig.root.rotation.set(0, 0, lateralTilt);

    const isSliding = this.slideTimer > 0 && this.isGrounded;
    const isSkateActive = this.skateboardState.activeTimer > 0;
    const isHamdi = this.characterId === 'hamdi';

    // Reset transient skateboard / grace visual flags before computing frame pose
    rig.skateboard.visible = false;
    rig.visual.rotation.y = 0;
    rig.visual.rotation.z = 0;
    rig.head.rotation.y = 0;
    rig.visual.visible =
      this.skateboardState.graceTimer > 0
        ? Math.floor(this.skateboardState.graceTimer * 18) % 2 === 0
        : true;

    if (isSliding) {
      // Distinct, ultra-low crouched slide silhouette close to the road
      rig.visual.scale.set(1.1, 0.8, 1.1);
      rig.visual.rotation.x = -1.32;
      rig.visual.position.y = 0.08;
      rig.torso.rotation.set(0.14, 0, 0);
      rig.head.rotation.z = 0;
      if (rig.leftAntenna && rig.rightAntenna) {
        rig.leftAntenna.rotation.set(0.65, 0, 0.55);
        rig.rightAntenna.rotation.set(0.65, 0, -0.55);
      }
      rig.leftArm.rotation.set(0.45, 0, -1.05);
      rig.rightArm.rotation.set(0.45, 0, 1.05);
      rig.leftElbow.rotation.x = -0.35;
      rig.rightElbow.rotation.x = -0.35;
      rig.leftLeg.rotation.x = 0.85;
      rig.leftKnee.rotation.x = 0.25;
      rig.rightLeg.rotation.x = -0.25;
      rig.rightKnee.rotation.x = 1.55;
    } else if (isSkateActive) {
      // Sideways crouched Skateboard carving stance
      rig.skateboard.visible = true;
      rig.skateboard.position.set(0, 0, 0);
      rig.skateboard.rotation.set(0, 0, lateralTilt * 0.45);
      for (const wheel of rig.skateboardWheels) {
        wheel.rotation.x -= this.currentSpeed * 0.045;
      }

      rig.visual.scale.set(this.squashX, this.squashY, this.squashX);
      if (!this.isGrounded && this.trampolineFlipTimer > 0) {
        const flipProgress = 1 - this.trampolineFlipTimer / 1.05;
        rig.visual.rotation.x = -0.08 - flipProgress * Math.PI * 2;
      } else {
        rig.visual.rotation.x = this.isGrounded ? 0.04 : -0.14;
      }
      rig.visual.rotation.y = 0.68;
      rig.visual.rotation.z = lateralTilt * 0.85;
      rig.visual.position.y = 0.14 + Math.sin(this.runPhase * 0.6) * 0.015;

      rig.torso.rotation.set(0.22, -0.18, 0);
      rig.head.rotation.y = -0.52;
      rig.head.rotation.z = isHamdi ? Math.sin(this.runPhase) * 0.04 : 0;

      if (rig.leftAntenna && rig.rightAntenna) {
        rig.leftAntenna.rotation.set(0.32, 0, 0.35);
        rig.rightAntenna.rotation.set(0.32, 0, -0.35);
      }

      // Athletic knee bend & wide stance along board
      rig.leftLeg.rotation.set(-0.22, 0, -0.18);
      rig.rightLeg.rotation.set(0.18, 0, 0.2);
      rig.leftKnee.rotation.x = 0.44;
      rig.rightKnee.rotation.x = 0.48;

      // Balance arms spread subtly for aerodynamic carve
      rig.leftArm.rotation.set(0.16, 0, -0.78);
      rig.rightArm.rotation.set(-0.22, 0, 0.8);
      rig.leftElbow.rotation.x = -0.58;
      rig.rightElbow.rotation.x = -0.58;
    } else {
      rig.visual.scale.set(this.squashX, this.squashY, this.squashX);
      const swing = this.isGrounded ? Math.sin(this.runPhase) : 0.65;

      if (!this.isGrounded && this.trampolineFlipTimer > 0) {
        const flipProgress = 1 - this.trampolineFlipTimer / 1.05;
        rig.visual.rotation.x = -0.14 - flipProgress * Math.PI * 2;
      } else {
        rig.visual.rotation.x = this.isGrounded ? 0.08 : -0.12;
      }
      rig.visual.position.y = this.isGrounded
        ? Math.abs(Math.sin(this.runPhase)) * (isHamdi ? 0.085 : 0.065)
        : 0;

      // Biomechanical torso forward lean + natural Y counter-twist & head gaze stabilization
      rig.torso.rotation.set(
        this.isGrounded ? 0.14 : -0.05,
        this.isGrounded ? swing * 0.16 : 0,
        this.isGrounded ? -swing * 0.035 : 0,
      );
      rig.head.rotation.y = this.isGrounded ? -swing * 0.1 : 0;
      rig.head.rotation.z =
        isHamdi && this.isGrounded ? Math.sin(this.runPhase) * 0.06 : 0;

      if (rig.leftAntenna && rig.rightAntenna) {
        if (!this.isGrounded) {
          rig.leftAntenna.rotation.set(
            -0.18 + Math.sin(this.runPhase) * 0.1,
            0,
            0.42,
          );
          rig.rightAntenna.rotation.set(
            -0.18 + Math.cos(this.runPhase) * 0.1,
            0,
            -0.42,
          );
        } else {
          rig.leftAntenna.rotation.set(
            0.25 + Math.sin(this.runPhase * 1.6) * 0.24,
            0,
            0.28 + Math.cos(this.runPhase * 1.2) * 0.14,
          );
          rig.rightAntenna.rotation.set(
            0.25 - Math.sin(this.runPhase * 1.6) * 0.24,
            0,
            -0.28 - Math.cos(this.runPhase * 1.2) * 0.14,
          );
        }
      }

      // Natural stride hip extension + phase-offset knee recovery flexion
      rig.leftLeg.rotation.set(swing * 0.88 + 0.06, 0, 0);
      rig.rightLeg.rotation.set(-swing * 0.88 + 0.06, 0, 0);
      rig.leftKnee.rotation.x = this.isGrounded
        ? Math.max(0.08, (1 - Math.cos(this.runPhase - 0.55)) * 0.64)
        : 1.15;
      rig.rightKnee.rotation.x = this.isGrounded
        ? Math.max(0.08, (1 + Math.cos(this.runPhase - 0.55)) * 0.64)
        : 0.75;

      const armAmp = isHamdi ? 0.96 : 0.86;
      rig.leftArm.rotation.set(
        this.isGrounded ? -swing * armAmp : -2.05,
        this.isGrounded ? -swing * 0.14 : 0,
        this.isGrounded ? -0.1 : -0.22,
      );
      rig.rightArm.rotation.set(
        this.isGrounded ? swing * armAmp : -2.05,
        this.isGrounded ? -swing * 0.14 : 0,
        this.isGrounded ? 0.1 : 0.22,
      );
      // Natural athletic elbow bend forward (-X bends forearm forward)
      rig.leftElbow.rotation.x = this.isGrounded
        ? -0.95 - Math.max(0, -swing) * 0.4
        : -0.65;
      rig.rightElbow.rotation.x = this.isGrounded
        ? -0.95 - Math.max(0, swing) * 0.4
        : -0.65;
    }

    rig.auraMesh.visible = this.powerTimers.doner > 0;
    if (rig.auraMesh.visible) {
      rig.auraMesh.rotation.y += 0.08;
    }
    rig.shieldMesh.visible =
      this.starterShieldActive && this.gameState === 'playing';
    if (rig.shieldMesh.visible) {
      rig.shieldMesh.rotation.y -= 0.06;
    }
    rig.magnetRing.visible = this.powerTimers.kunefe_magnet > 0;
    if (rig.magnetRing.visible) {
      rig.magnetRing.rotation.z += 0.1;
    }

    const heightAboveFloor = Math.max(0, this.playerY - this.currentFloorY);
    const shadowScale = Math.max(0.45, 1 - heightAboveFloor * 0.14);
    this.playerShadow.position.set(this.playerX, this.currentFloorY + 0.025, 0);
    this.playerShadow.scale.setScalar(shadowScale);
    (this.playerShadow.material as THREE.MeshBasicMaterial).opacity =
      0.54 * shadowScale;
  }

  private syncPoliceTransform(dt: number): void {
    const gap = this.chaseState.gapMeters;
    const isChasingVisible =
      this.gameState === 'playing' &&
      (gap < MAX_CHASE_GAP - 0.25 || this.caughtByPolice);

    this.policeRig.root.visible = isChasingVisible;
    this.policeDogRig.root.visible = isChasingVisible;
    this.policeShadow.visible = isChasingVisible;
    this.policeDogShadow.visible = isChasingVisible;

    if (!isChasingVisible) return;

    const targetPoliceX = THREE.MathUtils.clamp(this.playerX - 0.52, -3.1, 2.2);
    const targetDogX = THREE.MathUtils.clamp(this.playerX + 0.62, -2.2, 3.1);
    this.policeX = THREE.MathUtils.damp(this.policeX, targetPoliceX, 11, dt);
    this.dogX = THREE.MathUtils.damp(this.dogX, targetDogX, 13, dt);

    const visualZ =
      gap <= 2.6 ? 0.42 + gap * 0.62 : 2.03 + (gap - 2.6) * 0.9;
    const dogVisualZ = Math.max(0.55, visualZ - 0.34);

    const chaserFloorY = computeSurfaceHeightAt(
      this.policeX,
      this.currentFloorY,
      this.activeOverpassesBuf,
      this.activeBridgesBuf,
    );
    const dogFloorY = computeSurfaceHeightAt(
      this.dogX,
      this.currentFloorY,
      this.activeOverpassesBuf,
      this.activeBridgesBuf,
    );

    const phase = this.runPhase * 1.12;
    const swing = Math.sin(phase);
    const pr = this.policeRig;
    pr.root.position.set(this.policeX, chaserFloorY, visualZ);
    pr.visual.position.y = Math.abs(swing) * 0.075;
    pr.visual.rotation.x = this.caughtByPolice ? 0.22 : 0.14;
    pr.leftLeg.rotation.x = swing * 0.9;
    pr.rightLeg.rotation.x = -swing * 0.9;
    pr.leftKnee.rotation.x = Math.max(0.08, -swing * 0.85 + 0.35);
    pr.rightKnee.rotation.x = Math.max(0.08, swing * 0.85 + 0.35);
    pr.leftArm.rotation.x = this.caughtByPolice ? -1.45 : -swing * 0.95;
    pr.rightArm.rotation.x = this.caughtByPolice ? -1.45 : swing * 0.95;
    pr.leftElbow.rotation.x = -0.85;
    pr.rightElbow.rotation.x = -0.85;

    this.policeShadow.position.set(this.policeX, chaserFloorY + 0.025, visualZ);
    this.policeShadow.scale.setScalar(0.95);

    const dr = this.policeDogRig;
    const gallop = Math.sin(phase * 1.25);
    dr.root.position.set(this.dogX, dogFloorY, dogVisualZ);
    dr.body.position.y = 0.48 + Math.abs(gallop) * 0.09;
    dr.body.rotation.x = gallop * 0.12;
    dr.head.rotation.x = -gallop * 0.1;
    dr.tail.rotation.y = Math.sin(phase * 2.4) * 0.45;
    dr.frontLeftLeg.rotation.x = gallop * 0.88;
    dr.frontRightLeg.rotation.x = gallop * 0.72;
    dr.backLeftLeg.rotation.x = -gallop * 0.88;
    dr.backRightLeg.rotation.x = -gallop * 0.72;

    this.policeDogShadow.position.set(this.dogX, dogFloorY + 0.025, dogVisualZ);
    this.policeDogShadow.scale.setScalar(0.68);
  }

  private updateCamera(dt: number): void {
    const targetFov =
      computeDynamicFov(this.currentSpeed) +
      (this.speedBoostTimer > 0 ? 4.5 : 0) +
      (this.skateboardState.activeTimer > 0 ? 2.5 : 0);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
    this.camera.updateProjectionMatrix();

    const shakeAmt = this.trauma * this.trauma;
    const shakeX = (Math.random() - 0.5) * 0.75 * shakeAmt;
    const shakeY = (Math.random() - 0.5) * 0.55 * shakeAmt;

    // Pull camera gently back when police & dog are right on our heels so both remain in frame
    const chaseCamBack = Math.max(
      0,
      Math.min(1.45, (4.0 - this.chaseState.gapMeters) * 0.52),
    );
    const desiredX = this.playerX * 0.45;
    const desiredY = 4.15 + this.playerY * 0.52;
    const desiredZ = 7.5 + chaseCamBack;

    this.camera.position.x =
      THREE.MathUtils.damp(this.camera.position.x, desiredX, 7, dt) + shakeX;
    this.camera.position.y =
      THREE.MathUtils.damp(this.camera.position.y, desiredY, 7, dt) + shakeY;
    this.camera.position.z = THREE.MathUtils.damp(
      this.camera.position.z,
      desiredZ,
      6,
      dt,
    );

    this.camLookX = THREE.MathUtils.damp(
      this.camLookX,
      this.playerX * 0.28,
      7,
      dt,
    );
    this.camera.lookAt(this.camLookX, 1.4 + this.playerY * 0.42, -14);
  }

  private updateParticles(dt: number): void {
    let anyUpdated = false;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyUpdated = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const ratio = p.life / p.maxLife;
      const s = p.scale * ratio;
      _vec3.set(p.x, p.y, p.z);
      _quat.identity();
      _scaleVec.set(s, s, s);
      _mat4.compose(_vec3, _quat, _scaleVec);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, p.color);
    }
    if (anyUpdated) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) {
        this.particleMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  private finishGameOver(): void {
    this.gameState = 'gameover';
    const finalScore = Math.round(this.score);
    const { bestScore, isNewBest } = saveBestScore(finalScore);
    this.emitHud();
    this.callbacks.onGameOver({
      score: finalScore,
      bestScore,
      isNewBest,
      coins: this.coins,
      vaultGold: this.marketState.vaultGold,
      distance: Math.round(this.distance),
      characterId: this.characterId,
      regionId: this.regionId,
      caughtByPolice: this.caughtByPolice,
    });
  }

  private emitPickupToast(label: string, color: string): void {
    this.pickupToastSeq++;
    this.activePickupToast = {
      id: this.pickupToastSeq,
      label,
      color,
    };
    this.pickupToastTimer = 1.4;
    this.hudSyncTimer = 0;
    this.emitHud();
  }

  private emitHud(): void {
    const activePowerUps: ActivePowerUpStatus[] = [];
    for (let i = 0; i < POWERUP_KINDS.length; i++) {
      const kind = POWERUP_KINDS[i];
      const rem = this.powerTimers[kind];
      if (rem > 0) {
        activePowerUps.push({
          kind,
          label: POWERUP_META[kind].label,
          remainingSeconds: Number(rem.toFixed(1)),
          totalSeconds: this.powerTotals[kind],
          color: POWERUP_META[kind].color,
        });
      }
    }

    const effectiveMult = getEffectiveScoreMultiplier(
      this.multiplier,
      this.powerTimers.nar_elixir > 0,
    );

    const chaseAlert =
      this.chaseState.gapMeters <= 4.8 || this.chaseState.alertTimer > 0;
    const chaseDangerRatio = Math.max(
      0,
      Math.min(
        1,
        1 - (this.chaseState.gapMeters - 0.8) / (CHASE_DANGER_GAP * 2.2),
      ),
    );

    this.callbacks.onHudUpdate({
      score: Math.round(this.score),
      distance: Math.round(this.distance),
      coins: this.coins,
      vaultGold: this.marketState.vaultGold,
      multiplier: effectiveMult,
      speedKmh: Math.round(this.currentSpeed * 3.2),
      speedBoostActive: this.speedBoostTimer > 0,
      chaseAlert,
      chaseDangerRatio,
      skateboardActive: this.skateboardState.activeTimer > 0,
      skateboardRemaining: Number(this.skateboardState.activeTimer.toFixed(1)),
      skateboardDuration: this.currentSkateDuration,
      skateboardCooldown: Number(this.skateboardState.cooldownTimer.toFixed(1)),
      skateboardCooldownTotal: SKATEBOARD_COOLDOWN,
      starterShieldActive: this.starterShieldActive,
      activePowerUps,
      nearMiss: this.activeNearMiss,
      pickupToast: this.activePickupToast,
      culturalCard: this.activeCulturalCard,
      monumentCard: this.activeMonumentCard,
    });
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (code === 'KeyM') {
      this.callbacks.onMuteToggleRequest();
      return;
    }

    if (this.gameState === 'title') {
      if (code === 'Enter' || code === 'Space') {
        e.preventDefault();
        this.callbacks.onStartFromTitleRequest();
      }
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      e.preventDefault();
      this.callbacks.onPauseRequest();
      return;
    }

    if (this.gameState !== 'playing') return;

    if (code === 'ArrowLeft' || code === 'KeyA') {
      e.preventDefault();
      this.shiftLane(-1);
    } else if (code === 'ArrowRight' || code === 'KeyD') {
      e.preventDefault();
      this.shiftLane(1);
    } else if (code === 'ArrowUp' || code === 'KeyW') {
      e.preventDefault();
      this.triggerJump();
    } else if (code === 'ArrowDown' || code === 'KeyS') {
      e.preventDefault();
      this.triggerSlide();
    } else if (
      code === 'Space' ||
      code === 'ShiftLeft' ||
      code === 'ShiftRight'
    ) {
      e.preventDefault();
      this.triggerSkateboard();
    }
  };

  private handleTouchStart = (e: TouchEvent): void => {
    if (e.touches.length === 0) return;
    this.touchStartX = e.touches[0].clientX;
    this.touchStartY = e.touches[0].clientY;
    this.touchHandled = false;
  };

  private handleTouchMove = (e: TouchEvent): void => {
    if (
      this.gameState !== 'playing' ||
      this.touchHandled ||
      e.touches.length === 0
    ) {
      return;
    }
    const dx = e.touches[0].clientX - this.touchStartX;
    const dy = e.touches[0].clientY - this.touchStartY;
    const threshold = 26;
    if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) return;

    this.touchHandled = true;
    if (Math.abs(dx) > Math.abs(dy)) {
      this.shiftLane(dx < 0 ? -1 : 1);
    } else {
      if (dy < 0) this.triggerJump();
      else this.triggerSlide();
    }
  };

  private handleTouchEnd = (e: TouchEvent): void => {
    if (
      this.gameState !== 'playing' ||
      this.touchHandled ||
      e.changedTouches.length === 0
    ) {
      return;
    }
    const now = performance.now();
    const x = e.changedTouches[0].clientX;
    const y = e.changedTouches[0].clientY;
    const dist = Math.hypot(x - this.lastTapX, y - this.lastTapY);
    if (now - this.lastTapTime < 340 && dist < 38) {
      this.lastTapTime = 0;
      this.triggerSkateboard();
    } else {
      this.lastTapTime = now;
      this.lastTapX = x;
      this.lastTapY = y;
    }
  };

  private handleDblClick = (): void => {
    if (this.gameState !== 'playing') return;
    this.triggerSkateboard();
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    if (width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('resize', this.handleResize);
    const canvas = this.renderer.domElement;
    canvas.addEventListener('touchstart', this.handleTouchStart, { passive: true });
    canvas.addEventListener('touchmove', this.handleTouchMove, { passive: true });
    canvas.addEventListener('touchend', this.handleTouchEnd, { passive: true });
    canvas.addEventListener('dblclick', this.handleDblClick);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.container);
    }
  }

  public dispose(): void {
    this.disposed = true;
    if (this.isTimerFrame) {
      clearTimeout(this.frameId);
    } else {
      cancelAnimationFrame(this.frameId);
    }
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('resize', this.handleResize);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('touchstart', this.handleTouchStart);
    canvas.removeEventListener('touchmove', this.handleTouchMove);
    canvas.removeEventListener('touchend', this.handleTouchEnd);
    canvas.removeEventListener('dblclick', this.handleDblClick);
    this.resizeObserver?.disconnect();

    this.textures.dispose();
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints) {
        const renderable = obj as THREE.Mesh | THREE.Points;
        renderable.geometry?.dispose();
        if (Array.isArray(renderable.material)) {
          renderable.material.forEach((m) => m.dispose());
        } else {
          renderable.material?.dispose();
        }
      }
    });
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
