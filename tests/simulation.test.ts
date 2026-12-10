import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSimulation, solveAim } from '../shared/simulation.ts';
import { emptyInput } from '../shared/types.ts';

function solo(mode:'free'|'storm'|'treasure'='free',duration=180){const sim=new GameSimulation({mode,duration,seed:42});const ship=sim.addPlayer('Tester');return{sim,ship};}
function advance(sim:GameSimulation,seconds:number){for(let t=0;t<seconds-1e-8;t+=.05)sim.step(Math.min(.05,seconds-t));}

test('fleet fills to six and human replaces a bot without adding a ship',()=>{const sim=new GameSimulation();sim.fillBots();const id=sim.ships[0].id;const ship=sim.addPlayer('Human');assert.equal(sim.ships.length,6);assert.equal(ship.isBot,false);assert.equal(sim.ships.length,6);sim.setConnected(ship.id,false);assert.equal(sim.ships.find(s=>s.id===id)?.isBot,true);});
test('each broadside fires five authoritative cannonballs and reloads independently for 3 seconds',()=>{const{sim,ship}=solo();const input=emptyInput();input.fireLeft=true;sim.setInput(ship.id,input);sim.step(.05);assert.equal(sim.cannonballs.length,5);assert.ok(ship.reloadLeft>2.9);assert.equal(ship.reloadRight,0);input.fireLeft=false;input.fireRight=true;sim.step(.05);assert.equal(sim.cannonballs.length,10);input.fireRight=false;advance(sim,3.05);assert.equal(ship.reloadLeft,0);assert.equal(ship.reloadRight,0);});
test('dragging is speed-limited and release stops without teleportation',()=>{const{sim,ship}=solo();ship.position={x:0,z:0};ship.heading=0;const input=emptyInput();input.drag={x:0,z:100};sim.setInput(ship.id,input);sim.step(.05);assert.ok(Math.hypot(ship.position.x,ship.position.z)<2);advance(sim,1);assert.ok(ship.position.z<25);input.drag=null;input.stop=true;sim.step(.05);assert.equal(ship.speed,0);});
test('island collision keeps hull outside the island radius',()=>{const{sim,ship}=solo();ship.position={x:-48,z:-20};ship.heading=Math.PI;const input=emptyInput();input.drag={x:-48,z:-38};sim.setInput(ship.id,input);advance(sim,3);assert.ok(Math.hypot(ship.position.x+48,ship.position.z+38)>=16.3);});
test('treasure gives 35 points and one supply',()=>{const{sim,ship}=solo();ship.position={x:0,z:0};ship.supplies=0;sim.chests=[{id:'test-chest',position:{x:0,z:0}}];sim.step(.05);assert.equal(ship.score,35);assert.equal(ship.supplies,1);assert.equal(sim.chests.length,0);});
test('sinking awards 100, respawns after 5 seconds and preserves score',()=>{const sim=new GameSimulation();const killer=sim.addPlayer('Killer');const victim=sim.addPlayer('Victim');killer.score=35;(sim as unknown as{damage:(s:typeof victim,n:number,a:string)=>void}).damage(victim,100,killer.id);assert.equal(killer.score,135);assert.equal(victim.respawn,5);advance(sim,5.05);assert.equal(victim.hp,100);assert.equal(victim.respawn,0);assert.equal(killer.score,135);});
test('match ends at three minutes and highest score wins',()=>{const{sim,ship}=solo('free',.2);ship.score=70;advance(sim,.25);assert.equal(sim.status,'ended');assert.deepEqual(sim.winners,[ship.id]);const before=ship.position;sim.step(.05);assert.deepEqual(ship.position,before);});
test('storm damages ships outside the closing safe ring',()=>{const{sim,ship}=solo('storm');ship.position={x:140,z:0};sim.timeLeft=80;const hp=ship.hp;sim.step(.05);assert.ok(sim.stormRadius<100);assert.ok(ship.hp<hp);});
test('bow cannon fires three forward cannonballs and reloads independently for 3.5 seconds',()=>{const{sim,ship}=solo();const input=emptyInput();input.fireForward=true;sim.setInput(ship.id,input);sim.step(.05);assert.equal(sim.cannonballs.length,3);assert.ok(ship.reloadForward>3.3);assert.equal(ship.reloadLeft,0);input.fireForward=false;advance(sim,3.55);assert.equal(ship.reloadForward,0);});
test('left rudder steers the bow to screen-left (+X), right rudder to screen-right (-X)',()=>{
  const{sim,ship}=solo();ship.position={x:0,z:0};ship.heading=0;
  const input=emptyInput();input.forward=1;input.turn=1;sim.setInput(ship.id,input);advance(sim,1);
  assert.ok(ship.heading>0&&ship.position.x>0,'A / left => +X => screen left');
  const{sim:sim2,ship:ship2}=solo();ship2.position={x:0,z:0};ship2.heading=0;
  const right=emptyInput();right.forward=1;right.turn=-1;sim2.setInput(ship2.id,right);advance(sim2,1);
  assert.ok(ship2.heading<0&&ship2.position.x<0,'D / right => -X => screen right');
});
test('port broadside fires to screen-left (+X) and starboard to screen-right (-X)',()=>{
  const{sim,ship}=solo();ship.position={x:0,z:0};ship.heading=0;
  const left=emptyInput();left.fireLeft=true;sim.setInput(ship.id,left);sim.step(.05);
  assert.ok(sim.cannonballs.length===5&&sim.cannonballs.every(b=>b.velocity.x>1));
  const{sim:sim2,ship:ship2}=solo();ship2.position={x:0,z:0};ship2.heading=0;
  const right=emptyInput();right.fireRight=true;sim2.setInput(ship2.id,right);sim2.step(.05);
  assert.ok(sim2.cannonballs.length===5&&sim2.cannonballs.every(b=>b.velocity.x< -1));
});
test('aim snaps onto a ship dead ahead and reports the lock',()=>{
  const sim=new GameSimulation({seed:7});const me=sim.addPlayer('Me');const foe=sim.addPlayer('Foe');
  me.position={x:0,z:0};me.heading=0;foe.position={x:0,z:40};
  const solutions=solveAim(sim.snapshot(false),me.id)!;
  const bow=solutions.find(s=>s.side==='forward')!;
  assert.equal(bow.locked,true);assert.equal(bow.targetId,foe.id);assert.ok(Math.abs(bow.point.z-40)<.01);
  assert.equal(solutions.find(s=>s.side==='left')!.locked,false);
});
