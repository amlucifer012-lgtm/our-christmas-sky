import { chimes } from './chimes';

export interface Snowball {
  id: number;
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  angle: number;
  grounded: boolean;
  /** If resting inside a snowman stack, points to its parent stack */
  stackId: number | null;
  tier: number; // 0 bottom, 1 middle, 2 top
  bounce: number; // subtle spring squash/stretch offset
}

export interface Snowman {
  id: number;
  x: number;
  isGirl: boolean;
  scale: number;
  tiers: number; // 2 or 3
  ballIds: number[];
  bornAt: number;
  swayPhase: number;
  /** Cached radii for crisp drawing */
  radii: number[];
}

function snowmanHeight(radii: number[]): number {
  return radii.reduce((acc, r, i) => acc + (i === 0 ? r * 1.52 : r * 1.5), 0);
}

interface PowderPuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
  kind: 'snow' | 'sparkle' | 'heart';
  color?: string;
}

/**
 * Interactive snow accumulation heightfield + snowball rolling +
 * stacking 2 or 3 snowballs into a Boy Snowman & smaller Girl Snowman!
 */
export class SnowWorld {
  private cols = 128;
  private heights: Float32Array;
  private glints: Array<{ u: number; phase: number; speed: number; size: number }>;
  private balls: Snowball[] = [];
  private snowmen: Snowman[] = [];
  private puffs: PowderPuff[] = [];
  private nextId = 1;
  private width = 1280;
  private height = 720;

  // Dragging state
  private activeBallId: number | null = null;
  private dragOffsetX = 0;
  private dragOffsetY = 0;
  private isRollingFromGround = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private heartTimer = 1.6;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.heights = new Float32Array(this.cols);
    this.resetSnowbank();
    this.glints = Array.from({ length: 42 }, (_, i) => ({
      u: ((i * 37.3 + 11) % 100) / 100,
      phase: (i * 1.7) % (Math.PI * 2),
      speed: 1.4 + (i % 5) * 0.45,
      size: 1.1 + (i % 3) * 0.55,
    }));
  }

  private resetSnowbank() {
    for (let i = 0; i < this.cols; i++) {
      const u = i / (this.cols - 1);
      // Soft natural starting snowbank so she can immediately play & roll snowballs
      const drift =
        24 +
        Math.sin(u * Math.PI * 2.2 + 0.6) * 8 +
        Math.sin(u * Math.PI * 5.4 + 2.1) * 4 +
        Math.cos(u * Math.PI * 9.0) * 2;
      this.heights[i] = Math.max(14, drift);
    }
  }

  public resize(width: number, height: number) {
    const scaleX = this.width > 0 ? width / this.width : 1;
    this.width = width;
    this.height = height;
    for (const b of this.balls) {
      b.x *= scaleX;
    }
    for (const sm of this.snowmen) {
      sm.x *= scaleX;
    }
  }

  /** Get top Y coordinate of the accumulated snow surface at screen X */
  public getSurfaceY(x: number): number {
    const u = Math.max(0, Math.min(1, x / Math.max(1, this.width)));
    const f = u * (this.cols - 1);
    const i0 = Math.floor(f);
    const i1 = Math.min(this.cols - 1, i0 + 1);
    const t = f - i0;
    const h = this.heights[i0] * (1 - t) + this.heights[i1] * t;
    return this.height - h;
  }

  /** Deposit a falling snowflake into the snow heightfield (visibly accumulates over time!) */
  public depositSnow(x: number, amount = 0.55) {
    const u = Math.max(0, Math.min(1, x / Math.max(1, this.width)));
    const idx = Math.floor(u * (this.cols - 1));
    const maxCap = Math.min(118, this.height * 0.175);
    if (this.heights[idx] < maxCap) {
      // Soft Gaussian spread so snow naturally forms plump organic drifts
      for (let off = -3; off <= 3; off++) {
        const j = idx + off;
        if (j < 0 || j >= this.cols) continue;
        const w = Math.exp(-(off * off) / 4.2);
        this.heights[j] = Math.min(maxCap, this.heights[j] + amount * w * 0.55);
      }
    }
  }

  /** Gentle steady ambient accumulation tick so the whole snowbank visibly rises over time */
  public accumulateAmbient(dt: number, time: number) {
    const maxCap = Math.min(118, this.height * 0.175);
    const baseRate = 0.58; // ~17px every 30 seconds — calmly perceptible!
    for (let i = 0; i < this.cols; i++) {
      if (this.heights[i] >= maxCap) continue;
      const u = i / (this.cols - 1);
      // Slight natural wind-drift bias (slightly thicker soft mounds near edges & house)
      const driftMod = 0.78 + 0.36 * Math.sin(u * Math.PI * 3.1 + time * 0.08 + 0.7);
      this.heights[i] = Math.min(maxCap, this.heights[i] + baseRate * driftMod * dt);
    }
  }

  /** Gently push/scoop snow out of the bank when cursor sweeps through it */
  private plowSnow(x: number, radiusPx: number, amount: number, dirX: number) {
    const colWidth = this.width / (this.cols - 1);
    const center = Math.round(x / colWidth);
    const span = Math.max(2, Math.round(radiusPx / colWidth));
    for (let i = center - span; i <= center + span; i++) {
      if (i < 0 || i >= this.cols) continue;
      const dist = Math.abs(i - center) / (span + 0.5);
      const falloff = 1 - dist * dist;
      const take = Math.min(this.heights[i] - 9, amount * falloff);
      if (take > 0) {
        this.heights[i] -= take;
        // Displace a little snow slightly ahead of the scoop!
        const pushIdx = i + (dirX >= 0 ? 2 : -2);
        if (pushIdx >= 0 && pushIdx < this.cols && this.heights[pushIdx] < 86) {
          this.heights[pushIdx] += take * 0.42;
        }
      }
    }
  }

  private spawnPowder(x: number, y: number, count: number, boost = 1, kind: PowderPuff['kind'] = 'snow') {
    for (let i = 0; i < count; i++) {
      const a = -Math.PI * Math.random();
      const spd = (18 + Math.random() * 68) * boost;
      this.puffs.push({
        x: x + (Math.random() - 0.5) * 14,
        y: y + (Math.random() - 0.5) * 8,
        vx: Math.cos(a) * spd + (Math.random() - 0.5) * 26,
        vy: Math.sin(a) * spd - 12,
        r: kind === 'heart' ? 6 : 1.4 + Math.random() * 2.8,
        life: 0,
        maxLife: kind === 'heart' ? 2.4 : 0.45 + Math.random() * 0.5,
        kind,
        color: kind === 'sparkle' ? '#fff8dc' : '#f4f8ff',
      });
    }
  }

  private getTopSnowballAt(x: number, y: number): Snowball | null {
    // Allow grabbing free snowballs OR unstacked snowballs (keep built snowmen cozy together)
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      if (b.stackId !== null) continue;
      if (Math.hypot(b.x - x, b.y - y) <= b.r + 12) {
        return b;
      }
    }
    return null;
  }

  /** Returns true if pointer interaction started in snow/snowball zone */
  public onPointerDown(x: number, y: number): boolean {
    const surfaceY = this.getSurfaceY(x);
    const hitBall = this.getTopSnowballAt(x, y);
    if (hitBall) {
      this.activeBallId = hitBall.id;
      this.dragOffsetX = hitBall.x - x;
      this.dragOffsetY = hitBall.y - y;
      this.isRollingFromGround = false;
      hitBall.grounded = false;
      hitBall.vx = 0;
      hitBall.vy = 0;
      this.lastDragX = x;
      this.lastDragY = y;
      return true;
    }

    // Start rolling a brand-new snowball when pressing on or near the snowbank!
    if (y >= surfaceY - 42 && y <= this.height) {
      const startR = 7.5;
      const newBall: Snowball = {
        id: this.nextId++,
        x,
        y: Math.min(surfaceY - startR * 0.72, y),
        r: startR,
        vx: 0,
        vy: 0,
        angle: 0,
        grounded: true,
        stackId: null,
        tier: 0,
        bounce: 0,
      };
      this.balls.push(newBall);
      this.activeBallId = newBall.id;
      this.dragOffsetX = 0;
      this.dragOffsetY = 0;
      this.isRollingFromGround = true;
      this.lastDragX = x;
      this.lastDragY = y;
      this.spawnPowder(x, surfaceY, 7, 0.75);
      return true;
    }

    return false;
  }

  public onPointerMove(x: number, y: number): boolean {
    const dx = x - this.lastDragX;
    const dy = y - this.lastDragY;
    const dist = Math.hypot(dx, dy);

    // Passive cursor snow plowing when brushing smoothly through the snowbank
    if (this.activeBallId === null) {
      const surfaceY = this.getSurfaceY(x);
      if (y >= surfaceY - 12 && y <= this.height && dist > 1.5) {
        this.plowSnow(x, 18, Math.min(1.6, dist * 0.08), dx);
        if (Math.random() < 0.65) {
          this.spawnPowder(x, Math.min(surfaceY + 4, y), 2, 0.65);
        }
      }
      this.lastDragX = x;
      this.lastDragY = y;
      return false;
    }

    const ball = this.balls.find((b) => b.id === this.activeBallId);
    if (!ball) {
      this.activeBallId = null;
      return false;
    }

    const targetX = x + this.dragOffsetX;
    const targetY = y + this.dragOffsetY;
    const surfaceY = this.getSurfaceY(targetX);

    ball.x = Math.max(ball.r + 6, Math.min(this.width - ball.r - 6, targetX));
    ball.angle += dx * 0.055;

    // Grow snowball continuously based on how far it is rolled across the snowbank!
    const rollingOnGround = targetY >= surfaceY - ball.r - 18;
    if (rollingOnGround && this.isRollingFromGround && dist > 0.5) {
      const maxBallR = this.width < 920 ? 30 : 38;
      ball.r = Math.min(maxBallR, ball.r + Math.abs(dx) * 0.088 + Math.abs(dy) * 0.025);
      ball.y = surfaceY - ball.r * 0.72;
      this.plowSnow(ball.x, ball.r * 1.15, Math.min(2.4, dist * 0.095), dx);
      if (Math.random() < 0.72) {
        this.spawnPowder(ball.x - Math.sign(dx) * ball.r * 0.6, surfaceY, 2, 0.8);
      }
    } else {
      // Lifting the snowball freely to place & stack on top of another snowball!
      this.isRollingFromGround = false;
      ball.y = Math.min(surfaceY - ball.r * 0.7, targetY);
    }

    ball.vx = dx * 12;
    ball.vy = dy * 10;
    this.lastDragX = x;
    this.lastDragY = y;
    return true;
  }

  public onPointerUp(): void {
    if (this.activeBallId === null) return;
    const ball = this.balls.find((b) => b.id === this.activeBallId);
    this.activeBallId = null;
    this.isRollingFromGround = false;
    if (!ball) return;

    // Helper: ensure Girl snowman stays strictly smaller than the Boy snowman (height & base)
    const enforceGirlSmallerThanBoy = (sm: Snowman, balls: Snowball[]) => {
      if (!sm.isGirl) return;
      const boy = this.snowmen.find((m) => !m.isGirl);
      if (!boy) return;
      const boyBaseR = boy.radii[0];
      const boyH = snowmanHeight(boy.radii);
      const girlBaseR = balls[0].r;
      const girlH = snowmanHeight(balls.map((b) => b.r));

      const maxBaseR = boyBaseR * 0.88;
      const maxH = boyH * 0.88;
      const ratioBase = girlBaseR > maxBaseR ? maxBaseR / girlBaseR : 1;
      const ratioH = girlH > maxH ? maxH / girlH : 1;
      const shrink = Math.min(ratioBase, ratioH);

      if (shrink < 1) {
        balls.forEach((b) => {
          b.r = Math.max(5.5, b.r * shrink);
        });
      }
    };

    // 1. Check if dropped on top of an existing snowman (2 -> 3 tiers upgrade!)
    for (const sm of this.snowmen) {
      if (sm.tiers >= 3) continue;
      const topBall = this.balls.find((b) => b.id === sm.ballIds[sm.ballIds.length - 1]);
      if (!topBall) continue;
      if (
        Math.abs(ball.x - topBall.x) < topBall.r + ball.r + 22 &&
        ball.y <= topBall.y + topBall.r * 0.8 &&
        ball.y >= topBall.y - topBall.r * 2.8 - ball.r
      ) {
        // Honor actual rolled size, constrained strictly smaller than the snowball underneath!
        const baseBall = this.balls.find((b) => b.id === sm.ballIds[0])!;
        const headR = Math.max(
          Math.max(5.5, topBall.r * 0.45),
          Math.min(ball.r, topBall.r * 0.84)
        );
        ball.r = headR;
        ball.x = sm.x;
        ball.grounded = true;
        ball.stackId = sm.id;
        ball.tier = 2;
        ball.bounce = 0.28;
        ball.vx = 0;
        ball.vy = 0;
        sm.ballIds.push(ball.id);
        sm.tiers = 3;

        const stackBalls = [baseBall, topBall, ball];
        enforceGirlSmallerThanBoy(sm, stackBalls);

        // Recompute positions cleanly from snowbank upward
        const surfaceY = this.getSurfaceY(sm.x);
        baseBall.y = surfaceY - baseBall.r * 0.74;
        topBall.y = baseBall.y - baseBall.r * 0.78 - topBall.r * 0.74;
        ball.y = topBall.y - topBall.r * 0.78 - ball.r * 0.74;
        sm.radii = stackBalls.map((b) => b.r);
        sm.scale = Math.max(0.45, baseBall.r / 22);

        this.spawnPowder(ball.x, ball.y + ball.r * 0.5, 18, 1.15, 'sparkle');
        chimes.playSnowmanBorn(sm.isGirl);
        return;
      }
    }

    // 2. Check if dropped on top of another free snowball -> creates a NEW Snowman!
    for (const other of this.balls) {
      if (other.id === ball.id || other.stackId !== null) continue;
      if (
        Math.abs(ball.x - other.x) < other.r + ball.r + 24 &&
        ball.y <= other.y + other.r * 0.65 &&
        ball.y >= other.y - other.r * 2.8 - ball.r
      ) {
        // First snowman is the Boy; next is a smaller Girl (strictly smaller than Boy!)
        const hasSnowman = this.snowmen.length > 0;
        const isGirl =
          hasSnowman &&
          this.snowmen.filter((m) => m.isGirl).length <
            this.snowmen.filter((m) => !m.isGirl).length;

        // Keep ACTUAL rolled snowball sizes, enforcing lower base > upper head!
        const baseR = Math.max(11, other.r);
        const topR = Math.max(
          Math.max(6.5, baseR * 0.44),
          Math.min(ball.r, baseR * 0.86)
        );

        other.r = baseR;
        ball.r = topR;

        const smId = this.nextId++;
        const sm: Snowman = {
          id: smId,
          x: other.x,
          isGirl,
          scale: Math.max(0.48, baseR / 22),
          tiers: 2,
          ballIds: [other.id, ball.id],
          bornAt: performance.now() / 1000,
          swayPhase: Math.random() * Math.PI * 2,
          radii: [other.r, ball.r],
        };

        // Ensure Girl snowman stays strictly smaller than the Boy snowman (even if rolled huge!)
        enforceGirlSmallerThanBoy(sm, [other, ball]);

        const surfaceY = this.getSurfaceY(other.x);
        other.y = surfaceY - other.r * 0.74;
        other.grounded = true;
        other.vx = 0;
        other.vy = 0;
        other.tier = 0;
        other.bounce = 0.16;
        other.stackId = smId;

        ball.x = other.x;
        ball.y = other.y - other.r * 0.78 - ball.r * 0.74;
        ball.grounded = true;
        ball.vx = 0;
        ball.vy = 0;
        ball.tier = 1;
        ball.bounce = 0.32;
        ball.stackId = smId;

        sm.radii = [other.r, ball.r];
        sm.scale = Math.max(0.48, other.r / 22);
        this.snowmen.push(sm);

        this.spawnPowder(ball.x, ball.y + ball.r * 0.5, 22, 1.15, 'sparkle');
        chimes.playSnowmanBorn(isGirl);
        return;
      }
    }

    // Keep loose ball count tidy (recycle oldest unstacked ball if > 8 loose)
    const loose = this.balls.filter((b) => b.stackId === null);
    if (loose.length > 8) {
      const oldest = loose[0];
      this.balls = this.balls.filter((b) => b.id !== oldest.id);
    }
  }

  public isDraggingBall(): boolean {
    return this.activeBallId !== null;
  }

  public getSnowmenCount(): number {
    return this.snowmen.length;
  }

  public update(dt: number, time: number) {
    // 1. Gentle angle-of-repose snow diffusion smoothing + visible ambient accumulation
    this.accumulateAmbient(dt, time);
    for (let pass = 0; pass < 1; pass++) {
      for (let i = 1; i < this.cols - 1; i++) {
        const diffL = this.heights[i] - this.heights[i - 1];
        const diffR = this.heights[i] - this.heights[i + 1];
        if (diffL > 3.2) {
          const shift = (diffL - 3.2) * 0.16;
          this.heights[i] -= shift;
          this.heights[i - 1] += shift;
        }
        if (diffR > 3.2) {
          const shift = (diffR - 3.2) * 0.16;
          this.heights[i] -= shift;
          this.heights[i + 1] += shift;
        }
      }
    }

    // 2. Gravity & snowbank settling for loose snowballs
    for (const b of this.balls) {
      if (b.bounce > 0) {
        b.bounce = Math.max(0, b.bounce - dt * 1.45);
      }
      if (b.id === this.activeBallId || b.stackId !== null) continue;

      const surfaceY = this.getSurfaceY(b.x);
      const restY = surfaceY - b.r * 0.72;
      if (b.y < restY - 0.5 || b.vy < 0) {
        b.vy += 680 * dt;
        b.x += b.vx * dt * 0.35;
        b.y += b.vy * dt;
        b.vx *= Math.pow(0.25, dt);
        if (b.y >= restY) {
          b.y = restY;
          if (Math.abs(b.vy) > 90) {
            this.spawnPowder(b.x, surfaceY, 6, 0.7);
            b.bounce = 0.2;
          }
          b.vy = 0;
          b.vx = 0;
          b.grounded = true;
        }
      } else {
        b.y += (restY - b.y) * Math.min(1, dt * 8);
      }
      b.x = Math.max(b.r + 8, Math.min(this.width - b.r - 8, b.x));
    }

    // Keep snowmen gently nestled on top of the accumulating snowbank!
    for (const sm of this.snowmen) {
      const surfaceY = this.getSurfaceY(sm.x);
      let cursorY = surfaceY;
      sm.ballIds.forEach((id, idx) => {
        const b = this.balls.find((item) => item.id === id);
        if (!b) return;
        const targetY = idx === 0 ? cursorY - b.r * 0.74 : cursorY - b.r * 0.74;
        b.y += (targetY - b.y) * Math.min(1, dt * 8);
        cursorY = b.y - b.r * 0.78;
      });
    }

    // 3. Cute floating golden-rose heart between the Boy & Girl Snowman!
    const hasBoy = this.snowmen.some((m) => !m.isGirl);
    const hasGirl = this.snowmen.some((m) => m.isGirl);
    if (hasBoy && hasGirl) {
      this.heartTimer -= dt;
      if (this.heartTimer <= 0) {
        this.heartTimer = 2.6 + Math.random() * 1.4;
        const boy = this.snowmen.find((m) => !m.isGirl)!;
        const girl = this.snowmen.find((m) => m.isGirl)!;
        const midX = (boy.x + girl.x) / 2;
        const midY = this.getSurfaceY(midX) - 96;
        this.puffs.push({
          x: midX + (Math.random() - 0.5) * 14,
          y: midY,
          vx: Math.sin(time) * 8,
          vy: -24 - Math.random() * 10,
          r: 6 + Math.random() * 2,
          life: 0,
          maxLife: 2.3,
          kind: 'heart',
          color: '#ff9fc2',
        });
      }
    }

    // 4. Update powder puffs & floating hearts
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.puffs.splice(i, 1);
        continue;
      }
      if (p.kind !== 'heart') {
        p.vy += 120 * dt;
      } else {
        p.vx = Math.sin(time * 3 + i) * 14;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  /** Draw softly shaded 3D-like snowball sphere with moonlight rim & cool blue AO */
  private drawShadedSnowball(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    angle: number,
    bounce: number
  ) {
    ctx.save();
    ctx.translate(x, y);
    const sx = 1 + Math.sin(bounce * Math.PI) * 0.14;
    const sy = 1 - Math.sin(bounce * Math.PI) * 0.12;
    ctx.scale(sx, sy);

    // Subtle soft ambient occlusion shadow right beneath ball
    const ao = ctx.createRadialGradient(0, r * 0.78, 1, 0, r * 0.78, r * 1.15);
    ao.addColorStop(0, 'rgba(8, 18, 42, 0.42)');
    ao.addColorStop(1, 'rgba(8, 18, 42, 0)');
    ctx.fillStyle = ao;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.78, r * 1.08, r * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3D sphere shading (moonlit top-left cream highlight → ice-blue underside shadow)
    const grad = ctx.createRadialGradient(-r * 0.32, -r * 0.34, r * 0.08, 0, 0, r * 1.04);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.45, '#eaf2ff');
    grad.addColorStop(0.78, '#b8cde8');
    grad.addColorStop(1, '#7c99be');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    // Delicate rotating snow-fleck speckles so rolling feels genuinely physical
    ctx.rotate(angle);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + 0.3;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.48, Math.sin(a) * r * 0.48, Math.max(0.9, r * 0.06), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawSnowmanOutfit(
    ctx: CanvasRenderingContext2D,
    sm: Snowman,
    time: number
  ) {
    const balls = sm.ballIds
      .map((id) => this.balls.find((b) => b.id === id))
      .filter((b): b is Snowball => Boolean(b));
    if (balls.length < 2) return;

    const head = balls[balls.length - 1];
    const body = balls[balls.length - 2];
    const bottom = balls[0];
    const s = sm.scale;
    const flutter = Math.sin(time * 2.8 + sm.swayPhase) * 3.5 * s;

    ctx.save();

    // 1. Stick arms poking warmly from the sides of the body
    ctx.strokeStyle = '#4e3526';
    ctx.lineWidth = Math.max(1.8, 2.3 * s);
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      const ax = body.x + side * body.r * 0.85;
      const ay = body.y - body.r * 0.1;
      const endX = ax + side * 18 * s;
      const endY = ay - (sm.isGirl ? 11 : 14) * s + Math.sin(time * 1.4 + sm.swayPhase) * side * 1.5;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(endX, endY);
      ctx.moveTo(endX - side * 5 * s, endY + 2 * s);
      ctx.lineTo(endX + side * 2 * s, endY - 5 * s);
      ctx.stroke();
    }

    // 2. Buttons down belly
    if (sm.isGirl) {
      // Cute rose-pink berry/heart buttons
      ctx.fillStyle = '#ff7da8';
      for (const b of [body, ...(sm.tiers === 3 ? [bottom] : [])]) {
        const count = b === body ? 2 : 1;
        for (let k = 0; k < count; k++) {
          const by = b.y + (k - (count - 1) * 0.5) * 7.5 * s + 1.5 * s;
          ctx.beginPath();
          ctx.arc(b.x, by, 2.1 * s, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else {
      ctx.fillStyle = '#1d222e';
      for (const b of [body, ...(sm.tiers === 3 ? [bottom] : [])]) {
        const count = b === body ? 2 : 2;
        for (let k = 0; k < count; k++) {
          const by = b.y + (k - 0.5) * 7.5 * s;
          ctx.beginPath();
          ctx.arc(b.x, by, 2.1 * s, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 3. Cozy knitted scarf wrapped around neck with fluttering tails!
    const scarfY = head.y + head.r * 0.72;
    const scarfColor = sm.isGirl ? '#f58db2' : '#c93842';
    const scarfStripe = sm.isGirl ? '#ffd9e8' : '#ffe4a8';
    ctx.fillStyle = scarfColor;
    ctx.beginPath();
    ctx.roundRect(head.x - head.r * 0.96, scarfY - 3.6 * s, head.r * 1.92, 7.2 * s, 4 * s);
    ctx.fill();
    // Fluttering tail
    ctx.beginPath();
    ctx.moveTo(head.x + head.r * 0.35, scarfY + 1 * s);
    ctx.quadraticCurveTo(
      head.x + head.r * 0.75 + flutter,
      scarfY + 9 * s,
      head.x + head.r * 0.55 + flutter * 1.35,
      scarfY + 16 * s
    );
    ctx.lineTo(head.x + head.r * 0.15 + flutter * 1.15, scarfY + 15 * s);
    ctx.quadraticCurveTo(head.x + head.r * 0.28, scarfY + 8 * s, head.x + head.r * 0.05, scarfY + 2 * s);
    ctx.closePath();
    ctx.fill();
    // Scarf stripe accent
    ctx.fillStyle = scarfStripe;
    ctx.fillRect(head.x - head.r * 0.85, scarfY - 1 * s, head.r * 1.7, 1.8 * s);

    // 4. Face: coal eyes, eyelashes (for girl!), rosy blush, carrot nose, smile pebbles
    const eyeY = head.y - head.r * 0.2;
    const eyeDX = head.r * 0.32;
    ctx.fillStyle = '#1b202c';
    ctx.beginPath();
    ctx.arc(head.x - eyeDX, eyeY, Math.max(1.5, 2.0 * s), 0, Math.PI * 2);
    ctx.arc(head.x + eyeDX, eyeY, Math.max(1.5, 2.0 * s), 0, Math.PI * 2);
    ctx.fill();

    if (sm.isGirl) {
      // Cute dainty eyelashes + rosy blushing cheeks!
      ctx.strokeStyle = '#1b202c';
      ctx.lineWidth = 1.2 * s;
      for (const side of [-1, 1]) {
        const ex = head.x + side * eyeDX;
        ctx.beginPath();
        ctx.moveTo(ex + side * 1.4 * s, eyeY - 1.4 * s);
        ctx.lineTo(ex + side * 3.6 * s, eyeY - 3.0 * s);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255, 130, 170, 0.55)';
      ctx.beginPath();
      ctx.ellipse(head.x - head.r * 0.48, head.y + head.r * 0.08, 3.6 * s, 2.2 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(head.x + head.r * 0.48, head.y + head.r * 0.08, 3.6 * s, 2.2 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bright orange carrot nose
    ctx.fillStyle = '#ff8c2e';
    ctx.beginPath();
    ctx.moveTo(head.x, head.y - head.r * 0.02);
    ctx.lineTo(head.x + (sm.isGirl ? -1 : 1) * head.r * 0.72, head.y + head.r * 0.08);
    ctx.lineTo(head.x, head.y + head.r * 0.2);
    ctx.closePath();
    ctx.fill();

    // Sweet smile pebbles
    ctx.fillStyle = '#1b202c';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.arc(
        head.x + i * 2.8 * s,
        head.y + head.r * 0.34 - (4 - i * i) * 0.3 * s * -1,
        Math.max(0.85, 1.05 * s),
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    // 5. Hat! Boy gets classic dark top hat + red holly band; Girl gets cute pink knitted beanie + pom-pom + bow!
    const hatY = head.y - head.r * 0.78;
    if (sm.isGirl) {
      // Soft rose-pink knitted beanie dome
      const beanieGrad = ctx.createLinearGradient(head.x - head.r, hatY - 12 * s, head.x + head.r, hatY + 4 * s);
      beanieGrad.addColorStop(0, '#ffaec9');
      beanieGrad.addColorStop(1, '#e06d95');
      ctx.fillStyle = beanieGrad;
      ctx.beginPath();
      ctx.arc(head.x, hatY + 2 * s, head.r * 0.88, Math.PI, 0);
      ctx.closePath();
      ctx.fill();

      // Fluffy cream brim cuff
      ctx.fillStyle = '#fff5f8';
      ctx.beginPath();
      ctx.roundRect(head.x - head.r * 0.96, hatY - 1.5 * s, head.r * 1.92, 6.2 * s, 3.2 * s);
      ctx.fill();

      // Fluffy white pom-pom on top
      ctx.fillStyle = '#fff9fb';
      ctx.beginPath();
      ctx.arc(head.x, hatY - head.r * 0.96, 4.6 * s, 0, Math.PI * 2);
      ctx.fill();

      // Dainty little side pink ribbon bow!
      const bx = head.x - head.r * 0.62;
      const by = hatY + 1.5 * s;
      ctx.fillStyle = '#ff6b9d';
      ctx.beginPath();
      ctx.ellipse(bx - 3.6 * s, by, 3.6 * s, 2.3 * s, -0.3, 0, Math.PI * 2);
      ctx.ellipse(bx + 3.6 * s, by, 3.6 * s, 2.3 * s, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd6e6';
      ctx.beginPath();
      ctx.arc(bx, by, 1.8 * s, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Classic dapper dark top hat + crimson band + tiny holly leaf & berry!
      ctx.fillStyle = '#181e2c';
      ctx.beginPath();
      ctx.roundRect(head.x - head.r * 1.12, hatY - 2 * s, head.r * 2.24, 4.4 * s, 2 * s);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(head.x - head.r * 0.68, hatY - 18 * s, head.r * 1.36, 17 * s, 3 * s);
      ctx.fill();
      // Festive crimson ribbon band
      ctx.fillStyle = '#c93842';
      ctx.fillRect(head.x - head.r * 0.68, hatY - 6 * s, head.r * 1.36, 4 * s);
      // Tiny holly berries
      ctx.fillStyle = '#409e68';
      ctx.beginPath();
      ctx.ellipse(head.x + head.r * 0.42, hatY - 5 * s, 3.6 * s, 1.8 * s, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff4b5c';
      ctx.beginPath();
      ctx.arc(head.x + head.r * 0.25, hatY - 4.2 * s, 1.6 * s, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  public render(ctx: CanvasRenderingContext2D, time: number, cabinScreenX?: number) {
    // 1. Render accumulated snow heightfield with rich moonlit shading + cabin warm glow!
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, this.height);
    for (let i = 0; i < this.cols; i++) {
      const x = (i / (this.cols - 1)) * this.width;
      const y = this.height - this.heights[i];
      if (i === 0) ctx.lineTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.lineTo(this.width, this.height);
    ctx.closePath();

    const bankGrad = ctx.createLinearGradient(0, this.height - 86, 0, this.height);
    bankGrad.addColorStop(0, '#eef5ff');
    bankGrad.addColorStop(0.28, '#c5d7ef');
    bankGrad.addColorStop(0.7, '#7d98bc');
    bankGrad.addColorStop(1, '#3d5678');
    ctx.fillStyle = bankGrad;
    ctx.fill();

    // Soft warm cottage window light pool spilled broadly onto the accumulating snowbank!
    if (typeof cabinScreenX === 'number') {
      const warmGlow = ctx.createRadialGradient(
        cabinScreenX,
        this.height - 46,
        12,
        cabinScreenX,
        this.height - 16,
        245
      );
      warmGlow.addColorStop(0, 'rgba(255, 204, 118, 0.42)');
      warmGlow.addColorStop(0.45, 'rgba(255, 174, 84, 0.16)');
      warmGlow.addColorStop(1, 'rgba(255, 174, 84, 0)');
      ctx.fillStyle = warmGlow;
      ctx.fill();
    }

    // Crisp moonlit frost crust rim along top of snowbank
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i < this.cols; i++) {
      const x = (i / (this.cols - 1)) * this.width;
      const y = this.height - this.heights[i] + 0.5;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Delicate glittering snow crystal sparkles across the fresh snowbank!
    for (const g of this.glints) {
      const gx = g.u * this.width;
      const gy = this.getSurfaceY(gx) + 6 + (g.phase * 2.5) % 18;
      if (gy >= this.height - 4) continue;
      const twinkle = Math.max(0, Math.sin(time * g.speed + g.phase));
      if (twinkle < 0.55) continue;
      const a = (twinkle - 0.55) / 0.45;
      ctx.fillStyle = `rgba(255, 255, 255, ${a * 0.85})`;
      ctx.beginPath();
      ctx.arc(gx, gy, g.size * a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 2. Draw all snowballs (bottom tier → top tier so stacked snowmen look properly layered)
    const sortedBalls = [...this.balls].sort((a, b) => a.tier - b.tier);
    for (const b of sortedBalls) {
      this.drawShadedSnowball(ctx, b.x, b.y, b.r, b.angle, b.bounce);
    }

    // 3. Draw charming outfits on all completed Boy & Girl snowmen!
    for (const sm of this.snowmen) {
      this.drawSnowmanOutfit(ctx, sm, time);
    }

    // 4. Draw flying snow powder puffs, sparkles & tiny drifting hearts!
    for (const p of this.puffs) {
      const frac = p.life / p.maxLife;
      const a = 1 - frac;
      ctx.save();
      ctx.globalAlpha = a * 0.92;
      if (p.kind === 'heart') {
        ctx.translate(p.x, p.y);
        ctx.scale(p.r / 10, p.r / 10);
        ctx.fillStyle = p.color ?? '#ff9fc2';
        ctx.shadowColor = '#ff8fb8';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.moveTo(0, 6);
        ctx.bezierCurveTo(-12, -2, -12, -14, 0, -6);
        ctx.bezierCurveTo(12, -14, 12, -2, 0, 6);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color ?? '#ffffff';
        if (p.kind === 'sparkle') {
          ctx.shadowColor = '#ffe6a3';
          ctx.shadowBlur = 8;
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (1 - frac * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }
}
