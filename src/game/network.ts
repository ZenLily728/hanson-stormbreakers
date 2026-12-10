import type { GameEvent, GameSnapshot, PlayerInput } from '../../shared/types.ts';
import { emptyInput } from '../../shared/types.ts';
import type { RoomJoin, ServerMessage } from '../../shared/protocol.ts';

export class GameSocket {
  private ws: WebSocket | null = null;
  playerId = '';
  roomCode = '';
  onSnapshot: ((snapshot: GameSnapshot) => void) | null = null;
  onError: ((message: string) => void) | null = null;

  async join(options: Omit<RoomJoin, 'type'>): Promise<{ playerId: string; roomCode: string }> {
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${location.host}/ws`);
    this.ws = ws;
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => { ws.close(); reject(new Error('连接超时 / Connection timed out')); }, 8000);
      ws.addEventListener('open', () => ws.send(JSON.stringify({ type: 'join', ...options })));
      ws.addEventListener('message', event => {
        const message = JSON.parse(event.data) as ServerMessage;
        if (message.type === 'joined') {
          clearTimeout(timer); this.playerId = message.playerId; this.roomCode = message.roomCode;
          resolve({ playerId: message.playerId, roomCode: message.roomCode });
        } else if (message.type === 'snapshot') this.onSnapshot?.(message.snapshot as GameSnapshot);
        else if (message.type === 'error') { this.onError?.(message.message); reject(new Error(message.message)); }
      });
      ws.addEventListener('close', () => { clearTimeout(timer); this.onError?.('与舰队失去连接 / Fleet disconnected'); });
      ws.addEventListener('error', () => { clearTimeout(timer); reject(new Error('无法连接服务器 / Server unavailable')); });
    });
  }

  sendInput(input: PlayerInput) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ type: 'input', input }));
  }
  close() { this.ws?.close(); this.ws = null; }
}
export { emptyInput };
export type { GameEvent };
