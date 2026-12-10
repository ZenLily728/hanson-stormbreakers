export type GameMode = 'free' | 'storm' | 'treasure';
export type Difficulty = 'easy' | 'normal' | 'hard';
export type GameStatus = 'playing' | 'ended';
export interface Vec2 { x: number; z: number }
export interface PlayerInput {
  forward: number;
  turn: number;
  fireLeft: boolean;
  fireRight: boolean;
  fireForward: boolean;
  boost: boolean;
  repair: boolean;
  drag: Vec2 | null;
  stop: boolean;
}
export interface ShipState {
  id: string;
  name: string;
  isBot: boolean;
  connected: boolean;
  position: Vec2;
  heading: number;
  speed: number;
  hp: number;
  maxHp: number;
  score: number;
  kills: number;
  reloadLeft: number;
  reloadRight: number;
  reloadForward: number;
  boostCooldown: number;
  boostTime: number;
  repairCooldown: number;
  supplies: number;
  respawn: number;
  color: string;
  lastHitBy?: string;
}
export interface Cannonball { id: string; ownerId: string; position: Vec2; velocity: Vec2; life: number; }
export interface Chest { id: string; position: Vec2; }
export type GameEventKind = 'cannon' | 'hit' | 'sink' | 'pickup' | 'repair' | 'splash';
export interface GameEvent { id: number; kind: GameEventKind; position: Vec2; shipId?: string; }
export interface GameSnapshot {
  roomCode: string;
  mode: GameMode;
  difficulty: Difficulty;
  status: GameStatus;
  timeLeft: number;
  ships: ShipState[];
  cannonballs: Cannonball[];
  chests: Chest[];
  stormRadius: number;
  events: GameEvent[];
  winners: string[];
  serverTime: number;
}
export interface Island { position: Vec2; radius: number; height: number; }
export const emptyInput = (): PlayerInput => ({ forward: 0, turn: 0, fireLeft: false, fireRight: false, fireForward: false, boost: false, repair: false, drag: null, stop: false });
export const ISLANDS: Island[] = [
  { position: { x: -48, z: -38 }, radius: 13, height: 9 },
  { position: { x: 62, z: 30 }, radius: 16, height: 12 },
  { position: { x: -67, z: 66 }, radius: 11, height: 8 },
  { position: { x: 42, z: -79 }, radius: 10, height: 7 },
];
export const WORLD_RADIUS = 145;
export const SHIP_COLORS = ['#e6b85c', '#d96858', '#6dc5c0', '#8c9bd8', '#c485bb', '#87b56b'];
