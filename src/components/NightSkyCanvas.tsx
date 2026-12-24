import { useEffect, useRef } from 'react';
import {
  CONSTELLATIONS,
  CONSTELLATION_BY_ID,
  STARS,
  STAR_BY_ID,
  type ConstellationId,
  type StarItem,
} from '../data/stars';
import { chimes } from '../utils/chimes';
import { SnowWorld } from '../utils/snowPhysics';

export interface CameraTarget {
  x: number; // normalized world coord 0..1
  y: number;
  zoom: number;
  seq: number;
}

export interface TravelEvent {
  fromId: string;
  toId: string;
  color: string;
  seq: number;
}

export interface BurstEvent {
  starId: string;
  color: string;
  big?: boolean;
  seq: number;
}

interface NightSkyCanvasProps {
  selectedStarId: string | null;
  activeFilter: ConstellationId | 'all';
  completedIds: Set<string>;
  visitedIds: Set<string>;
  cameraTarget: CameraTarget;
  travelEvent: TravelEvent | null;
  burstEvent: BurstEvent | null;
  showAllLabels: boolean;
  onSelectStar: (star: StarItem) => void;
  onSelectConstellation: (id: ConstellationId) => void;
}

interface BgStar {
  x: number;
  y: number;
  r: number;
  alpha: number;
  phase: number;
  speed: number;
  hue: 'white' | 'gold' | 'blue' | 'rose';
  depth: number;
  sparkle: boolean;
}

interface Snowflake {
  x: number;
  y: number;
  r: number;
  speedY: number;
  driftX: number;
  phase: number;
  alpha: number;
  layer: number; // 0 far, 1 mid crystalline, 2 near bokeh
  rot: number;
  rotSpeed: number;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  length: number;
  gold?: boolean;
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  r: number;
  color: string;
  worldSpace: boolean;
}

interface TravelArc {
  fromX: number;
  fromY: number;
  ctrlX: number;
  ctrlY: number;
  toX: number;
  toY: number;
  color: string;
  t: number; // 0..1 progress
  fade: number;
}

interface PineTree {
  x: number;
  h: number;
  w: number;
  layers: number;
  depth: number;
  frosted: boolean;
}

interface SleighRun {
  active: boolean;
  progress: number; // 0..1
  startY: number;
  direction: 1 | -1;
}

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function quadBezier(p0: number, p1: number, p2: number, t: number): number {
  const mt = 1 - t;
  return mt * mt * p0 + 2 * mt * t * p1 + t * t * p2;
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  rotation: number
) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const angle = rotation + (i * Math.PI) / 4;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/** Graceful miniature silhouette of Santa's sleigh + 2 reindeer gliding across the sky */
function drawTinySleigh(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  dir: 1 | -1,
  time: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir * scale, scale);
  ctx.fillStyle = 'rgba(255, 240, 200, 0.28)';
  ctx.strokeStyle = 'rgba(255, 232, 175, 0.34)';
  ctx.lineWidth = 1.2;

  // Delicate sparkle dust trail behind runners
  const trailGrad = ctx.createLinearGradient(-16, 2, -96, 8);
  trailGrad.addColorStop(0, 'rgba(255, 230, 155, 0.42)');
  trailGrad.addColorStop(1, 'rgba(255, 230, 155, 0)');
  ctx.strokeStyle = trailGrad;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-16, 3);
  ctx.quadraticCurveTo(-50, 1 + Math.sin(time * 5) * 3, -96, 8);
  ctx.stroke();

  // Sleigh silhouette
  ctx.fillStyle = 'rgba(18, 28, 56, 0.82)';
  ctx.strokeStyle = 'rgba(255, 238, 192, 0.52)';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(-16, 4);
  ctx.lineTo(6, 4);
  ctx.quadraticCurveTo(10, 4, 12, -1);
  ctx.lineTo(8, -2);
  ctx.quadraticCurveTo(5, 1, -2, 0);
  ctx.lineTo(-10, -4);
  ctx.lineTo(-15, -3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sleigh runner
  ctx.beginPath();
  ctx.moveTo(-18, 6);
  ctx.lineTo(8, 6);
  ctx.quadraticCurveTo(14, 6, 15, 2);
  ctx.stroke();

  // Tiny driver silhouette
  ctx.beginPath();
  ctx.arc(-4, -5.5, 2.3, 0, Math.PI * 2);
  ctx.fill();

  // Reins
  ctx.strokeStyle = 'rgba(255, 238, 192, 0.36)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(4, -2);
  ctx.quadraticCurveTo(16, 0, 26, -2);
  ctx.quadraticCurveTo(34, -3, 42, -3);
  ctx.stroke();

  // Two reindeer with bobbing motion
  const deerOffsets = [
    { dx: 24, bob: Math.sin(time * 6.5) * 1.4 },
    { dx: 40, bob: Math.sin(time * 6.5 + 1.4) * 1.4 },
  ];
  ctx.fillStyle = 'rgba(20, 30, 58, 0.85)';
  for (const d of deerOffsets) {
    ctx.save();
    ctx.translate(d.dx, d.bob);
    // Body
    ctx.beginPath();
    ctx.ellipse(0, -1, 4.5, 2.1, -0.08, 0, Math.PI * 2);
    ctx.fill();
    // Neck & head
    ctx.beginPath();
    ctx.moveTo(2.8, -2);
    ctx.lineTo(5.6, -5.8);
    ctx.lineTo(8.2, -5.2);
    ctx.lineTo(4.2, -0.8);
    ctx.closePath();
    ctx.fill();
    // Legs
    ctx.strokeStyle = 'rgba(255, 238, 192, 0.42)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-2.5, 0.8);
    ctx.lineTo(-4.8, 4.2);
    ctx.moveTo(2.2, 0.8);
    ctx.lineTo(4.6, 3.6);
    ctx.stroke();
    ctx.restore();
  }

  // Tiny warm Rudolph glow on lead reindeer
  const rGlow = ctx.createRadialGradient(48.5, -5 + deerOffsets[1].bob, 0, 48.5, -5 + deerOffsets[1].bob, 6);
  rGlow.addColorStop(0, 'rgba(255, 118, 128, 0.95)');
  rGlow.addColorStop(1, 'rgba(255, 118, 128, 0)');
  ctx.fillStyle = rGlow;
  ctx.beginPath();
  ctx.arc(48.5, -5 + deerOffsets[1].bob, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function NightSkyCanvas({
  selectedStarId,
  activeFilter,
  completedIds,
  visitedIds,
  cameraTarget,
  travelEvent,
  burstEvent,
  showAllLabels,
  onSelectStar,
  onSelectConstellation,
}: NightSkyCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const propsRef = useRef({
    selectedStarId,
    activeFilter,
    completedIds,
    visitedIds,
    showAllLabels,
    onSelectStar,
    onSelectConstellation,
  });
  propsRef.current = {
    selectedStarId,
    activeFilter,
    completedIds,
    visitedIds,
    showAllLabels,
    onSelectStar,
    onSelectConstellation,
  };

  const camRef = useRef({
    x: 0.5,
    y: 0.45,
    zoom: 1,
    tx: 0.5,
    ty: 0.45,
    tz: 1,
  });

  const travelArcsRef = useRef<TravelArc[]>([]);
  const sparksRef = useRef<SparkParticle[]>([]);
  const hoverStarIdRef = useRef<string | null>(null);
  const pointerRef = useRef({ x: 0, y: 0, normX: 0.5, normY: 0.5 });

  useEffect(() => {
    camRef.current.tx = cameraTarget.x;
    camRef.current.ty = cameraTarget.y;
    camRef.current.tz = cameraTarget.zoom;
  }, [cameraTarget]);

  useEffect(() => {
    if (!travelEvent) return;
    const from = STAR_BY_ID[travelEvent.fromId];
    const to = STAR_BY_ID[travelEvent.toId];
    if (!from || !to) return;

    const midX = (from.x + to.x) / 2;
    const midY = (from.y + to.y) / 2;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dist = Math.hypot(dx, dy);
    const lift = Math.min(0.12, Math.max(0.04, dist * 0.3));
    travelArcsRef.current.push({
      fromX: from.x,
      fromY: from.y,
      ctrlX: midX - dy * 0.14,
      ctrlY: midY - lift,
      toX: to.x,
      toY: to.y,
      color: travelEvent.color,
      t: 0,
      fade: 1.15,
    });
  }, [travelEvent]);

  useEffect(() => {
    if (!burstEvent) return;
    const star = STAR_BY_ID[burstEvent.starId];
    if (!star) return;
    const count = burstEvent.big ? 44 : 20;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.38;
      const speed = (burstEvent.big ? 0.05 : 0.024) + Math.random() * 0.036;
      sparksRef.current.push({
        x: star.x,
        y: star.y,
        vx: Math.cos(angle) * speed * 0.65,
        vy: Math.sin(angle) * speed * 0.85,
        life: 0,
        maxLife: 0.75 + Math.random() * 0.7,
        r: burstEvent.big ? 1.8 + Math.random() * 2.5 : 1.2 + Math.random() * 1.9,
        color:
          i % 3 === 0 ? '#fff9e6' : burstEvent.big && i % 2 === 0 ? '#ffd87a' : burstEvent.color,
        worldSpace: true,
      });
    }
  }, [burstEvent]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let snowWorld: SnowWorld | null = null;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      snowWorld?.resize(width, height);
    };
    resize();

    const rand = mulberry32(20261225);

    const bgStars: BgStar[] = Array.from({ length: 420 }, (_, i) => {
      const pick = rand();
      const hue: BgStar['hue'] =
        pick > 0.78 ? 'gold' : pick > 0.6 ? 'blue' : pick > 0.52 ? 'rose' : 'white';
      return {
        x: rand(),
        y: rand() * 0.84,
        r: 0.5 + Math.pow(rand(), 2.2) * 2.35,
        alpha: 0.24 + rand() * 0.74,
        phase: rand() * Math.PI * 2,
        speed: 0.5 + rand() * 2.3,
        hue,
        depth: 0.14 + rand() * 0.46,
        sparkle: i % 19 === 0,
      };
    });

    const snowflakes: Snowflake[] = Array.from({ length: 165 }, () => {
      const layer = rand() < 0.52 ? 0 : rand() < 0.84 ? 1 : 2;
      return {
        x: rand(),
        y: rand(),
        r: layer === 0 ? 0.9 + rand() * 1.1 : layer === 1 ? 1.8 + rand() * 1.8 : 3.4 + rand() * 2.6,
        speedY: layer === 0 ? 0.015 + rand() * 0.015 : layer === 1 ? 0.025 + rand() * 0.022 : 0.04 + rand() * 0.028,
        driftX: (rand() - 0.5) * (layer === 0 ? 0.008 : 0.018),
        phase: rand() * Math.PI * 2,
        alpha: layer === 0 ? 0.26 + rand() * 0.3 : layer === 1 ? 0.45 + rand() * 0.35 : 0.18 + rand() * 0.2,
        layer,
        rot: rand() * Math.PI * 2,
        rotSpeed: (rand() - 0.5) * 1.4,
      };
    });

    snowWorld = new SnowWorld(width, height);

    const pineTrees: PineTree[] = [];
    for (let i = 0; i < 74; i++) {
      const depth = i % 2 === 0 ? 0 : 1;
      pineTrees.push({
        x: i / 74 + (rand() - 0.5) * 0.013,
        h: depth === 0 ? 38 + rand() * 44 : 48 + rand() * 72,
        w: depth === 0 ? 15 + rand() * 12 : 19 + rand() * 18,
        layers: 3 + Math.floor(rand() * 2),
        depth,
        frosted: rand() > 0.38,
      });
    }

    const treeLights = Array.from({ length: 28 }, (_, i) => ({
      x: 0.03 + (i / 28) * 0.94 + (rand() - 0.5) * 0.022,
      yOffset: 10 + rand() * 32,
      color: i % 4 === 0 ? '#ffd880' : i % 4 === 1 ? '#ff9ebb' : i % 4 === 2 ? '#98e2ff' : '#fff4d4',
      phase: rand() * Math.PI * 2,
    }));

    // Offscreen true-transparent crescent moon
    const moonCanvas = document.createElement('canvas');
    const moonSize = 96;
    moonCanvas.width = moonSize;
    moonCanvas.height = moonSize;
    const mctx = moonCanvas.getContext('2d');
    if (mctx) {
      const mcx = moonSize / 2;
      const mcy = moonSize / 2;
      const mr = 28;
      const mg = mctx.createRadialGradient(mcx - 8, mcy - 6, 2, mcx, mcy, mr);
      mg.addColorStop(0, '#fffef6');
      mg.addColorStop(0.7, '#f8ebc9');
      mg.addColorStop(1, '#e1c794');
      mctx.fillStyle = mg;
      mctx.beginPath();
      mctx.arc(mcx, mcy, mr, 0, Math.PI * 2);
      mctx.fill();

      mctx.globalCompositeOperation = 'destination-out';
      mctx.beginPath();
      mctx.arc(mcx + mr * 0.46, mcy - mr * 0.24, mr * 0.86, 0, Math.PI * 2);
      mctx.fill();
      mctx.globalCompositeOperation = 'source-over';
    }

    const shootingStars: ShootingStar[] = [];
    let nextShootTimer = 3.2 + rand() * 4.5;

    // Gentle Santa sleigh flyby across the upper sky
    const sleigh: SleighRun = {
      active: false,
      progress: 0,
      startY: 0.17,
      direction: 1,
    };
    let nextSleighTimer = 9;

    const getWorldMetrics = () => {
      const worldW = Math.max(width, Math.min(width * 1.15, height * 1.72));
      const worldH = height;
      return { worldW, worldH };
    };

    const worldToScreen = (wx: number, wy: number) => {
      const cam = camRef.current;
      const { worldW, worldH } = getWorldMetrics();
      const sx = width / 2 + (wx - cam.x) * worldW * cam.zoom;
      const sy = height / 2 + (wy - cam.y) * worldH * cam.zoom;
      return { x: sx, y: sy };
    };

    const screenToWorld = (sx: number, sy: number) => {
      const cam = camRef.current;
      const { worldW, worldH } = getWorldMetrics();
      const wx = cam.x + (sx - width / 2) / (worldW * cam.zoom);
      const wy = cam.y + (sy - height / 2) / (worldH * cam.zoom);
      return { x: wx, y: wy };
    };

    const clampCamera = () => {
      const cam = camRef.current;
      cam.tz = Math.max(0.92, Math.min(2.6, cam.tz));
      cam.tx = Math.max(-0.04, Math.min(1.04, cam.tx));
      cam.ty = Math.max(0.12, Math.min(0.7, cam.ty));
    };

    const findStarAt = (sx: number, sy: number): StarItem | null => {
      const hitRadius = width < 640 ? 28 : 24;
      let closest: StarItem | null = null;
      let bestDist = hitRadius;
      for (const s of STARS) {
        const p = worldToScreen(s.x, s.y);
        const d = Math.hypot(p.x - sx, p.y - sy);
        if (d < bestDist) {
          bestDist = d;
          closest = s;
        }
      }
      return closest;
    };

    const findLabelAt = (sx: number, sy: number): ConstellationId | null => {
      for (const c of CONSTELLATIONS) {
        const p = worldToScreen(c.labelPos.x, c.labelPos.y);
        if (Math.abs(sx - p.x) < 78 && Math.abs(sy - p.y) < 18) {
          return c.id;
        }
      }
      return null;
    };

    let dragging = false;
    let snowDragging = false;
    let moved = false;
    let lastX = 0;
    let lastY = 0;
    let cursorSparkCooldown = 0;
    let lastHoveredId: string | null = null;

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      // Check snow/snowball interaction first so rolling snowballs doesn't pan the sky!
      if (!findStarAt(e.clientX, e.clientY) && snowWorld.onPointerDown(e.clientX, e.clientY)) {
        snowDragging = true;
        dragging = false;
        moved = false;
        canvas.style.cursor = 'grabbing';
        return;
      }
      dragging = true;
      snowDragging = false;
      moved = false;
      lastX = e.clientX;
      lastY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      pointerRef.current.x = e.clientX;
      pointerRef.current.y = e.clientY;
      pointerRef.current.normX = e.clientX / width;
      pointerRef.current.normY = e.clientY / height;

      if (snowDragging) {
        snowWorld.onPointerMove(e.clientX, e.clientY);
        canvas.style.cursor = 'grabbing';
        return;
      }

      // Passive gentle snow-plowing when brushing cursor through the snowbank
      snowWorld.onPointerMove(e.clientX, e.clientY);

      if (dragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        if (Math.hypot(dx, dy) > 4) moved = true;
        const { worldW, worldH } = getWorldMetrics();
        const cam = camRef.current;
        cam.tx -= dx / (worldW * cam.zoom);
        cam.ty -= dy / (worldH * cam.zoom);
        clampCamera();
        lastX = e.clientX;
        lastY = e.clientY;
        canvas.style.cursor = 'grabbing';
      } else {
        const hit = findStarAt(e.clientX, e.clientY);
        const labelHit = hit ? null : findLabelAt(e.clientX, e.clientY);
        const nextHover = hit ? hit.id : null;
        if (nextHover && nextHover !== lastHoveredId && hit) {
          chimes.playStarHover(hit.noteIndex);
        }
        lastHoveredId = nextHover;
        hoverStarIdRef.current = nextHover;
        canvas.style.cursor = hit || labelHit ? 'pointer' : 'grab';

        if (e.pointerType === 'mouse' && cursorSparkCooldown <= 0) {
          cursorSparkCooldown = 0.042;
          sparksRef.current.push({
            x: e.clientX,
            y: e.clientY,
            vx: (Math.random() - 0.5) * 14,
            vy: -9 - Math.random() * 14,
            life: 0,
            maxLife: 0.58 + Math.random() * 0.35,
            r: 0.9 + Math.random() * 1.15,
            color: hit ? CONSTELLATION_BY_ID[hit.constellationId].color : '#ffe8b8',
            worldSpace: false,
          });
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (snowDragging) {
        snowDragging = false;
        snowWorld.onPointerUp();
        canvas.style.cursor = 'grab';
        return;
      }
      if (!dragging) return;
      dragging = false;
      canvas.style.cursor = hoverStarIdRef.current ? 'pointer' : 'grab';
      if (!moved) {
        const hit = findStarAt(e.clientX, e.clientY);
        if (hit) {
          propsRef.current.onSelectStar(hit);
          return;
        }
        const labelHit = findLabelAt(e.clientX, e.clientY);
        if (labelHit) {
          propsRef.current.onSelectConstellation(labelHit);
        }
      }
    };

    // Double-click any empty spot in the sky to launch a wish shooting star!
    const onDoubleClick = (e: MouseEvent) => {
      if (e.clientY >= snowWorld.getSurfaceY(e.clientX) - 42) return;
      const hit = findStarAt(e.clientX, e.clientY);
      if (hit) return;
      chimes.playShootingStar();
      shootingStars.push({
        x: Math.max(40, e.clientX - 90),
        y: Math.max(20, e.clientY - 35),
        vx: 440 + Math.random() * 120,
        vy: 150 + Math.random() * 70,
        life: 0,
        maxLife: 0.92,
        length: 145,
        gold: true,
      });
      for (let i = 0; i < 14; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 24 + Math.random() * 44;
        sparksRef.current.push({
          x: e.clientX,
          y: e.clientY,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          life: 0,
          maxLife: 0.55 + Math.random() * 0.35,
          r: 1.1 + Math.random() * 1.6,
          color: i % 2 === 0 ? '#fff9e6' : '#ffd87a',
          worldSpace: false,
        });
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const cam = camRef.current;
      const before = screenToWorld(e.clientX, e.clientY);
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      cam.tz = Math.max(0.92, Math.min(2.6, cam.tz * factor));
      cam.tx = before.x + (cam.tx - before.x) / factor;
      cam.ty = before.y + (cam.ty - before.y) / factor;
      clampCamera();
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('dblclick', onDoubleClick);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('resize', resize);

    const drawHorizonScene = (time: number) => {
      const baseH = height;
      const px = (camRef.current.x - 0.5) * -32;

      // Soft wintry mist glow rising above the mountain valley
      const mist = ctx.createLinearGradient(0, baseH * 0.58, 0, baseH);
      mist.addColorStop(0, 'rgba(18, 36, 70, 0)');
      mist.addColorStop(0.55, 'rgba(28, 56, 98, 0.26)');
      mist.addColorStop(1, 'rgba(8, 16, 32, 0.88)');
      ctx.fillStyle = mist;
      ctx.fillRect(0, baseH * 0.58, width, baseH * 0.42);

      // Helper for sculpted mountain range silhouettes with moonlit & shadowed faces
      const farPeakY = (x: number) => {
        const nx = (x - px * 0.34) / width;
        return (
          baseH * 0.805 -
          Math.pow(Math.abs(Math.sin(nx * Math.PI * 2.1 + 0.4)), 1.3) * 44 -
          Math.sin(nx * Math.PI * 5.8 + 1.1) * 18 -
          Math.cos(nx * Math.PI * 10.5) * 7
        );
      };

      // Far alpine snow-capped ridge
      ctx.beginPath();
      ctx.moveTo(-40, baseH);
      for (let x = -40; x <= width + 40; x += 20) {
        ctx.lineTo(x, farPeakY(x));
      }
      ctx.lineTo(width + 40, baseH);
      ctx.closePath();
      const ridge1 = ctx.createLinearGradient(0, baseH * 0.72, 0, baseH);
      ridge1.addColorStop(0, '#182b4d');
      ridge1.addColorStop(0.55, '#0f1d38');
      ridge1.addColorStop(1, '#081022');
      ctx.fillStyle = ridge1;
      ctx.fill();

      // Moonlit left-facing snow slopes on the far mountains for realistic 3D relief
      ctx.save();
      ctx.strokeStyle = 'rgba(216, 232, 255, 0.24)';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      for (let x = -40; x <= width + 40; x += 16) {
        const y0 = farPeakY(x);
        const y1 = farPeakY(x + 16);
        if (y1 > y0) {
          ctx.moveTo(x, y0);
          ctx.lineTo(x + 16, y1);
        }
      }
      ctx.stroke();
      ctx.restore();

      // Soft drifting valley mist band weaving between far & mid hills
      for (let m = 0; m < 3; m++) {
        const mx = ((width * (0.2 + m * 0.34) + time * (5 + m * 2.5)) % (width + 320)) - 160;
        const my = baseH * (0.81 + m * 0.015);
        const mg = ctx.createRadialGradient(mx, my, 12, mx, my, 210);
        mg.addColorStop(0, 'rgba(176, 208, 250, 0.11)');
        mg.addColorStop(1, 'rgba(176, 208, 250, 0)');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.ellipse(mx, my, 210, 38, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Mid snowy rolling hills
      const midHillY = (x: number) => {
        const nx = (x - px * 0.68) / width;
        return (
          baseH * 0.872 -
          Math.sin(nx * Math.PI * 2.6 + 2.0) * 22 -
          Math.cos(nx * Math.PI * 5.0 + 0.3) * 10
        );
      };

      ctx.beginPath();
      ctx.moveTo(-40, baseH);
      for (let x = -40; x <= width + 40; x += 18) {
        ctx.lineTo(x, midHillY(x));
      }
      ctx.lineTo(width + 40, baseH);
      ctx.closePath();
      const ridge2 = ctx.createLinearGradient(0, baseH * 0.81, 0, baseH);
      ridge2.addColorStop(0, '#13243f');
      ridge2.addColorStop(0.5, '#0b162c');
      ridge2.addColorStop(1, '#060c1a');
      ctx.fillStyle = ridge2;
      ctx.fill();

      // Snow-covered sheen along mid hill crest
      ctx.save();
      ctx.strokeStyle = 'rgba(204, 224, 255, 0.24)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let x = -40; x <= width + 40; x += 18) {
        const y = midHillY(x);
        if (x === -40) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();

      // Back row of atmospheric frost-tipped pines
      for (const tree of pineTrees) {
        if (tree.depth !== 0) continue;
        const tx = tree.x * width + px * 0.56;
        if (tx < -40 || tx > width + 40) continue;
        const ty = midHillY(tx) + 8;
        const sway = Math.sin(time * 0.6 + tree.x * 20) * 1.1;
        for (let l = 0; l < tree.layers; l++) {
          const frac = l / tree.layers;
          const lw = tree.w * 1.05 * (1 - frac * 0.58);
          const lh = tree.h * 0.5;
          const ly = ty - tree.h * frac * 0.6;
          const tipX = tx + sway * frac;
          const tipY = ly - lh;
          ctx.fillStyle = '#091428';
          ctx.beginPath();
          ctx.moveTo(tipX, tipY);
          ctx.lineTo(tx - lw, ly);
          ctx.lineTo(tx + lw, ly);
          ctx.closePath();
          ctx.fill();

          if (tree.frosted && l >= tree.layers - 2) {
            ctx.strokeStyle = 'rgba(202, 226, 255, 0.24)';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(tx - lw * 0.58, ly - lh * 0.42);
            ctx.lineTo(tipX, tipY + 0.5);
            ctx.lineTo(tx + lw * 0.42, ly - lh * 0.56);
            ctx.stroke();
          }
        }
      }

      // === BIGGER, REALISTIC COZY CHRISTMAS ALPINE HOUSE ===
      const houseScale = width < 720 ? 0.74 : 0.96;
      const hx = width * 0.70 + px * 0.72;
      const hy = midHillY(hx) + 26;
      const roofAccum = Math.min(9.5, 4.5 + time * 0.08); // Snow visibly thickens on the roof over time!

      ctx.save();
      ctx.translate(hx, hy);
      ctx.scale(houseScale, houseScale);

      // Broad warm ambient light spilling out behind & around the house
      const hGlow = ctx.createRadialGradient(0, -34, 8, 0, -28, 138);
      hGlow.addColorStop(0, 'rgba(255, 204, 114, 0.34)');
      hGlow.addColorStop(0.45, 'rgba(255, 166, 72, 0.14)');
      hGlow.addColorStop(1, 'rgba(255, 166, 72, 0)');
      ctx.fillStyle = hGlow;
      ctx.beginPath();
      ctx.arc(0, -28, 138, 0, Math.PI * 2);
      ctx.fill();

      // Contact AO shadow beneath cottage
      const hAo = ctx.createRadialGradient(0, 0, 8, 0, 2, 74);
      hAo.addColorStop(0, 'rgba(2, 6, 16, 0.65)');
      hAo.addColorStop(1, 'rgba(2, 6, 16, 0)');
      ctx.fillStyle = hAo;
      ctx.beginPath();
      ctx.ellipse(0, 2, 74, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      // Stone chimney rising behind right slope + drifting curved smoke plumes
      ctx.fillStyle = '#252f42';
      ctx.fillRect(24, -92, 13, 42);
      ctx.fillStyle = '#3c4a63';
      ctx.fillRect(22, -95, 17, 5);
      // Thick snowy cap on chimney
      ctx.fillStyle = '#e8f1ff';
      ctx.beginPath();
      ctx.roundRect(21, -99, 19, 6, 3);
      ctx.fill();
      for (let sp = 0; sp < 5; sp++) {
        const phase = (time * 0.28 + sp * 0.2) % 1;
        const sx = 30 + Math.sin(time * 0.9 + sp * 1.8) * 6 + phase * 26;
        const sy = -102 - phase * 58;
        const sr = 4.5 + phase * 11;
        ctx.save();
        ctx.globalAlpha = (1 - phase) * 0.24;
        ctx.fillStyle = '#e4eeff';
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Main cedar timber chalet body with subtle horizontal plank shading
      const bodyGrad = ctx.createLinearGradient(-46, -54, 46, 0);
      bodyGrad.addColorStop(0, '#2a1d19');
      bodyGrad.addColorStop(0.55, '#1e1513');
      bodyGrad.addColorStop(1, '#130e0e');
      ctx.fillStyle = bodyGrad;
      ctx.fillRect(-46, -52, 92, 52);

      // Subtle timber siding seams
      ctx.strokeStyle = 'rgba(255, 224, 182, 0.06)';
      ctx.lineWidth = 0.8;
      for (let py = -46; py < 0; py += 6.5) {
        ctx.beginPath();
        ctx.moveTo(-46, py);
        ctx.lineTo(46, py);
        ctx.stroke();
      }

      // Attic gable triangle
      ctx.fillStyle = '#211715';
      ctx.beginPath();
      ctx.moveTo(-48, -50);
      ctx.lineTo(0, -90);
      ctx.lineTo(48, -50);
      ctx.closePath();
      ctx.fill();

      // Porch overhang & wooden posts
      ctx.fillStyle = '#181110';
      ctx.fillRect(-20, -24, 40, 4);
      ctx.fillRect(-18, -22, 3.2, 22);
      ctx.fillRect(14.8, -22, 3.2, 22);

      // Warm wooden front door with tiny festive Christmas wreath
      ctx.fillStyle = '#3b241a';
      ctx.beginPath();
      ctx.roundRect(-8.5, -24, 17, 24, [3, 3, 0, 0]);
      ctx.fill();
      // Little warm door window + brass handle
      ctx.fillStyle = '#ffd07a';
      ctx.fillRect(-3.8, -19.5, 7.6, 5.8);
      ctx.strokeStyle = '#3a8c57';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, -10.5, 3.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#e04854';
      ctx.beginPath();
      ctx.arc(0, -13.6, 1.3, 0, Math.PI * 2);
      ctx.fill();

      // Warm fireplace flickering multi-pane windows!
      const fireFlicker = 0.86 + 0.14 * Math.sin(time * 4.2) * Math.cos(time * 2.5);
      const drawPaneWindow = (wx: number, wy: number, ww: number, wh: number) => {
        ctx.save();
        // Window glow halo onto wall
        const wg = ctx.createRadialGradient(wx + ww / 2, wy + wh / 2, 2, wx + ww / 2, wy + wh / 2, ww * 1.15);
        wg.addColorStop(0, `rgba(255, 206, 118, ${0.42 * fireFlicker})`);
        wg.addColorStop(1, 'rgba(255, 168, 72, 0)');
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.arc(wx + ww / 2, wy + wh / 2, ww * 1.15, 0, Math.PI * 2);
        ctx.fill();

        const paneGrad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        paneGrad.addColorStop(0, '#fff2c4');
        paneGrad.addColorStop(0.55, '#ffd072');
        paneGrad.addColorStop(1, '#e89340');
        ctx.globalAlpha = fireFlicker;
        ctx.fillStyle = paneGrad;
        ctx.beginPath();
        ctx.roundRect(wx, wy, ww, wh, 2);
        ctx.fill();
        ctx.globalAlpha = 1;

        // Crisp dark window mullions & frosted windowsill
        ctx.strokeStyle = '#251713';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(wx, wy, ww, wh);
        ctx.beginPath();
        ctx.moveTo(wx + ww / 2, wy);
        ctx.lineTo(wx + ww / 2, wy + wh);
        ctx.moveTo(wx, wy + wh / 2);
        ctx.lineTo(wx + ww, wy + wh / 2);
        ctx.stroke();

        // Tiny snow sill
        ctx.fillStyle = '#e6f0ff';
        ctx.beginPath();
        ctx.roundRect(wx - 2, wy + wh - 1, ww + 4, 3.2, 1.5);
        ctx.fill();
        ctx.restore();
      };

      // Ground floor flanking windows + arched upper gable window
      drawPaneWindow(-38, -36, 15, 16);
      drawPaneWindow(23, -36, 15, 16);
      drawPaneWindow(-8.5, -72, 17, 15);

      // Hanging warm porch lantern
      ctx.fillStyle = '#ffe5a8';
      ctx.beginPath();
      ctx.arc(-11.5, -18.5, 2.2, 0, Math.PI * 2);
      ctx.fill();

      // Deep overhanging pitched roof + thick softly accumulating snow blanket!
      ctx.fillStyle = '#182235';
      ctx.beginPath();
      ctx.moveTo(-58, -45);
      ctx.lineTo(0, -94);
      ctx.lineTo(58, -45);
      ctx.lineTo(54, -40);
      ctx.lineTo(0, -86);
      ctx.lineTo(-54, -40);
      ctx.closePath();
      ctx.fill();

      // Plump accumulating snow blanket draped naturally over the roof eaves
      const rSnowGrad = ctx.createLinearGradient(0, -98, 0, -42);
      rSnowGrad.addColorStop(0, '#ffffff');
      rSnowGrad.addColorStop(0.6, '#d9e8fc');
      rSnowGrad.addColorStop(1, '#9ab6da');
      ctx.fillStyle = rSnowGrad;
      ctx.beginPath();
      ctx.moveTo(-60, -44);
      ctx.quadraticCurveTo(-30, -70 - roofAccum * 0.4, 0, -93 - roofAccum * 0.5);
      ctx.quadraticCurveTo(30, -70 - roofAccum * 0.4, 60, -44);
      ctx.quadraticCurveTo(56, -38 + roofAccum * 0.15, 50, -41);
      ctx.quadraticCurveTo(25, -62, 0, -84);
      ctx.quadraticCurveTo(-25, -62, -50, -41);
      ctx.quadraticCurveTo(-56, -38 + roofAccum * 0.15, -60, -44);
      ctx.closePath();
      ctx.fill();

      // Tiny glistening icicles hanging along the eaves
      ctx.fillStyle = 'rgba(220, 238, 255, 0.72)';
      for (let ix = -48; ix <= 48; ix += 16) {
        if (Math.abs(ix) < 6) continue;
        const iy = -43 - (1 - Math.abs(ix) / 60) * 38;
        const il = 4 + ((Math.abs(ix) * 7) % 5);
        ctx.beginPath();
        ctx.moveTo(ix - 1.2, iy);
        ctx.lineTo(ix + 1.2, iy);
        ctx.lineTo(ix, iy + il);
        ctx.closePath();
        ctx.fill();
      }

      // Decorated outdoor Christmas pine right beside the house!
      const tx = -62;
      for (let l = 0; l < 4; l++) {
        const lw = 17 - l * 3.4;
        const ly = -l * 13;
        ctx.fillStyle = '#0d2622';
        ctx.beginPath();
        ctx.moveTo(tx, ly - 18);
        ctx.lineTo(tx - lw, ly);
        ctx.lineTo(tx + lw, ly);
        ctx.closePath();
        ctx.fill();
      }
      // Outdoor tree warm twinkling fairy bulbs + star topper
      const bulbColors = ['#ffd97a', '#ff99b8', '#fff4d4', '#8fe3ff'];
      for (let b = 0; b < 9; b++) {
        const bx = tx + Math.sin(b * 2.1) * (11 - b * 0.9);
        const by = -6 - b * 5.2;
        const tw = 0.5 + 0.5 * Math.sin(time * 2.6 + b * 1.4);
        ctx.save();
        ctx.globalAlpha = tw;
        ctx.fillStyle = bulbColors[b % bulbColors.length];
        ctx.beginPath();
        ctx.arc(bx, by, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#ffe99f';
      drawFourPointStar(ctx, tx, -59, 5.2, 1.3, 0);
      ctx.fill();

      ctx.restore();

      // Front row of deeper silhouetted pines framing edges
      for (const tree of pineTrees) {
        if (tree.depth !== 1) continue;
        const tx = tree.x * width + px * 0.96;
        // Keep a serene open clearing right in front of the house so it shines unobstructed!
        if (Math.abs(tx - hx) < 95 * houseScale) continue;
        if (tx < -40 || tx > width + 40) continue;
        const ty = baseH - 12;
        const sway = Math.sin(time * 0.65 + tree.x * 20) * 1.7;
        for (let l = 0; l < tree.layers; l++) {
          const frac = l / tree.layers;
          const lw = tree.w * (1 - frac * 0.58);
          const lh = tree.h * 0.48;
          const ly = ty - tree.h * frac * 0.62;
          const tipX = tx + sway * frac;
          const tipY = ly - lh;
          ctx.fillStyle = '#050c1a';
          ctx.beginPath();
          ctx.moveTo(tipX, tipY);
          ctx.lineTo(tx - lw, ly);
          ctx.lineTo(tx + lw, ly);
          ctx.closePath();
          ctx.fill();

          if (tree.frosted && l >= tree.layers - 2) {
            ctx.strokeStyle = 'rgba(216, 232, 255, 0.28)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(tx - lw * 0.6, ly - lh * 0.42);
            ctx.lineTo(tipX, tipY + 0.5);
            ctx.lineTo(tx + lw * 0.44, ly - lh * 0.56);
            ctx.stroke();
          }
        }
      }

      // Soft twinkling Christmas fairy lights nestled along outer pines
      for (const light of treeLights) {
        const lx = light.x * width + px * 0.95;
        if (Math.abs(lx - hx) < 92 * houseScale) continue;
        const ly = baseH - light.yOffset - 10;
        const twinkle = 0.42 + 0.58 * Math.sin(time * 1.9 + light.phase);
        const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, 8.5);
        g.addColorStop(0, light.color);
        g.addColorStop(1, 'rgba(255, 220, 150, 0)');
        ctx.globalAlpha = twinkle * 0.58;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(lx, ly, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    };

    const drawAurora = (time: number) => {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      // Flowing aurora ribbons
      const ribbons = [
        {
          yBase: height * 0.24,
          amp: 42,
          thickness: height * 0.24,
          speed: 0.2,
          phase: 0,
          c1: 'rgba(62, 220, 160, 0.095)',
          c2: 'rgba(92, 182, 255, 0.068)',
        },
        {
          yBase: height * 0.31,
          amp: 36,
          thickness: height * 0.19,
          speed: 0.16,
          phase: 2.2,
          c1: 'rgba(255, 162, 194, 0.052)',
          c2: 'rgba(84, 218, 168, 0.06)',
        },
      ];

      for (const r of ribbons) {
        const grad = ctx.createLinearGradient(
          0,
          r.yBase - r.thickness * 0.6,
          width,
          r.yBase + r.thickness * 0.4
        );
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(0.2, r.c1);
        grad.addColorStop(0.55, r.c2);
        grad.addColorStop(0.82, r.c1);
        grad.addColorStop(1, 'rgba(0,0,0,0)');

        ctx.fillStyle = grad;
        ctx.beginPath();
        const step = 36;
        for (let x = 0; x <= width + step; x += step) {
          const nx = x / width;
          const wave =
            Math.sin(nx * 5.2 + time * r.speed + r.phase) * r.amp +
            Math.sin(nx * 9.8 - time * r.speed * 0.7) * (r.amp * 0.35);
          const y = r.yBase + wave - r.thickness * 0.5;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        for (let x = width + step; x >= 0; x -= step) {
          const nx = x / width;
          const wave =
            Math.sin(nx * 5.2 + time * r.speed + r.phase) * r.amp +
            Math.sin(nx * 9.8 - time * r.speed * 0.7) * (r.amp * 0.35);
          const thicknessMod = 0.72 + 0.28 * Math.sin(nx * 4.1 + time * 0.3);
          const y = r.yBase + wave + r.thickness * 0.55 * thicknessMod;
          ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
      }

      // Delicate vertical northern-lights shimmer curtains
      const rayCount = 14;
      for (let i = 0; i < rayCount; i++) {
        const rx =
          width * (0.08 + (i / rayCount) * 0.84) +
          Math.sin(time * 0.35 + i * 1.7) * 28;
        const rayH = height * (0.26 + 0.12 * Math.sin(time * 0.5 + i));
        const rayY = height * 0.06 + Math.sin(time * 0.24 + i * 0.9) * 24;
        const intensity = 0.018 + 0.022 * Math.max(0, Math.sin(time * 0.75 + i * 1.3));
        const rg = ctx.createLinearGradient(rx, rayY, rx, rayY + rayH);
        const tint = i % 3 === 0 ? `rgba(110, 200, 255, ${intensity})` : i % 3 === 1 ? `rgba(82, 232, 174, ${intensity})` : `rgba(255, 180, 208, ${intensity * 0.7})`;
        rg.addColorStop(0, 'rgba(0,0,0,0)');
        rg.addColorStop(0.45, tint);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg;
        ctx.fillRect(rx - 18, rayY, 36, rayH);
      }

      ctx.restore();
    };

    const drawMoon = () => {
      const mx = width < 640 ? width * 0.82 : width * 0.398;
      const my = width < 640 ? height * 0.145 : height * 0.155;
      const drawSize = width < 640 ? 52 : 68;

      const halo = ctx.createRadialGradient(mx, my, drawSize * 0.12, mx, my, drawSize * 2.2);
      halo.addColorStop(0, 'rgba(255, 245, 214, 0.3)');
      halo.addColorStop(0.35, 'rgba(182, 208, 255, 0.1)');
      halo.addColorStop(1, 'rgba(182, 208, 255, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(mx, my, drawSize * 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.drawImage(moonCanvas, mx - drawSize / 2, my - drawSize / 2, drawSize, drawSize);
    };

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const time = now / 1000;
      if (cursorSparkCooldown > 0) cursorSparkCooldown -= dt;

      const cam = camRef.current;
      const ease = 1 - Math.exp(-5.0 * dt);
      cam.x += (cam.tx - cam.x) * ease;
      cam.y += (cam.ty - cam.y) * ease;
      cam.zoom += (cam.tz - cam.zoom) * ease;

      // 1. Rich midnight Christmas sky gradient
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, '#020611');
      sky.addColorStop(0.28, '#07122a');
      sky.addColorStop(0.62, '#0f2247');
      sky.addColorStop(0.86, '#1c3560');
      sky.addColorStop(1, '#0d1930');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      // Soft Milky Way glow band across upper sky
      ctx.save();
      ctx.translate(width * 0.5, height * 0.42);
      ctx.rotate(-0.32);
      const mw = ctx.createRadialGradient(0, 0, 20, 0, 0, width * 0.65);
      mw.addColorStop(0, 'rgba(136, 174, 255, 0.11)');
      mw.addColorStop(0.42, 'rgba(200, 168, 255, 0.055)');
      mw.addColorStop(1, 'rgba(132, 168, 255, 0)');
      ctx.scale(1, 0.34);
      ctx.fillStyle = mw;
      ctx.beginPath();
      ctx.arc(0, 0, width * 0.65, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Volumetric angled moonlight rays slanting from the crescent moon toward the snow!
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const moonOriginX = width < 640 ? width * 0.82 : width * 0.398;
      for (let i = 0; i < 3; i++) {
        const beamAngle = 0.22 + i * 0.14 + Math.sin(time * 0.2 + i) * 0.015;
        const beamW = 90 + i * 35;
        ctx.save();
        ctx.translate(moonOriginX, height * 0.15);
        ctx.rotate(beamAngle);
        const bg = ctx.createLinearGradient(0, 0, 0, height * 0.9);
        bg.addColorStop(0, 'rgba(210, 230, 255, 0.048)');
        bg.addColorStop(0.55, 'rgba(182, 214, 255, 0.022)');
        bg.addColorStop(1, 'rgba(182, 214, 255, 0)');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.moveTo(-beamW * 0.22, 0);
        ctx.lineTo(beamW * 0.22, 0);
        ctx.lineTo(beamW * 1.15, height * 0.9);
        ctx.lineTo(-beamW * 1.15, height * 0.9);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      // 2. Aurora borealis + northern-lights curtains
      drawAurora(time);

      // 3. Crescent moon
      drawMoon();

      // 4. Occasional miniature Santa sleigh flyby across the upper sky
      if (!sleigh.active) {
        nextSleighTimer -= dt;
        if (nextSleighTimer <= 0) {
          sleigh.active = true;
          sleigh.progress = 0;
          sleigh.startY = 0.13 + Math.random() * 0.08;
          sleigh.direction = Math.random() > 0.35 ? 1 : -1;
        }
      } else {
        sleigh.progress += dt * 0.068; // ~14.7s graceful glide across sky
        if (sleigh.progress >= 1) {
          sleigh.active = false;
          nextSleighTimer = 26 + Math.random() * 14;
        } else {
          const sx =
            sleigh.direction === 1
              ? -110 + sleigh.progress * (width + 220)
              : width + 110 - sleigh.progress * (width + 220);
          const sy =
            height * sleigh.startY - Math.sin(sleigh.progress * Math.PI) * 34;
          drawTinySleigh(ctx, sx, sy, width < 640 ? 0.68 : 0.85, sleigh.direction, time);
        }
      }

      // 5. Deep twinkling starfield with parallax
      const mouseDriftX = (pointerRef.current.normX - 0.5) * -11;
      const mouseDriftY = (pointerRef.current.normY - 0.5) * -7;
      const camDriftX = (cam.x - 0.5) * -width * 0.12;
      const camDriftY = (cam.y - 0.45) * -height * 0.12;

      for (const s of bgStars) {
        const sx =
          ((s.x * width + (camDriftX + mouseDriftX) * s.depth) % width + width) % width;
        const sy =
          ((s.y * height + (camDriftY + mouseDriftY) * s.depth) % (height * 0.88) +
            height * 0.88) %
          (height * 0.88);
        const twinkle = 0.46 + 0.54 * Math.sin(time * s.speed + s.phase);
        ctx.globalAlpha = s.alpha * twinkle;
        ctx.fillStyle =
          s.hue === 'gold'
            ? '#ffe7b3'
            : s.hue === 'blue'
              ? '#cfe6ff'
              : s.hue === 'rose'
                ? '#ffd3e2'
                : '#ffffff';
        ctx.beginPath();
        ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
        ctx.fill();
        if (s.sparkle && twinkle > 0.72) {
          ctx.globalAlpha = (twinkle - 0.72) * 2.2;
          drawFourPointStar(ctx, sx, sy, s.r * 3.8, s.r * 0.55, 0);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      // 6. Shooting stars (periodic + double-click custom wishes!)
      nextShootTimer -= dt;
      if (nextShootTimer <= 0) {
        nextShootTimer = 6.5 + Math.random() * 8;
        shootingStars.push({
          x: Math.random() * width * 0.65 + width * 0.05,
          y: Math.random() * height * 0.24 + 16,
          vx: 360 + Math.random() * 180,
          vy: 140 + Math.random() * 90,
          life: 0,
          maxLife: 0.78 + Math.random() * 0.32,
          length: 95 + Math.random() * 65,
        });
      }

      for (let i = shootingStars.length - 1; i >= 0; i--) {
        const st = shootingStars[i];
        st.life += dt;
        if (st.life >= st.maxLife) {
          shootingStars.splice(i, 1);
          continue;
        }
        st.x += st.vx * dt;
        st.y += st.vy * dt;
        const p = st.life / st.maxLife;
        const alpha = p < 0.2 ? p / 0.2 : 1 - (p - 0.2) / 0.8;
        const norm = Math.hypot(st.vx, st.vy);
        const tx = st.x - (st.vx / norm) * st.length;
        const ty = st.y - (st.vy / norm) * st.length;

        const sg = ctx.createLinearGradient(st.x, st.y, tx, ty);
        sg.addColorStop(0, `rgba(255, 252, 236, ${alpha * 0.96})`);
        sg.addColorStop(
          0.35,
          st.gold
            ? `rgba(255, 212, 110, ${alpha * 0.65})`
            : `rgba(255, 224, 160, ${alpha * 0.45})`
        );
        sg.addColorStop(1, 'rgba(255, 224, 160, 0)');
        ctx.strokeStyle = sg;
        ctx.lineWidth = st.gold ? 2.8 : 2;
        ctx.beginPath();
        ctx.moveTo(st.x, st.y);
        ctx.lineTo(tx, ty);
        ctx.stroke();

        ctx.fillStyle = `rgba(255, 253, 240, ${alpha})`;
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.gold ? 3 : 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // 7. Constellations, lines, garland wave & labels
      const {
        selectedStarId: selId,
        activeFilter: filter,
        completedIds: doneSet,
        visitedIds: seenSet,
        showAllLabels: showLabels,
      } = propsRef.current;
      const hoverId = hoverStarIdRef.current;
      const hoverStar = hoverId ? STAR_BY_ID[hoverId] : null;
      const selectedStar = selId ? STAR_BY_ID[selId] : null;

      for (const c of CONSTELLATIONS) {
        const isFilteredIn = filter === 'all' || filter === c.id;
        const isHighlighted =
          hoverStar?.constellationId === c.id ||
          selectedStar?.constellationId === c.id ||
          filter === c.id;

        const centerScreen = worldToScreen(c.center.x, c.center.y);
        const clusterAlpha = isHighlighted ? 0.16 : isFilteredIn ? 0.06 : 0.015;
        const nebulaR = Math.max(95, 165 * cam.zoom);
        const neb = ctx.createRadialGradient(
          centerScreen.x,
          centerScreen.y,
          10,
          centerScreen.x,
          centerScreen.y,
          nebulaR
        );
        neb.addColorStop(0, c.glow.replace(/[\d.]+\)$/, `${clusterAlpha})`));
        neb.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = neb;
        ctx.beginPath();
        ctx.arc(centerScreen.x, centerScreen.y, nebulaR, 0, Math.PI * 2);
        ctx.fill();

        const groupTotal = STARS.filter((s) => s.constellationId === c.id);
        const groupDoneCount = groupTotal.filter((s) => doneSet.has(s.id)).length;
        const allComplete = groupTotal.length > 0 && groupDoneCount === groupTotal.length;

        ctx.save();
        ctx.strokeStyle = allComplete ? 'rgba(255, 224, 130, 0.78)' : c.lineColor;
        ctx.lineWidth = allComplete ? 1.9 : isHighlighted ? 1.6 : 1.05;
        if (allComplete) {
          ctx.shadowColor = 'rgba(255, 212, 110, 0.72)';
          ctx.shadowBlur = 12;
        }
        ctx.globalAlpha = allComplete
          ? 0.96
          : isHighlighted
            ? 0.94
            : isFilteredIn
              ? 0.65
              : 0.16;
        ctx.beginPath();
        for (const [aId, bId] of c.edges) {
          const a = STAR_BY_ID[aId];
          const b = STAR_BY_ID[bId];
          if (!a || !b) continue;
          const pa = worldToScreen(a.x, a.y);
          const pb = worldToScreen(b.x, b.y);
          ctx.moveTo(pa.x, pa.y);
          ctx.lineTo(pb.x, pb.y);
        }
        ctx.stroke();

        // Soft glowing garland light pulse traveling up the Christmas Tree constellation edges
        if (c.id === 'dates' && isFilteredIn) {
          const edgeIdx = Math.floor(time * 2.1) % c.edges.length;
          const [eaId, ebId] = c.edges[edgeIdx];
          const ea = STAR_BY_ID[eaId];
          const eb = STAR_BY_ID[ebId];
          if (ea && eb) {
            const frac = (time * 2.1) % 1;
            const gx = ea.x + (eb.x - ea.x) * frac;
            const gy = ea.y + (eb.y - ea.y) * frac;
            const gp = worldToScreen(gx, gy);
            const gg = ctx.createRadialGradient(gp.x, gp.y, 0, gp.x, gp.y, 12);
            gg.addColorStop(0, 'rgba(255, 248, 214, 0.85)');
            gg.addColorStop(1, 'rgba(255, 216, 120, 0)');
            ctx.globalAlpha = 0.78;
            ctx.fillStyle = gg;
            ctx.beginPath();
            ctx.arc(gp.x, gp.y, 12, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();

        // Constellation poetic label
        const lp = worldToScreen(c.labelPos.x, c.labelPos.y);
        if (lp.y > 40 && lp.y < height - 55) {
          ctx.save();
          ctx.textAlign = 'center';
          ctx.globalAlpha = isHighlighted ? 0.96 : isFilteredIn ? 0.75 : 0.22;
          ctx.font = `italic 500 ${Math.round(Math.max(13, Math.min(19, 15.5 * Math.sqrt(cam.zoom))))}px "Cormorant Garamond", Georgia, serif`;
          ctx.fillStyle = allComplete ? '#ffe8a2' : c.color;
          ctx.shadowColor = c.glow;
          ctx.shadowBlur = isHighlighted || allComplete ? 14 : 6;
          ctx.fillText(c.name, lp.x, lp.y);

          ctx.font = `500 10px "Plus Jakarta Sans", sans-serif`;
          ctx.globalAlpha = isHighlighted ? 0.75 : isFilteredIn ? 0.46 : 0.12;
          ctx.fillStyle = '#e7edf8';
          ctx.shadowBlur = 0;
          ctx.fillText(
            `${c.shapeLabel} · ${groupDoneCount}/${groupTotal.length}`,
            lp.x,
            lp.y + 15
          );
          ctx.restore();
        }
      }

      // 8. Live glowing silk starlight tether from active star to popped-out keepsake card!
      if (selectedStar) {
        const sp = worldToScreen(selectedStar.x, selectedStar.y);
        const meta = CONSTELLATION_BY_ID[selectedStar.constellationId];
        const isDesktop = width >= 768;
        const cardAnchorX = isDesktop
          ? width >= 1024
            ? width - 468
            : width - 428
          : width * 0.5;
        const cardAnchorY = isDesktop ? height * 0.5 : height - 295;
        const ctrlX = isDesktop ? (sp.x + cardAnchorX) / 2 : sp.x + 28;
        const ctrlY = isDesktop
          ? Math.min(sp.y, cardAnchorY) - 42
          : (sp.y + cardAnchorY) / 2;

        ctx.save();
        // Dashed delicate starlight beam
        const beamGrad = ctx.createLinearGradient(sp.x, sp.y, cardAnchorX, cardAnchorY);
        beamGrad.addColorStop(0, '#fffdf0');
        beamGrad.addColorStop(0.45, meta.color);
        beamGrad.addColorStop(1, meta.badgeBorder);
        ctx.strokeStyle = beamGrad;
        ctx.lineWidth = 1.6;
        ctx.globalAlpha = 0.58;
        ctx.setLineDash([4, 6]);
        ctx.lineDashOffset = -time * 18;
        ctx.beginPath();
        ctx.moveTo(sp.x, sp.y);
        ctx.quadraticCurveTo(ctrlX, ctrlY, cardAnchorX, cardAnchorY);
        ctx.stroke();

        // Soft glowing traveling pearl along the tether
        ctx.setLineDash([]);
        const pt = (time * 0.45) % 1;
        const px = quadBezier(sp.x, ctrlX, cardAnchorX, pt);
        const py = quadBezier(sp.y, ctrlY, cardAnchorY, pt);
        const pg = ctx.createRadialGradient(px, py, 0, px, py, 9);
        pg.addColorStop(0, '#ffffff');
        pg.addColorStop(0.5, meta.color);
        pg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(px, py, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 9. Curved golden travel comet trails between stars
      for (let i = travelArcsRef.current.length - 1; i >= 0; i--) {
        const arc = travelArcsRef.current[i];
        if (arc.t < 1) {
          arc.t = Math.min(1, arc.t + dt * 1.42);
        } else {
          arc.fade -= dt * 0.36;
        }
        if (arc.fade <= 0) {
          travelArcsRef.current.splice(i, 1);
          continue;
        }

        const steps = 42;
        const headT = arc.t;
        const tailT = Math.max(0, headT - (arc.fade < 1 ? 1 : 0.62));
        ctx.save();
        ctx.lineCap = 'round';
        for (let s = 0; s < steps; s++) {
          const t0 = tailT + ((headT - tailT) * s) / steps;
          const t1 = tailT + ((headT - tailT) * (s + 1)) / steps;
          const p0 = worldToScreen(
            quadBezier(arc.fromX, arc.ctrlX, arc.toX, t0),
            quadBezier(arc.fromY, arc.ctrlY, arc.toY, t0)
          );
          const p1 = worldToScreen(
            quadBezier(arc.fromX, arc.ctrlX, arc.toX, t1),
            quadBezier(arc.fromY, arc.ctrlY, arc.toY, t1)
          );
          const frac = s / steps;
          ctx.strokeStyle = arc.color;
          ctx.globalAlpha = frac * Math.min(1, arc.fade) * 0.92;
          ctx.lineWidth = 1.4 + frac * 3.2;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }

        if (arc.t < 1) {
          const hx = quadBezier(arc.fromX, arc.ctrlX, arc.toX, headT);
          const hy = quadBezier(arc.fromY, arc.ctrlY, arc.toY, headT);
          const hp = worldToScreen(hx, hy);
          const cg = ctx.createRadialGradient(hp.x, hp.y, 0, hp.x, hp.y, 22);
          cg.addColorStop(0, '#fffef7');
          cg.addColorStop(0.38, arc.color);
          cg.addColorStop(1, 'rgba(255, 224, 160, 0)');
          ctx.globalAlpha = 1;
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.arc(hp.x, hp.y, 22, 0, Math.PI * 2);
          ctx.fill();

          if (Math.random() < 0.78) {
            sparksRef.current.push({
              x: hx,
              y: hy,
              vx: (Math.random() - 0.5) * 0.016,
              vy: (Math.random() - 0.5) * 0.016,
              life: 0,
              maxLife: 0.5 + Math.random() * 0.25,
              r: 1.1 + Math.random() * 1.5,
              color: '#fff6da',
              worldSpace: true,
            });
          }
        }
        ctx.restore();
      }

      // 10. Interactive Wish Stars
      for (const star of STARS) {
        const meta = CONSTELLATION_BY_ID[star.constellationId];
        const isFilteredIn = filter === 'all' || filter === star.constellationId;
        const isSelected = selId === star.id;
        const isHovered = hoverId === star.id;
        const isDone = doneSet.has(star.id);
        const isVisited = seenSet.has(star.id);

        const p = worldToScreen(star.x, star.y);
        if (p.x < -80 || p.x > width + 80 || p.y < -80 || p.y > height + 80) continue;

        const twinkle =
          0.8 + 0.2 * Math.sin(time * star.twinkleSpeed * 1.6 + star.twinklePhase);
        const baseScale =
          star.size *
          (isSelected ? 1.62 : isHovered ? 1.4 : 1.0) *
          (0.88 + Math.min(0.45, (cam.zoom - 1) * 0.48));
        const alpha = isSelected || isHovered ? 1 : isFilteredIn ? 1 : 0.24;

        ctx.save();
        ctx.globalAlpha = alpha;

        if (isSelected) {
          const ringR = 22 + Math.sin(time * 3.2) * 3.8;
          ctx.strokeStyle = meta.color;
          ctx.lineWidth = 1.6;
          ctx.globalAlpha = 0.72;
          ctx.beginPath();
          ctx.arc(p.x, p.y, ringR, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1;
          ctx.globalAlpha = 0.42;
          ctx.beginPath();
          ctx.arc(p.x, p.y, ringR + 10, time * 0.7, time * 0.7 + Math.PI * 1.15);
          ctx.stroke();
          ctx.globalAlpha = alpha;
        } else if (isDone) {
          const ringR = 11.8 * baseScale + Math.sin(time * 2.2 + star.twinklePhase) * 1.9;
          ctx.strokeStyle = 'rgba(255, 228, 148, 0.65)';
          ctx.lineWidth = 1.15;
          ctx.beginPath();
          ctx.arc(p.x, p.y, ringR, 0, Math.PI * 2);
          ctx.stroke();
        }

        const haloR = (isDone ? 27 : 22) * baseScale * twinkle;
        const glowColor = isDone ? 'rgba(255, 224, 128, 0.94)' : meta.glow;
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, haloR);
        g.addColorStop(0, isDone ? '#fffef2' : '#ffffff');
        g.addColorStop(0.24, glowColor);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, haloR, 0, Math.PI * 2);
        ctx.fill();

        const outerR = (isSelected ? 13 : isDone ? 10.4 : 8.2) * baseScale * (0.94 + twinkle * 0.08);
        const innerR = outerR * 0.25;
        ctx.fillStyle = isDone ? '#fff6cc' : isSelected ? '#ffffff' : meta.color;
        drawFourPointStar(ctx, p.x, p.y, outerR, innerR, isSelected ? time * 0.35 : 0);
        ctx.fill();

        if (isSelected || isHovered || isDone || star.size > 1.28) {
          ctx.fillStyle = '#ffffff';
          ctx.globalAlpha = alpha * 0.8;
          drawFourPointStar(
            ctx,
            p.x,
            p.y,
            outerR * 0.64,
            innerR * 0.6,
            Math.PI / 4 + (isSelected ? time * 0.35 : 0)
          );
          ctx.fill();
        }

        if (isVisited && !isDone && !isSelected) {
          ctx.strokeStyle = meta.color;
          ctx.globalAlpha = alpha * 0.34;
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 9.6 * baseScale, 0, Math.PI * 2);
          ctx.stroke();
        }

        if (isHovered || (showLabels && isFilteredIn && !isSelected)) {
          ctx.globalAlpha = isHovered ? 1 : 0.78;
          const label = star.title.length > 28 ? star.title.slice(0, 27) + '…' : star.title;
          ctx.font = `${isHovered ? '600 12.5px' : '500 11px'} "Plus Jakarta Sans", sans-serif`;
          const tw = ctx.measureText(label).width;
          const padX = isHovered ? 10 : 6;
          const boxH = isHovered ? 24 : 18;
          const boxY = p.y - haloR * 0.7 - boxH - (isHovered ? 6 : 2);
          const boxX = p.x - tw / 2 - padX;

          if (isHovered) {
            ctx.fillStyle = 'rgba(8, 15, 34, 0.88)';
            ctx.strokeStyle = meta.badgeBorder;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(boxX, boxY, tw + padX * 2, boxH, 999);
            ctx.fill();
            ctx.stroke();
          }

          ctx.fillStyle = isHovered ? '#fff9ee' : '#e2ebfa';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.shadowColor = 'rgba(0,0,0,0.9)';
          ctx.shadowBlur = isHovered ? 0 : 6;
          ctx.fillText(label, p.x, boxY + boxH / 2 + 0.5);
        }

        ctx.restore();
      }

      // 11. Draw snowy mountain horizon, frost-rimmed pines & Alpine house
      drawHorizonScene(time);

      // Re-stamp lower constellation labels gently ABOVE the distant ridge so subtitles never vanish!
      for (const c of CONSTELLATIONS) {
        if (c.id !== 'dates' && c.id !== 'promises' && c.id !== 'movies') continue;
        const isFilteredIn = filter === 'all' || filter === c.id;
        const isHighlighted =
          hoverStar?.constellationId === c.id ||
          selectedStar?.constellationId === c.id ||
          filter === c.id;
        const lp = worldToScreen(c.labelPos.x, c.labelPos.y);
        const groupTotal = STARS.filter((s) => s.constellationId === c.id);
        const groupDoneCount = groupTotal.filter((s) => doneSet.has(s.id)).length;
        const allComplete = groupTotal.length > 0 && groupDoneCount === groupTotal.length;
        if (lp.y > 40 && lp.y < height - 55) {
          ctx.save();
          ctx.textAlign = 'center';
          ctx.globalAlpha = isHighlighted ? 0.98 : isFilteredIn ? 0.84 : 0.22;
          ctx.font = `italic 500 ${Math.round(Math.max(13, Math.min(19, 15.5 * Math.sqrt(cam.zoom))))}px "Cormorant Garamond", Georgia, serif`;
          ctx.fillStyle = allComplete ? '#ffe8a2' : c.color;
          ctx.shadowColor = 'rgba(2, 6, 16, 0.9)';
          ctx.shadowBlur = 10;
          ctx.fillText(c.name, lp.x, lp.y);

          ctx.font = `500 10px "Plus Jakarta Sans", sans-serif`;
          ctx.globalAlpha = isHighlighted ? 0.85 : isFilteredIn ? 0.62 : 0.14;
          ctx.fillStyle = '#e7edf8';
          ctx.shadowColor = 'rgba(2, 6, 16, 0.95)';
          ctx.shadowBlur = 8;
          ctx.fillText(
            `${c.shapeLabel} · ${groupDoneCount}/${groupTotal.length}`,
            lp.x,
            lp.y + 15
          );
          ctx.restore();
        }
      }

      // 12. Real accumulating snow heightfield + rolled snowballs + Boy & Girl snowmen!
      const cabinScreenX = width * 0.7 + (cam.x - 0.5) * -32 * 0.72;
      snowWorld.update(dt, time);
      snowWorld.render(ctx, time, cabinScreenX);

      // 13. Extra-realistic layered crystalline snowfall (lands & accumulates in SnowWorld!)
      for (const fl of snowflakes) {
        fl.y += fl.speedY * dt;
        fl.x += (fl.driftX + Math.sin(time * 0.8 + fl.phase) * 0.008) * dt;
        fl.rot += fl.rotSpeed * dt;
        const fx = fl.x * width;
        const fy = fl.y * height;

        // When a snowflake reaches the accumulating snowbank, deposit its volume visibly!
        if (fy >= snowWorld.getSurfaceY(fx)) {
          snowWorld.depositSnow(fx, fl.layer === 2 ? 0.78 : fl.layer === 1 ? 0.45 : 0.22);
          fl.y = -0.04;
          fl.x = Math.random();
          continue;
        }
        if (fl.x < -0.04) fl.x = 1.04;
        if (fl.x > 1.04) fl.x = -0.04;

        ctx.save();
        ctx.globalAlpha = fl.alpha;
        if (fl.layer === 2) {
          // Soft bokeh out-of-focus foreground snow globe flake
          const sg = ctx.createRadialGradient(fx, fy, 0, fx, fy, fl.r);
          sg.addColorStop(0, 'rgba(255, 255, 255, 0.94)');
          sg.addColorStop(0.55, 'rgba(220, 236, 255, 0.38)');
          sg.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.arc(fx, fy, fl.r, 0, Math.PI * 2);
          ctx.fill();
        } else if (fl.layer === 1 && fl.r > 2.2) {
          // Delicate 6-point rotating ice crystal snowflake
          ctx.translate(fx, fy);
          ctx.rotate(fl.rot);
          ctx.strokeStyle = '#f2f7ff';
          ctx.lineWidth = 0.85;
          for (let k = 0; k < 3; k++) {
            const ang = (k * Math.PI) / 3;
            ctx.beginPath();
            ctx.moveTo(-Math.cos(ang) * fl.r, -Math.sin(ang) * fl.r);
            ctx.lineTo(Math.cos(ang) * fl.r, Math.sin(ang) * fl.r);
            ctx.stroke();
          }
        } else {
          ctx.fillStyle = '#eef5ff';
          ctx.beginPath();
          ctx.arc(fx, fy, fl.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;

      // 13. Stardust burst & cursor sparkles
      for (let i = sparksRef.current.length - 1; i >= 0; i--) {
        const sp = sparksRef.current[i];
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          sparksRef.current.splice(i, 1);
          continue;
        }
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        const p = sp.life / sp.maxLife;
        const a = 1 - p;
        const pos = sp.worldSpace ? worldToScreen(sp.x, sp.y) : { x: sp.x, y: sp.y };

        ctx.save();
        ctx.globalAlpha = a * 0.96;
        ctx.fillStyle = sp.color;
        ctx.shadowColor = sp.color;
        ctx.shadowBlur = 9;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, sp.r * (1 - p * 0.48), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('dblclick', onDoubleClick);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 z-[2] h-full w-full touch-none"
      aria-label="Interactive Christmas night sky filled with our wish constellations"
    />
  );
}
