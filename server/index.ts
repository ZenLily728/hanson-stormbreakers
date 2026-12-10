import express from 'express';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { GameSimulation } from '../shared/simulation.ts';
import { emptyInput } from '../shared/types.ts';
import type { ClientMessage, RoomJoin } from '../shared/protocol.ts';
import type { PlayerInput } from '../shared/types.ts';

const root=resolve(fileURLToPath(new URL('..',import.meta.url)));
const app=express();const server=createServer(app);const wss=new WebSocketServer({noServer:true});
const port=Number(process.env.PORT||3001);
const rooms=new Map<string,Room>();
const CODE_CHARS='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function makeCode(){let code='';do{code=Array.from({length:6},()=>CODE_CHARS[Math.floor(Math.random()*CODE_CHARS.length)]).join('');}while(rooms.has(code));return code;}
function send(ws:WebSocket,data:object){if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify(data));}

class Room{
 code:string;sim:GameSimulation;clients=new Map<WebSocket,string>();emptySince=0;
 constructor(public join:RoomJoin,code?:string){this.code=code||makeCode();this.sim=new GameSimulation({mode:join.mode,difficulty:join.difficulty,roomCode:this.code});}
 get humanCount(){return this.clients.size;}
 add(ws:WebSocket,join:RoomJoin){
  if(this.clients.size>=6){send(ws,{type:'error',message:'房间已满（最多 6 名真人）/ Room is full (6 humans max)'});return;}
  const ship=this.sim.addPlayer(join.name||'Captain');this.clients.set(ws,ship.id);this.sim.fillBots();this.emptySince=0;
  send(ws,{type:'joined',playerId:ship.id,roomCode:this.code});
  const initial=this.sim.snapshot(false);send(ws,{type:'snapshot',snapshot:initial});
 }
 input(ws:WebSocket,raw:unknown){
  const id=this.clients.get(ws);if(!id||!raw||typeof raw!=='object')return;
  const value=raw as Partial<PlayerInput>;const previous=this.sim.inputs.get(id)||emptyInput();
  const number=(n:unknown,fallback=0)=>typeof n==='number'&&Number.isFinite(n)?n:fallback;
  const bool=(b:unknown)=>b===true;
  let drag:null|{x:number;z:number}=null;
  if(value.drag&&typeof value.drag==='object'&&Number.isFinite(value.drag.x)&&Number.isFinite(value.drag.z))drag={x:number(value.drag.x),z:number(value.drag.z)};
  const input:PlayerInput={forward:Math.max(-.45,Math.min(1,number(value.forward))),turn:Math.max(-1,Math.min(1,number(value.turn))),fireLeft:bool(value.fireLeft),fireRight:bool(value.fireRight),fireForward:bool(value.fireForward),boost:bool(value.boost),repair:bool(value.repair),drag,stop:bool(value.stop)};
  // Never accept positions, health, cooldowns or scores from clients.
  this.sim.setInput(id,input);if(!input.stop)previous.stop=false;
 }
 leave(ws:WebSocket){const id=this.clients.get(ws);if(id)this.sim.setConnected(id,false);this.clients.delete(ws);if(!this.clients.size)this.emptySince=Date.now();}
 tick(dt:number){this.sim.step(dt);}
 broadcast(){if(!this.clients.size)return;const message=JSON.stringify({type:'snapshot',snapshot:this.sim.snapshot(true)});for(const ws of this.clients.keys())if(ws.readyState===WebSocket.OPEN)ws.send(message);}
}
function findMatch(join:RoomJoin){return [...rooms.values()].find(r=>r.humanCount>0&&r.humanCount<6&&r.sim.status==='playing'&&r.sim.mode===join.mode&&r.sim.difficulty===join.difficulty)||new Room(join);}
function handleJoin(ws:WebSocket,join:RoomJoin){
 if(!join||!['match','create','code'].includes(join.action)||!['free','storm','treasure'].includes(join.mode)||!['easy','normal','hard'].includes(join.difficulty)){send(ws,{type:'error',message:'加入参数无效 / Invalid join request'});return;}
 let room:Room;
 if(join.action==='code'){
  const code=String(join.roomCode||'').toUpperCase();const existing=rooms.get(code);if(!existing){send(ws,{type:'error',message:'房间码不存在 / Room code not found'});return;}room=existing;
 }else if(join.action==='create')room=new Room(join);else room=findMatch(join);
 if(room.humanCount>=6){send(ws,{type:'error',message:'房间已满 / Room is full'});return;}
 rooms.set(room.code,room);room.add(ws,{...join,name:String(join.name||'Captain').slice(0,16)});
}
wss.on('connection',(ws:WebSocket)=>{
 let room:Room|null=null;let joined=false;
 ws.on('message',raw=>{try{const message=JSON.parse(raw.toString()) as ClientMessage;if(message.type==='join'&&!joined){joined=true;const candidate=message.action==='code'?rooms.get(String(message.roomCode||'').toUpperCase()):message.action==='match'?[...rooms.values()].find(r=>r.humanCount>0&&r.humanCount<6&&r.sim.status==='playing'&&r.sim.mode===message.mode&&r.sim.difficulty===message.difficulty):undefined;if(message.action==='code'&&!candidate){send(ws,{type:'error',message:'房间码不存在 / Room code not found'});ws.close();return;}room=candidate||new Room(message);rooms.set(room.code,room);room.add(ws,message);}else if(message.type==='input'&&room)room.input(ws,message.input);else if(message.type==='leave')ws.close();else if(message.type==='ping')send(ws,{type:'pong'});}catch{send(ws,{type:'error',message:'消息格式错误 / Malformed message'});}});
 ws.on('close',()=>room?.leave(ws));ws.on('error',()=>room?.leave(ws));
});
server.on('upgrade',(request,socket,head)=>{const url=new URL(request.url||'/','http://localhost');if(url.pathname!=='/ws'){socket.destroy();return;}wss.handleUpgrade(request,socket,head,ws=>wss.emit('connection',ws,request));});
let tick=0;setInterval(()=>{for(const[code,room]of rooms){room.tick(.05);if(++tick%2===0)room.broadcast();if(room.emptySince&&Date.now()-room.emptySince>60_000)rooms.delete(code);}},50);
app.get('/health',(_req,res)=>res.json({ok:true,game:'Hanson Stormbreakers',rooms:[...rooms.values()].map(r=>({code:r.code,humans:r.humanCount,ships:r.sim.ships.length,mode:r.sim.mode,timeLeft:r.sim.timeLeft}))}));
// Deliberately opt-in test hook, never available in normal production runs.
if(process.env.HANSON_TEST_MODE==='1')app.post('/debug/end/:code',(req,res)=>{const room=rooms.get(req.params.code.toUpperCase());if(!room){res.sendStatus(404);return;}room.sim.endMatch();res.json({ok:true});});
const dist=resolve(root,'dist');if(existsSync(dist)){app.use(express.static(dist));app.get(/.*/,(_req,res)=>res.sendFile(resolve(dist,'index.html')));}
server.listen(port,'0.0.0.0',()=>console.log(`[Hanson] Authoritative fleet server: http://0.0.0.0:${port}`));
