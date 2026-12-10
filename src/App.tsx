import { useEffect, useState } from 'react';
import { copy, type Language } from './i18n.ts';
import { Guide, Home, Settings, type PlayKind } from './components/Home.tsx';
import GameScreen from './components/GameScreen.tsx';
import type { Difficulty, GameMode } from '../shared/types.ts';

function stored<T extends string>(key:string,fallback:T):T{try{return (localStorage.getItem(key) as T)||fallback;}catch{return fallback;}}
export default function App(){
 const[language,setLanguage]=useState<Language>(()=>stored('hanson-language','zh'));
 const[nickname,setNickname]=useState<string>(()=>stored('hanson-name',language==='zh'?'破风船长':'Storm Captain'));
 const[mode,setMode]=useState<GameMode>('free');const[playKind,setPlayKind]=useState<PlayKind>('practice');const[roomCode,setRoomCode]=useState('');
 const[difficulty,setDifficulty]=useState<Difficulty>('normal');const[quality,setQuality]=useState<'low'|'high'>(()=>matchMedia('(pointer:coarse)').matches?'low':'high');
 const[volume,setVolume]=useState(.65);const[muted,setMuted]=useState(false);const[modal,setModal]=useState<'guide'|'settings'|null>(null);
 const[inGame,setInGame]=useState(false);const[gameKey,setGameKey]=useState(0);const t=copy[language];
 useEffect(()=>{document.documentElement.lang=language==='zh'?'zh-CN':'en';localStorage.setItem('hanson-language',language);},[language]);
 useEffect(()=>{localStorage.setItem('hanson-name',nickname);},[nickname]);
 const settings=<Settings t={t} language={language} setLanguage={setLanguage} difficulty={difficulty} setDifficulty={setDifficulty} quality={quality} setQuality={setQuality} volume={volume} setVolume={setVolume} muted={muted} setMuted={setMuted} onClose={()=>setModal(null)}/>;
 return <>
  {inGame?<GameScreen key={gameKey} t={t} playKind={playKind} nickname={nickname.trim()} mode={mode} difficulty={difficulty} quality={quality} volume={volume} muted={muted} roomCode={roomCode} onExit={()=>{setInGame(false);setModal(null);}} onRestart={()=>setGameKey(k=>k+1)} onSettings={()=>setModal('settings')}/>:<Home t={t} language={language} nickname={nickname} setNickname={setNickname} mode={mode} setMode={setMode} playKind={playKind} setPlayKind={setPlayKind} roomCode={roomCode} setRoomCode={setRoomCode} onStart={()=>{setGameKey(k=>k+1);setInGame(true);}} onGuide={()=>setModal('guide')} onSettings={()=>setModal('settings')}/>} 
  {modal==='guide'&&<Guide t={t} onClose={()=>setModal(null)}/>} {modal==='settings'&&settings}
 </>;
}
