import { useEffect, useRef, useState } from 'react';
import { GameSimulation, solveAim, type GunSide } from '../../shared/simulation.ts';
import { emptyInput, ISLANDS, WORLD_RADIUS } from '../../shared/types.ts';
import type { GameSnapshot, PlayerInput, ShipState, Vec2 } from '../../shared/types.ts';
import { GameSocket } from '../game/network.ts';
import { AudioEngine } from '../game/audio.ts';
import type { OceanScene } from '../game/OceanScene.ts';
import BattleField from './BattleField.tsx';
import Minimap from './Minimap.tsx';
import type { PlayKind } from './Home.tsx';
import type { Copy } from '../i18n.ts';
import type { Difficulty, GameMode } from '../../shared/types.ts';

declare global { interface Window { __hanson?: { getSnapshot: () => GameSnapshot | null; playerId: string; forceEnd: () => void; input: PlayerInput; roomCode: string } } }
interface Props { t:Copy; playKind:PlayKind;nickname:string;mode:GameMode;difficulty:Difficulty;quality:'low'|'high';volume:number;muted:boolean;roomCode:string;onExit:()=>void;onRestart:()=>void;onSettings:()=>void; }
const timeText=(seconds:number)=>`${Math.floor(seconds/60).toString().padStart(2,'0')}:${Math.floor(seconds%60).toString().padStart(2,'0')}`;

export default function GameScreen(p:Props){
 const [snapshot,setSnapshot]=useState<GameSnapshot|null>(null);const snapRef=useRef<GameSnapshot|null>(null);
 const [playerId,setPlayerId]=useState('');const playerIdRef=useRef('');const[playerRoom,setPlayerRoom]=useState('');const[menuOpen,setMenuOpen]=useState(false);const[error,setError]=useState('');const[copied,setCopied]=useState(false);
 const sceneRef=useRef<OceanScene|null>(null),simRef=useRef<GameSimulation|null>(null),socketRef=useRef<GameSocket|null>(null);
 const inputRef=useRef<PlayerInput>(emptyInput());const menuRef=useRef(false);menuRef.current=menuOpen;
 const releaseTimers=useRef<Record<string,number>>({});
 const setAction=(key:'fireLeft'|'fireRight'|'fireForward'|'boost'|'repair',value:boolean)=>{window.clearTimeout(releaseTimers.current[key]);if(value)inputRef.current[key]=true;else releaseTimers.current[key]=window.setTimeout(()=>{inputRef.current[key]=false;},110);};
 const audioRef=useRef<AudioEngine|null>(null);const online=p.playKind!=='practice';
 useEffect(()=>{
  let cancelled=false,frame=0,last=performance.now(),accumulator=0,lastSend=0,lastUI=0;
  const audio=new AudioEngine();audioRef.current=audio;audio.volume=p.volume;audio.setMuted(p.muted);audio.start().catch(()=>{});
  const sim=new GameSimulation({mode:p.mode,difficulty:p.difficulty});
  const handleSnapshot=(next:GameSnapshot)=>{if(cancelled)return;snapRef.current=next;setSnapshot(next);sceneRef.current?.updateSnapshot(next,playerIdRef.current);sceneRef.current?.processEvents(next.events,kind=>{if(kind!=='splash')audio.play(kind);});};
  if(online){
   simRef.current=null;const socket=new GameSocket();socketRef.current=socket;socket.onSnapshot=handleSnapshot;socket.onError=message=>{if(!cancelled)setError(message);};
   socket.join({action:p.playKind==='code'?'code':p.playKind as 'match'|'create',name:p.nickname,mode:p.mode,difficulty:p.difficulty,roomCode:p.roomCode}).then(({playerId:id,roomCode})=>{if(cancelled){socket.close();return;}playerIdRef.current=id;setPlayerId(id);setPlayerRoom(roomCode);}).catch(e=>{if(!cancelled)setError(e.message);});
  }else{
   simRef.current=sim;const me=sim.addPlayer(p.nickname);sim.setInput(me.id,inputRef.current);sim.fillBots();playerIdRef.current=me.id;setPlayerId(me.id);setPlayerRoom('SOLO');const initial=sim.snapshot(false);snapRef.current=initial;setSnapshot(initial);
  }
  const animate=(now:number)=>{
   const dt=Math.min(.05,(now-last)/1000);last=now;
   if(!online&&simRef.current){
    if(!menuRef.current&&simRef.current.status==='playing'){
     accumulator+=dt;while(accumulator>=.05){simRef.current.step(.05);accumulator-=.05;}
     const events=simRef.current.consumeEvents();sceneRef.current?.processEvents(events,kind=>{if(kind!=='splash')audio.play(kind);});
    }
    if(now-lastUI>90){const next=simRef.current.snapshot(false);snapRef.current=next;setSnapshot(next);lastUI=now;}
   }else if(online&&socketRef.current){
    if(now-lastSend>50){socketRef.current.sendInput(inputRef.current);lastSend=now;}
    predictLocal(snapRef.current,playerIdRef.current,inputRef.current,dt);
   }
   if(snapRef.current)sceneRef.current?.updateSnapshot(snapRef.current,playerIdRef.current);
   frame=requestAnimationFrame(animate);
  };frame=requestAnimationFrame(animate);
  return()=>{cancelled=true;cancelAnimationFrame(frame);for(const timer of Object.values(releaseTimers.current))window.clearTimeout(timer);socketRef.current?.close();socketRef.current=null;simRef.current=null;audio.dispose();audioRef.current=null;};
  // A new game configuration intentionally creates a fresh session.
 },[]);
 useEffect(()=>{audioRef.current?.setVolume(p.volume);audioRef.current?.setMuted(p.muted);},[p.volume,p.muted]);
 useEffect(()=>{
  const down=(e:KeyboardEvent)=>{if(['INPUT','TEXTAREA'].includes((e.target as HTMLElement).tagName))return;const i=inputRef.current;if(e.code==='KeyW'||e.code==='ArrowUp')i.forward=1;if(e.code==='KeyS'||e.code==='ArrowDown')i.forward=-.45;if(e.code==='KeyA'||e.code==='ArrowLeft')i.turn=1;if(e.code==='KeyD'||e.code==='ArrowRight')i.turn=-1;if(e.code==='KeyQ')setAction('fireLeft',true);if(e.code==='KeyE')setAction('fireRight',true);if(e.code==='KeyF')setAction('fireForward',true);if(e.code==='Space'){setAction('boost',true);e.preventDefault();}if(e.code==='KeyR')setAction('repair',true);if(e.code==='Escape')setMenuOpen(v=>!v);};
  const up=(e:KeyboardEvent)=>{const i=inputRef.current;if(e.code==='KeyW'||e.code==='KeyS'||e.code==='ArrowUp'||e.code==='ArrowDown')i.forward=0;if(e.code==='KeyA'||e.code==='KeyD'||e.code==='ArrowLeft'||e.code==='ArrowRight')i.turn=0;if(e.code==='KeyQ')setAction('fireLeft',false);if(e.code==='KeyE')setAction('fireRight',false);if(e.code==='KeyF')setAction('fireForward',false);if(e.code==='Space')setAction('boost',false);if(e.code==='KeyR')setAction('repair',false);};
  window.addEventListener('keydown',down);window.addEventListener('keyup',up);return()=>{window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);};
 },[]);
 useEffect(()=>{window.__hanson={getSnapshot:()=>snapRef.current,playerId,forceEnd:()=>simRef.current?.endMatch(),input:inputRef.current,roomCode:playerRoom};return()=>{delete window.__hanson;};},[playerId,playerRoom,snapshot]);
 const own=snapshot?.ships.find(s=>s.id===playerId);const ended=snapshot?.status==='ended';
  const setFire=(side:'left'|'right'|'forward',value:boolean)=>setAction(side==='left'?'fireLeft':side==='right'?'fireRight':'fireForward',value);
  const holdProps=(side:'left'|'right'|'forward')=>({onPointerDown:(e:React.PointerEvent)=>{e.preventDefault();e.stopPropagation();e.currentTarget.setPointerCapture(e.pointerId);setFire(side,true);},onPointerUp:(e:React.PointerEvent)=>{e.preventDefault();setFire(side,false);},onPointerCancel:()=>setFire(side,false),onContextMenu:(e:React.MouseEvent)=>e.preventDefault()});
 const drag=(target:Vec2|null,stop:boolean)=>{inputRef.current.drag=target;inputRef.current.forward=0;inputRef.current.turn=0;if(stop){inputRef.current.stop=true;if(own)own.speed=0;}};
 if(!snapshot||!own)return <div className="game-loading"><div className="loading-compass"/><h2>{error?p.t.connectionError:p.t.connecting}</h2>{error&&<><p>{error}</p><button className="gold-button" onClick={p.onExit}>{p.t.back}</button></>}</div>;
 return <main className={`game-screen ${menuOpen?'menu-is-open':''}`} data-testid="game-screen">
  <BattleField quality={p.quality} onReady={scene=>{sceneRef.current=scene;if(snapRef.current)scene.updateSnapshot(snapRef.current,playerId);}} onDrag={drag}/>
  <div className="game-vignette"/>
  <AimHud snapshot={snapshot} playerId={playerId} t={p.t}/>
  {error&&<div className="connection-toast">{error}</div>}
  <header className="battle-top"><div className="battle-brand"><span>HANSON</span><strong>{p.t.title}</strong></div><div className={`room-pill ${online?'online':''}`}><i/>{online?p.t.live:`${modeName(snapshot.mode,p.t)} · ${p.t.practice}`}{online&&<b>{p.t.room} {playerRoom}</b>}</div><div className="timer" data-testid="timer"><small>{p.t.time}</small><strong>{timeText(snapshot.timeLeft)}</strong></div><button data-testid="battle-menu" className="menu-button" onClick={()=>setMenuOpen(true)}><span/><span/><span/><em>{p.t.menu}</em></button></header>
  {snapshot.mode==='storm'&&own.position&&Math.hypot(own.position.x,own.position.z)>snapshot.stormRadius-12&&<div className="storm-warning">{p.t.stormWarning}</div>}
  <aside className="score-panel"><h3>{p.t.scoreboard}<span>06</span></h3>{[...snapshot.ships].sort((a,b)=>b.score-a.score).map((s,index)=><div className={`score-row ${s.id===playerId?'own':''}`} key={s.id}><b>{String(index+1).padStart(2,'0')}</b><i style={{background:s.color}}/><span>{s.name}<small>{s.isBot?'BOT':'CAPTAIN'}</small></span><strong>{s.score}</strong></div>)}</aside>
  <aside className="map-panel"><div className="panel-caption"><span>{p.t.minimap}</span><i>N ↑</i></div><Minimap snapshot={snapshot} playerId={playerId}/></aside>
  <section className="ship-status"><div className="status-heading"><span>{p.t.health}</span><strong>{Math.ceil(own.hp)}<small>/ {own.maxHp}</small></strong></div><div className="health-track"><i style={{width:`${own.hp/own.maxHp*100}%`,background:own.hp<35?'#e4775e':'#d8b567'}}/></div><div className="supply-row"><span>{p.t.supplies}</span>{[0,1,2].map(i=><i className={i<own.supplies?'full':''} key={i}/>)}</div></section>
  <div className="skills"><SkillButton testId="boost" label={p.t.boost} hotkey="SPACE" readyLabel={p.t.ready} cooldown={own.boostCooldown} max={6} active={own.boostTime>0} onDown={()=>setAction('boost',true)} onUp={()=>setAction('boost',false)}/><SkillButton testId="repair" label={p.t.repair} hotkey="R" readyLabel={p.t.ready} cooldown={own.repairCooldown} max={12} disabled={own.supplies<=0||own.hp>=own.maxHp} onDown={()=>setAction('repair',true)} onUp={()=>setAction('repair',false)}/></div>
  <div className="cannon-controls"><button data-testid="fire-left" className={`cannon-button left ${own.reloadLeft<=0?'ready':''}`} {...holdProps('left')}><CannonIcon/><span>{p.t.leftBroadside}<small>Q · {own.reloadLeft>0?`${p.t.reload} ${own.reloadLeft.toFixed(1)}s`:p.t.ready}</small></span><i style={{transform:`scaleX(${1-own.reloadLeft/3})`}}/></button><div className="control-hint"><span className="desktop-only">{p.t.desktopHint}</span><span className="touch-only">{p.t.dragHint}</span></div><button data-testid="fire-forward" className={`cannon-button forward ${own.reloadForward<=0?'ready':''}`} {...holdProps('forward')}><CannonIcon/><span>{p.t.forwardCannon}<small>F · {own.reloadForward>0?`${p.t.reload} ${own.reloadForward.toFixed(1)}s`:p.t.ready}</small></span><i style={{transform:`scaleX(${1-own.reloadForward/3.5})`}}/></button><button data-testid="fire-right" className={`cannon-button right ${own.reloadRight<=0?'ready':''}`} {...holdProps('right')}><span>{p.t.rightBroadside}<small>E · {own.reloadRight>0?`${p.t.reload} ${own.reloadRight.toFixed(1)}s`:p.t.ready}</small></span><CannonIcon/><i style={{transform:`scaleX(${1-own.reloadRight/3})`}}/></button></div>
  {own.respawn>0&&<div className="respawn-overlay"><small>{p.t.sunk}</small><strong>{Math.ceil(own.respawn)}</strong><span>{p.t.respawn}</span></div>}
  {menuOpen&&!ended&&<div className="battle-menu-overlay"><section className="pause-card"><small>{online?p.t.onlineContinuing:p.t.paused}</small><h2>{p.t.menu}</h2><div className="pause-ship">H</div>{online&&<div className="room-copy"><span>{p.t.room}</span><strong>{playerRoom}</strong><button onClick={()=>{navigator.clipboard?.writeText(playerRoom);setCopied(true);}}>{copied?p.t.copied:p.t.copy}</button></div>}<p>{online?p.t.onlineNoteText:p.t.sailingText}</p><button data-testid="resume" className="gold-button" onClick={()=>setMenuOpen(false)}>{p.t.resume}</button><button className="outline-button" onClick={p.onSettings}>{p.t.settings}</button><button className="plain-button" onClick={p.onExit}>{p.t.back}</button></section></div>}
  {ended&&<Results t={p.t} snapshot={snapshot} playerId={playerId} onRestart={p.onRestart} onExit={p.onExit}/>} 
 </main>;
}
function predictLocal(snapshot:GameSnapshot|null,playerId:string,input:PlayerInput,dt:number){if(!snapshot||snapshot.status==='ended')return;const own=snapshot.ships.find(s=>s.id===playerId);if(!own||own.respawn>0)return;if(input.stop){own.speed=0;input.stop=false;}if(!input.drag)return;const dx=input.drag.x-own.position.x,dz=input.drag.z-own.position.z,dist=Math.hypot(dx,dz);if(dist<.25){own.speed=0;return;}const desired=Math.atan2(dx,dz),delta=Math.atan2(Math.sin(desired-own.heading),Math.cos(desired-own.heading));own.heading+=Math.max(-4.2*dt,Math.min(4.2*dt,delta));const max=own.boostTime>0?23:13;own.speed+=(max-own.speed)*Math.min(1,dt*10);const old={...own.position};own.position.x+=Math.sin(own.heading)*Math.min(own.speed*dt,dist);own.position.z+=Math.cos(own.heading)*Math.min(own.speed*dt,dist);const radius=Math.hypot(own.position.x,own.position.z);if(radius>WORLD_RADIUS){own.position.x*=WORLD_RADIUS/radius;own.position.z*=WORLD_RADIUS/radius;own.speed=0;}for(const island of ISLANDS)if(Math.hypot(own.position.x-island.position.x,own.position.z-island.position.z)<island.radius+3.4){own.position=old;own.speed=0;break;}}
function modeName(mode:GameMode,t:Copy){return mode==='free'?t.free:mode==='storm'?t.storm:t.treasure;}
function AimHud({snapshot,playerId,t}:{snapshot:GameSnapshot;playerId:string;t:Copy}){
 const solutions=solveAim(snapshot,playerId);
 const own=snapshot.ships.find(s=>s.id===playerId);
 if(!own||!solutions)return null;
 const get=(side:GunSide)=>solutions.find(a=>a.side===side)!;
 const port=get('left'),bow=get('forward'),starboard=get('right');
 const primary=[bow,port,starboard].find(a=>a.locked)??bow;
 const locked=solutions.some(a=>a.locked);
 const recoil=solutions.some(a=>a.reload>2.4);
 const heading=((Math.round(own.heading*180/Math.PI)%360)+360)%360;
 const gunLabel=(side:GunSide)=>side==='left'?t.aimPort:side==='forward'?t.aimBow:t.aimStarboard;
 return <div className={`aim-hud ${locked?'has-lock':''} ${recoil?'recoil':''}`} aria-hidden="true">
  <div className="aim-reticle"><svg viewBox="0 0 120 120" fill="none">
   <circle cx="60" cy="60" r="27" stroke="currentColor" strokeWidth="1" opacity=".55"/>
   <circle cx="60" cy="60" r="3.2" fill="currentColor"/>
   <path d="M60 20v13M60 87v13M20 60h13M87 60h13" stroke="currentColor" strokeWidth="1.6"/>
   <path d="M34 34h9M34 34v9M86 34h-9M86 34v9M34 86h9M34 86v-9M86 86h-9M86 86v-9" stroke="currentColor" strokeWidth="1.4" opacity=".8"/>
  </svg></div>
  <div className="aim-readout">{primary.locked
   ?<><b>{t.targetLocked}</b><span>{primary.targetName} · {Math.round(primary.distance)} m</span></>
   :<span className="aim-idle">{t.scanning} · {Math.round(Math.abs(own.speed)*1.6)} kn · {String(heading).padStart(3,'0')}°</span>}</div>
  <div className="aim-guns">{[port,bow,starboard].map(a=><span key={a.side} className={`aim-gun ${a.locked?'locked':''} ${a.ready?'ready':'reloading'}`}><i/>{gunLabel(a.side)}</span>)}</div>
 </div>;
}
function SkillButton({label,hotkey,readyLabel,cooldown,max,active,disabled,onDown,onUp,testId}:{label:string;hotkey:string;readyLabel:string;cooldown:number;max:number;active?:boolean;disabled?:boolean;onDown:()=>void;onUp:()=>void;testId:string}){return <button data-testid={testId} disabled={disabled} className={`skill-button ${active?'active':''}`} onPointerDown={e=>{e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);onDown();}} onPointerUp={onUp} onPointerCancel={onUp}><span className="skill-icon">{hotkey==='R'?'✚':'»'}</span><strong>{label}</strong><small className="desktop-only">{cooldown>0?`${cooldown.toFixed(1)}s`:hotkey}</small><small className="touch-only">{cooldown>0?`${cooldown.toFixed(1)}s`:readyLabel}</small><i style={{transform:`scaleX(${1-cooldown/max})`}}/></button>}
function CannonIcon(){return <svg viewBox="0 0 38 38" fill="none"><path d="m9 23 18-13 4 6-18 13z" stroke="currentColor" strokeWidth="2"/><circle cx="12" cy="28" r="5" stroke="currentColor" strokeWidth="2"/><path d="M27 8l4-3m-1 8 5-1" stroke="currentColor" strokeWidth="2"/></svg>}
function Results({t,snapshot,playerId,onRestart,onExit}:{t:Copy;snapshot:GameSnapshot;playerId:string;onRestart:()=>void;onExit:()=>void}){const sorted=[...snapshot.ships].sort((a,b)=>b.score-a.score||b.kills-a.kills);const winner=sorted[0];const own=snapshot.ships.find(s=>s.id===playerId);return <div className="results-overlay" data-testid="results"><section className="results-card"><small>{t.result}</small><h2>{snapshot.winners.includes(playerId)?t.victory:t.defeat}</h2><p>{t.winner} · <strong>{winner.name}</strong></p><div className="podium-score"><span>{t.score}</span><strong>{own?.score??0}</strong><i/></div><div className="results-list">{sorted.map((s,i)=><div key={s.id} className={s.id===playerId?'own':''}><b>{i+1}</b><span>{s.name}</span><small>{t.kills} {s.kills}</small><strong>{s.score}</strong></div>)}</div><button className="gold-button" onClick={onRestart}>{t.restart}</button><button className="plain-button" onClick={onExit}>{t.back}</button></section></div>}
