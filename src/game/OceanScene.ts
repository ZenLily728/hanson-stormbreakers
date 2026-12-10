import * as THREE from 'three';
import { ISLANDS, WORLD_RADIUS } from '../../shared/types.ts';
import { solveAim, type AimSolution, type GunSide } from '../../shared/simulation.ts';
import type { GameEvent, GameSnapshot, ShipState, Vec2 } from '../../shared/types.ts';

interface Effect { mesh: THREE.Mesh; velocity: THREE.Vector3; life: number; maxLife: number; grow: number; }
interface ShipView { group: THREE.Group; hull: THREE.Group; hullMesh: THREE.Mesh; wake: THREE.Mesh; ring: THREE.Mesh; label: THREE.Sprite; lastName: string; }

function canvasTexture(draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, w = 512, h = 512) {
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
  draw(canvas.getContext('2d')!, w, h);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4; return texture;
}

function woodTexture() {
  return canvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#704322'; ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 42) {
      ctx.fillStyle = y % 84 ? '#85552b' : '#754622'; ctx.fillRect(0, y, w, 39);
      ctx.fillStyle = '#3b271a'; ctx.fillRect(0, y + 39, w, 3);
      for (let x = 0; x < w; x += 90) { ctx.fillStyle = '#392719'; ctx.beginPath(); ctx.arc(x + (y % 84), y + 20, 2, 0, Math.PI * 2); ctx.fill(); }
    }
    for (let i = 0; i < 80; i++) { ctx.strokeStyle = `rgba(35,20,10,${Math.random() * .13})`; ctx.beginPath(); const y = Math.random() * h; ctx.moveTo(0, y); ctx.bezierCurveTo(w*.3, y+8, w*.6, y-8, w, y); ctx.stroke(); }
  });
}
function sailTexture(accent: string) {
  return canvasTexture((ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#fff6dc'); g.addColorStop(.5, '#e9ddbc'); g.addColorStop(1, '#cbbb95');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(89,65,35,.2)'; ctx.lineWidth = 2;
    for (let x = 0; x < w; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    ctx.strokeStyle = accent; ctx.lineWidth = 10; ctx.strokeRect(9, 9, w-18, h-18);
    ctx.fillStyle = '#173c46'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = 'italic 700 67px Georgia'; ctx.fillText('Hanson', w/2, h/2 - 6);
    ctx.strokeStyle = accent; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(w*.29, h*.64); ctx.quadraticCurveTo(w*.5, h*.69, w*.71, h*.64); ctx.stroke();
    ctx.font = '26px Georgia'; ctx.letterSpacing = '8px'; ctx.fillText('STORMBREAKERS', w/2, h*.75);
  });
}
function labelTexture(name: string, color: string) {
  return canvasTexture((ctx, w, h) => {
    ctx.fillStyle = 'rgba(3,20,28,.74)'; ctx.beginPath(); ctx.roundRect(24, 95, w-48, 110, 40); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#fff5dc'; ctx.textAlign = 'center'; ctx.font = '600 34px system-ui'; ctx.fillText(name.slice(0, 16), w/2, 163);
  }, 512, 256);
}

/** 全息准星：带缺口的圆环 + 中心十字 + 四向刻度。用白色绘制，运行时用材质着色。 */
function reticleTexture() {
  return canvasTexture((ctx, w, h) => {
    ctx.translate(w/2, h/2);
    ctx.strokeStyle = '#ffffff'; ctx.fillStyle = '#ffffff'; ctx.lineCap = 'round';
    ctx.lineWidth = 7;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath(); ctx.arc(0, 0, 132, i*Math.PI/2 + .26, (i+1)*Math.PI/2 - .26); ctx.stroke();
    }
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-40,0); ctx.lineTo(-14,0); ctx.moveTo(14,0); ctx.lineTo(40,0);
    ctx.moveTo(0,-40); ctx.lineTo(0,-14); ctx.moveTo(0,14); ctx.lineTo(0,40);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(0,0,4,0,Math.PI*2); ctx.fill();
    ctx.lineWidth = 5;
    for (let i = 0; i < 4; i++) {
      const a = i*Math.PI/2;
      ctx.beginPath(); ctx.moveTo(Math.sin(a)*170, -Math.cos(a)*170); ctx.lineTo(Math.sin(a)*198, -Math.cos(a)*198); ctx.stroke();
    }
  });
}

/** 锁定框：四角括号 + 顶部指示三角，锁定时叠在准星外圈。 */
function makeBracketTexture() {
  return canvasTexture((ctx, w, h) => {
    ctx.translate(w/2, h/2);
    ctx.strokeStyle = '#ffffff'; ctx.fillStyle = '#ffffff'; ctx.lineWidth = 10; ctx.lineCap = 'square';
    const r = 208, len = 64;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sx*(r-len), sy*r); ctx.lineTo(sx*r, sy*r); ctx.lineTo(sx*r, sy*(r-len));
      ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(0,-r-36); ctx.lineTo(-17,-r-8); ctx.lineTo(17,-r-8); ctx.closePath(); ctx.fill();
  });
}

export class OceanScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(62, 1, 0.1, 700);
  private ships = new Map<string, ShipView>();
  private effects: Effect[] = [];
  private water: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private stormRing: THREE.Mesh;
  private clock = new THREE.Clock();
  private animation = 0;
  private snapshot: GameSnapshot | null = null;
  private playerId = '';
  private observer: ResizeObserver;
  private swing = 0;
  private swingValue = 0;
  private swingTimer = 0;
  private forwardPunch = 0;
  private cameraFov = 62;
  private aimLeft: THREE.Group;
  private aimRight: THREE.Group;
  private aimForward: THREE.Group;
  private aimTexture: THREE.CanvasTexture;
  private bracketTexture: THREE.CanvasTexture;
  private dragPointer: number | null = null;
  private dragStart = new THREE.Vector2();
  private dragShipStart = new THREE.Vector3();
  private dragForward = new THREE.Vector3();
  private dragPort = new THREE.Vector3();
  private disposed = false;
  onDrag: ((target: Vec2 | null, stop: boolean) => void) | null = null;

  constructor(private canvas: HTMLCanvasElement, quality: 'low' | 'high') {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality === 'high', powerPreference: 'high-performance', alpha: false });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 'high' ? 1.75 : 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = quality === 'high'; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene.fog = new THREE.FogExp2('#7ba4a6', 0.0029);
    this.makeSky();
    const hemi = new THREE.HemisphereLight('#d9f5f3', '#193b35', 2.1); this.scene.add(hemi);
    const sun = new THREE.DirectionalLight('#ffe2aa', 3.4); sun.position.set(-70, 100, -40); sun.castShadow = quality === 'high';
    sun.shadow.mapSize.set(1024, 1024); sun.shadow.camera.left = -100; sun.shadow.camera.right = 100; sun.shadow.camera.top = 100; sun.shadow.camera.bottom = -100; this.scene.add(sun);
    this.water = this.makeWater(quality); this.scene.add(this.water);
    this.aimTexture = reticleTexture(); this.bracketTexture = makeBracketTexture();
    this.aimLeft = this.makeAim(); this.aimRight = this.makeAim(); this.aimForward = this.makeAim();
    this.makeIslands(); this.makeClouds();
    const ringGeo = new THREE.RingGeometry(0.985, 1, 128);
    this.stormRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#e7b75e', transparent: true, opacity: .45, side: THREE.DoubleSide, depthWrite: false }));
    this.stormRing.rotation.x = -Math.PI/2; this.stormRing.position.y = .8; this.stormRing.visible = false; this.scene.add(this.stormRing);
    this.camera.position.set(0, 3.6, 3.4); this.camera.lookAt(0, 1.6, 68);
    this.observer = new ResizeObserver(() => this.resize()); this.observer.observe(canvas.parentElement!); this.resize();
    canvas.addEventListener('pointerdown', this.pointerDown, { passive: false });
    canvas.addEventListener('pointermove', this.pointerMove, { passive: false });
    canvas.addEventListener('pointerup', this.pointerUp, { passive: false });
    canvas.addEventListener('pointercancel', this.pointerUp, { passive: false });
    this.animate();
  }

  private makeSky() {
    const material = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
      uniforms: { top: { value: new THREE.Color('#397d96') }, bottom: { value: new THREE.Color('#9fc2bb') }, sunColor: { value: new THREE.Color('#ffe4a3') } },
      vertexShader: 'varying vec3 vWorld; void main(){ vec4 w=modelMatrix*vec4(position,1.); vWorld=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'varying vec3 vWorld; uniform vec3 top; uniform vec3 bottom; uniform vec3 sunColor; void main(){ vec3 d=normalize(vWorld); float h=smoothstep(-.08,.65,d.y); vec3 c=mix(bottom,top,h); float sun=pow(max(dot(d,normalize(vec3(-.45,.38,-.65))),0.),180.); c+=sunColor*sun*1.5; gl_FragColor=vec4(c,1.); }'
    });
    this.scene.add(new THREE.Mesh(new THREE.SphereGeometry(420, 32, 18), material));
  }

  private makeWater(quality: 'low' | 'high') {
    const segments = quality === 'high' ? 220 : 90;
    const geometry = new THREE.PlaneGeometry(560, 560, segments, segments); geometry.rotateX(-Math.PI/2);
    const material = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, deep: { value: new THREE.Color('#043541') }, shallow: { value: new THREE.Color('#14747b') }, sky: { value: new THREE.Color('#91bdba') }, sun: { value: new THREE.Color('#ffdc95') }, fogColor: { value: new THREE.Color('#7ba4a6') }, fogDensity: { value: .0034 } },
      vertexShader: `uniform float time; varying vec3 vPos; varying vec3 vNormalW; varying float vWave; varying float vFogDepth;
        float waveH(vec2 p,float t){
          return sin(p.x*.11+t*1.3)*.62+sin(p.y*.16-t*1.05)*.38+sin((p.x+p.y)*.06+t*.7)*.58
            +sin((p.x*.9-p.y*.7)*.14+t*1.7)*.26+sin((p.x-p.y*1.3)*.23+t*2.2)*.13;
        }
        void main(){ vec3 p=position; float w=waveH(p.xz,time); p.y+=w; vWave=w;
          float e=.85;
          float hx=waveH(p.xz+vec2(e,0.),time)-waveH(p.xz-vec2(e,0.),time);
          float hz=waveH(p.xz+vec2(0.,e),time)-waveH(p.xz-vec2(0.,e),time);
          vNormalW=normalize(vec3(-hx/(2.*e),1.,-hz/(2.*e)));
          vPos=(modelMatrix*vec4(p,1.)).xyz;
          vec4 mv=viewMatrix*vec4(vPos,1.); vFogDepth=-mv.z;
          gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform float time; uniform vec3 deep; uniform vec3 shallow; uniform vec3 sky; uniform vec3 sun; uniform vec3 fogColor; uniform float fogDensity; varying vec3 vPos; varying vec3 vNormalW; varying float vWave; varying float vFogDepth;
        void main(){ vec3 viewDir=normalize(cameraPosition-vPos);
          float nx=sin(vPos.x*1.9+time*2.6)*.5+sin(vPos.x*3.7-vPos.z*1.3+time*3.4)*.5;
          float nz=sin(vPos.z*2.3-time*2.1)*.5+sin(vPos.z*4.1+vPos.x*.7-time*2.9)*.5;
          vec3 N=normalize(vNormalW+vec3(nx*.07,0.,nz*.07));
          float fres=pow(1.-max(dot(viewDir,N),0.),3.); float ripple=sin(vPos.x*.7+time*2.)*sin(vPos.z*.55-time)*.035;
          vec3 base=mix(deep,shallow,clamp(vWave*.4+.45+ripple,0.,1.)); vec3 reflected=mix(sky,vec3(.32,.57,.64),clamp(viewDir.y,0.,1.));
          vec3 halfDir=normalize(viewDir+normalize(vec3(-.45,.7,-.4))); float spec=pow(max(dot(N,halfDir),0.),140.)*.55;
          float crest=smoothstep(1.,1.6,vWave)*.3; vec3 color=mix(base,reflected,fres*.7)+sun*spec+vec3(.72,.9,.85)*crest;
          float fog=1.-exp(-fogDensity*fogDensity*vFogDepth*vFogDepth);
          color=mix(color,fogColor,clamp(fog,0.,1.));
          gl_FragColor=vec4(color,1.); }`
    });
    return new THREE.Mesh(geometry, material);
  }

  private makeAim(): THREE.Group {
    const group = new THREE.Group();
    const coreMat = new THREE.MeshBasicMaterial({ map: this.aimTexture, color: '#f3cc75', transparent: true, opacity: .6, side: THREE.DoubleSide, depthWrite: false, depthTest: false });
    const bracketMat = new THREE.MeshBasicMaterial({ map: this.bracketTexture, color: '#f3cc75', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, depthTest: false });
    const core = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), coreMat);
    const bracket = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), bracketMat);
    bracket.scale.setScalar(1.5); bracket.visible = false;
    core.renderOrder = 12; bracket.renderOrder = 12;
    group.add(core, bracket);
    group.userData.materials = [coreMat, bracketMat];
    group.userData.bracket = bracket;
    group.visible = false; group.scale.setScalar(4.2); this.scene.add(group); return group;
  }

  private aimFor(side: GunSide): THREE.Group {
    return side === 'left' ? this.aimLeft : side === 'right' ? this.aimRight : this.aimForward;
  }

  /** 准星始终正对镜头：无目标时是淡金色的炮口落点，锁定时吸附到敌船并亮起锁定框。 */
  private updateAim(group: THREE.Group, solution: AimSolution, visible: boolean, time: number) {
    group.visible = visible;
    if (!visible) return;
    const [coreMat, bracketMat] = group.userData.materials as THREE.MeshBasicMaterial[];
    const locked = solution.locked, ready = solution.ready;
    const color = locked ? (ready ? '#ff8a58' : '#c98d70') : (ready ? '#f0d28e' : '#647a76');
    coreMat.color.set(color); bracketMat.color.set(color);
    coreMat.opacity = locked ? .96 : ready ? .46 + .2 * Math.abs(Math.sin(time * 2)) : .2;
    bracketMat.opacity = locked ? .5 + .32 * Math.abs(Math.sin(time * 3.1)) : 0;
    const bracket = group.userData.bracket as THREE.Mesh;
    bracket.visible = locked;
    group.scale.setScalar(locked ? 7.2 + Math.sin(time * 3.2) * .25 : 4.2);
    const { x, z } = solution.point;
    group.position.set(x, this.wave(x, z, time) + (locked ? 5.4 : 2.8), z);
    // 正对镜头但不旋转：四角括号保持水平才读起来像「锁定框」，用呼吸缩放提供动感。
    group.quaternion.copy(this.camera.quaternion);
  }

  private makeIslands() {
    for (const island of ISLANDS) {
      const group = new THREE.Group(); group.position.set(island.position.x, -1.2, island.position.z);
      const sand = new THREE.Mesh(new THREE.CylinderGeometry(island.radius * .92, island.radius * 1.12, 2.2, 32), new THREE.MeshStandardMaterial({ color: '#c9ad72', roughness: 1 }));
      sand.receiveShadow = true; group.add(sand);
      const rock = new THREE.Mesh(new THREE.ConeGeometry(island.radius * .78, island.height, 11, 3), new THREE.MeshStandardMaterial({ color: '#526650', roughness: .95, flatShading: true }));
      rock.position.y = island.height/2; rock.castShadow = true; group.add(rock);
      const green = new THREE.Mesh(new THREE.ConeGeometry(island.radius*.64, island.height*.65, 10), new THREE.MeshStandardMaterial({ color: '#436f50', roughness: 1, flatShading: true }));
      green.position.y = island.height*.82; group.add(green);
      for (let n = 0; n < Math.floor(island.radius/3); n++) {
        const a = n * 2.4, r = island.radius * (.4 + (n%3)*.12), palm = new THREE.Group();
        palm.position.set(Math.sin(a)*r, 1.1, Math.cos(a)*r);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.14,.25,3.6,6), new THREE.MeshStandardMaterial({color:'#715232'})); trunk.position.y=1.8; trunk.rotation.z=.12; palm.add(trunk);
        for(let l=0;l<6;l++){ const leaf=new THREE.Mesh(new THREE.ConeGeometry(.48,3,4),new THREE.MeshStandardMaterial({color:'#4c8457',side:THREE.DoubleSide})); leaf.position.y=3.7; leaf.rotation.z=Math.PI/2.5; leaf.rotation.y=l*Math.PI/3; leaf.translateY(1); palm.add(leaf); }
        group.add(palm);
      }
      this.scene.add(group);
    }
  }

  private makeClouds() {
    const material = new THREE.MeshLambertMaterial({ color: '#f2ead9', transparent: true, opacity: .48, depthWrite: false });
    for (let i = 0; i < 14; i++) {
      const cloud = new THREE.Group(); const a = i * 2.39, r = 80 + (i%4)*48;
      cloud.position.set(Math.sin(a)*r, 44+(i%3)*12, Math.cos(a)*r); cloud.userData.drift = .12 + (i%3)*.04;
      for (let j=0;j<5;j++){ const puff=new THREE.Mesh(new THREE.SphereGeometry(5+(j%3)*2,8,6),material); puff.scale.y=.5; puff.position.set((j-2)*6,Math.sin(j)*2,Math.cos(j)*3); cloud.add(puff); }
      this.scene.add(cloud);
    }
  }

  private makeHullGeometry() {
    const vertices = new Float32Array([
      0,1.3,6, -2.2,1.3,3.8, 2.2,1.3,3.8, -2.45,1.3,-3.8, 2.45,1.3,-3.8, 0,1.3,-5.2,
      0,-.7,4.7, -1.25,-.9,3.2, 1.25,-.9,3.2, -1.5,-.9,-3.2, 1.5,-.9,-3.2, 0,-.6,-4.4,
    ]);
    const indices = [0,1,2, 1,3,4, 1,4,2, 3,5,4, 0,6,7,0,7,1, 0,2,8,0,8,6, 1,7,9,1,9,3, 2,4,10,2,10,8, 3,9,11,3,11,5, 4,5,11,4,11,10, 6,8,10,6,10,9,9,10,11];
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position',new THREE.BufferAttribute(vertices,3)); geo.setIndex(indices); geo.computeVertexNormals(); return geo;
  }

  private createShip(ship: ShipState) {
    const group = new THREE.Group(), hull = new THREE.Group(); group.add(hull);
    const wood = woodTexture(); wood.wrapS = wood.wrapT = THREE.RepeatWrapping; wood.repeat.set(2,2);
    const woodMat = new THREE.MeshStandardMaterial({ map: wood, color: ship.color, roughness: .72, metalness: .05 });
    const darkWood = new THREE.MeshStandardMaterial({ color:'#432c1c',roughness:.8 });
    const hullMesh = new THREE.Mesh(this.makeHullGeometry(),woodMat); hullMesh.castShadow=true; hull.add(hullMesh);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.7,.25,7.4),new THREE.MeshStandardMaterial({map:wood,color:'#ba8d54',roughness:.85})); deck.position.y=1.25; deck.castShadow=true; hull.add(deck);
    const railMat = new THREE.MeshStandardMaterial({color:'#d0a665',roughness:.6});
    const cannonMat = new THREE.MeshStandardMaterial({ color:'#31454a', metalness:.7, roughness:.35 });
    for(const side of [-1,1]){
      const rail=new THREE.Mesh(new THREE.BoxGeometry(.15,.4,7.8),railMat); rail.position.set(side*2.05,1.65,-.15); hull.add(rail);
      for(let z=-2.8;z<=2.8;z+=1.4){ const cannon=new THREE.Mesh(new THREE.CylinderGeometry(.14,.21,1.25,8),cannonMat); cannon.rotation.z=Math.PI/2; cannon.position.set(side*2.3,1.45,z); hull.add(cannon); }
    }
    const bowMount=new THREE.Mesh(new THREE.CylinderGeometry(.36,.44,.55,10),darkWood); bowMount.position.set(0,1.45,4.75); hull.add(bowMount);
    const bowCannon=new THREE.Mesh(new THREE.CylinderGeometry(.15,.22,2.15,10),cannonMat); bowCannon.rotation.x=Math.PI/2; bowCannon.position.set(0,1.66,5.35); bowCannon.castShadow=true; hull.add(bowCannon);
    const sailMat = new THREE.MeshStandardMaterial({ map:sailTexture(ship.color),side:THREE.FrontSide,roughness:.82,metalness:0 });
    const mastData = [{z:2.65,h:7.6,w:4.1},{z:0,h:10,w:5.4},{z:-2.65,h:7.4,w:4.2}];
    for(const mast of mastData){
      const pole=new THREE.Mesh(new THREE.CylinderGeometry(.12,.2,mast.h,8),darkWood); pole.position.set(0,1.5+mast.h/2,mast.z); pole.castShadow=true; hull.add(pole);
      for(let level=0;level<2;level++){
        const width=mast.w*(level?.68:1), height=mast.h*.31;
        const sailGeo=new THREE.PlaneGeometry(width,height,10,5); const pos=sailGeo.attributes.position;
        for(let i=0;i<pos.count;i++){ const x=pos.getX(i); pos.setZ(i,Math.sin((x/width+.5)*Math.PI)*.52); } sailGeo.computeVertexNormals();
        const sail=new THREE.Mesh(sailGeo,sailMat); sail.position.set(0,4.0+level*mast.h*.31,mast.z+.12); sail.castShadow=true; hull.add(sail);
        const sailRear=new THREE.Mesh(sailGeo,sailMat);sailRear.position.set(0,sail.position.y,mast.z-.12);sailRear.rotation.y=Math.PI;hull.add(sailRear);
        const yard=new THREE.Mesh(new THREE.CylinderGeometry(.07,.09,width+1,6),darkWood); yard.rotation.z=Math.PI/2; yard.position.set(0,sail.position.y+height/2+.08,mast.z); hull.add(yard);
      }
    }
    const flag=new THREE.Mesh(new THREE.PlaneGeometry(1.8,.75),new THREE.MeshBasicMaterial({color:ship.color,side:THREE.DoubleSide})); flag.position.set(.9,11.2,0); hull.add(flag);
    const wakeTexture=canvasTexture((ctx,w,h)=>{const g=ctx.createRadialGradient(w/2,h*.15,2,w/2,h*.4,w*.5);g.addColorStop(0,'rgba(225,250,240,.7)');g.addColorStop(.45,'rgba(170,225,218,.28)');g.addColorStop(1,'rgba(100,190,190,0)');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);},128,256);
    const wake=new THREE.Mesh(new THREE.PlaneGeometry(7,18),new THREE.MeshBasicMaterial({map:wakeTexture,transparent:true,opacity:.4,depthWrite:false,side:THREE.DoubleSide})); wake.rotation.x=-Math.PI/2; wake.position.set(0,.18,-10); group.add(wake);
    const ring=new THREE.Mesh(new THREE.RingGeometry(3.7,4,48),new THREE.MeshBasicMaterial({color:'#f3cc75',transparent:true,opacity:.8,side:THREE.DoubleSide,depthWrite:false})); ring.rotation.x=-Math.PI/2; ring.position.y=.25; group.add(ring);
    const label=new THREE.Sprite(new THREE.SpriteMaterial({map:labelTexture(ship.name,ship.color),transparent:true,depthTest:false})); label.scale.set(7.2,3.6,1); label.position.set(0,13,0); group.add(label);
    group.position.set(ship.position.x,0,ship.position.z); this.scene.add(group);
    const view={group,hull,hullMesh,wake,ring,label,lastName:ship.name}; this.ships.set(ship.id,view); return view;
  }

  private wave(x:number,z:number,time:number){
    return Math.sin(x*.11+time*1.3)*.62+Math.sin(z*.16-time*1.05)*.38+Math.sin((x+z)*.06+time*.7)*.58
      +Math.sin((x*.9-z*.7)*.14+time*1.7)*.26+Math.sin((x-z*1.3)*.23+time*2.2)*.13;
  }

  updateSnapshot(snapshot: GameSnapshot, playerId: string) {
    this.snapshot=snapshot; this.playerId=playerId;
    const alive=new Set(snapshot.ships.map(s=>s.id));
    for(const [id,view] of this.ships) if(!alive.has(id)){this.scene.remove(view.group);this.ships.delete(id);}
  }

  processEvents(events: GameEvent[], audio?: (kind: GameEvent['kind']) => void) {
    for(const event of events){
      if(event.kind==='cannon'){
        // 第一视角下自己的炮口就在镜头正前方，3D 火花/烟雾会糊住视野；
        // 改由 HUD 准星后坐 + 全屏炮口闪光反馈，其他船仍保留战场烟火。
        if(event.shipId!==this.playerId){
          this.burst(event.position,'#ffc36b',7,4,.24,.45);this.burst(event.position,'#b7b8ae',4,2,.65,1.0);
        }
        if(event.shipId&&event.shipId===this.playerId&&this.snapshot){
          const own=this.snapshot.ships.find(s=>s.id===this.playerId);
          if(own){
            const dx=event.position.x-own.position.x,dz=event.position.z-own.position.z;
            const sideDot=Math.cos(own.heading)*dx-Math.sin(own.heading)*dz;
            if(Math.abs(sideDot)<1.5)this.forwardPunch=1;
            else{this.swing=sideDot>0?1:-1;this.swingTimer=1.5;}
          }
        }
      }
      else if(event.kind==='hit'){this.burst(event.position,'#ffb45c',15,8,.55,1.1);this.burst(event.position,'#4d5350',8,4,1.1,2.2);}
      else if(event.kind==='sink'){this.burst(event.position,'#ff974e',26,10,1.4,2.5);this.burst(event.position,'#4a5250',16,5,2.2,4);}
      else if(event.kind==='pickup'||event.kind==='repair')this.burst(event.position,event.kind==='pickup'?'#ffe290':'#8de2ba',15,4,.8,1.2);
      else if(event.kind==='splash')this.burst(event.position,'#b7e5df',8,5,.6,1.3);
      audio?.(event.kind);
    }
  }

  private burst(position:Vec2,color:string,count:number,speed:number,life:number,grow:number){
    const material=new THREE.MeshBasicMaterial({color,transparent:true,depthWrite:false});
    for(let i=0;i<count;i++){
      const mesh=new THREE.Mesh(new THREE.IcosahedronGeometry(.16+Math.random()*.3,0),material.clone());
      mesh.position.set(position.x,1+Math.random()*1.2,position.z);this.scene.add(mesh);
      const a=Math.random()*Math.PI*2,s=speed*(.3+Math.random()*.7);
      this.effects.push({mesh,velocity:new THREE.Vector3(Math.sin(a)*s,2+Math.random()*s*.65,Math.cos(a)*s),life,maxLife:life,grow});
    }
  }

  private update(dt:number,time:number){
    this.water.material.uniforms.time.value=time;
    for(const child of this.scene.children) if(child.userData.drift){child.position.x+=child.userData.drift*dt;if(child.position.x>250)child.position.x=-250;}
    if(this.snapshot){
      for(const ship of this.snapshot.ships){
        const view=this.ships.get(ship.id)||this.createShip(ship);
        if(view.lastName!==ship.name){view.label.material.map?.dispose();view.label.material.map=labelTexture(ship.name,ship.color);view.label.material.needsUpdate=true;view.lastName=ship.name;}
        view.group.visible=ship.respawn<=0;
        view.group.position.x=THREE.MathUtils.damp(view.group.position.x,ship.position.x,12,dt);
        view.group.position.z=THREE.MathUtils.damp(view.group.position.z,ship.position.z,12,dt);
        view.group.rotation.y=ship.heading;
        const bob=this.wave(ship.position.x,ship.position.z,time)+.2;
        view.hull.position.y=bob;
        view.wake.position.y=bob-.12; view.ring.position.y=bob+.08;
        view.hull.rotation.z=Math.sin(time*1.3+ship.position.x)*.035;
        view.hull.rotation.x=Math.sin(time*.9+ship.position.z)*.025;
        const isSelf=ship.id===this.playerId;
        view.wake.visible=!isSelf&&Math.abs(ship.speed)>.5;(view.wake.material as THREE.MeshBasicMaterial).opacity=Math.min(.62,Math.abs(ship.speed)/20);
        // 第一视角看不到自己头顶的铭牌与脚下光环；船头本体保留作画面下缘前景。
        // 只隐藏船壳外壳：否则船首正面的深色立面会糊住准星下方的读数。
        view.ring.visible=false;view.label.visible=!isSelf;view.hullMesh.visible=!isSelf;
      }
      const own=this.snapshot.ships.find(s=>s.id===this.playerId);
      const solutions=own&&own.respawn<=0?solveAim(this.snapshot,this.playerId):null;
      if(own&&solutions){
        const ownView=this.ships.get(own.id);
        const forward=new THREE.Vector3(Math.sin(own.heading),0,Math.cos(own.heading));
        // portSide 指向世界 +X 侧：在相机里是「屏幕左」，也是修正后的左舷方向。
        const portSide=new THREE.Vector3(Math.cos(own.heading),0,-Math.sin(own.heading));
        // 相机跟着渲染出来的船走，船头前景才不会与视线错位。
        const target=ownView?ownView.group.position.clone():new THREE.Vector3(own.position.x,0,own.position.z);
        const portrait=this.camera.aspect<.9;
        this.swingTimer=Math.max(0,this.swingTimer-dt);
        this.forwardPunch=Math.max(0,this.forwardPunch-dt*1.6);
        const swingGoal=this.swingTimer>0?this.swing:0;
        this.swingValue+=(swingGoal-this.swingValue)*(1-Math.exp(-dt*7));
        const bob=this.wave(own.position.x,own.position.z,time);

        // —— 第一视角：眼睛在船头甲板上方，自己的船头 / 舰艏炮留在画面下缘作前景 ——
        // 眼睛与船体同步随浪升降（hull.position.y = bob + .2），只留极轻微的独立呼吸，
        // 否则浪一大船首就会「涌」到镜头前糊住视野。
        const eye=target.clone().addScaledVector(forward,3.2)
          .addScaledVector(portSide,this.swingValue*.55)
          .add(new THREE.Vector3(0,2.9+bob+Math.sin(time*1.1)*.05+(portrait?-.15:0),0));
        this.camera.position.lerp(eye,1-Math.exp(-dt*9));
        this.camera.up.set(0,1,0);
        this.camera.lookAt(target.clone().addScaledVector(forward,68)
          .addScaledVector(portSide,this.swingValue*4.2)
          .add(new THREE.Vector3(0,1.05+bob+this.forwardPunch*1.5,0)));
        // 随浪横摇 + 开炮甩头，强化「站在甲板上」的感觉
        this.camera.rotateZ(Math.sin(time*1.3+own.position.x)*.045+this.swingValue*.03);
        const fovGoal=(portrait?70:62)+(own.boostTime>0?7:0)+this.forwardPunch*2;
        this.cameraFov+=(fovGoal-this.cameraFov)*(1-Math.exp(-dt*4));
        if(Math.abs(this.camera.fov-this.cameraFov)>.02){this.camera.fov=this.cameraFov;this.camera.updateProjectionMatrix();}

        for(const solution of solutions)this.updateAim(this.aimFor(solution.side),solution,true,time);
      }else{
        this.aimLeft.visible=this.aimRight.visible=this.aimForward.visible=false;
      }
      for(const ball of this.snapshot.cannonballs){
        let mesh=this.scene.getObjectByName(ball.id) as THREE.Mesh|undefined;
        if(!mesh){mesh=new THREE.Mesh(new THREE.SphereGeometry(.22,6,5),new THREE.MeshStandardMaterial({color:'#182126',metalness:.65}));mesh.name=ball.id;this.scene.add(mesh);}
        mesh.position.set(ball.position.x,2.1+Math.sin((1.45-ball.life)/1.45*Math.PI)*4,ball.position.z);
      }
      const balls=new Set(this.snapshot.cannonballs.map(b=>b.id));
      for(const child of [...this.scene.children])if(child.name.startsWith('ball-')&&!balls.has(child.name))this.scene.remove(child);
      for(const chest of this.snapshot.chests){
        let mesh=this.scene.getObjectByName(chest.id) as THREE.Group|undefined;
        if(!mesh){mesh=new THREE.Group();mesh.name=chest.id;const box=new THREE.Mesh(new THREE.BoxGeometry(1.7,1.1,1.2),new THREE.MeshStandardMaterial({color:'#8b5329',roughness:.6}));const band=new THREE.Mesh(new THREE.BoxGeometry(1.78,.25,1.26),new THREE.MeshStandardMaterial({color:'#e7bd5f',metalness:.65,roughness:.25}));mesh.add(box,band);const glow=new THREE.PointLight('#ffd77a',2.5,9);glow.position.y=1;mesh.add(glow);this.scene.add(mesh);}
        mesh.position.set(chest.position.x,this.wave(chest.position.x,chest.position.z,time)+1,chest.position.z);mesh.rotation.y=time*.7;
      }
      const chests=new Set(this.snapshot.chests.map(c=>c.id));for(const child of [...this.scene.children])if(child.name.startsWith('chest-')&&!chests.has(child.name))this.scene.remove(child);
      this.stormRing.visible=this.snapshot.mode==='storm';this.stormRing.scale.setScalar(this.snapshot.stormRadius);
    }
    for(let i=this.effects.length-1;i>=0;i--){const e=this.effects[i];e.life-=dt;e.velocity.y-=5*dt;e.mesh.position.addScaledVector(e.velocity,dt);
      // 限制膨胀上限：否则远处命中/沉船的碎片会放大成一整片半透明六边形糊住第一视角。
      e.mesh.scale.setScalar(Math.min(4,e.mesh.scale.x+dt*e.grow));(e.mesh.material as THREE.MeshBasicMaterial).opacity=Math.max(0,e.life/e.maxLife);if(e.life<=0){this.scene.remove(e.mesh);e.mesh.geometry.dispose();(e.mesh.material as THREE.Material).dispose();this.effects.splice(i,1);}}
  }

  private animate=()=>{if(this.disposed)return;this.animation=requestAnimationFrame(this.animate);const dt=Math.min(.05,this.clock.getDelta());this.update(dt,this.clock.elapsedTime);this.renderer.render(this.scene,this.camera);};
  private resize(){const parent=this.canvas.parentElement!;const w=parent.clientWidth,h=parent.clientHeight;this.renderer.setSize(w,h,false);this.camera.aspect=w/Math.max(1,h);this.camera.updateProjectionMatrix();}
  private pointerDown=(event:PointerEvent)=>{
    if(this.dragPointer!==null||!this.snapshot)return;
    const own=this.snapshot.ships.find(s=>s.id===this.playerId&&s.respawn<=0);if(!own)return;
    const r=this.canvas.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height*.58;
    // 第一视角下整片视野就是驾驶位，画面中央区域即可拖动，不再需要点中船身。
    if(Math.hypot(event.clientX-cx,event.clientY-cy)>Math.max(140,Math.min(r.width,r.height)*.5))return;
    event.preventDefault();this.canvas.setPointerCapture(event.pointerId);
    this.dragPointer=event.pointerId;
    this.dragStart.set(event.clientX,event.clientY);
    this.dragShipStart.set(own.position.x,0,own.position.z);
    this.dragForward.set(Math.sin(own.heading),0,Math.cos(own.heading));
    this.dragPort.set(Math.cos(own.heading),0,-Math.sin(own.heading));
    this.onDrag?.({...own.position},false);
  };
  private pointerMove=(event:PointerEvent)=>{
    if(event.pointerId!==this.dragPointer)return;event.preventDefault();
    const r=this.canvas.getBoundingClientRect(),k=90/Math.max(1,Math.min(r.width,r.height));
    const dx=event.clientX-this.dragStart.x,dy=event.clientY-this.dragStart.y;
    // 屏幕右 = -portSide；屏幕上移 = 船头前方。第一视角用屏幕位移换算，避免仰角射线打不到水面。
    const offset=this.dragForward.clone().multiplyScalar(-dy*k).addScaledVector(this.dragPort,-dx*k);
    this.onDrag?.({x:this.dragShipStart.x+offset.x,z:this.dragShipStart.z+offset.z},false);
  };
  private pointerUp=(event:PointerEvent)=>{if(event.pointerId!==this.dragPointer)return;event.preventDefault();this.dragPointer=null;this.onDrag?.(null,true);};
  dispose(){
    this.disposed=true;cancelAnimationFrame(this.animation);this.observer.disconnect();
    this.canvas.removeEventListener('pointerdown',this.pointerDown);this.canvas.removeEventListener('pointermove',this.pointerMove);
    this.canvas.removeEventListener('pointerup',this.pointerUp);this.canvas.removeEventListener('pointercancel',this.pointerUp);
    for(const group of [this.aimLeft,this.aimRight,this.aimForward]){
      for(const child of group.children)(child as THREE.Mesh).geometry.dispose();
      for(const material of group.userData.materials as THREE.Material[])material.dispose();
    }
    this.aimTexture.dispose();this.bracketTexture.dispose();this.renderer.dispose();
  }
}
