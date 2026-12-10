import {
  ISLANDS, SHIP_COLORS, WORLD_RADIUS, emptyInput,
  type Cannonball, type Chest, type Difficulty, type GameEvent, type GameMode,
  type GameSnapshot, type GameStatus, type PlayerInput, type ShipState, type Vec2,
} from './types.ts';

const TAU = Math.PI * 2;
const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.z - b.z);
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const angleDelta = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export interface SimulationOptions {
  mode?: GameMode;
  difficulty?: Difficulty;
  duration?: number;
  roomCode?: string;
  seed?: number;
}

/** Authoritative, renderer-independent naval combat rules shared by Node and browsers. */
export class GameSimulation {
  mode: GameMode;
  difficulty: Difficulty;
  roomCode: string;
  duration: number;
  timeLeft: number;
  status: GameStatus = 'playing';
  ships: ShipState[] = [];
  cannonballs: Cannonball[] = [];
  chests: Chest[] = [];
  events: GameEvent[] = [];
  inputs = new Map<string, PlayerInput>();
  stormRadius = WORLD_RADIUS;
  winners: string[] = [];
  private nextId = 1;
  private eventId = 1;
  private randomState: number;
  private chestTimer = 0;

  constructor(options: SimulationOptions = {}) {
    this.mode = options.mode ?? 'free';
    this.difficulty = options.difficulty ?? 'normal';
    this.duration = options.duration ?? 180;
    this.timeLeft = this.duration;
    this.roomCode = options.roomCode ?? 'SOLO';
    this.randomState = options.seed ?? 73421;
    this.chestTimer = this.mode === 'treasure' ? 2 : 8;
  }

  private random() {
    this.randomState = (this.randomState * 1664525 + 1013904223) >>> 0;
    return this.randomState / 4294967296;
  }

  private makeShip(name: string, isBot: boolean, index: number): ShipState {
    const angle = (index / 6) * TAU + 0.25;
    const radius = 92;
    return {
      id: `ship-${this.nextId++}`, name, isBot, connected: true,
      position: { x: Math.sin(angle) * radius, z: Math.cos(angle) * radius },
      heading: angle + Math.PI, speed: 0, hp: 100, maxHp: 100, score: 0, kills: 0,
      reloadLeft: 0, reloadRight: 0, reloadForward: 0, boostCooldown: 0, boostTime: 0,
      repairCooldown: 0, supplies: 1, respawn: 0, color: SHIP_COLORS[index % SHIP_COLORS.length],
    };
  }

  addPlayer(name: string, isBot = false) {
    let ship: ShipState | undefined;
    if (!isBot) ship = this.ships.find(s => s.isBot);
    if (ship) {
      ship.name = name.slice(0, 16) || 'Captain';
      ship.isBot = false;
      ship.connected = true;
    } else {
      ship = this.makeShip(name.slice(0, 16) || 'Captain', isBot, this.ships.length);
      this.ships.push(ship);
    }
    this.inputs.set(ship.id, emptyInput());
    return ship;
  }

  fillBots(target = 6) {
    const names = ['黑鳍 · Blackfin', '海盐 · Seasalt', '夜莺 · Nightingale', '红潮 · Redtide', '信天翁 · Albatross', '北风 · Northwind'];
    while (this.ships.length < target) this.addPlayer(names[this.ships.length % names.length], true);
  }

  setConnected(id: string, connected: boolean) {
    const ship = this.ships.find(s => s.id === id);
    if (!ship) return;
    ship.connected = connected;
    if (!connected) {
      ship.isBot = true;
      ship.name = '幽灵船长 · Ghost';
      this.inputs.set(id, emptyInput());
    }
  }

  setInput(id: string, input: PlayerInput) { this.inputs.set(id, input); }

  private emit(kind: GameEvent['kind'], position: Vec2, shipId?: string) {
    this.events.push({ id: this.eventId++, kind, position: { ...position }, shipId });
  }

  private safeSpawn(ship: ShipState) {
    for (let attempt = 0; attempt < 12; attempt++) {
      const angle = this.random() * TAU;
      const radius = 85 + this.random() * 28;
      ship.position = { x: Math.sin(angle) * radius, z: Math.cos(angle) * radius };
      if (ISLANDS.every(i => distance(ship.position, i.position) > i.radius + 10)) break;
    }
    ship.heading = Math.atan2(-ship.position.x, -ship.position.z);
    ship.speed = 0; ship.hp = ship.maxHp; ship.respawn = 0;
    ship.reloadLeft = 1; ship.reloadRight = 1; ship.reloadForward = 1; ship.supplies = Math.max(1, ship.supplies);
  }

  private spawnChest() {
    if (this.chests.length >= (this.mode === 'treasure' ? 12 : 5)) return;
    for (let n = 0; n < 12; n++) {
      const angle = this.random() * TAU;
      const radius = 18 + this.random() * 105;
      const position = { x: Math.sin(angle) * radius, z: Math.cos(angle) * radius };
      if (ISLANDS.every(i => distance(position, i.position) > i.radius + 5)) {
        this.chests.push({ id: `chest-${this.nextId++}`, position });
        break;
      }
    }
  }

  private fire(ship: ShipState, side: 'left' | 'right' | 'forward') {
    if (side === 'forward') {
      if (ship.reloadForward > 0 || ship.respawn > 0) return;
      ship.reloadForward = 3.5;
      const accuracy = this.difficulty === 'easy' ? 0.14 : this.difficulty === 'hard' ? 0.05 : 0.09;
      for (let i = 0; i < 3; i++) {
        const spread = (this.random() - 0.5) * (ship.isBot ? accuracy : 0.1);
        const angle = ship.heading + spread;
        this.cannonballs.push({
          id: `ball-${this.nextId++}`, ownerId: ship.id,
          position: { x: ship.position.x + Math.sin(ship.heading) * 4.6, z: ship.position.z + Math.cos(ship.heading) * 4.6 },
          velocity: { x: Math.sin(angle) * 48, z: Math.cos(angle) * 48 }, life: 1.45,
        });
      }
      this.emit('cannon', { x: ship.position.x + Math.sin(ship.heading) * 5, z: ship.position.z + Math.cos(ship.heading) * 5 }, ship.id);
      return;
    }
    const key = side === 'left' ? 'reloadLeft' : 'reloadRight';
    if (ship[key] > 0 || ship.respawn > 0) return;
    ship[key] = 3;
    // 约定：heading 增大 = 左舵（船头转向屏幕左 / 世界 +X）。
    // 因此左舷在世界 +X 侧、右舷在世界 -X 侧，与相机里看到的左右一致。
    const sign = side === 'left' ? 1 : -1;
    const sideX = Math.cos(ship.heading) * sign;
    const sideZ = -Math.sin(ship.heading) * sign;
    const accuracy = this.difficulty === 'easy' ? 0.16 : this.difficulty === 'hard' ? 0.055 : 0.1;
    for (let i = 0; i < 5; i++) {
      const spread = (this.random() - 0.5) * (ship.isBot ? accuracy * 2 : 0.14);
      const angle = ship.heading + sign * Math.PI / 2 + spread;
      const forwardOffset = (i - 2) * 1.35;
      this.cannonballs.push({
        id: `ball-${this.nextId++}`, ownerId: ship.id,
        position: { x: ship.position.x + sideX * 2.3 + Math.sin(ship.heading) * forwardOffset, z: ship.position.z + sideZ * 2.3 + Math.cos(ship.heading) * forwardOffset },
        velocity: { x: Math.sin(angle) * 48, z: Math.cos(angle) * 48 }, life: 1.45,
      });
    }
    this.emit('cannon', { x: ship.position.x + sideX * 2.5, z: ship.position.z + sideZ * 2.5 }, ship.id);
  }

  private botInput(ship: ShipState): PlayerInput {
    const input = emptyInput();
    const enemies = this.ships.filter(s => s.id !== ship.id && s.respawn <= 0);
    if (!enemies.length) return input;
    const target = enemies.reduce((a, b) => distance(ship.position, a.position) < distance(ship.position, b.position) ? a : b);
    const dx = target.position.x - ship.position.x;
    const dz = target.position.z - ship.position.z;
    const dist = Math.hypot(dx, dz);
    const bearing = Math.atan2(dx, dz);
    // 目标位于 heading + 90°（世界 +X / 屏幕左）时用左舷，反之用右舷。
    const side = Math.sin(bearing - ship.heading) > 0 ? 'left' : 'right';
    // Steer to put the enemy abeam, while keeping a useful firing distance.
    const desired = dist > 49 ? bearing : bearing + (side === 'left' ? -Math.PI / 2 : Math.PI / 2);
    let avoidance = 0;
    for (const island of ISLANDS) {
      const d = distance(ship.position, island.position);
      if (d < island.radius + 18) avoidance += angleDelta(bearing, Math.atan2(ship.position.x - island.position.x, ship.position.z - island.position.z)) * 0.55;
    }
    input.turn = clamp(angleDelta(ship.heading, desired) * 1.1 + avoidance, -1, 1);
    input.forward = dist < 15 ? 0.35 : 1;
    if (dist < 64 && Math.abs(Math.abs(angleDelta(ship.heading, bearing)) - Math.PI / 2) < 0.48) {
      if (side === 'right') input.fireRight = true; else input.fireLeft = true;
    }
    if (dist < 66 && Math.abs(angleDelta(ship.heading, bearing)) < 0.35) input.fireForward = true;
    if (ship.hp < 48 && ship.supplies > 0) input.repair = true;
    if (dist > 85) input.boost = true;
    // Treasure hunters occasionally divert to a nearby chest.
    if (this.mode === 'treasure' && this.chests.length && this.random() < 0.012) {
      const chest = this.chests.reduce((a, b) => distance(ship.position, a.position) < distance(ship.position, b.position) ? a : b);
      input.drag = chest.position;
      input.forward = 0;
    }
    return input;
  }

  private updateShip(ship: ShipState, input: PlayerInput, dt: number) {
    ship.reloadLeft = Math.max(0, ship.reloadLeft - dt);
    ship.reloadRight = Math.max(0, ship.reloadRight - dt);
    ship.reloadForward = Math.max(0, ship.reloadForward - dt);
    ship.boostCooldown = Math.max(0, ship.boostCooldown - dt);
    ship.repairCooldown = Math.max(0, ship.repairCooldown - dt);
    ship.boostTime = Math.max(0, ship.boostTime - dt);
    if (ship.respawn > 0) {
      ship.respawn -= dt;
      if (ship.respawn <= 0) this.safeSpawn(ship);
      return;
    }
    if (input.stop) { ship.speed = 0; input.stop = false; }
    if (input.boost && ship.boostCooldown <= 0) { ship.boostTime = 1.35; ship.boostCooldown = 6; }
    if (input.repair && ship.repairCooldown <= 0 && ship.supplies > 0 && ship.hp < ship.maxHp) {
      ship.supplies--; ship.hp = Math.min(ship.maxHp, ship.hp + 38); ship.repairCooldown = 12;
      this.emit('repair', ship.position, ship.id);
    }
    const maxSpeed = ship.boostTime > 0 ? 23 : 13;
    if (input.drag) {
      const dx = input.drag.x - ship.position.x;
      const dz = input.drag.z - ship.position.z;
      if (Math.hypot(dx, dz) > 0.35) {
        const desired = Math.atan2(dx, dz);
        ship.heading += clamp(angleDelta(ship.heading, desired), -4.2 * dt, 4.2 * dt);
        ship.speed += (maxSpeed - ship.speed) * Math.min(1, dt * 10);
      } else ship.speed *= Math.max(0, 1 - dt * 14);
    } else {
      ship.speed += (clamp(input.forward, -0.45, 1) * maxSpeed - ship.speed) * Math.min(1, dt * 3.4);
      // turn > 0 = 左舵：heading 增大，船头转向屏幕左。低速也保留可观的舵效，掉头更利落。
      const steering = 1.2 + Math.min(1, Math.abs(ship.speed) / 9) * 1.25;
      ship.heading += clamp(input.turn, -1, 1) * steering * dt * (ship.speed < 0 ? -1 : 1);
    }
    const previous = { ...ship.position };
    ship.position.x += Math.sin(ship.heading) * ship.speed * dt;
    ship.position.z += Math.cos(ship.heading) * ship.speed * dt;
    const radius = Math.hypot(ship.position.x, ship.position.z);
    if (radius > WORLD_RADIUS) {
      const scale = WORLD_RADIUS / radius;
      ship.position.x *= scale; ship.position.z *= scale; ship.speed *= 0.35;
    }
    for (const island of ISLANDS) {
      const d = distance(ship.position, island.position);
      if (d < island.radius + 3.4) {
        const nx = (ship.position.x - island.position.x) / Math.max(d, 0.01);
        const nz = (ship.position.z - island.position.z) / Math.max(d, 0.01);
        ship.position.x = island.position.x + nx * (island.radius + 3.4);
        ship.position.z = island.position.z + nz * (island.radius + 3.4);
        ship.speed *= 0.2;
        if (distance(previous, ship.position) > 2) ship.position = previous;
      }
    }
    if (input.fireLeft) this.fire(ship, 'left');
    if (input.fireRight) this.fire(ship, 'right');
    if (input.fireForward) this.fire(ship, 'forward');
  }

  private damage(ship: ShipState, amount: number, attacker?: string) {
    if (ship.respawn > 0 || this.status === 'ended') return;
    ship.hp -= amount;
    if (attacker) ship.lastHitBy = attacker;
    if (ship.hp <= 0) {
      ship.hp = 0; ship.respawn = 5; ship.speed = 0;
      const killer = this.ships.find(s => s.id === ship.lastHitBy);
      if (killer && killer.id !== ship.id) { killer.score += 100; killer.kills++; }
      this.emit('sink', ship.position, ship.id);
      delete ship.lastHitBy;
    }
  }

  step(dt: number) {
    if (this.status === 'ended') return;
    dt = Math.min(dt, 0.1);
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    this.chestTimer -= dt;
    if (this.chestTimer <= 0) {
      this.spawnChest();
      this.chestTimer = this.mode === 'treasure' ? 4 : 11;
    }
    if (this.mode === 'storm') this.stormRadius = Math.max(48, WORLD_RADIUS - (this.duration - this.timeLeft) * 0.48);
    for (const ship of this.ships) {
      const input = ship.isBot ? this.botInput(ship) : (this.inputs.get(ship.id) ?? emptyInput());
      this.updateShip(ship, input, dt);
      if (this.mode === 'storm' && ship.respawn <= 0 && Math.hypot(ship.position.x, ship.position.z) > this.stormRadius) {
        this.damage(ship, 4.5 * dt);
      }
    }
    // Soft ship-to-ship collisions.
    for (let i = 0; i < this.ships.length; i++) for (let j = i + 1; j < this.ships.length; j++) {
      const a = this.ships[i], b = this.ships[j];
      if (a.respawn > 0 || b.respawn > 0) continue;
      const d = distance(a.position, b.position);
      if (d < 5 && d > 0.01) {
        const push = (5 - d) / 2, nx = (b.position.x - a.position.x) / d, nz = (b.position.z - a.position.z) / d;
        a.position.x -= nx * push; a.position.z -= nz * push;
        b.position.x += nx * push; b.position.z += nz * push;
        a.speed *= 0.7; b.speed *= 0.7;
      }
    }
    for (const ball of this.cannonballs) {
      ball.position.x += ball.velocity.x * dt;
      ball.position.z += ball.velocity.z * dt;
      ball.life -= dt;
      if (ISLANDS.some(i => distance(ball.position, i.position) < i.radius)) {
        ball.life = 0; this.emit('splash', ball.position); continue;
      }
      for (const ship of this.ships) {
        if (ship.id === ball.ownerId || ship.respawn > 0) continue;
        if (distance(ball.position, ship.position) < 3.1) {
          ball.life = 0; this.damage(ship, 18, ball.ownerId); this.emit('hit', ball.position, ship.id); break;
        }
      }
    }
    this.cannonballs = this.cannonballs.filter(b => b.life > 0);
    for (const ship of this.ships) {
      if (ship.respawn > 0) continue;
      const index = this.chests.findIndex(c => distance(c.position, ship.position) < 4.6);
      if (index >= 0) {
        const chest = this.chests[index];
        ship.score += 35; ship.supplies = Math.min(3, ship.supplies + 1);
        this.emit('pickup', chest.position, ship.id); this.chests.splice(index, 1);
      }
    }
    if (this.timeLeft <= 0) this.endMatch();
  }

  endMatch() {
    if (this.status === 'ended') return;
    this.status = 'ended'; this.timeLeft = 0;
    const best = Math.max(...this.ships.map(s => s.score), 0);
    this.winners = this.ships.filter(s => s.score === best).map(s => s.id);
  }

  consumeEvents() { const events = this.events; this.events = []; return events; }

  snapshot(includeEvents = true): GameSnapshot {
    return {
      roomCode: this.roomCode, mode: this.mode, difficulty: this.difficulty, status: this.status,
      timeLeft: this.timeLeft, ships: this.ships, cannonballs: this.cannonballs, chests: this.chests,
      stormRadius: this.stormRadius,       events: includeEvents ? this.consumeEvents() : [], winners: this.winners,
      serverTime: Date.now(),
    };
  }
}

/** 舰炮有效射程：弹速 48 × 存留 1.45s。 */
export const CANNON_RANGE = 69.6;
export type GunSide = 'left' | 'right' | 'forward';
export interface AimSolution {
  side: GunSide;
  ready: boolean;
  reload: number;
  /** 准星落点；锁定敌船时吸附到船身。 */
  point: Vec2;
  targetId: string | null;
  targetName: string | null;
  distance: number;
  locked: boolean;
}

/** 返回某炮口在世界坐标里的射击方向。left = 屏幕左（世界 +X 侧），right = 屏幕右。 */
export function gunDirection(heading: number, side: GunSide): Vec2 {
  if (side === 'forward') return { x: Math.sin(heading), z: Math.cos(heading) };
  const sign = side === 'left' ? 1 : -1;
  return { x: Math.cos(heading) * sign, z: -Math.sin(heading) * sign };
}

/**
 * 为左舷 / 舰艏 / 右舷解算瞄准点：若该方向上有敌船进入命中锥，
 * 准星就吸附到那艘船并标记为锁定，否则落在理论最大射程处。
 * 客户端 HUD 与 3D 场景共用，保证两边判断完全一致。
 */
export function solveAim(snapshot: GameSnapshot, playerId: string): AimSolution[] | null {
  const own = snapshot.ships.find(s => s.id === playerId);
  if (!own || own.respawn > 0 || snapshot.status === 'ended') return null;
  return (['left', 'forward', 'right'] as GunSide[]).map(side => {
    const dir = gunDirection(own.heading, side);
    const dirBearing = Math.atan2(dir.x, dir.z);
    const reload = side === 'left' ? own.reloadLeft : side === 'right' ? own.reloadRight : own.reloadForward;
    let best: { ship: ShipState; dist: number; off: number } | null = null;
    for (const other of snapshot.ships) {
      if (other.id === own.id || other.respawn > 0) continue;
      const dx = other.position.x - own.position.x, dz = other.position.z - own.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > CANNON_RANGE || dist < 1) continue;
      const off = Math.abs(angleDelta(dirBearing, Math.atan2(dx, dz)));
      // 命中半径 3.1，再给齐射散布留一点宽容。
      if (off > Math.atan2(4.4, dist) + 0.015) continue;
      if (!best || off < best.off) best = { ship: other, dist, off };
    }
    return {
      side, ready: reload <= 0, reload,
      point: best ? { ...best.ship.position } : { x: own.position.x + dir.x * CANNON_RANGE, z: own.position.z + dir.z * CANNON_RANGE },
      targetId: best?.ship.id ?? null,
      targetName: best?.ship.name ?? null,
      distance: best ? best.dist : CANNON_RANGE,
      locked: !!best,
    };
  });
}
