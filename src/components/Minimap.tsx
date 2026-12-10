import { useEffect, useRef } from 'react';
import { ISLANDS, WORLD_RADIUS } from '../../shared/types.ts';
import type { GameSnapshot } from '../../shared/types.ts';

export default function Minimap({ snapshot, playerId }: { snapshot: GameSnapshot; playerId: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current; if (!canvas) return;
    const ctx = canvas.getContext('2d')!, w = canvas.width, h = canvas.height, scale = w / (WORLD_RADIUS * 2.25);
    ctx.clearRect(0,0,w,h); ctx.fillStyle='rgba(4,37,48,.88)';ctx.fillRect(0,0,w,h);
    ctx.strokeStyle='rgba(134,200,199,.18)';ctx.lineWidth=1;for(let r=40;r<WORLD_RADIUS;r+=40){ctx.beginPath();ctx.arc(w/2,h/2,r*scale,0,Math.PI*2);ctx.stroke();}
    if(snapshot.mode==='storm'){ctx.strokeStyle='#e6bc68';ctx.lineWidth=2;ctx.beginPath();ctx.arc(w/2,h/2,snapshot.stormRadius*scale,0,Math.PI*2);ctx.stroke();}
    for(const island of ISLANDS){ctx.fillStyle='#7f9366';ctx.beginPath();ctx.arc(w/2+island.position.x*scale,h/2+island.position.z*scale,island.radius*scale,0,Math.PI*2);ctx.fill();}
    for(const chest of snapshot.chests){ctx.fillStyle='#f3ca6b';ctx.fillRect(w/2+chest.position.x*scale-1.5,h/2+chest.position.z*scale-1.5,3,3);}
    for(const ship of snapshot.ships){if(ship.respawn>0)continue;ctx.save();ctx.translate(w/2+ship.position.x*scale,h/2+ship.position.z*scale);ctx.rotate(-ship.heading);ctx.fillStyle=ship.id===playerId?'#fff3c9':ship.color;ctx.strokeStyle=ship.id===playerId?'#d6a84f':'transparent';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,5);ctx.lineTo(-3,-4);ctx.lineTo(3,-4);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();}
  },[snapshot,playerId]);
  return <canvas className="minimap-canvas" ref={ref} width={160} height={160} aria-label="minimap" />;
}
