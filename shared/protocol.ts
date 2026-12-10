export interface RoomJoin {
  type: 'join';
  action: 'match' | 'create' | 'code';
  name: string;
  mode: 'free' | 'storm' | 'treasure';
  difficulty: 'easy' | 'normal' | 'hard';
  roomCode?: string;
}
export type ClientMessage = RoomJoin | { type: 'input'; input: unknown } | { type: 'leave' } | { type: 'ping' };
export type ServerMessage =
  | { type: 'joined'; playerId: string; roomCode: string }
  | { type: 'snapshot'; snapshot: unknown }
  | { type: 'error'; message: string }
  | { type: 'pong' };
