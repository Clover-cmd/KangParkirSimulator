import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* ============ util & save ============ */
const $ = id => document.getElementById(id);
const rand = (a,b)=>a+Math.random()*(b-a);
const randi = (a,b)=>Math.floor(rand(a,b+1));
const pick = arr=>arr[Math.floor(Math.random()*arr.length)];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const fmt = n=>'Rp'+Math.round(n).toLocaleString('id-ID');
const V3=(x,y,z)=>new THREE.Vector3(x,y,z);

const SAVE_KEY='kang-parkir-save-v2';
let save={money:20000,totalEarned:0,bestShift:0,location:'martbiru',vest:0,weather:'cerah',
  upgrades:{hire:0,vest:0,whistle:0,lapak:0,shoes:0,branch:0,team:0,motor:0,rarevest:0,lapakdekor:0},muted:false,volume:.8,graphics:'rendah',autoQuality:true,overlay:'halus',
  career:{level:1,territory:50,regulars:0,shifts:0},day:1,hour:7,needs:{energy:100,hunger:100,clean:100},
  story:{chapter:0,choice:'',done:false},owners:{},team:[],viral:{count:0,lastDay:0},
  home:{wallpaper:0,floor:0,items:null},motorMod:{color:0xe33b3b,velg:0xc9ced4,exhaust:0,lamp:0,sticker:0,engine:0},
  business:{tambal:0,cuci:0,kopi:0,jas:0,helm:0},security:{camera:0,fence:0},priceMul:1,empSchedule:'pagi',expansion:0,
  stats:{tunai:0,qris:0,kabur:0,karcis:0,valet:0,helped:0,raceWins:0}};
try{ const s=JSON.parse(localStorage.getItem(SAVE_KEY)); if(s) save={...save,...s,upgrades:{...save.upgrades,...(s.upgrades||{})},career:{...save.career,...(s.career||{})},
  needs:{...save.needs,...(s.needs||{})},story:{...save.story,...(s.story||{})},home:{...save.home,...(s.home||{})},
  motorMod:{...save.motorMod,...(s.motorMod||{})},business:{...save.business,...(s.business||{})},
  security:{...save.security,...(s.security||{})},stats:{...save.stats,...(s.stats||{})}}; }catch(e){}
function persist(){ try{localStorage.setItem(SAVE_KEY,JSON.stringify(save));}catch(e){} }

/* ============ audio (synth) ============ */
const AudioSys={
  ctx:null,master:null,rainGain:null,ambGain:null,
  init(){ if(this.ctx) { if(this.ctx.state==='suspended') this.ctx.resume(); return; }
    const AC=window.AudioContext||window.webkitAudioContext; if(!AC) return;
    this.ctx=new AC(); this.master=this.ctx.createGain();
    this.master.gain.value=save.muted?0:save.volume; this.master.connect(this.ctx.destination);
    this.startAmbience(); },
  setVolume(v){ save.volume=v; if(this.master&&!save.muted) this.master.gain.value=v; this.syncFileVolume(); persist(); },
  setMuted(m){ save.muted=m; if(this.master) this.master.gain.value=m?0:save.volume; this.syncFileVolume(); persist(); },
  noiseBuffer(){ if(this._nb) return this._nb; const c=this.ctx,b=c.createBuffer(1,c.sampleRate*2,c.sampleRate),d=b.getChannelData(0);
    for(let i=0;i<d.length;i++) d[i]=Math.random()*2-1; return this._nb=b; },
  tone(freq,dur,type='sine',vol=.25,slideTo=null,delay=0){ if(!this.ctx)return; const c=this.ctx,t=c.currentTime+delay;
    const o=c.createOscillator(),g=c.createGain(); o.type=type; o.frequency.setValueAtTime(freq,t);
    if(slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20,slideTo),t+dur);
    g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(vol,t+.012); g.gain.exponentialRampToValueAtTime(.001,t+dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t+dur+.05); },
  noise(dur,vol=.2,filterFreq=1000,type='bandpass',slideTo=null,delay=0){ if(!this.ctx)return; const c=this.ctx,t=c.currentTime+delay;
    const s=c.createBufferSource(); s.buffer=this.noiseBuffer(); s.loop=true;
    const f=c.createBiquadFilter(); f.type=type; f.frequency.setValueAtTime(filterFreq,t); f.Q.value=1.1;
    if(slideTo) f.frequency.exponentialRampToValueAtTime(slideTo,t+dur);
    const g=c.createGain(); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(vol,t+.02);
    g.gain.exponentialRampToValueAtTime(.001,t+dur);
    s.connect(f).connect(g).connect(this.master); s.start(t); s.stop(t+dur+.05); },
  whistle(){ this.file('whistle',{volume:.9}); if(!this.ctx)return; const c=this.ctx,t=c.currentTime;
    for(const [dt,dur] of [[0,.16],[.2,.3]]){ const o=c.createOscillator(),g=c.createGain(),lfo=c.createOscillator(),lg=c.createGain();
      o.type='square'; o.frequency.value=2350; lfo.frequency.value=38; lg.gain.value=260;
      lfo.connect(lg).connect(o.frequency); g.gain.setValueAtTime(0,t+dt);
      g.gain.linearRampToValueAtTime(.11,t+dt+.02); g.gain.setValueAtTime(.11,t+dt+dur-.03);
      g.gain.linearRampToValueAtTime(0,t+dt+dur); o.connect(g).connect(this.master);
      o.start(t+dt);o.stop(t+dt+dur+.02);lfo.start(t+dt);lfo.stop(t+dt+dur+.02); }
    this.noise(.45,.05,3200,'highpass'); },
  horn(big=false){ this.file(big?'horn-car':'horn-motor',{volume:.8}); const f=big?196:392; this.tone(f,.5,'sawtooth',.16); this.tone(f*1.26,.5,'sawtooth',.13); this.tone(f*2,.45,'square',.05); },
  coin(tip=false){ this.file(tip?'tip':'coin',{volume:.9}); if(tip)this.file('cash-register',{volume:.55}); const notes=tip?[1318,1760,2217,2637]:[1568,2093];
    notes.forEach((f,i)=>this.tone(f,.22,'triangle',.22,null,i*.07)); },
  fail(){ this.file('fail',{volume:.85}); this.npc('mahal'); this.tone(320,.35,'sawtooth',.14,140); },
  screech(){ this.file('tire-screech',{volume:.9}); this.noise(.55,.16,2400,'bandpass',700); },
  engine(rev=1){ if(!this.ctx)return; const c=this.ctx,t=c.currentTime;
    const o=c.createOscillator(),f=c.createBiquadFilter(),g=c.createGain();
    o.type='sawtooth'; o.frequency.setValueAtTime(55,t);
    o.frequency.exponentialRampToValueAtTime(55+130*rev,t+.5);
    o.frequency.exponentialRampToValueAtTime(60,t+1.1);
    f.type='lowpass'; f.frequency.value=420; g.gain.setValueAtTime(0,t);
    g.gain.linearRampToValueAtTime(.13,t+.08); g.gain.exponentialRampToValueAtTime(.001,t+1.15);
    o.connect(f).connect(g).connect(this.master); o.start(t); o.stop(t+1.2);
    for(let i=0;i<7;i++) this.noise(.05,.05,300,'lowpass',null,i*.13); },
  pop(){ this.file('pop',{volume:.7}); this.tone(660,.09,'triangle',.18,990); },
  files:{},loops:{},lastFile:'',filePlays:0,
  file(name,opts={}){ try{
      const key=name+(opts.loop?':loop':'');
      let a=this.files[key];
      if(!a){ a=new Audio((name.startsWith('v4/')?'assets/':'assets/audio/')+name+'.ogg'); a.preload='auto'; a.loop=!!opts.loop; this.files[key]=a; }
      a.volume=save.muted?0:clamp((opts.volume??.75)*save.volume,0,1);
      if(!opts.loop) a.currentTime=0;
      const pr=a.play(); if(pr&&pr.catch) pr.catch(()=>{});
      this.lastFile=name; this.filePlays++; return a;
    }catch(e){ return null; } },
  loopFile(slot,name,volume=.5){ if(this.loops[slot]&&this.loops[slot].datasetName===name){
      this.loops[slot].volume=save.muted?0:volume*save.volume; return this.loops[slot]; }
    if(this.loops[slot]){ this.loops[slot].pause(); }
    const a=this.file(name,{loop:true,volume}); if(a){ a.datasetName=name; this.loops[slot]=a; } return a; },
  stopLoop(slot){ if(this.loops[slot]) this.loops[slot].pause(); },
  syncFileVolume(){ for(const a of Object.values(this.files)) a.volume=save.muted?0:save.volume*.75; },
  music(mode){ const v4=Math.random()<.55; const map={menu:v4?'v4/audio/music-menu2':'music-menu',shift:v4?'v4/audio/music-shift2':'music-shift',event:v4?'v4/audio/music-event2':'music-event'};
    if(map[mode]) this.loopFile('music',map[mode],mode==='event'?.62:.48); },
  ambienceFile(){ const locMap={warkop:'v4/audio/ambience-warkop',pasar:'v4/audio/ambience-pasar',kampus:'v4/audio/ambience-kampus',masjid:'v4/audio/ambience-masjid'};
    const name=G.weather==='hujan'?'v4/audio/hujan-deras':(G.rushHour?'v4/audio/ambience-rushhour':(locMap[save.location]||(G.weather==='malam'?'ambience-night':'ambience-day')));
    this.loopFile('ambience',name,.42); },
  npc(kind){ this.file('npc-'+kind,{volume:.8}); },
  engineFile(kind){ const v4=Math.random()<.6; const map=v4?{matic:'v4/audio/engine-matic2',bebek:'v4/audio/engine-bebek2',sport:'v4/audio/engine-sport2',ojek:'v4/audio/engine-ojek2',luxury:'v4/audio/engine-luxury2'}:{matic:'engine-matic',bebek:'engine-bebek',sport:'engine-sport',ojek:'engine-ojek',luxury:'engine-luxury'};
    this.file(map[kind]||(v4?'v4/audio/engine-car2':'engine-car'),{volume:.72}); },
  v4(name,volume=.8){ this.file('v4/audio/'+name,{volume}); },
  startAmbience(){ const c=this.ctx;
    const mk=(freq,type)=>{ const s=c.createBufferSource(); s.buffer=this.noiseBuffer(); s.loop=true;
      const f=c.createBiquadFilter(); f.type=type; f.frequency.value=freq;
      const g=c.createGain(); g.gain.value=0; s.connect(f).connect(g).connect(this.master); s.start(); return g; };
    this.ambGain=mk(240,'lowpass'); this.ambGain.gain.value=.035;      // distant traffic
    this.rainGain=mk(1600,'bandpass');                                  // rain, gain by weather
  },
  setRain(on){ if(this.ctx) this.ambienceFile(); if(this.rainGain) this.rainGain.gain.linearRampToValueAtTime(on?.075:0,this.ctx.currentTime+1); }
};

/* ============ renderer / scene ============ */
const canvas=$('game');
const renderer=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance',stencil:false});
renderer.setPixelRatio(Math.min(devicePixelRatio||1,1));
renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.18;
renderer.outputColorSpace=THREE.SRGBColorSpace;
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x7fb8dc);
scene.fog=new THREE.Fog(0xa9c9d8,42,132);
let envTexture=null;
function ensureEnvironment(){ if(envTexture) return envTexture;
  const pmrem=new THREE.PMREMGenerator(renderer);
  envTexture=pmrem.fromScene(new RoomEnvironment(),.04).texture; pmrem.dispose(); return envTexture; }
scene.environmentIntensity=.3;
const camera=new THREE.PerspectiveCamera(63,1,.1,190);
const GRAPHICS_PROFILES={
  rendah:{label:'Rendah',desc:'Performa maks',pixelRatio:.72,shadow:false,shadowSize:512,rain:140,particles:24,env:0,fogNear:26,fogFar:82,cameraFar:130,vignette:false,clouds:false,pointLights:false,anisotropy:1,viewDist:88,maxTraffic:3,maxPeds:3,maxCust:5},
  sedang:{label:'Sedang',desc:'Seimbang',pixelRatio:1.1,shadow:true,shadowSize:1024,rain:650,particles:90,env:.28,fogNear:48,fogFar:140,cameraFar:210,vignette:true,clouds:true,pointLights:true,anisotropy:4,viewDist:135,maxTraffic:8,maxPeds:7,maxCust:9},
  tinggi:{label:'Tinggi',desc:'Detail maksimum',pixelRatio:1.6,shadow:true,shadowSize:2048,rain:1200,particles:180,env:.44,fogNear:58,fogFar:185,cameraFar:300,vignette:true,clouds:true,pointLights:true,anisotropy:8,viewDist:200,maxTraffic:12,maxPeds:10,maxCust:12}
};
if(!GRAPHICS_PROFILES[save.graphics]) save.graphics='sedang';
let graphicsProfile=GRAPHICS_PROFILES[save.graphics];
let fpsEMA=60,fpsUiTimer=0;
function resize(){ const w=innerWidth,h=innerHeight; renderer.setSize(w,h,false);
  camera.aspect=w/h; camera.updateProjectionMatrix(); }
addEventListener('resize',resize); resize();

const hemi=new THREE.HemisphereLight(0xcfe8ff,0x5c6b4a,.95); scene.add(hemi);
const sun=new THREE.DirectionalLight(0xfff2d8,2.5);
sun.position.set(28,42,18); sun.castShadow=true;
sun.shadow.mapSize.set(1536,1536);
sun.shadow.camera.left=-42; sun.shadow.camera.right=42; sun.shadow.camera.top=38; sun.shadow.camera.bottom=-32; sun.shadow.normalBias=.025;
sun.shadow.camera.far=120; sun.shadow.bias=-.0004; scene.add(sun); scene.add(sun.target);
const fill=new THREE.DirectionalLight(0xbcd9ff,.42); fill.position.set(-24,18,34); scene.add(fill);
const storeGlow=new THREE.PointLight(0xffd9a0,18,30,1.7); storeGlow.position.set(0,4.4,-4.5); scene.add(storeGlow);

/* ============ procedural textures ============ */
function canvasTex(w,h,draw,repeat){ const c=document.createElement('canvas'); c.width=w;c.height=h;
  draw(c.getContext('2d'),w,h); const t=new THREE.CanvasTexture(c);
  t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=4;
  if(repeat){ t.wrapS=t.wrapT=THREE.RepeatWrapping; t.repeat.set(repeat[0],repeat[1]); } return t; }

/* ============ v3 real asset pack (file:// safe: <img>/Audio, no fetch/module) ============ */
const AssetSys={loaded:0,total:0,failed:[],textures:{},ready:false,
  track(promise,label){ this.total++; this.update();
    return promise.then(v=>{this.loaded++;this.update();return v;})
      .catch(e=>{this.loaded++;this.failed.push(label);this.update();return null;}); },
  update(){ const pct=this.total?Math.round(this.loaded/this.total*100):0;
    const fill=$('loading-fill'),txt=$('loading-pct'),label=$('loading-text');
    if(fill)fill.style.width=pct+'%'; if(txt)txt.textContent=pct+'%';
    if(label)label.textContent=this.loaded>=this.total?'Lapak siap. Selamat menjaga parkir!':
      'Memuat tekstur, lapak, dan audio… '+this.loaded+'/'+this.total; },
  image(src){ return new Promise((resolve,reject)=>{ const img=new Image();
    img.onload=()=>resolve(img); img.onerror=reject; img.src=src; }); },
  texture(src,repeat,srgb=true){ const key=src+'|'+(repeat?repeat.join('x'):'');
    if(this.textures[key]) return Promise.resolve(this.textures[key]);
    return this.track(this.image(src).then(img=>{
      const maxDim=save.graphics==='rendah'?640:save.graphics==='sedang'?1024:2048;
      let source=img;
      if(img.width>maxDim||img.height>maxDim){
        const scale=maxDim/Math.max(img.width,img.height);
        const cv=document.createElement('canvas');
        cv.width=Math.max(2,Math.round(img.width*scale));
        cv.height=Math.max(2,Math.round(img.height*scale));
        cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);
        source=cv;
      }
      const t=new THREE.Texture(source);
      t.needsUpdate=true; t.anisotropy=graphicsProfile.anisotropy;
      if(srgb)t.colorSpace=THREE.SRGBColorSpace;
      if(repeat){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(repeat[0],repeat[1]);}
      this.textures[key]=t; return t; }),src); }
};
const textureSlots=[];
function regPBR(material,name,repeat,v4=false){ textureSlots.push({material,name,repeat,v4});
  const ready=AssetSys.current&&AssetSys.current[name];
  if(ready){ if(ready[0])material.map=ready[0]; if(ready[1])material.normalMap=ready[1];
    if(ready[2])material.roughnessMap=ready[2]; material.needsUpdate=true; }
  return material; }
async function loadPBRTextures(tier){ AssetSys.current=AssetSys.current||{};
  const jobs=[]; const byName={};
  for(const slot of textureSlots){
    const base=(slot.v4?'assets/v4/textures/':'assets/textures/')+tier+'/'+slot.name;
    const wantNormal=tier!=='rendah', wantRough=tier==='tinggi';
    jobs.push(Promise.all([
      AssetSys.texture(base+'_albedo.jpg',slot.repeat,true),
      wantNormal?AssetSys.texture(base+'_normal.jpg',slot.repeat,false):Promise.resolve(null),
      wantRough?AssetSys.texture(base+'_roughness.jpg',slot.repeat,false):Promise.resolve(null)
    ]).then(([alb,nor,rou])=>{ AssetSys.current[slot.name]=[alb,nor,rou]; if(alb)slot.material.map=alb;
      slot.material.normalMap=nor||null;
      if(nor)slot.material.normalScale=new THREE.Vector2(.72,.72);
      slot.material.roughnessMap=rou||null;
      slot.material.needsUpdate=true; }));
  }
  await Promise.all(jobs);
}
const decalCache={};
function decalMaterial(name){ if(decalCache[name])return decalCache[name];
  const m=new THREE.MeshStandardMaterial({roughness:.78});
  decalCache[name]=m;
  AssetSys.texture('assets/decals/'+name+(name==='stickers'?'.png':'.jpg'),null,true).then(t=>{if(t){m.map=t;m.needsUpdate=true;}});
  return m; }
const asphaltTex=canvasTex(512,512,(g,w,h)=>{
  const grad=g.createLinearGradient(0,0,w,h); grad.addColorStop(0,'#454b52'); grad.addColorStop(.5,'#565d64'); grad.addColorStop(1,'#3f464d');
  g.fillStyle=grad; g.fillRect(0,0,w,h);
  for(let i=0;i<26000;i++){ const v=randi(95,225); g.fillStyle=`rgba(${v},${v},${v-randi(0,18)},${rand(.08,.42)})`;
    g.fillRect(rand(0,w),rand(0,h),rand(.7,2.2),rand(.7,2.2)); }
  for(let i=0;i<42;i++){ g.fillStyle=`rgba(16,18,21,${rand(.05,.18)})`;
    g.beginPath(); g.ellipse(rand(0,w),rand(0,h),rand(12,86),rand(6,34),rand(0,3),0,7); g.fill(); }
  g.strokeStyle='rgba(18,20,23,.5)'; g.lineWidth=1.4;
  for(let i=0;i<18;i++){ let x=rand(0,w),y=rand(0,h); g.beginPath(); g.moveTo(x,y);
    for(let j=0;j<9;j++){ x+=rand(-34,34); y+=rand(-22,22); g.lineTo(x,y); } g.stroke(); }
  for(let i=0;i<26;i++){ g.strokeStyle=`rgba(232,228,210,${rand(.03,.1)})`; g.lineWidth=rand(2,7);
    g.beginPath(); g.arc(rand(0,w),rand(0,h),rand(18,90),rand(0,3),rand(3,6)); g.stroke(); }
},[15,15]);
const pavingTex=canvasTex(512,512,(g,w,h)=>{ g.fillStyle='#777168'; g.fillRect(0,0,w,h);
  const s=86; for(let y=0;y<h+s;y+=s)for(let x=0;x<w+s;x+=s){
    const v=randi(-13,15); g.fillStyle=`rgb(${154+v},${148+v},${134+v})`; g.fillRect(x+3,y+3,s-6,s-6);
    g.fillStyle='rgba(255,255,255,.13)'; g.fillRect(x+3,y+3,s-6,4);
    g.fillStyle='rgba(0,0,0,.16)'; g.fillRect(x+3,y+s-8,s-6,5); }
  for(let i=0;i<15000;i++){ g.fillStyle=`rgba(55,50,42,${rand(.05,.28)})`; g.fillRect(rand(0,w),rand(0,h),rand(1,2.4),rand(1,2.4)); }
  for(let i=0;i<22;i++){ g.fillStyle=`rgba(45,48,42,${rand(.05,.16)})`;
    g.beginPath(); g.ellipse(rand(0,w),rand(0,h),rand(10,58),rand(5,22),rand(0,3),0,7); g.fill(); } },[18,5]);
const grassTex=canvasTex(512,512,(g,w,h)=>{ g.fillStyle='#406c32'; g.fillRect(0,0,w,h);
  for(let i=0;i<90;i++){ g.fillStyle=`rgba(${randi(45,80)},${randi(95,135)},${randi(35,65)},.35)`;
    g.beginPath(); g.ellipse(rand(0,w),rand(0,h),rand(20,90),rand(12,45),rand(0,3),0,7); g.fill(); }
  for(let i=0;i<24000;i++){ g.strokeStyle=`rgba(${randi(55,125)},${randi(125,190)},${randi(40,85)},.75)`;
    const x=rand(0,w),y=rand(0,h); g.beginPath(); g.moveTo(x,y); g.lineTo(x+rand(-3,3),y-rand(3,9)); g.stroke(); } },[22,22]);
const wallTex=canvasTex(512,512,(g,w,h)=>{ g.fillStyle='#e7dfd0'; g.fillRect(0,0,w,h);
  for(let i=0;i<18000;i++){ const v=randi(185,245); g.fillStyle=`rgba(${v},${v-8},${v-28},${rand(.08,.3)})`;
    g.fillRect(rand(0,w),rand(0,h),rand(1,3),rand(1,3)); }
  g.strokeStyle='rgba(105,92,72,.24)'; g.lineWidth=2;
  for(let y=0;y<=h;y+=86){ g.beginPath(); g.moveTo(0,y); g.lineTo(w,y); g.stroke(); }
  for(let i=0;i<36;i++){ const x=rand(0,w); const gr=g.createLinearGradient(x,0,x,h);
    gr.addColorStop(0,'rgba(80,72,58,.16)'); gr.addColorStop(1,'rgba(80,72,58,0)');
    g.fillStyle=gr; g.fillRect(x,rand(0,180),rand(3,15),rand(90,330)); } },[5,2]);
const roofTex=canvasTex(512,256,(g,w,h)=>{ g.fillStyle='#7c4a38'; g.fillRect(0,0,w,h);
  for(let y=0;y<h;y+=34)for(let x=-30;x<w;x+=52){ g.fillStyle=`rgb(${randi(118,158)},${randi(62,86)},${randi(44,62)})`;
    g.beginPath(); g.arc(x+(y%68?26:0),y+34,27,Math.PI,0); g.fill();
    g.strokeStyle='rgba(45,20,14,.45)'; g.stroke(); } },[7,2]);
function posterTex(title,sub,bg,fg){ return canvasTex(384,512,(g,w,h)=>{
  const gr=g.createLinearGradient(0,0,w,h); gr.addColorStop(0,bg); gr.addColorStop(1,'#101820');
  g.fillStyle=gr; g.fillRect(0,0,w,h);
  g.fillStyle='rgba(255,255,255,.14)'; g.beginPath(); g.arc(w*.82,h*.18,105,0,7); g.fill();
  g.beginPath(); g.arc(w*.12,h*.86,130,0,7); g.fill();
  g.strokeStyle=fg; g.lineWidth=7; g.strokeRect(18,18,w-36,h-36);
  g.fillStyle=fg; g.textAlign='center'; g.font='950 64px Arial';
  const words=title.split(' '); words.forEach((word,i)=>g.fillText(word,w/2,150+i*68));
  g.font='800 30px Arial'; g.fillText(sub,w/2,h-82);
  g.fillRect(72,h-58,w-144,8); }); }
function plateTex(){ return canvasTex(256,96,(g,w,h)=>{ g.fillStyle='#f5f5f0'; g.fillRect(0,0,w,h);
  g.strokeStyle='#15181c'; g.lineWidth=7; g.strokeRect(5,5,w-10,h-10);
  g.fillStyle='#15181c'; g.font='950 48px Arial'; g.textAlign='center'; g.textBaseline='middle';
  g.fillText('B '+randi(1000,9999)+' '+String.fromCharCode(randi(65,90))+String.fromCharCode(randi(65,90)),w/2,h/2+2); }); }
function facadeTex(base,win){ return canvasTex(256,256,(g,w,h)=>{ g.fillStyle=base; g.fillRect(0,0,w,h);
  for(let y=18;y<h-30;y+=52)for(let x=16;x<w-30;x+=48){ g.fillStyle=win; g.fillRect(x,y,32,38);
    g.fillStyle='rgba(255,255,255,.35)'; g.fillRect(x+3,y+3,12,16); g.strokeStyle='rgba(0,0,0,.35)'; g.strokeRect(x,y,32,38); }
  g.fillStyle='rgba(0,0,0,.14)'; g.fillRect(0,h-16,w,16); }); }
function bannerTex(text,bg,fg){ return canvasTex(512,128,(g,w,h)=>{ g.fillStyle=bg; g.fillRect(0,0,w,h);
  g.strokeStyle=fg; g.lineWidth=6; g.strokeRect(8,8,w-16,h-16);
  g.fillStyle=fg; g.font='900 52px Arial'; g.textAlign='center'; g.textBaseline='middle';
  g.fillText(text,w/2,h/2+2); }); }
function signTexture(name,sub,colors){ return canvasTex(1024,192,(g,w,h)=>{
  g.fillStyle=colors[0]; g.fillRect(0,0,w,h);
  g.fillStyle=colors[1]; g.fillRect(0,h-38,w,38);
  g.fillStyle=colors[2]; g.fillRect(0,0,w,16);
  g.beginPath(); g.arc(96,h/2-8,58,0,7); g.fillStyle='#fff'; g.fill();
  g.fillStyle=colors[0]; g.font='950 74px Arial'; g.textAlign='center'; g.textBaseline='middle';
  g.fillText(name[0],96,h/2-6);
  g.fillStyle='#fff'; g.textAlign='left'; g.font='950 88px Arial';
  g.fillText(name,182,h/2-22);
  g.font='700 34px Arial'; g.fillStyle=colors[2]==='#ffffff'?'#ffe9b0':colors[2];
  g.fillText(sub,186,h-58); }); }

/* ============ material / mesh helpers ============ */
const MAT={};
function mat(color,rough=.75,metal=0){ const k=color+'|'+rough+'|'+metal;
  if(!MAT[k]) MAT[k]=new THREE.MeshStandardMaterial({color,roughness:rough,metalness:metal}); return MAT[k]; }
const glassMat=new THREE.MeshPhysicalMaterial({color:0x9fd4e8,roughness:.06,metalness:.1,transparent:true,opacity:.58,clearcoat:1,clearcoatRoughness:.08,envMapIntensity:1.5});
const darkGlass=new THREE.MeshPhysicalMaterial({color:0x162b38,roughness:.05,metalness:.25,clearcoat:1,clearcoatRoughness:.05,envMapIntensity:1.7});
const chromeMat=new THREE.MeshStandardMaterial({color:0xe4e9ed,roughness:.16,metalness:.95,envMapIntensity:1.4});
function paintMat(color){ const m=new THREE.MeshPhysicalMaterial({color,roughness:.28,metalness:.08,clearcoat:.9,clearcoatRoughness:.16,envMapIntensity:1.05}); return regPBR(m,'carpaint',[2,2]); }
const tireMat=regPBR(new THREE.MeshStandardMaterial({color:0xffffff,roughness:.95}),'tire',[6,1]);
const seatMat=regPBR(new THREE.MeshStandardMaterial({color:0xffffff,roughness:.85}),'seat',[2,2]);
const GEO_CACHE={};
function cachedGeo(key,make){ if(!GEO_CACHE[key]) GEO_CACHE[key]=make(); return GEO_CACHE[key]; }
function box(w,h,d,color,x=0,y=0,z=0,rough=.75){ const m=new THREE.Mesh(cachedGeo('b'+w+','+h+','+d,()=>new THREE.BoxGeometry(w,h,d)),
  typeof color==='object'?color:mat(color,rough)); m.position.set(x,y,z);
  m.castShadow=true; m.receiveShadow=true; return m; }
function rbox(w,h,d,r,color,x=0,y=0,z=0,rough=.55,metal=.08){ const m=new THREE.Mesh(
  cachedGeo('r'+w+','+h+','+d+','+r,()=>new RoundedBoxGeometry(w,h,d,2,r)), typeof color==='object'?color:mat(color,rough,metal));
  m.position.set(x,y,z); m.castShadow=true; m.receiveShadow=true; return m; }
function cyl(rt,rb,h,color,x=0,y=0,z=0,seg=14){ const m=new THREE.Mesh(cachedGeo('c'+rt+','+rb+','+h+','+seg,()=>new THREE.CylinderGeometry(rt,rb,h,seg)),
  typeof color==='object'?color:mat(color,.7)); m.position.set(x,y,z);
  m.castShadow=true; m.receiveShadow=true; return m; }
function sph(r,color,x=0,y=0,z=0,sx=1,sy=1,sz=1){ const m=new THREE.Mesh(cachedGeo('s'+r,()=>new THREE.SphereGeometry(r,12,9)),
  typeof color==='object'?color:mat(color,.65)); m.position.set(x,y,z); m.scale.set(sx,sy,sz);
  m.castShadow=true; m.receiveShadow=true; return m; }
function capsule(r,len,color,x=0,y=0,z=0){ const m=new THREE.Mesh(cachedGeo('k'+r+','+len,()=>new THREE.CapsuleGeometry(r,len,3,8)),
  typeof color==='object'?color:mat(color,.8)); m.position.set(x,y,z); m.castShadow=true; return m; }
function plane(w,h,material,x=0,y=0,z=0,rx=-Math.PI/2){ const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),material);
  m.rotation.x=rx; m.position.set(x,y,z); m.receiveShadow=true; return m; }


/* ============ wireframe / edge overlay (v5.1) ============
   Selective panel-edge lines, merged into ONE LineSegments per actor or
   static group, distance-culled. Modes: mati / halus / tegas. */
const OVERLAY_MODES={
  mati:{label:'Mati',desc:'Tanpa garis',opacity:0,color:0x14202c},
  halus:{label:'Halus',desc:'Garis panel tipis',opacity:.46,color:0xffffff},
  tegas:{label:'Tegas',desc:'Garis panel kuat',opacity:.88,color:0xffffff},
};
if(!OVERLAY_MODES[save.overlay]) save.overlay='halus';
const overlayMat=new THREE.LineBasicMaterial({color:0xffffff,vertexColors:true,
  transparent:true,opacity:OVERLAY_MODES[save.overlay].opacity,depthWrite:false});
const overlayEntries=[];           // {line,anchor}
const EDGE_CACHE=new Map();
function edgeGeometry(geo,threshold){
  const key=geo.uuid+'|'+threshold;
  if(!EDGE_CACHE.has(key)) EDGE_CACHE.set(key,new THREE.EdgesGeometry(geo,threshold));
  return EDGE_CACHE.get(key);
}
/* tag a mesh for panel-edge overlay; threshold = min crease angle (deg) */
function ov(mesh,threshold=26){ if(mesh&&mesh.isMesh) mesh.userData.ov=threshold; return mesh; }
function overlayGeomFor(mesh,matrix){
  const e=edgeGeometry(mesh.geometry,mesh.userData.ov||26).clone();
  e.applyMatrix4(matrix);
  // adaptive line color: light lines on dark paint, dark lines on light panels
  const col=mesh.material&&mesh.material.color?mesh.material.color:null;
  const lum=col?(col.r*.3+col.g*.55+col.b*.15):1;
  const rgb=lum<.34?[.82,.92,1]:[.07,.11,.15];
  const n=e.attributes.position.count, carr=new Float32Array(n*3);
  for(let i=0;i<n;i++){ carr[i*3]=rgb[0]; carr[i*3+1]=rgb[1]; carr[i*3+2]=rgb[2]; }
  e.setAttribute('color',new THREE.BufferAttribute(carr,3));
  return e;
}
function addOverlayLine(parent,geoms,anchor){
  if(!geoms.length) return null;
  let total=0; for(const g of geoms) total+=g.attributes.position.count;
  if(!total) return null;
  const pos=new Float32Array(total*3), colArr=new Float32Array(total*3); let off=0;
  for(const g of geoms){ pos.set(g.attributes.position.array,off);
    if(g.attributes.color) colArr.set(g.attributes.color.array,off);
    off+=g.attributes.position.array.length; g.dispose(); }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.BufferAttribute(colArr,3));
  geo.computeBoundingSphere();
  const line=new THREE.LineSegments(geo,overlayMat);
  line.renderOrder=3; line.castShadow=false; line.receiveShadow=false;
  line.userData.overlayLine=true;
  parent.add(line);
  overlayEntries.push({line,anchor:anchor||parent});
  line.visible=save.overlay!=='mati';
  return line;
}
/* for roots that are NOT merged afterwards (store, house, furniture, steer) */
function attachOverlay(root,anchor){
  root.updateMatrixWorld(true);
  const inv=new THREE.Matrix4().copy(root.matrixWorld).invert();
  const geoms=[];
  root.traverse(o=>{
    if(o.isMesh&&o.userData.ov&&!o.userData.ovDone){
      o.userData.ovDone=true;
      const m=new THREE.Matrix4().multiplyMatrices(inv,o.matrixWorld);
      geoms.push(overlayGeomFor(o,m));
    }
  });
  return addOverlayLine(root,geoms,anchor||root);
}
const _ovPos=new THREE.Vector3();
function updateOverlayVisibility(){
  const mode=save.overlay;
  if(mode==='mati'){ for(const e of overlayEntries) e.line.visible=false; return; }
  const range=save.graphics==='rendah'?30:save.graphics==='sedang'?46:64;
  for(const e of overlayEntries){
    if(!e.anchor||!e.line.parent){ e.line.visible=false; continue; }
    e.anchor.getWorldPosition(_ovPos);
    e.line.visible=_ovPos.distanceToSquared(camera.position)<range*range;
  }
}
function applyOverlay(mode,announce){
  if(!OVERLAY_MODES[mode]) mode='halus';
  save.overlay=mode; persist();
  overlayMat.opacity=OVERLAY_MODES[mode].opacity;
  
  document.querySelectorAll('.overlay-chip').forEach(ch=>ch.classList.toggle('sel',ch.dataset.o===mode));
  updateOverlayVisibility();
  if(announce) toast('Overlay Model: '+OVERLAY_MODES[mode].label);
  return mode;
}
function buildOverlayRows(){
  for(const id of['overlay-row','pause-overlay-row']){
    const row=$(id); if(!row) continue; row.innerHTML='';
    for(const [key,prof] of Object.entries(OVERLAY_MODES)){
      const b=document.createElement('button');
      b.className='graphics-chip overlay-chip'+(save.overlay===key?' sel':''); b.dataset.o=key;
      b.innerHTML=prof.label+'<small>'+prof.desc+'</small>';
      b.onclick=()=>{ AudioSys.init(); AudioSys.pop(); applyOverlay(key,true); };
      row.appendChild(b);
    }
  }
}

/* ============ locations ============ */
const LOCATIONS={
  martbiru:{name:'Mart Biru',sub:'MINIMARKET 24 JAM',desc:'Minimarket biru, ramai anak kos',colors:['#1450a0','#e33b3b','#ffd23e'],accent:0x1450a0,traffic:1,tip:1},
  martmerah:{name:'Mart Merah',sub:'MINIMARKET KELUARGA',desc:'Minimarket merah, ibu-ibu belanja',colors:['#c81e2b','#ffd23e','#ffffff'],accent:0xc81e2b,traffic:1.1,tip:1},
  warkop:{name:'Warkop Jaya',sub:'KOPI • INDOMIE • WIFI',desc:'Nongkrong sampai pagi',colors:['#5a3a1e','#e8a33d','#ffe9b0'],accent:0x8a5a2b,traffic:.85,tip:.9},
  pasar:{name:'Pasar Rakyat',sub:'BUKA SETIAP HARI',desc:'Pickup dan angkot silih berganti',colors:['#1e7a46','#ffd23e','#ffffff'],accent:0x1e7a46,traffic:1.25,tip:.95},
  kampus:{name:'Kampus Nusantara',sub:'GERBANG UTAMA',desc:'Mahasiswa buru-buru masuk kelas',colors:['#274690','#7fb2e5','#ffffff'],accent:0x274690,traffic:1.05,tip:1.1},
  masjid:{name:'Masjid Al-Ikhlas',sub:'PARKIR JAMAAH',desc:'Ramai saat jam ibadah',colors:['#0f6b5c','#d9b45b','#ffffff'],accent:0x0f6b5c,traffic:.9,tip:1.25},
};
/* v5 open world: six physical lapak sites on one connected map */
const LOT_SITES={
  martbiru:{x:0,z:0,rot:0}, martmerah:{x:-72,z:0,rot:0}, warkop:{x:72,z:0,rot:0},
  pasar:{x:-144,z:0,rot:0}, kampus:{x:144,z:0,rot:0}, masjid:{x:0,z:86,rot:Math.PI}};
function activeSite(){ return LOT_SITES[save.location]||LOT_SITES.martbiru; }
function lotPoint(x,z,y=0,site){ const st=site||activeSite(),c=Math.cos(st.rot),sn=Math.sin(st.rot);
  return V3(st.x+x*c+z*sn,y,st.z-x*sn+z*c); }
function lotHeading(h,site){ return h+(site||activeSite()).rot; }
function worldToLot(pos,site){ const st=site||activeSite(),dx=pos.x-st.x,dz=pos.z-st.z,c=Math.cos(st.rot),sn=Math.sin(st.rot);
  return {x:dx*c-dz*sn,z:dx*sn+dz*c}; }
/* v5 data (early: used by sky/clock before append init) */
const _c1=new THREE.Color(),_c2=new THREE.Color();
let _clockUiMin=-1;
const PERSONALITIES={
  normal:{label:'Pelanggan biasa',speed:1,green:.16,yellow:.56,tip:1,pay:1,flee:.65},
  pelit:{label:'Pelit',speed:1.12,green:.11,yellow:.48,tip:.35,pay:.8,flee:.8},
  dermawan:{label:'Dermawan',speed:.92,green:.22,yellow:.64,tip:2.1,pay:1.15,flee:.25},
  buru:{label:'Buru-buru',speed:1.45,green:.13,yellow:.5,tip:1.2,pay:1,flee:.85},
  langganan:{label:'Langganan',speed:.95,green:.2,yellow:.62,tip:1.5,pay:1,flee:.2},
  vip:{label:'VIP',speed:1.25,green:.12,yellow:.5,tip:2.6,pay:1.4,flee:.55},
  komplain:{label:'Tukang komplain',speed:1.08,green:.1,yellow:.44,tip:.2,pay:.7,flee:.7},
  pura:{label:'Pura-pura lupa dompet',speed:1.05,green:.14,yellow:.52,tip:.6,pay:1,flee:.9},
};
const SKY_KEYS=[ // hour, sky, fog, sunI, sunCol, hemi, exp, lamp
  [0,0x0a1626,0x12233a,.6,0x9db8e8,.78,1.16,1],[4.8,0x0d1c31,0x16283f,.66,0x9db8e8,.84,1.16,1],
  [6.2,0xf2a65e,0xe8b083,1.7,0xffb066,.58,1.1,.75],[8,0x79b9e2,0xa9c9d8,3.0,0xfff0d2,.84,1.16,.05],
  [12,0x6fb3e4,0xa5c8da,3.3,0xfff4dc,.9,1.18,0],[16,0x7db2dc,0xaec6d2,2.7,0xffe3b0,.8,1.15,.08],
  [17.8,0xf09a52,0xdd9668,2.0,0xff8f35,.56,1.12,.85],[19.2,0x2a3a5e,0x33455f,.78,0xc7a37a,.6,1.1,1],
  [20.5,0x0d1c31,0x16283f,.68,0x9db8e8,.84,1.16,1],[24,0x0a1626,0x12233a,.6,0x9db8e8,.78,1.16,1]];
const WALLPAPERS=[0xf0e6d2,0xbcd6e8,0xcfe3c2,0xf2cfd4,0x8a7a5c,0x3c4a5a];
const FLOORS=[0xb08954,0x8a6a42,0xd8cfc0,0x5c6b72,0x9c5a44];
const FURNITURE={
  sofa:{name:'Sofa',cat:'Ruang Tamu',price:450000,w:2.2,d:.95},
  tv:{name:'TV LED',cat:'Ruang Tamu',price:650000,w:1.7,d:.45},
  lampu:{name:'Lampu Berdiri',cat:'Hiasan',price:120000,w:.5,d:.5},
  meja:{name:'Meja Kayu',cat:'Ruang Tamu',price:220000,w:1.4,d:.8},
  kursi:{name:'Kursi Santai',cat:'Ruang Tamu',price:150000,w:.7,d:.7},
  kasur:{name:'Kasur Empuk',cat:'Kamar',price:550000,w:1.8,d:2.4},
  lemari:{name:'Lemari Pakaian',cat:'Kamar',price:480000,w:1.8,d:.65},
  karpet:{name:'Karpet Persia',cat:'Hiasan',price:280000,w:2.6,d:1.8},
  tanaman:{name:'Tanaman Hias',cat:'Hiasan',price:90000,w:.55,d:.55},
  poster:{name:'Poster Dinding',cat:'Hiasan',price:75000,w:1.1,d:.18},
  rak:{name:'Rak Buku',cat:'Kamar',price:260000,w:1.2,d:.4},
  kulkas:{name:'Kulkas',cat:'Dapur',price:700000,w:.85,d:.75},
  wallpaper:{name:'Wallpaper Dinding',cat:'Dinding & Lantai',price:300000,w:0,d:0},
  lantai:{name:'Lantai Baru',cat:'Dinding & Lantai',price:350000,w:0,d:0},
};
const OWNER_NAMES={martbiru:'Bang Rudi',martmerah:'Bu Sari',warkop:'Bang Ucok',pasar:'Pak Haji Dullah',kampus:'Kak Fajar',masjid:'Pak RT Amin'};
const STORY=[
  {title:'Bab 1 — Anak Lapak',text:'Bang Rudi memberimu rompi pertamamu. "Jaga lapak ini baik-baik. Pelanggan senang, perut kenyang." Layani 5 kendaraan.',
   goal:()=>G.served>=5||save.totalEarned>60000,
   choices:[{label:'"Siap, Bang!"',desc:'Reputasi +',run(){ changeRep(.4); }},
            {label:'"Bayarannya berapa?"',desc:'Dapat uang muka',run(){ earn(20000,player.pos,'Uang muka +'+fmt(20000)); }}]},
  {title:'Bab 2 — Saingan Datang',text:'Kang parkir dari lapak sebelah mulai merebut pelangganmu. Tunjukkan siapa yang berhak atas lapak ini. Capai wilayah 55%.',
   goal:()=>save.career.territory>=55,
   choices:[{label:'Ajak ngopi, bagi wilayah',desc:'Wilayah +5, reputasi +',run(){ territory(5); changeRep(.3); }},
            {label:'Hadapi langsung',desc:'Wilayah +9, reputasi -',run(){ territory(9); changeRep(-.4); spawnRival(); }}]},
  {title:'Bab 3 — Buka Cabang',text:'Uangmu mulai terkumpul. Saatnya punya lapak kedua. Beli upgrade Buka Cabang atau kuasai lapak lain.',
   goal:()=>save.upgrades.branch>=1||Object.keys(LOCATIONS).filter(k=>lapakOwned(k)).length>=2,
   choices:[{label:'Fokus cabang resmi',desc:'Karier naik',run(){ territory(4); }},
            {label:'Rebut lapak tetangga',desc:'Wilayah +7',run(){ territory(7); }}]},
  {title:'Bab 4 — Tim Parkir',text:'Satu orang tidak cukup untuk kota sebesar ini. Rekrut karyawan dan jaga mereka tetap loyal.',
   goal:()=>save.upgrades.hire>=2,
   choices:[{label:'Gaji tepat waktu',desc:'Moral tim +',run(){ for(const t of save.team)t.morale=clamp(t.morale+20,0,100); persist(); }},
            {label:'Kerja keras, bonus belakangan',desc:'Wilayah +5',run(){ territory(5); }}]},
  {title:'Bab 5 — Viral',text:'Video lapakmu menyebar di media sosial. Semua mata tertuju padamu, termasuk petugas.',
   goal:()=>save.viral.count>=1&&save.career.territory>=70,
   choices:[{label:'Manfaatkan ketenaran',desc:'Pelanggan langganan +',run(){ save.career.regulars+=5; persist(); }},
            {label:'Tetap rendah hati',desc:'Reputasi +',run(){ changeRep(.5); }}]},
  {title:'Bab 6 — Bos Parkir',text:'Dari anak lapak jadi penguasa parkir sekecamatan. Kuasai 4 lapak dan capai wilayah 85%.',
   goal:()=>Object.keys(LOCATIONS).filter(k=>lapakOwned(k)).length>=4&&save.career.territory>=85,
   choices:[{label:'Jadi bos yang adil',desc:'Ending: Bos Parkir Dermawan',run(){ save.story.choice='adil'; }},
            {label:'Jadi penguasa jalanan',desc:'Ending: Raja Lapak',run(){ save.story.choice='raja'; }}]},
];
const TEAM_NAMES=['Dedi','Slamet','Bambang','Rina','Joko','Sari','Agus','Fitri'];
const TEAM_TRAITS=['Rajin','Cepat','Ramah','Santai','Teliti','Berani'];
const WEATHERS={cerah:'Cerah',mendung:'Mendung',hujan:'Hujan',badai:'Hujan Deras',senja:'Senja',malam:'Malam'};
const VEST_COLORS=[0xff7a1a,0x37d67a,0xffd23e,0x2e9be6];

/* ============ environment ============ */
const world=new THREE.Group(); scene.add(world);
const SLOT_X=[-21,-17.5,-14,-10.5,-7,-3.5,0,3.5,7,10.5,14,17.5,21];
const slots=SLOT_X.map((x,i)=>({x,z:i%2? 7.5:2.2,taken:null,car:i%3===0}));
let storeSignMat, storeAccentMats=[], domeGroup, lampLights=[], lampBulbs=[], puddles=[];

function buildEnvironment(){
  // ground layers
  const grass=plane(220,160,regPBR(new THREE.MeshStandardMaterial({map:grassTex,roughness:1}),'grass',[22,22]),0,-.06,6); world.add(grass);
  const lotTex=asphaltTex.clone(); lotTex.needsUpdate=true; lotTex.repeat.set(11,4.5);
  const lot=plane(58,22,regPBR(new THREE.MeshStandardMaterial({map:lotTex,roughness:.94}),'asphalt',[11,4.5]),0,0,5.5); world.add(lot);
  const roadTex=asphaltTex.clone(); roadTex.needsUpdate=true; roadTex.repeat.set(30,2);
  const road=plane(220,13,regPBR(new THREE.MeshStandardMaterial({map:roadTex,roughness:.92}),'asphalt',[30,2]),0,-.01,23.5); world.add(road);
  const walk=plane(70,4.6,regPBR(new THREE.MeshStandardMaterial({map:pavingTex,roughness:.95}),'paving',[18,5]),0,.03,-7.6); world.add(walk);
  const walk2=plane(220,3,regPBR(new THREE.MeshStandardMaterial({map:pavingTex,roughness:.95}),'paving',[30,2]),0,.02,31.5); world.add(walk2);
  // curbs
  world.add(box(70,.22,.5,0x8f8a80,0,.08,-5.2));
  world.add(box(220,.2,.45,0x8f8a80,0,.07,16.8));
  world.add(box(220,.2,.45,0x8f8a80,0,.07,30.2));
  // road markings
  const lineMat=mat(0xf5f2e4,.6), yellowMat=mat(0xffc93e,.6);
  for(let x=-70;x<72;x+=6) world.add(plane(3.2,.22,lineMat,x,.015,23.5));
  world.add(plane(220,.16,yellowMat,0,.014,17.6)); world.add(plane(220,.16,yellowMat,0,.014,29.4));
  // zebra crossing
  for(let i=0;i<6;i++) world.add(plane(.75,11,lineMat,27.5+i*1.35,.016,23.5));
  // parking slot lines + numbers feel
  for(const s of slots){ const w=s.car?3.1:2.4,d=s.car?5.6:3.4;
    world.add(plane(.14,d,lineMat,s.x-w/2,.012,s.z)); world.add(plane(.14,d,lineMat,s.x+w/2,.012,s.z));
    world.add(plane(w,.14,lineMat,s.x,.012,s.z-d/2));
    const p=plane(w-.2,d-.2,new THREE.MeshStandardMaterial({color:0xffffff,transparent:true,opacity:.045,roughness:1}),s.x,.008,s.z);
    world.add(p); }
  // worn painted arrows, oil stains, drain grates, tactile paving
  const arrowMat=new THREE.MeshBasicMaterial({color:0xf5f2e4,transparent:true,opacity:.38});
  for(const x of[-16,0,16]){ world.add(plane(.42,2.5,arrowMat,x,.018,12.9));
    const tri=new THREE.Mesh(new THREE.CircleGeometry(.78,3),arrowMat);
    tri.rotation.x=-Math.PI/2; tri.rotation.z=Math.PI; tri.position.set(x,.019,11.15); world.add(tri); }
  for(let i=0;i<10;i++){ const stain=plane(rand(1,3.8),rand(.7,2.2),
      new THREE.MeshBasicMaterial({color:0x11151a,transparent:true,opacity:rand(.1,.28)}),
      rand(-27,27),.011,rand(-3,15)); stain.rotation.z=rand(0,3); world.add(stain); }
  for(let x=-27;x<=27;x+=6){ world.add(box(2.6,.07,.62,0x343b42,x,.045,15.95));
    for(let i=0;i<7;i++) world.add(box(.12,.025,.48,0x11161b,x-1+i*.34,.09,15.95)); }
  for(let x=-28;x<=28;x+=1.15) world.add(cyl(.13,.13,.035,0xd8b93a,x,.055,-6.15,10));
  // foreground parking blocks and painted curb segments
  for(const s of slots) world.add(rbox(1.55,.18,.24,.05,0xd8d2c4,s.x,.09,s.z-(s.car?2.55:1.55),.9));
  for(let x=-28;x<29;x+=4) world.add(box(2,.24,.54,(x/4)%2?0xf2c230:0x20262d,x,.1,16.55));
  // puddles (rain)
  for(let i=0;i<14;i++){ const p=plane(rand(1.6,4.4),rand(1,2.4),
    new THREE.MeshStandardMaterial({color:0x9fc6dd,roughness:.05,metalness:.65,transparent:true,opacity:0}),
    rand(-26,26),.02,rand(-3,14)); puddles.push(p); world.add(p); }

  buildStore(); buildStreetProps(); buildBackground();
}
function buildStore(){
  const g=new THREE.Group(); g.position.set(0,0,-14); world.add(g);
  const wall=regPBR(new THREE.MeshStandardMaterial({map:wallTex,roughness:.88}),'wall',[5,2]);
  const storeFloor=plane(36,11,regPBR(new THREE.MeshStandardMaterial({roughness:.42}),'storefloor',[9,3]),0,.045,1.2); g.add(storeFloor);
  const roofSlab=box(37,.35,12,regPBR(new THREE.MeshStandardMaterial({roughness:.9}),'roof',[9,3]),0,9.15,0); g.add(roofSlab);
  g.add(box(38,9,.55,wall,0,4.5,-5.2));                    // back wall
  g.add(box(.65,9,11,wall,-18.7,4.5,0)); g.add(box(.65,9,11,wall,18.7,4.5,0));
  g.add(ov(box(38,3.7,.65,wall,0,7.15,5.2),26));           // upper facade band
  for(const px of[-18.7,18.7]) g.add(ov(box(.9,9.4,.9,0x3c4650,px,4.7,5.2),26)); // corner pillars
  g.add(box(39.6,.28,.4,0xffd23e,0,9.02,5.55));             // parapet trim
  g.add(box(4.2,5.3,.65,wall,-16.9,2.65,5.2)); g.add(box(4.2,5.3,.65,wall,16.9,2.65,5.2));
  g.add(box(38,.22,11,0xd8d0bf,0,.11,0));                  // interior floor
  g.add(box(38,.35,11,0x6b5a48,0,5.35,0));                 // ceiling slab
  g.add(ov(box(39.4,.7,12.2,new THREE.MeshStandardMaterial({map:roofTex,roughness:.92}),0,9.3,0),26)); // tiled roof slab
  g.add(box(38.6,.5,11.6,0x8a7a64,0,8.85,0));
  // glass storefront
  const glass=new THREE.MeshPhysicalMaterial({color:0xbfe3f2,roughness:.04,metalness:.08,transparent:true,opacity:.34,clearcoat:1,clearcoatRoughness:.05,envMapIntensity:1.8});
  g.add(box(30,4.6,.14,glass,0,2.55,5.56));
  // diagonal reflections on storefront glass
  for(const x of[-11,-4,4,11]){ const refl=plane(1.15,4.25,new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.16,depthWrite:false}),x,2.55,5.65,0);
    refl.rotation.z=-.32; g.add(refl); }
  for(let x=-15;x<=15;x+=3) g.add(ov(box(.16,4.6,.24,0x3c4650,x,2.55,5.6),26));
  g.add(ov(box(30,.22,.26,0x3c4650,0,4.9,5.6),26)); g.add(ov(box(30,.3,.26,0x3c4650,0,.28,5.6),26));
  // interior glow + shelves silhouettes
  const glow=plane(29,4.4,new THREE.MeshBasicMaterial({color:0xffedc4}),0,2.55,2.2,0); g.add(glow);
  g.add(box(30,.18,5.8,0xf7f1df,0,4.82,2.9)); // interior ceiling
  for(let x=-13.5;x<=13.5;x+=3){ const tube=box(2.25,.07,.18,new THREE.MeshStandardMaterial({color:0xffffff,emissive:0xfff2cf,emissiveIntensity:2.2}),x,4.68,3.4);
    tube.castShadow=false; g.add(tube); }
  // checkout counter, fridge, freezer silhouettes inside
  g.add(rbox(5.6,1.05,1.15,.08,0x394852,10.8,.72,4.15,.55,.2));
  g.add(box(1.15,.72,.08,darkGlass,9.2,1.62,4.55)); g.add(box(1.15,.72,.08,darkGlass,12.2,1.62,4.55));
  for(const x of[-15.8,15.8]){ g.add(rbox(2.1,3.7,.9,.08,0xdfe7ea,x,2.05,4.35,.35,.35));
    g.add(box(1.72,2.9,.06,glassMat,x,2.25,4.84));
    for(let r=0;r<4;r++) for(let c=0;c<3;c++) g.add(cyl(.13,.13,.42,pick([0xe33b3b,0x2e9be6,0x37d67a,0xffc93e]),x-.5+c*.5,1.15+r*.72,4.9,9)); }
  const shelfCols=[0xe33b3b,0x2e9be6,0xffc93e,0x37d67a,0xff7a1a,0x9b59d0];
  for(let i=0;i<9;i++){ const sx=-13+i*3.25; g.add(box(2.5,3.4,.72,0xe9e2d2,sx,1.9,4.72)); g.add(box(2.62,.12,.86,0x8a7a64,sx,3.66,4.72));
    for(let r=0;r<4;r++) for(let c=0;c<4;c++)
      g.add(rbox(.42,.52,.2,.025,pick(shelfCols),sx-.85+c*.57,.75+r*.78,5.12,.62)); }
  // sliding door
  g.add(box(3.4,4.2,.2,darkGlass,0,2.2,5.66));
  g.add(box(.12,4.2,.24,chromeMat,0,2.2,5.7));
  g.add(plane(4.6,1.6,mat(0x555b61,.95),0,.05,6.6));
  // sign board
  storeSignMat=new THREE.MeshStandardMaterial({roughness:.5,emissive:0xffffff,emissiveIntensity:.14});
  const sign=ov(box(34,3.1,.7,0x222831,0,7.3,5.4),26); g.add(sign);
  g.add(box(34.3,.18,.85,0xffd23e,0,8.95,5.4)); g.add(box(34.3,.18,.85,0xffd23e,0,5.68,5.4)); // sign frame trim
  const face=new THREE.Mesh(new THREE.PlaneGeometry(33.4,2.8),storeSignMat);
  face.position.set(0,7.3,5.78); g.add(face);
  const sideFace=new THREE.Mesh(new THREE.PlaneGeometry(9,2.8),storeSignMat);
  sideFace.rotation.y=Math.PI/2; sideFace.position.set(19.05,7.3,0); g.add(sideFace);
  g.add(box(34.4,.22,.95,0x151b21,0,5.62,5.45));
  for(let x=-15;x<=15;x+=3){ const bulb=sph(.11,new THREE.MeshStandardMaterial({color:0xfff2cf,emissive:0xffd98a,emissiveIntensity:1.5}),x,5.48,5.86);
    bulb.castShadow=false; g.add(bulb); }
  const posters=[['KOPI','DINGIN 8RB','#6b3f1d','#ffd45e'],['PROMO','BELI 2 GRATIS 1','#c81e2b','#ffffff'],['ES TEH','SEGAR!','#0f7a5c','#ffffff'],['SNACK','MULAI 2RB','#1450a0','#ffd45e']];
  posters.forEach((po,i)=>{ const x=[-17.2,-8.8,8.8,17.2][i];
    const poster=plane(1.65,2.2,new THREE.MeshStandardMaterial({map:posterTex(po[0],po[1],po[2],po[3]),roughness:.55,emissive:0xffffff,emissiveMap:posterTex(po[0],po[1],po[2],po[3]),emissiveIntensity:.12}),x,2.75,5.72,0);
    g.add(poster); g.add(box(1.78,2.34,.05,0x222831,x,2.75,5.68)); });
  // awning stripes (accent recolored per location)
  for(let i=0;i<14;i++){ const m=ov(box(2.55,.14,2.6,i%2?0xf4f1e6:0x1450a0,-16.6+i*2.55,5.35,6.6),26);
    m.rotation.x=.32; if(i%2===0) storeAccentMats.push(m); g.add(m); }
  for(const px of[-17.5,17.5]) g.add(cyl(.09,.09,5.1,0x3c4650,px,2.55,7.6,8)); // canopy posts
  // AC units, crates, promo stand
  for(const x of[-16.5,16.5]){ g.add(box(2.2,1.7,1,0xc9ced4,x,1.1,5.9));
    const fan=cyl(.62,.62,.1,0x59616a,x,1.15,6.44,20); fan.rotation.x=Math.PI/2; g.add(fan);
    for(let i=0;i<5;i++){ const blade=box(.18,.52,.035,0x2b333b,x,1.15,6.51); blade.rotation.z=i/5*Math.PI*2;
      blade.position.x=x+Math.sin(i/5*Math.PI*2)*.28; blade.position.y=1.15+Math.cos(i/5*Math.PI*2)*.28; g.add(blade); } }
  for(let i=0;i<5;i++) g.add(box(1.05,.62,.8,pick([0x2e9be6,0xe33b3b,0x37d67a]),-17.6+(i%2)*1.15,.32+Math.floor(i/2)*.64,6.2));
  const promo=box(1.5,2.1,.12,new THREE.MeshStandardMaterial({map:bannerTex('PROMO!','#e33b3b','#ffffff'),roughness:.6}),4.6,1.1,7.1);
  promo.rotation.y=-.25; g.add(promo);
  const promo2=box(1.5,2.1,.12,new THREE.MeshStandardMaterial({map:bannerTex('PARKIR 2RB','#1450a0','#ffd23e'),roughness:.6}),-5.2,1.1,7.2);
  promo2.rotation.y=.22; g.add(promo2);
  // mosque dome (masjid location)
  domeGroup=new THREE.Group(); domeGroup.position.set(0,9.6,0);
  const dome=sph(5.2,0x0f6b5c,0,1.2,0,1,.78,1); domeGroup.add(dome);
  domeGroup.add(cyl(.09,.09,3.2,0xd9b45b,0,6.2,0,8)); domeGroup.add(sph(.42,0xd9b45b,0,7.9,0));
  const minaret=cyl(.85,1.15,15,0xe8e2d4,21.5,1.8,0,12); domeGroup.add(minaret);
  domeGroup.add(cyl(.05,1.25,3.4,0x0f6b5c,21.5,11,0,12));
  domeGroup.visible=false; g.add(domeGroup);
  attachOverlay(g,g);
}
function tree(x,z,s=1){ const g=new THREE.Group(); g.position.set(x,0,z); g.scale.setScalar(s);
  const trunk=cyl(.15,.3,3.1,0x5d402a,0,1.55,0,10); trunk.rotation.z=rand(-.05,.05); g.add(trunk);
  for(const [dx,dy,dz,rz] of[[-.55,3.25,.1,.65],[.6,3.45,-.1,-.6],[.1,3.8,.35,.25]]){
    const branch=cyl(.055,.11,1.65,0x5d402a,dx,dy,dz,7); branch.rotation.z=rz; g.add(branch); }
  const greens=[0x2f6b2e,0x3d7d35,0x4c8f3a,0x5da348,0x2b5d34];
  const blobs=[[0,4.15,0,1.65],[1.05,3.55,.35,1.12],[-1.02,3.7,-.3,1.08],[.25,5.05,-.2,1.05],[-.45,4.65,.65,.88],[.78,4.55,-.62,.82]];
  for(const [x,y,z,r] of blobs){ const leaf=sph(r,new THREE.MeshStandardMaterial({color:pick(greens),roughness:.95,flatShading:true}),x,y,z,1,.88,1);
    g.add(leaf); }
  g.add(cyl(.72,.86,.42,0x9a958c,0,.21,0,14));
  world.add(g); return g; }
function lampPost(x,z){ const g=new THREE.Group(); g.position.set(x,0,z);
  g.add(cyl(.07,.1,5.6,0x39424c,0,2.8,0,8));
  const arm=box(1.5,.09,.09,0x39424c,0,5.55,.7); g.add(arm);
  const bulb=sph(.21,new THREE.MeshStandardMaterial({color:0xfff6d8,emissive:0xffdf9e,emissiveIntensity:.15}),0,5.42,1.35);
  g.add(bulb); lampBulbs.push(bulb.material);
  const l=new THREE.PointLight(0xffd9a0,0,24,1.6); l.position.set(0,5.3,1.35); g.add(l); lampLights.push(l);
  world.add(g); }
function buildStreetProps(){
  for(const x of[-26,-13,13,26]) lampPost(x,15.6);
  for(const x of[-30,-24.5,24.5,30]) tree(x,-6.4,rand(.95,1.25));
  tree(-31,10,1.2); tree(31,9,1.1); tree(-33,29,1.3); tree(34,29,1.15); tree(0,33.5,1.25); tree(-18,33,1);
  // power poles + sagging cables
  const poleXs=[-36,-18,0,18,36];
  for(const x of poleXs){ const p=new THREE.Group(); p.position.set(x,0,32.6);
    p.add(cyl(.13,.17,8.6,0x5c5148,0,4.3,0,8)); p.add(box(2.6,.14,.14,0x5c5148,0,8.1,0));
    p.add(box(2,.12,.12,0x5c5148,0,7.4,0)); world.add(p); }
  const cableMat=new THREE.LineBasicMaterial({color:0x1c1f24});
  for(let i=0;i<poleXs.length-1;i++) for(const dy of[8.1,7.4]) for(const dx of[-1.1,0,1.1]){
    const pts=[]; for(let t=0;t<=12;t++){ const u=t/12;
      pts.push(V3(lerp(poleXs[i],poleXs[i+1],u)+dx,dy-Math.sin(u*Math.PI)*.85,32.6)); }
    world.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),cableMat)); }
  // warung stall left, food cart right
  const warung=new THREE.Group(); warung.position.set(-27.5,0,-3); warung.rotation.y=.18;
  warung.add(box(4.6,1.05,1.7,0x8a5a2b,0,.75,0)); warung.add(box(4.9,.14,2.3,0x6b4423,0,1.36,0));
  for(const dx of[-2.2,2.2]) warung.add(cyl(.06,.06,2.9,0x6b4423,dx,1.45,.95,6));
  const tarp=box(5.4,.1,3.1,0x2e7db8,0,3,.25); tarp.rotation.x=.16; warung.add(tarp);
  const wb=box(4.4,.85,.1,new THREE.MeshStandardMaterial({map:bannerTex('WARTEG BAROKAH','#1e7a46','#ffffff')}),0,2.45,1.28);
  warung.add(wb);
  for(let i=0;i<5;i++) warung.add(cyl(.3,.24,.34,pick([0xe33b3b,0xffc93e,0x37d67a,0xf4f1e6]),-1.7+i*.85,1.62,.35,10));
  for(let i=0;i<3;i++) warung.add(cyl(.34,.34,.5,0x2e9be6,-1.4+i*1.4,.25,1.75,12));
  world.add(warung);
  const cart=new THREE.Group(); cart.position.set(27.5,0,-2.5); cart.rotation.y=-.22;
  cart.add(box(2.6,1.15,1.3,0xb8bec6,0,.95,0));
  cart.add(box(2.3,.75,.08,glassMat,0,1.85,.55));
  const ct=box(3,.1,1.9,0xe33b3b,0,2.5,0); ct.rotation.z=.06; cart.add(ct);
  for(const dx of[-1.35,1.35]) cart.add(cyl(.05,.05,2.5,0x59616a,dx,1.25,.8,6));
  const cb=box(2.5,.7,.08,new THREE.MeshStandardMaterial({map:bannerTex('BAKSO SOLO','#c81e2b','#ffd23e')}),0,2.05,.86);
  cart.add(cb);
  const cw1=cyl(.34,.34,.12,tireMat,-.95,.34,.68,16); cw1.rotation.x=Math.PI/2; cart.add(cw1);
  const cw2=cw1.clone(); cw2.position.x=.95; cart.add(cw2);
  cart.add(cyl(.42,.42,.5,0xd9dee2,.75,1.78,0,14));
  world.add(cart);
  // banners across lot + flags
  const flagCols=[0xe33b3b,0xffc93e,0x2e9be6,0x37d67a,0xff7a1a];
  for(const z of[-4.6]){ for(let i=0;i<26;i++){ const x=-27+i*2.16;
    const f=box(.62,.85,.03,flagCols[i%5],x,4.55-Math.sin(i/25*Math.PI)*.5,z); f.rotation.z=rand(-.12,.12); world.add(f); } }
  // traffic cones + parking sign + pos jaga
  for(const [x,z] of[[-24.5,12.5],[24.5,12.5],[-24.5,-3.5],[24.5,-3.5]]){
    const cone=cyl(.03,.3,.78,0xff6a1a,x,.39,z,14); world.add(cone);
    world.add(cyl(.17,.21,.2,0xffffff,x,.42,z,14)); world.add(box(.62,.06,.62,0xd6541a,x,.03,z)); }
  const ps=new THREE.Group(); ps.position.set(-25.5,0,13.5);
  ps.add(cyl(.06,.06,3,0x59616a,0,1.5,0,8));
  ps.add(box(1.25,1.25,.1,new THREE.MeshStandardMaterial({map:bannerTex('P','#1450a0','#ffffff')}),0,3.1,0));
  world.add(ps);
  const pos=new THREE.Group(); pos.position.set(24.8,0,5);
  pos.add(box(2.4,2.5,2.2,0xe8e2d4,0,1.25,0)); pos.add(box(2.9,.18,2.7,0x8a3b2e,0,2.65,0));
  pos.add(box(1.7,1,.1,darkGlass,0,1.6,1.12)); pos.add(box(.85,1.9,.1,0x6b4a2f,-1.22,.95,.3));
  const pb=box(2.2,.55,.08,new THREE.MeshStandardMaterial({map:bannerTex('POS PARKIR','#0f5132','#ffd23e')}),0,2.28,1.14);
  pos.add(pb); world.add(pos);
  // planters
  for(const x of[-20,-10,10,20]){ world.add(cyl(.62,.5,.62,0xb0603c,x,.31,-6.2,12));
    world.add(sph(.62,new THREE.MeshStandardMaterial({color:0x4c8f3a,roughness:.95,flatShading:true}),x,.95,-6.2,1,.75,1)); }
  // bench, trash bins, stacked tires, crates, broom, gallon rack: foreground scale cues
  for(const x of[-12.5,12.5]){ const bench=new THREE.Group(); bench.position.set(x,0,-5.55);
    for(let i=0;i<3;i++) bench.add(box(2.5,.09,.28,0x8a5a2b,0,.58,-.32+i*.32));
    for(let i=0;i<2;i++){ const back=box(2.5,.22,.07,0x7a4e26,0,.92+i*.34,-.48); back.rotation.x=-.18; bench.add(back); }
    for(const dx of[-1.05,1.05]) bench.add(box(.12,.58,.72,0x2b333b,dx,.29,0)); world.add(bench); }
  for(const [x,z,c] of[[-18.5,-5.4,0x1e7a46],[18.5,-5.4,0x2e6db8],[-23,13.8,0x394852]]){
    world.add(cyl(.42,.36,1.02,c,x,.51,z,16)); world.add(cyl(.47,.47,.12,0x222831,x,1.06,z,16)); }
  for(let i=0;i<3;i++){ const tire=new THREE.Mesh(new THREE.TorusGeometry(.42,.17,10,24),tireMat);
    tire.rotation.x=Math.PI/2; tire.position.set(22.8,.2+i*.34,-4.8); tire.castShadow=true; world.add(tire); }
  for(let i=0;i<6;i++) world.add(rbox(.92,.55,.72,.04,pick([0x2e9be6,0xe33b3b,0x37d67a,0xffc93e]),-22.4+(i%3)*1.02,.3+Math.floor(i/3)*.58,-4.9,.72));
  const rack=new THREE.Group(); rack.position.set(20.8,0,-5.7);
  rack.add(box(2.2,.1,.75,0x59616a,0,.25,0)); rack.add(box(2.2,.1,.75,0x59616a,0,1.05,0));
  for(const dx of[-1.02,1.02]) rack.add(box(.09,1.45,.72,0x59616a,dx,.72,0));
  for(let i=0;i<6;i++) rack.add(cyl(.24,.27,.62,0x9fd4e8,-.72+(i%3)*.72,.62+Math.floor(i/3)*.8,0,14));
  world.add(rack);
  // hanging shop banners / bunting depth
  for(const x of[-19,19]){ const pole=cyl(.055,.07,5.8,0x39424c,x,2.9,-4.9,8); world.add(pole);
    const banner=plane(1.15,2.7,new THREE.MeshStandardMaterial({map:posterTex(x<0?'BUKA':'PARKIR',x<0?'24 JAM':'DI SINI',x<0?'#1450a0':'#c81e2b','#ffffff'),side:THREE.DoubleSide,roughness:.7}),x+(x<0?.68:-.68),3.65,-4.9,0);
    world.add(banner); }
}
function buildBackground(){
  const cols=['#cfd8de','#e6d7c3','#c9d6c5','#e8c9c9','#d5cbe8','#f0e6cf'];
  const wins=['#6f96ad','#7d8fa3','#5f8296'];
  for(let i=0;i<15;i++){ const x=-78+i*11+rand(-2,2), h=rand(9,26);
    const b=box(rand(7,10),h,8,new THREE.MeshStandardMaterial({map:facadeTex(pick(cols),pick(wins)),roughness:.95}),x,h/2,-34-rand(0,14));
    b.castShadow=false; world.add(b); }
  for(let i=0;i<9;i++){ const x=-70+i*17+rand(-3,3), h=rand(7,18);
    const b=box(rand(8,12),h,8,new THREE.MeshStandardMaterial({map:facadeTex(pick(cols),pick(wins)),roughness:.95}),x,h/2,52+rand(0,12));
    b.castShadow=false; world.add(b); }
  for(const x of[-46,46]){ const h=box(9,6.5,10,new THREE.MeshStandardMaterial({map:facadeTex('#e8ddc8','#6f96ad')}),x,3.25,-6);
    world.add(h); const roof=cyl(.1,7.2,3,0x9c4a34,x,8,-6,4); roof.rotation.y=Math.PI/4; world.add(roof); }
  // clouds
  window.__clouds=[];
  const cm=new THREE.MeshStandardMaterial({color:0xffffff,roughness:1,transparent:true,opacity:.92});
  for(let i=0;i<11;i++){ const c=new THREE.Group(); c.position.set(rand(-95,95),rand(34,52),rand(-70,30));
    for(let j=0;j<5;j++) c.add(sph(rand(3,6.5),cm,rand(-6,6),rand(-1,1.2),rand(-2,2),1,.45,1));
    c.traverse(o=>{o.castShadow=false;}); scene.add(c); window.__clouds.push(c); }
}
const staticColliders=[],OW_ZONES=[];
const HOME_POS={x:-36,z:82};
buildEnvironment();

/* ============ v4 serious world expansion ============ */
const v4Mats={
  concrete:regPBR(new THREE.MeshStandardMaterial({roughness:.94}),'concrete',[6,6],true),
  brick:regPBR(new THREE.MeshStandardMaterial({roughness:.92}),'brick',[5,3],true),
  wood:regPBR(new THREE.MeshStandardMaterial({roughness:.82}),'wood',[3,3],true),
  metal:regPBR(new THREE.MeshStandardMaterial({roughness:.42,metalness:.72}),'metal',[3,3],true),
  plastic:regPBR(new THREE.MeshStandardMaterial({roughness:.58}),'plastic',[2,2],true),
  leather:regPBR(new THREE.MeshStandardMaterial({roughness:.78}),'leather',[2,2],true),
  dashboard:regPBR(new THREE.MeshStandardMaterial({roughness:.72}),'dashboard',[2,2],true),
  fabric:regPBR(new THREE.MeshStandardMaterial({roughness:.95}),'fabric',[3,3],true),
  dirt:regPBR(new THREE.MeshStandardMaterial({roughness:1}),'dirt',[10,10],true),
  gravel:regPBR(new THREE.MeshStandardMaterial({roughness:1}),'gravel',[12,12],true),
  tile:regPBR(new THREE.MeshStandardMaterial({roughness:.38}),'tile',[8,8],true),
  glassblock:regPBR(new THREE.MeshStandardMaterial({roughness:.22,metalness:.08,transparent:true,opacity:.82}),'glassblock',[4,3],true),
};
function buildSeriousWorld(){
  const g=new THREE.Group(); world.add(g);
  // side alley + gravel shoulder + tiled forecourt strips
  const alley=plane(9,58,v4Mats.dirt,-38,.012,8); g.add(alley);
  const gravel=plane(90,5,v4Mats.gravel,0,.008,35.8); g.add(gravel);
  const tileStrip=plane(62,3.2,v4Mats.tile,0,.035,-4.1); g.add(tileStrip);
  for(const x of[-34.5,-41.5]) g.add(box(.35,.5,58,v4Mats.concrete,x,.25,8));
  // houses / ruko row across street and beside lot
  const houseCols=[0xe8dcc8,0xd9e6ee,0xf0d9c9,0xdde8d2,0xe8d2e0];
  for(let i=0;i<8;i++){ const x=-52+i*14.5, h=rand(5.5,8.5);
    const house=new THREE.Group(); house.position.set(x,0,43+((i%2)*3)); house.rotation.y=Math.PI;
    house.add(box(10,h,8,i%2?v4Mats.brick:v4Mats.concrete,0,h/2,0));
    const roof=cyl(.1,7.4,2.8,0x8a4632,0,h+1.35,0,4); roof.rotation.y=Math.PI/4; house.add(roof);
    for(const dx of[-3,0,3]){ house.add(box(1.5,1.7,.12,darkGlass,dx,2.5,4.06));
      house.add(box(1.7,.14,.18,v4Mats.wood,dx,3.42,4.1)); }
    house.add(box(1.5,2.7,.14,v4Mats.wood,0,1.35,4.08));
    house.add(box(6,.18,1.5,v4Mats.metal,0,3.05,4.7));
    g.add(house); }
  for(const [x,z,ry] of[[-31,-10,.12],[31,-10,-.12],[-45,18,Math.PI/2],[45,18,-Math.PI/2]]){
    const ruko=new THREE.Group(); ruko.position.set(x,0,z); ruko.rotation.y=ry;
    ruko.add(box(11,7.5,8,v4Mats.brick,0,3.75,0));
    ruko.add(box(11.4,.5,8.4,v4Mats.concrete,0,7.65,0));
    ruko.add(box(8.5,2.8,.18,v4Mats.glassblock,0,1.7,4.08));
    ruko.add(box(9.5,1.05,.24,mat(pick([0x1450a0,0xc81e2b,0x1e7a46,0x8a5a2b]),.55),0,4.55,4.14));
    for(const dx of[-3.2,0,3.2]) ruko.add(box(1.7,1.5,.12,darkGlass,dx,6.1,4.06));
    g.add(ruko); }
  // SPBU kecil (generic) west, bengkel east, halte near zebra
  const spbu=new THREE.Group(); spbu.position.set(-43,0,25); spbu.rotation.y=Math.PI/2; g.add(spbu);
  spbu.add(box(13,.28,10,v4Mats.concrete,0,.14,0));
  for(const dx of[-5,5]) for(const dz of[-3.5,3.5]) spbu.add(cyl(.16,.16,5.4,v4Mats.metal,dx,2.7,dz,10));
  spbu.add(rbox(13.5,.55,9.5,.18,mat(0x1e7a46,.45,.2),0,5.65,0));
  spbu.add(box(13.5,.7,.25,mat(0xffd23e,.5),0,5.15,4.8));
  for(const dx of[-3.2,0,3.2]){ spbu.add(rbox(.95,1.65,.65,.08,v4Mats.plastic,dx,.95,0));
    spbu.add(box(.62,.5,.06,darkGlass,dx,1.32,.36));
    const hose=cyl(.035,.035,1.25,0x17181a,dx+.55,.85,.25,7); hose.rotation.z=.35; spbu.add(hose); }
  const bengkel=new THREE.Group(); bengkel.position.set(43,0,25); bengkel.rotation.y=-Math.PI/2; g.add(bengkel);
  bengkel.add(box(12,5.6,8,v4Mats.brick,0,2.8,0));
  bengkel.add(box(12.5,.45,8.6,v4Mats.metal,0,5.85,0));
  bengkel.add(box(8.5,3.4,.18,v4Mats.metal,0,1.9,4.08));
  for(let i=0;i<7;i++) bengkel.add(box(8.5,.08,.06,0x2b333b,0,.55+i*.46,4.2));
  for(let i=0;i<4;i++){ const tire=new THREE.Mesh(new THREE.TorusGeometry(.48,.18,10,24),tireMat);
    tire.position.set(-4.5+i*1.15,.55,4.75); tire.castShadow=true; bengkel.add(tire); }
  bengkel.add(box(3.4,1.1,.8,v4Mats.wood,3.6,.65,4.65));
  const halte=new THREE.Group(); halte.position.set(34,0,32.2); halte.rotation.y=Math.PI; g.add(halte);
  halte.add(box(7,.22,2.6,v4Mats.tile,0,.11,0));
  for(const dx of[-3.2,3.2]) halte.add(cyl(.08,.08,3,v4Mats.metal,dx,1.5,-.9,8));
  const halteRoof=box(7.6,.18,3,mat(0x1450a0,.45,.25),0,3.05,0); halteRoof.rotation.x=.08; halte.add(halteRoof);
  halte.add(box(6.4,.12,.65,v4Mats.wood,0,.78,-.55));
  halte.add(box(6.6,1.35,.08,v4Mats.glassblock,0,1.65,-1.18));
  // street furniture: bins, hydrant, barriers, sign poles, planters, bike rack
  for(let i=0;i<10;i++){ const x=-36+i*8;
    g.add(cyl(.34,.3,.9,i%2?v4Mats.plastic:v4Mats.metal,x,.45,16.15,14)); }
  for(const x of[-28,28]){ g.add(cyl(.22,.28,.85,0xc81e2b,x,.43,16.1,12));
    g.add(sph(.24,0xe33b3b,x,.95,16.1)); }
  for(const x of[-25,-12,12,25]){ const bar=new THREE.Group(); bar.position.set(x,0,16.15);
    bar.add(box(3.2,.18,.18,mat(0xffd23e,.55),0,.82,0));
    for(const dx of[-1.4,1.4]) bar.add(cyl(.05,.05,.85,v4Mats.metal,dx,.43,0,8)); g.add(bar); }
  for(let i=0;i<7;i++){ const x=-21+i*3.5;
    const rack=new THREE.Mesh(new THREE.TorusGeometry(.55,.045,7,18,Math.PI),v4Mats.metal);
    rack.position.set(x,0,-6.85); rack.castShadow=true; g.add(rack); }
  // fabric banners / tarps depth
  for(const [x,z,c] of[[-29,14,0xe33b3b],[29,14,0x1450a0],[-29,-6,0x1e7a46],[29,-6,0xffc93e]]){
    const tarp=box(4.6,.08,3.2,mat(c,.85),x,3.15,z); tarp.rotation.z=rand(-.05,.05); tarp.rotation.x=.14; g.add(tarp);
    for(const dx of[-2.1,2.1]) g.add(cyl(.05,.05,3.15,v4Mats.wood,x+dx,1.57,z,7)); }
}
buildSeriousWorld();
buildOpenWorld();

world.traverse(o=>{ if(o.isMesh){ const bb=new THREE.Box3().setFromObject(o); const size=bb.getSize(new THREE.Vector3());
  if(size.x*size.y*size.z<.035) o.castShadow=false; } });
// Merge static environment by material: keeps dense scene, cuts draw calls drastically.
(function mergeStaticWorld(){
  world.updateMatrixWorld(true);
  const excludedMats=new Set([storeSignMat,...lampBulbs,...puddles.map(p=>p.material),
    ...storeAccentMats.map(m=>m.material)]);
  const groups=new Map(), remove=[];
  world.traverse(o=>{
    if(!o.isMesh||!o.geometry||Array.isArray(o.material)) return;
    if(excludedMats.has(o.material)||o.material.transparent) return;
    let n=o; while(n){ if(n===domeGroup||(n.userData&&n.userData.noMerge)) return; n=n.parent; }
    let geo=o.geometry.clone(); if(geo.index) geo=geo.toNonIndexed(); geo.applyMatrix4(o.matrixWorld);
    for(const attr of Object.keys(geo.attributes)) if(!['position','normal','uv'].includes(attr)) geo.deleteAttribute(attr);
    if(!geo.attributes.uv){ const count=geo.attributes.position.count;
      geo.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(count*2),2)); }
    const key=o.material.uuid+'|'+(o.castShadow?'1':'0')+(o.receiveShadow?'1':'0');
    if(!groups.has(key)) groups.set(key,{material:o.material,cast:o.castShadow,receive:o.receiveShadow,geoms:[]});
    groups.get(key).geoms.push(geo); remove.push(o);
  });
  for(const o of remove) o.parent?.remove(o);
  for(const g of groups.values()){
    const merged=mergeGeometries(g.geoms,false); if(!merged) continue;
    const mesh=new THREE.Mesh(merged,g.material);
    mesh.castShadow=g.cast; mesh.receiveShadow=g.receive; world.add(mesh);
  }
})();

/* ============ v3 unique lapak dressing ============ */
const lapakGroups={};
function assetPlane(w,h,src,x,y,z,ry=0){ const m=new THREE.MeshStandardMaterial({roughness:.62,emissive:0xffffff,emissiveIntensity:.08});
  const mesh=plane(w,h,m,x,y,z,0); mesh.rotation.y=ry; mesh.castShadow=false;
  AssetSys.texture(src,null,true).then(t=>{if(t){m.map=t;m.emissiveMap=t;m.needsUpdate=true;}});
  return mesh; }
const lapakBuilt={};
function buildLapakDressing(onlyKey){
  const defs={
    martbiru:{props:'crate'},martmerah:{props:'promo'},warkop:{props:'tables'},
    pasar:{props:'stalls'},kampus:{props:'gate'},masjid:{props:'garden'}};
  for(const key of Object.keys(LOCATIONS)){
    if(onlyKey&&key!==onlyKey) continue;
    if(lapakBuilt[key]) continue;
    lapakBuilt[key]=true;
    const g=new THREE.Group(); g.visible=false; scene.add(g); lapakGroups[key]=g;
    const base='assets/lapak/'+key+'/';
    g.add(assetPlane(30,2.55,base+'sign.jpg',0,7.3,-8.02));
    g.add(assetPlane(2.1,2.8,base+'poster1.jpg',-14.8,2.8,-7.92));
    g.add(assetPlane(2.1,2.8,base+'poster2.jpg',14.8,2.8,-7.92));
    g.add(assetPlane(11,1.35,base+'banner.jpg',0,4.72,-7.88));
    const facade=assetPlane(35,5.2,base+'facade.jpg',0,2.62,-8.18); facade.material.transparent=true; facade.material.opacity=.34; g.add(facade);
    const accentFloor=assetPlane(34,7,base+'accent.jpg',0,.055,-4.6); accentFloor.rotation.x=-Math.PI/2; accentFloor.material.emissiveIntensity=0; g.add(accentFloor);
    g.add(assetPlane(2.4,2.4,'assets/decals/face_atlas.jpg',-18.6,2.7,-7.8,.35));
    g.add(assetPlane(2.4,2.4,'assets/decals/accessory_atlas.jpg',18.6,2.7,-7.8,-.35));
    const stickers=assetPlane(3.2,1.6,'assets/decals/stickers.png',0,1.15,-8.15); stickers.material.transparent=true; g.add(stickers);
    const accent=LOCATIONS[key].accent;
    if(defs[key].props==='crate'){ for(let i=0;i<8;i++) g.add(box(.72,.5,.72,pick([0x2e9be6,0xffd23e,0xe33b3b]),-17+(i%4)*.8,.28+(i>3?.55:0),-5.6)); }
    if(defs[key].props==='promo'){ for(const x of[-9,9]){ const stand=box(1.7,2.4,.16,accent,x,1.2,-4.9); stand.rotation.y=x<0?.25:-.25; g.add(stand);} }
    if(defs[key].props==='tables'){ for(const x of[-13,-8,8,13]){ g.add(cyl(.75,.75,.09,0x8a5a2b,x,.78,-4.8,18));
      g.add(cyl(.07,.09,.78,0x3c2a18,x,.39,-4.8,10));
      for(const dx of[-1,1]) g.add(box(.48,.08,.48,0x6b4423,x+dx,.48,-4.8)); } }
    if(defs[key].props==='stalls'){ for(const x of[-15,-10,10,15]){ g.add(box(3.4,1.05,1.5,0x8a5a2b,x,.55,-5));
      const canopy=box(3.8,.12,2.1,pick([0x1e7a46,0xffd23e,0xe33b3b]),x,2.35,-5); canopy.rotation.x=.16; g.add(canopy);
      for(let i=0;i<7;i++) g.add(sph(.22,pick([0xff7a1a,0x37d67a,0xe33b3b,0xffd23e]),x-1.2+i*.4,1.28,-5)); } }
    if(defs[key].props==='gate'){ for(const x of[-8,8]) g.add(box(1.1,6.4,1.1,0xe8e2d4,x,3.2,-5.2));
      g.add(box(17.5,1,1.2,accent,0,6.35,-5.2)); g.add(assetPlane(9,1.15,base+'banner.jpg',0,6.35,-4.55)); }
    if(defs[key].props==='garden'){ for(let i=0;i<10;i++){ const x=-16+i*3.55;
        g.add(cyl(.42,.55,.55,0x0f6b5c,x,.28,-5.1,14)); g.add(sph(.55,0x2f7d35,x,.95,-5.1,1,.8,1)); }
      const arch=new THREE.Mesh(new THREE.TorusGeometry(3.4,.22,10,28,Math.PI),mat(0xd9b45b,.45,.35));
      arch.position.set(0,3.2,-5.3); g.add(arch); }
    const v4base='assets/v4/lapak/'+key+'/';
    g.add(assetPlane(31,2.7,v4base+'signage2.jpg',0,7.32,-7.86));
    g.add(assetPlane(15,3.7,v4base+'interior.jpg',-7.5,2.65,-7.82));
    g.add(assetPlane(13,3.5,v4base+'props.jpg',8.2,2.55,-7.8));
    g.add(assetPlane(2.3,3,v4base+'poster3.jpg',-17.4,2.75,-7.76));
    g.add(assetPlane(12,1.45,v4base+'banner2.jpg',0,4.62,-7.74));
    const fac2=assetPlane(35,5.3,v4base+'facade2.jpg',0,2.62,-8.05); fac2.material.transparent=true; fac2.material.opacity=.42; g.add(fac2);
    const acc2=assetPlane(35,7.4,v4base+'accent2.jpg',0,.062,-4.35); acc2.rotation.x=-Math.PI/2; acc2.material.emissiveIntensity=0; g.add(acc2);
    // unique 3D identity per lapak
    if(key==='martbiru'||key==='martmerah'){ for(const x of[-19,19]){ g.add(rbox(1.4,2.5,.9,.08,v4Mats.plastic,x,1.25,-5.2));
      g.add(box(1.1,1.7,.06,darkGlass,x,1.45,-4.72)); } }
    if(key==='warkop'){ for(const x of[-16,-11,11,16]){ g.add(cyl(.16,.2,.5,v4Mats.plastic,x,.25,-3.7,12));
      g.add(cyl(.34,.34,.09,v4Mats.wood,x,.55,-3.7,14)); }
      for(let i=0;i<8;i++) g.add(cyl(.09,.07,.16,0xf4f1e6,-14+i*4,.86,-4.8,10)); }
    if(key==='pasar'){ for(let i=0;i<18;i++) g.add(sph(rand(.18,.34),pick([0xff7a1a,0x37d67a,0xe33b3b,0xffd23e,0x9b59d0]),-17+i*2,.42,-3.55));
      for(const x of[-18,18]) g.add(box(1.5,.8,1,v4Mats.wood,x,.4,-4.2)); }
    if(key==='kampus'){ for(const x of[-15,-10,10,15]){ g.add(box(2.2,.12,.65,v4Mats.wood,x,.72,-4.5));
      g.add(box(2.2,.5,.08,v4Mats.wood,x,1.05,-4.82)); } }
    if(key==='masjid'){ for(let i=0;i<12;i++){ const shoe=rbox(.28,.12,.52,.04,pick([0xe33b3b,0x2e9be6,0xf5a623,0x37d67a,0xffffff]),-16.5+i*3,.08,-3.65,.8);
        shoe.rotation.y=rand(-.35,.35); g.add(shoe); } }
  }
}
buildLapakDressing(save.location||'martbiru');
function applyLocation(key){ const L=LOCATIONS[key]; save.location=key;
  buildLapakDressing(key);
  if(lapakGroups[key]&&typeof registerDetailLOD==='function') registerDetailLOD(lapakGroups[key]);
  const st=LOT_SITES[key];
  for(const [k,g] of Object.entries(lapakGroups)){
    if(typeof G!=='undefined'&&G.mode==='play'){ g.position.set(st.x,0,st.z); g.rotation.y=st.rot; }
    else { g.position.set(0,0,0); g.rotation.y=0; } }
  const tex=signTexture(L.name,L.sub,L.colors);
  storeSignMat.map=tex; storeSignMat.emissiveMap=tex; storeSignMat.needsUpdate=true;
  for(const m of storeAccentMats) m.material=mat(L.accent,.6);
  domeGroup.visible=true;
  for(const [k,g] of Object.entries(lapakGroups)) g.visible=(k===key);
  persist(); }

/* ============ humanoid ============ */
const SKINS=[0x8d5a3b,0xa06a42,0x7a4a2e,0xb57e52,0x6e4226];
const SHIRTS=[0xe33b3b,0x2e9be6,0xf4f1e6,0x37d67a,0xffc93e,0x9b59d0,0xff7a1a,0x274690,0x222831,0xe87aa1];
const PANTS=[0x2b3a55,0x222831,0x5c5148,0x7a6a55,0x3c4650];
const detailMeshes=new Set();
function registerDetailLOD(root){
  root.traverse(o=>{ if(o.isMesh&&o.geometry){
    if(!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    const r=o.geometry.boundingSphere?o.geometry.boundingSphere.radius:1;
    const sc=Math.max(o.scale.x,o.scale.y,o.scale.z);
    if(r*sc<.14||(o.material.transparent&&r*sc>1.6)){ detailMeshes.add(o); o.visible=save.graphics!=='rendah'; }
  }});
}
function applyDetailLOD(){
  const show=save.graphics!=='rendah';
  for(const m of detailMeshes) m.visible=show;
}
/* Merge direct mesh children of each joint/body node by material:
   keeps animation hierarchy, cuts actor draw calls roughly in half. */
function mergeDirectChildren(root,protectedRoots){
  const prot=protectedRoots||[];
  const isProtected=(node)=>{ let n=node; while(n&&n!==root){ if(prot.includes(n)) return true; n=n.parent; } return false; };
  const visit=(node)=>{
    if(isProtected(node)) return;
    const groups=new Map(),remove=[],ovGeoms=[];
    for(const child of [...node.children]){
      if(child.isMesh&&child.geometry&&!Array.isArray(child.material)&&!child.material.transparent&&!(child.userData&&child.userData.dynamic)){
        child.updateMatrix();
        if(child.userData.ov&&!child.userData.ovDone){ child.userData.ovDone=true;
          ovGeoms.push(overlayGeomFor(child,child.matrix)); }
        let geo=child.geometry.clone(); if(geo.index) geo=geo.toNonIndexed();
        geo.applyMatrix4(child.matrix);
        for(const attr of Object.keys(geo.attributes)) if(!['position','normal','uv'].includes(attr)) geo.deleteAttribute(attr);
        if(!geo.attributes.uv){ const count=geo.attributes.position.count;
          geo.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(count*2),2)); }
        const key=child.material.uuid+'|'+(child.castShadow?'1':'0');
        if(!groups.has(key)) groups.set(key,{material:child.material,cast:child.castShadow,geoms:[]});
        groups.get(key).geoms.push(geo); remove.push(child);
      }
    }
    // only merge when it actually reduces calls
    let mergedAny=false;
    for(const g of groups.values()) if(g.geoms.length>1) mergedAny=true;
    if(mergedAny){
      for(const o of remove) node.remove(o);
      for(const g of groups.values()){
        if(g.geoms.length===1){ /* re-add singletons via merged mesh too (same call count) */ }
        const merged=mergeGeometries(g.geoms,false); if(!merged) continue;
        const mesh=new THREE.Mesh(merged,g.material);
        mesh.castShadow=g.cast; mesh.receiveShadow=true; node.add(mesh);
      }
    }
    if(ovGeoms.length) addOverlayLine(node,ovGeoms,root);
    for(const child of [...node.children]) if(!child.isMesh&&!child.userData.overlayLine) visit(child);
  };
  visit(root);
}
function makeHuman(opts={}){ const skin=opts.skin??pick(SKINS), shirt=opts.shirt??pick(SHIRTS),
    pants=opts.pants??pick(PANTS), female=opts.female??Math.random()<.42;
  const g=new THREE.Group(); const parts={};
  const hips=new THREE.Group(); hips.position.y=.92; g.add(hips); parts.hips=hips;
  const torsoMat=decalMaterial(pick(['batik_kawung','batik_parang','stripes_navy','stripes_sunset','floral_merah','floral_biru','weave_denim','weave_kanvas','plaid_merah','polka_kuning']));
  const torso=ov(rbox(.47,.64,.28,.1,opts.vest!==undefined?shirt:torsoMat,0,.34,0,.82),32); hips.add(torso);
  hips.add(box(.49,.05,.3,0x20262d,0,.045,0)); // hem line
  hips.add(cyl(.13,.16,.09,shirt,0,.68,0,12)); // collar
  hips.add(sph(.13,shirt,-.26,.58,0,1,.82,1)); hips.add(sph(.13,shirt,.26,.58,0,1,.82,1));
  if(opts.vest!==undefined){
    const vestTex=canvasTex(256,256,(g,w,h)=>{ g.fillStyle='#'+opts.vest.toString(16).padStart(6,'0'); g.fillRect(0,0,w,h);
      for(let i=0;i<5000;i++){ g.fillStyle=`rgba(0,0,0,${rand(.03,.13)})`; g.fillRect(rand(0,w),rand(0,h),2,2); }
      g.fillStyle='rgba(255,255,255,.16)'; for(let x=0;x<w;x+=18) g.fillRect(x,0,2,h); });
    const vestMat=regPBR(new THREE.MeshStandardMaterial({map:vestTex,color:0xffffff,roughness:.62}),'vest',[2,2]);
    const vest=ov(rbox(.52,.58,.33,.09,vestMat,0,.32,0,.55),30); hips.add(vest); parts.vest=vest;
    const refl=new THREE.MeshStandardMaterial({color:0xe8edf0,roughness:.25,metalness:.35,emissive:0xffffff,emissiveIntensity:.12});
    hips.add(box(.54,.085,.35,refl,0,.17,0)); hips.add(box(.54,.07,.35,refl,0,.47,0));
    hips.add(box(.045,.56,.025,0x20262d,0,.32,.178)); // zipper
    for(const dx of[-.14,.14]){ hips.add(rbox(.18,.16,.045,.02,0x252b32,dx,.28,.18,.75));
      hips.add(box(.15,.025,.05,refl,dx,.345,.185)); }
    // whistle on lanyard
    const cordMat=mat(0x20262d,.8);
    for(const dx of[-.09,.09]){ const cord=cyl(.012,.012,.34,cordMat,dx*.55,.48,.19,6); cord.rotation.z=dx>0?.28:-.28; hips.add(cord); }
    const whistle=rbox(.13,.07,.16,.025,0x222831,0,.29,.22,.45,.25); hips.add(whistle);
    hips.add(cyl(.028,.028,.09,0xffd23e,.055,.315,.29,8)).children;
    const mouthpiece=hips.children[hips.children.length-1]; mouthpiece.rotation.x=Math.PI/2;
  }
  hips.add(box(.47,.12,.29,pants,0,.02,0));                 // belt/waist
  // head
  const headG=new THREE.Group(); headG.position.y=.78; hips.add(headG); parts.head=headG;
  headG.add(cyl(.075,.09,.16,skin,0,-.03,0,12));             // neck
  headG.add(sph(.185,skin,0,.14,0,.92,1.08,.96));
  headG.add(sph(.13,skin,0,.015,.045,.9,.72,.82));           // jaw/cheeks
  for(const dx of[-.175,.175]) headG.add(sph(.045,skin,dx,.13,0,.55,1,.75)); // ears
  const nose=sph(.042,skin,0,.095,.185,.8,1.15,.9); headG.add(nose);
  for(const dx of[-.068,.068]){
    headG.add(sph(.03,0xffffff,dx,.175,.166,.95,.72,.45));
    headG.add(sph(.016,0x171310,dx,.175,.19));
    const brow=box(.062,.014,.012,0x241b15,dx,.225,.178); brow.rotation.z=dx<0?.08:-.08; headG.add(brow);
  }
  const mouth=rbox(.075,.018,.012,.006,0x7a3b2e,0,.018,.178,.7); headG.add(mouth);
  if(!female&&Math.random()<.28) headG.add(sph(.105,0x241b15,0,-.015,.105,1.05,.62,.72)); // beard hint
  if(Math.random()<.16){ for(const dx of[-.07,.07]){ const lens=new THREE.Mesh(new THREE.TorusGeometry(.052,.008,6,18),mat(0x20262d,.4,.4));
      lens.position.set(dx,.175,.19); headG.add(lens); }
    headG.add(box(.045,.012,.012,0x20262d,0,.185,.19)); }
  if(female&&Math.random()<.6){ const hijab=pick([0xe87aa1,0x9b59d0,0x2e9be6,0xf4f1e6,0x37d67a]);
    headG.add(sph(.215,hijab,0,.17,-.03,1,1.12,1));
    headG.add(capsule(.17,.3,hijab,0,-.18,-.05));
    headG.children[headG.children.length-2].position.z=-.055;
  } else if(opts.cap||Math.random()<.4){ const capC=opts.capColor??pick(SHIRTS);
    const cap=ov(sph(.202,capC,0,.235,-.012,1,.66,1),42); headG.add(cap);
    for(let i=0;i<4;i++){ const seam=box(.012,.012,.34,0x11161b,0,.345,-.01); seam.rotation.y=i*Math.PI/4; headG.add(seam); }
    headG.add(sph(.035,capC,0,.365,-.01));
    const brim=ov(rbox(.27,.035,.24,.015,capC,0,.2,.25,.72),30); brim.rotation.x=.08; headG.add(brim);
    const badge=cyl(.045,.045,.018,0xffd23e,0,.27,.185,16); badge.rotation.x=Math.PI/2-.25; headG.add(badge);
    headG.add(sph(.19,0x1e1a17,0,.19,-.07,1,.72,.9));
  } else { const hairCol=pick([0x171310,0x241b15,0x33231a,0x111111]);
    headG.add(sph(.198,hairCol,0,.215,-.028,1,.8,1));
    headG.add(sph(.15,hairCol,.07,.29,.06,1,.55,.9));
    headG.add(sph(.13,hairCol,-.09,.27,.035,1,.5,.9)); }
  if(opts.helmet){ const hc=pick([0xe33b3b,0x222831,0xf4f1e6,0x2e9be6,0xffc93e]);
    headG.add(ov(sph(.225,decalMaterial(pick(['helmet_merah','helmet_biru','helmet_hijau'])),0,.17,-.01,1,1,1),38));
    headG.add(ov(box(.3,.13,.05,darkGlass,0,.15,.19),30));
    headG.add(box(.34,.05,.3,hc,0,.02,.02));
    const hStripe=box(.07,.03,.44,0xf4f1e6,0,.385,-.01); headG.add(hStripe); // helmet center stripe
    headG.add(box(.36,.035,.34,0x20262d,0,.045,.03)); } // helmet lower rim
  // arms (shoulder pivots)
  for(const side of[-1,1]){ const sh=new THREE.Group(); sh.position.set(side*.29,.58,0); hips.add(sh);
    sh.add(capsule(.092,.2,shirt,0,-.14,0));
    sh.add(cyl(.098,.105,.13,shirt,0,-.27,0,12));
    sh.add(cyl(.1,.1,.035,0xf4f1e6,0,-.315,0,12)); // sleeve cuff stripe
    const el=new THREE.Group(); el.position.y=-.3; sh.add(el);
    el.add(capsule(.07,.2,skin,0,-.14,0));
    const hand=sph(.078,skin,0,-.34,.01,.82,1.08,.9); el.add(hand);
    el.add(capsule(.035,.05,skin,0,-.43,.035));
    parts[side<0?'armL':'armR']=sh; parts[side<0?'elbowL':'elbowR']=el; }
  // legs (hip pivots)
  for(const side of[-1,1]){ const hip=new THREE.Group(); hip.position.set(side*.13,-.02,0); hips.add(hip);
    hip.add(capsule(.105,.3,pants,0,-.24,0));
    const knee=new THREE.Group(); knee.position.y=-.46; hip.add(knee);
    knee.add(capsule(.085,.28,female&&Math.random()<.5?pants:skin,0,-.2,0));
    const shoeCol=pick([0xf4f1e6,0x222831,0xe33b3b,0x2e9be6]);
    const shoe=ov(rbox(.14,.1,.29,.035,shoeCol,0,-.42,.055,.62),34); knee.add(shoe);
    knee.add(rbox(.145,.07,.09,.03,0x20262d,0,-.435,.17,.7)); // toe cap
    knee.add(rbox(.15,.045,.31,.018,0xf7f3e8,0,-.475,.06,.85));
    knee.add(box(.1,.025,.16,0xffffff,0,-.365,.04));
    parts[side<0?'legL':'legR']=hip; parts[side<0?'kneeL':'kneeR']=knee; }
  if(opts.bag){ const bag=ov(rbox(.3,.38,.14,.04,pick(SHIRTS),.34,.28,-.05,.8),30); hips.add(bag);
    hips.add(box(.05,.4,.03,0x2b2f36,.2,.55,.1)); }
  g.traverse(o=>{ if(o.isMesh) o.castShadow=true; });
  mergeDirectChildren(g);
  registerDetailLOD(g);
  return {group:g,parts,phase:rand(0,6),speedMul:rand(.92,1.08)};
}
function animateHuman(h,dt,speed){ const p=h.parts; h.phase+=dt*(2+speed*2.6)*h.speedMul;
  const sw=clamp(speed/3.2,0,1.25), s=Math.sin(h.phase)*.75*sw;
  p.legL.rotation.x=s; p.legR.rotation.x=-s;
  p.kneeL.rotation.x=Math.max(0,-Math.cos(h.phase))*.9*sw;
  p.kneeR.rotation.x=Math.max(0,Math.cos(h.phase))*.9*sw;
  p.armL.rotation.x=-s*.85; p.armR.rotation.x=s*.85;
  p.elbowL.rotation.x=-.35-Math.max(0,s)*.5; p.elbowR.rotation.x=-.35-Math.max(0,-s)*.5;
  p.hips.position.y=.92+Math.abs(Math.cos(h.phase))*.055*sw;
  p.hips.rotation.z=Math.sin(h.phase)*.045*sw;
  p.hips.rotation.x=sw*.1;
  p.head.rotation.y=Math.sin(h.phase*.5)*.08;
  p.head.rotation.x=Math.sin(h.phase*2)*.025*sw;
}
const RIDER_POSES={
  matic:{hipsY:.86,lean:.34,armX:-1.08,armZ:.42,elbow:-.28,thigh:-1.18,knee:1.72,footZ:.12},
  ojek:{hipsY:.86,lean:.36,armX:-1.08,armZ:.42,elbow:-.28,thigh:-1.18,knee:1.72,footZ:.12},
  bebek:{hipsY:.88,lean:.3,armX:-1.02,armZ:.4,elbow:-.34,thigh:-1.12,knee:1.62,footZ:.04},
  sport:{hipsY:.9,lean:.58,armX:-1.18,armZ:.36,elbow:-.42,thigh:-1.02,knee:1.92,footZ:-.04},
  passenger:{hipsY:.88,lean:.22,armX:-.72,armZ:.18,elbow:-.72,thigh:-1.08,knee:1.78,footZ:-.18}
};
function poseRider(h,kind='matic',opts={}){
  const p=h.parts,cfg=RIDER_POSES[kind]||RIDER_POSES.matic;
  const footDown=clamp(opts.footDown||0,0,1), steer=clamp(opts.steer||0,-.6,.6);
  const bank=clamp(opts.bank||0,-.5,.5), bounce=opts.bounce||0;
  p.hips.position.y=cfg.hipsY+bounce;
  p.hips.rotation.set(cfg.lean,steer*.12,-bank*.32);
  p.head.rotation.set(-cfg.lean*.72,steer*.34,bank*.18);
  for(const side of[-1,1]){
    const arm=side<0?p.armL:p.armR, elbow=side<0?p.elbowL:p.elbowR;
    // Shoulder spread + forward reach puts both hands on the actual grips;
    // the inside arm bends a little more as the bars turn.
    arm.rotation.set(cfg.armX+steer*side*.16,0,side*(cfg.armZ+steer*.1));
    elbow.rotation.set(cfg.elbow-Math.max(0,-steer*side)*.22,0,side*.05);
    const leg=side<0?p.legL:p.legR, knee=side<0?p.kneeL:p.kneeR;
    if(side<0&&footDown>0){
      // Left foot leaves the board/peg and plants beside the bike at a stop.
      leg.rotation.set(lerp(cfg.thigh,-.18,footDown),0,lerp(-.16,-.34,footDown));
      knee.rotation.set(lerp(cfg.knee,.12,footDown),0,0);
    }else{
      leg.rotation.set(cfg.thigh,0,side*.17);
      knee.rotation.set(cfg.knee,0,0);
    }
  }
}
function poseSeated(h,kind='matic'){ poseRider(h,kind); }
function poseDriving(h){ const p=h.parts;
  p.hips.position.y=.78; p.hips.rotation.set(.12,0,0); p.head.rotation.set(-.05,0,0);
  p.legL.rotation.set(-1.3,0,-.12); p.legR.rotation.set(-1.3,0,.12);
  p.kneeL.rotation.x=1.3; p.kneeR.rotation.x=1.3;
  p.armL.rotation.set(-.92,0,-.34); p.armR.rotation.set(-.92,0,.34);
  p.elbowL.rotation.x=-.38; p.elbowR.rotation.x=-.38; }
function capturePose(h){ const p=h.parts,out={hipsY:p.hips.position.y};
  for(const k of['hips','head','armL','armR','elbowL','elbowR','legL','legR','kneeL','kneeR'])
    out[k]=[p[k].rotation.x,p[k].rotation.y,p[k].rotation.z];
  return out; }
function applyPoseBlend(h,a,b,t){ const p=h.parts,u=t*t*(3-2*t);
  p.hips.position.y=lerp(a.hipsY,b.hipsY,u);
  for(const k of['hips','head','armL','armR','elbowL','elbowR','legL','legR','kneeL','kneeR'])
    p[k].rotation.set(lerp(a[k][0],b[k][0],u),lerp(a[k][1],b[k][1],u),lerp(a[k][2],b[k][2],u));
}
function standingPose(h){ animateHuman(h,0,0); const p=h.parts;
  p.hips.position.y=.92; p.hips.rotation.set(0,0,0); p.head.rotation.set(0,0,0);
  p.armL.rotation.set(-.08,0,-.08); p.armR.rotation.set(-.08,0,.08);
  p.elbowL.rotation.x=-.18; p.elbowR.rotation.x=-.18;
  p.legL.rotation.set(-.04,0,-.05); p.legR.rotation.set(.04,0,.05);
  p.kneeL.rotation.x=.05; p.kneeR.rotation.x=.05; return capturePose(h); }

/* ============ vehicles ============ */
const VEHICLE_TYPES=[
  {kind:'bebek',label:'Motor Bebek',tariff:2000,weight:22},
  {kind:'matic',label:'Motor Matic',tariff:2000,weight:30},
  {kind:'sport',label:'Motor Sport',tariff:3000,weight:8},
  {kind:'ojek',label:'Ojek Online',tariff:2000,weight:14},
  {kind:'hatch',label:'Mobil Hatchback',tariff:5000,weight:10},
  {kind:'mpv',label:'Mobil MPV',tariff:5000,weight:10},
  {kind:'pickup',label:'Pickup',tariff:5000,weight:4},
  {kind:'angkot',label:'Angkot',tariff:5000,weight:3},
  {kind:'luxury',label:'Mobil Mewah',tariff:20000,weight:2},
];
const wheelFaceTex=canvasTex(256,256,(g,w,h)=>{
  g.clearRect(0,0,w,h); g.translate(w/2,h/2);
  g.fillStyle='#20262d'; g.beginPath(); g.arc(0,0,118,0,7); g.fill();
  g.strokeStyle='#d7dde2'; g.lineWidth=13; g.beginPath(); g.arc(0,0,82,0,7); g.stroke();
  g.fillStyle='#c9ced4';
  for(let i=0;i<5;i++){ g.save(); g.rotate(i/5*Math.PI*2);
    g.beginPath(); g.moveTo(-17,-18); g.lineTo(17,-18); g.lineTo(10,-82); g.lineTo(-10,-82); g.closePath(); g.fill(); g.restore(); }
  g.fillStyle='#39424c'; g.beginPath(); g.arc(0,0,30,0,7); g.fill();
  g.fillStyle='#e8ecf0'; g.beginPath(); g.arc(0,0,15,0,7); g.fill();
  g.fillStyle='#20262d';
  for(let i=0;i<5;i++){ const a=i/5*Math.PI*2; g.beginPath(); g.arc(Math.cos(a)*21,Math.sin(a)*21,5,0,7); g.fill(); }
});
function wheel(r,w,hub=0xc9ced4){ const g=new THREE.Group(); const spinner=new THREE.Group();
  g.add(spinner); g.userData.spinner=spinner;
  const tire=new THREE.Mesh(new THREE.CylinderGeometry(r,r,w,28),tireMat);
  tire.rotation.x=Math.PI/2; tire.castShadow=true; spinner.add(tire);
  const faceMat=new THREE.MeshStandardMaterial({map:wheelFaceTex,transparent:true,roughness:.32,metalness:.65,envMapIntensity:1.1});
  for(const side of[-1,1]){
    const face=new THREE.Mesh(new THREE.CircleGeometry(r*.96,28),faceMat);
    face.position.z=side*(w/2+.006); if(side<0) face.rotation.y=Math.PI;
    spinner.add(face);
    const rim=new THREE.Mesh(new THREE.TorusGeometry(r*.78,w*.1,7,28),
      new THREE.MeshStandardMaterial({color:hub,roughness:.28,metalness:.85,envMapIntensity:1.15}));
    rim.position.z=side*w*.48; spinner.add(rim);
  }
  // sidewall + rim edge rings (wireframe overlay, spins with wheel)
  const ringPts=[];
  for(const side of[-1,1]) for(const rr of[r*.97,r*.8]){
    const N=26;
    for(let i=0;i<N;i++){ const a1=i/N*Math.PI*2,a2=(i+1)/N*Math.PI*2;
      ringPts.push(Math.cos(a1)*rr,Math.sin(a1)*rr,side*(w/2+.008),
                   Math.cos(a2)*rr,Math.sin(a2)*rr,side*(w/2+.008)); }
  }
  const ringGeo=new THREE.BufferGeometry();
  ringGeo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(ringPts),3));
  const ringCol=new Float32Array(ringPts.length);
  for(let i=0;i<ringCol.length;i+=3){ ringCol[i]=.82; ringCol[i+1]=.92; ringCol[i+2]=1; }
  ringGeo.setAttribute('color',new THREE.BufferAttribute(ringCol,3));
  const ring=new THREE.LineSegments(ringGeo,overlayMat);
  ring.renderOrder=3; ring.userData.overlayLine=true; spinner.add(ring);
  overlayEntries.push({line:ring,anchor:g});
  ring.visible=save.overlay!=='mati';
  return g; }
function lightMesh(color,x,y,z,r=.09){ const m=sph(r,new THREE.MeshStandardMaterial(
  {color,emissive:color,emissiveIntensity:.25,roughness:.3}),x,y,z); m.castShadow=false; return m; }

function makeMotorcycle(kind,opts={}){ const g=new THREE.Group();
  const paint=opts.paint??pick([0xe33b3b,0x222831,0x2e9be6,0xf4f1e6,0x37d67a,0xffc93e,0x9b59d0,0x59616a]);
  const accent=kind==='ojek'?0x1e9e52:paint;
  const lean=new THREE.Group(); g.add(lean); const body=new THREE.Group(); lean.add(body); const paintM=paintMat(accent), darkM=mat(0x20262d,.72,.15);
  const wheels=[],steer=new THREE.Group();
  const wr=kind==='sport'?.34:.31;
  const wF=wheel(wr,.13,opts.velg), wR=wheel(wr,.15,opts.velg);
  wF.rotation.y=Math.PI/2; wR.rotation.y=Math.PI/2; wF.position.set(0,wr,.78); wR.position.set(0,wr,-.72);
  steer.position.set(0,.78,.62); wF.position.set(0,wr-.78,.16); steer.add(wF);
  lean.add(wR,steer); wheels.push(wF,wR);
  // fork + handlebar (steer group)
  for(const dx of[-.07,.07]){ const fork=cyl(.028,.028,.85,chromeMat,dx,-.28,.1,8);
    fork.rotation.x=.32; steer.add(fork); }
  const bar=cyl(.03,.03,.62,0x2b2f36,0,.24,-.05,8); bar.rotation.z=Math.PI/2; steer.add(bar);
  for(const dx of[-.34,.34]){ steer.add(cyl(.045,.045,.14,0x17181a,dx,.24,-.05,8)).children;
    const grip=steer.children[steer.children.length-1]; grip.rotation.z=Math.PI/2;
    const stalk=cyl(.015,.015,.3,0x2b2f36,dx*.85,.42,-.05,6); stalk.rotation.z=dx>0?-.3:.3; steer.add(stalk);
    steer.add(rbox(.17,.11,.03,.02,darkGlass,dx*1.05,.58,-.05,.25)); }
  // headlamp + front cowl
  const cowl=ov(rbox(.36,.46,.34,.12,paintM,0,.02,.1,.35,.15),30); cowl.rotation.x=.25; steer.add(cowl);
  const lampRing=new THREE.Mesh(new THREE.TorusGeometry(.115,.022,8,20),chromeMat);
  lampRing.position.set(0,.06,.27); lampRing.rotation.x=.25; steer.add(lampRing);
  const frontFender=new THREE.Mesh(new THREE.TorusGeometry(wr+.07,.055,8,18,Math.PI*.85),paintM);
  frontFender.position.set(0,wr-.78,.16); frontFender.rotation.y=Math.PI/2; frontFender.rotation.z=.25; steer.add(ov(frontFender,40));
  const head=lightMesh(0xfff2c4,0,.06,.27,.1); steer.add(head);
  const indL=lightMesh(0xffa51f,-.2,-.05,.22,.05), indR=lightMesh(0xffa51f,.2,-.05,.22,.05);
  steer.add(indL,indR);
  // frame / bodywork per kind
  if(kind==='matic'||kind==='ojek'){
    body.add(ov(rbox(.44,.36,1.08,.15,paintM,0,.55,-.28,.35,.12),30)); // rear body
    body.add(ov(rbox(.4,.16,.62,.06,seatMat,0,.82,-.42,.85),32));    // seat
    const legShield=ov(rbox(.48,.76,.22,.11,paintM,0,.62,.42,.35,.12),30); legShield.rotation.x=.28; body.add(legShield);
    body.add(box(.4,.07,.5,0x2b2f36,0,.34,.12));                     // floorboard
    body.add(ov(rbox(.38,.22,.32,.08,paintM,0,.72,.28,.35,.12),30));
    const shield=plane(.34,.3,darkGlass,0,1.12,.5,0); shield.rotation.x=-.32; body.add(shield); // windscreen
  } else if(kind==='bebek'){
    body.add(ov(rbox(.38,.32,1.18,.13,paintM,0,.58,-.3,.35,.12),30));
    body.add(ov(rbox(.34,.15,.78,.06,seatMat,0,.84,-.4,.85),32));
    const legShield=ov(rbox(.52,.82,.18,.1,paintM,0,.6,.4,.35,.12),30); legShield.rotation.x=.22; body.add(legShield);
    body.add(ov(box(.3,.3,.55,0x3c4249,0,.42,-.05),30));              // engine
    body.add(ov(rbox(.32,.26,.36,.08,paintM,0,.74,.22,.35,.12),30));
  } else { // sport
    const tank=ov(rbox(.42,.34,.72,.14,paint,0,.82,.02,.32,.2),30); tank.rotation.x=.14; body.add(tank);
    body.add(ov(rbox(.36,.16,.62,.06,seatMat,0,.9,-.52,.85),32));
    const fair=ov(rbox(.46,.52,.85,.14,paint,0,.58,.28,.32,.2),30); fair.rotation.x=.3; body.add(fair);
    body.add(ov(box(.34,.34,.6,0x2b2f36,0,.4,-.1),30));
    body.add(ov(rbox(.3,.12,.4,.05,paint,0,1.02,-.78,.32,.2),30));
    const shield=plane(.36,.34,darkGlass,0,1.08,.52,0); shield.rotation.x=-.5; body.add(shield); // sport windscreen
    body.add(box(.4,.06,.3,0x20262d,0,.22,.18)); // belly pan
  }
  // swingarm, exhaust, tail
  body.add(box(.09,.09,.72,0x3c4249,.12,.32,-.42));
  const exh=cyl(.055,.07,.78,chromeMat,.19,.34,-.45,12); exh.rotation.x=Math.PI/2-.08; body.add(exh);
  const exhTip=cyl(.075,.075,.16,0x59616a,.19,.37,-.86,12); exhTip.rotation.x=Math.PI/2-.08; body.add(exhTip);
  body.add(ov(rbox(.32,.17,.24,.06,paintM,0,.78,-.92,.35,.12),30));
  const grab=cyl(.025,.025,.34,chromeMat,0,.92,-.95,8); grab.rotation.z=Math.PI/2; body.add(grab); // grab rail
  const tail=lightMesh(0xff2e2e,0,.78,-1.04,.07); body.add(tail);
  body.add(box(.3,.2,.03,0xf4f1e6,0,.52,-1.02));                     // plate
  if(kind==='ojek'){ const boxTop=ov(rbox(.52,.48,.52,.07,0x1e9e52,0,1.18,-.85,.6),28); body.add(boxTop);
    const logo=box(.54,.2,.54,0xf4f1e6,0,1.22,-.85); body.add(logo); }
  // sculpted side panels, seat stitching, floorboard ribs, shocks, chain/belt, plate
  for(const dx of[-.23,.23]){
    const panel=ov(sph(.3,paintM,dx,.58,-.34,.28,.72,1.55),44); body.add(panel);
    body.add(box(.03,.05,.78,0xf4f1e6,dx*1.04,.66,-.34)); // side accent stripe
    const shock=cyl(.035,.045,.52,0xc81e2b,dx*.72,.55,-.68,10); shock.rotation.x=.38; body.add(shock);
    for(let i=0;i<5;i++){ const coil=new THREE.Mesh(new THREE.TorusGeometry(.065,.012,6,16),chromeMat);
      coil.position.set(dx*.72,.38+i*.09,-.76+i*.035); coil.rotation.x=Math.PI/2-.38; body.add(coil); }
    body.add(rbox(.07,.16,.34,.025,darkM,dx,.42,.02,.7,.2)); // footrest
  }
  for(let i=0;i<6;i++) body.add(box(.34,.018,.035,0x11161b,0,.39,-.08+i*.085));
  for(let i=0;i<5;i++) body.add(box(.3,.014,.025,0x59616a,0,.915,-.68+i*.16));
  body.add(box(.05,.05,.72,0x15181c,-.14,.31,-.42)); // belt/chain cover
  const plateM=new THREE.MeshStandardMaterial({map:plateTex(),roughness:.45});
  const rearPlate=plane(.34,.13,plateM,0,.52,-1.045,0); rearPlate.rotation.y=Math.PI; body.add(rearPlate);
  const frontPlate=plane(.3,.11,plateM,0,.48,.58,0); frontPlate.rotation.x=-.18; body.add(frontPlate);
  // exhaust heat shield holes
  for(let i=0;i<5;i++) body.add(cyl(.018,.018,.012,0x20262d,.265,.39,-.68+i*.11,8)).children;
  // side stand: pivot at frame, foot reaches ground when deployed
  const stand=new THREE.Group(); stand.position.set(-.18,.38,-.18); body.add(stand);
  const standLeg=cyl(.025,.032,.52,0x2b2f36,-.1,-.2,0,8); standLeg.rotation.z=.42; stand.add(standLeg);
  const standFoot=box(.2,.035,.12,0x2b2f36,-.21,-.43,0); stand.add(standFoot);
  stand.rotation.z=-1.05; // tucked up while riding
  // engine fins, disc brake + caliper, sprocket/chain, cables
  for(let i=0;i<5;i++) body.add(box(.34,.035,.42,0x59616a,0,.3+i*.07,-.02));
  const disc=cyl(.15,.15,.025,chromeMat,.09,wr,.78,24); disc.rotation.z=Math.PI/2; body.add(disc);
  body.add(rbox(.09,.16,.12,.02,0xc81e2b,.13,wr+.1,.66,.45,.3));
  const sprocket=cyl(.13,.13,.025,0x39424c,-.12,wr,-.72,18); sprocket.rotation.z=Math.PI/2; body.add(sprocket);
  body.add(box(.035,.035,.68,0x15181c,-.12,wr+.1,-.4));
  body.add(box(.035,.035,.68,0x15181c,-.12,wr-.1,-.4));
  const cable=cyl(.012,.012,.72,0x15181c,.16,.78,.42,6); cable.rotation.x=.5; body.add(cable);
  // rider: group origin is ground; hips pose puts butt on the seat, not above it
  const rider=makeHuman({helmet:true,shirt:kind==='ojek'?0x1e9e52:undefined});
  rider.group.position.set(0,.06,kind==='sport'?-.42:-.3); rider.group.scale.setScalar(.98); poseRider(rider,kind,{footDown:1}); lean.add(rider.group);
  let passenger=null;
  if(Math.random()<.3){ passenger=makeHuman({helmet:true});
    passenger.group.position.set(0,.14,-.68); passenger.group.scale.setScalar(.96); poseRider(passenger,'passenger'); lean.add(passenger.group); }
  for(const dx of[-.245,.245]){ const liv=plane(.72,.34,decalMaterial(opts.sticker||pick(['livery_ojek','livery_kurir','livery_taksi'])),dx,.62,-.34,0);
    liv.rotation.y=dx<0?-Math.PI/2:Math.PI/2; body.add(liv); }
  g.traverse(o=>{ if(o.isMesh) o.castShadow=true; });
  return {group:g,body,lean,wheels,steer,stand,rider,passenger,headlight:head,taillight:tail,indicators:[indL,indR],reverseLights:[tail],width:.78,
    exhaustPos:V3(.19,.37,-.95),isCar:false,length:2.1,kind,wheelRadius:wr,wheelbase:1.5,
    seatPos:V3(0,.06,kind==='sport'?-.42:-.3),gripY:1.02,gripZ:.57};
}
function makeCar(kind){ const g=new THREE.Group();
  const paint=kind==='luxury'?pick([0x14161a,0xf4f1e6,0x5c1a24,0x1c2e4a])
    :kind==='angkot'?pick([0x2e9be6,0x37d67a,0xffc93e,0xe87aa1])
    :pick([0xe33b3b,0xf4f1e6,0xc9ced4,0x2e9be6,0x222831,0x59616a,0x8a5a2b]);
  const body=new THREE.Group(); g.add(body); const paintM=paintMat(paint);
  const L=kind==='mpv'||kind==='angkot'?4.5:kind==='pickup'?4.6:kind==='luxury'?4.9:3.9;
  const W=kind==='luxury'?1.95:1.78, baseY=.62;
  const lower=ov(rbox(W,.74,L,.19,paintM,0,baseY,0,.28,.2),30); body.add(lower);
  body.add(ov(rbox(W*.97,.32,L*.95,.12,paintM,0,baseY+.42,0,.28,.2),30));
  // cabin
  let cabin;
  if(kind==='pickup'){ cabin=ov(rbox(W*.92,.8,1.7,.16,paintM,0,1.42,L*.18,.28,.2),30); body.add(cabin);
    body.add(box(W*.94,.55,1.9,0x2b2f36,0,1.02,-L*.3));              // bed walls
    body.add(box(W*.8,.1,1.7,0x59616a,0,1.32,-L*.3));
    for(let i=0;i<3;i++) body.add(box(.7,.5,.7,pick([0x8a5a2b,0x37d67a,0xe33b3b]),rand(-.4,.4),1.55,-L*.3+rand(-.5,.5)));
  } else if(kind==='angkot'){ cabin=ov(rbox(W*.96,.97,L*.86,.16,paintM,0,1.5,-.1,.34,.12),30); body.add(cabin);
    body.add(box(W*.98,.34,L*.88,0xf4f1e6,0,1.02,-.1));              // stripe
    const sign=box(1.15,.42,.1,new THREE.MeshStandardMaterial({map:bannerTex('ANGKOT','#ffd23e','#222831')}),0,2.12,L*.36);
    body.add(sign);
  } else { const cl=kind==='hatch'?L*.52:L*.56, cz=kind==='luxury'?-.15:-.05;
    cabin=ov(rbox(W*.88,.74,cl,.23,paintM,0,1.42,cz,.26,.22),30); body.add(cabin); }
  // glass band
  const glassLen=kind==='pickup'?1.55:kind==='angkot'?L*.8:L*.5;
  const glassZ=kind==='pickup'?L*.18:kind==='angkot'?-.1:-.05;
  body.add(rbox(W*.9,.5,glassLen,.12,darkGlass,0,1.52,glassZ,.12,.6));
  body.add(ov(rbox(W*.85,.15,glassLen*.93,.07,paintM,0,1.87,glassZ,.26,.22),30)); // roof
  const fin=box(.05,.16,.34,paint,0,2.0,glassZ-glassLen*.32); fin.rotation.x=-.25; body.add(fin); // shark-fin antenna
  if(kind==='luxury') body.add(box(W*.5,.05,glassLen*.6,0x14161a,0,1.95,glassZ)); // sunroof
  // pillars / door lines / handles
  for(const sx of[-1,1]){ for(const dz of[-glassLen*.32,glassLen*.32])
      body.add(box(.05,.52,.09,paint,sx*W*.455,1.52,glassZ+dz));
    body.add(box(.03,.62,.04,0x22262c,sx*(W/2+.005),.78,.55));
    body.add(box(.03,.62,.04,0x22262c,sx*(W/2+.005),.78,-.75));
    body.add(box(.04,.05,.3,chromeMat,sx*(W/2+.02),1.08,.28));
    body.add(box(.04,.05,.3,chromeMat,sx*(W/2+.02),1.08,-1.0));
    const mirror=ov(rbox(.1,.16,.24,.04,paint,sx*(W/2+.14),1.42,L*.3,.35,.2),30); body.add(mirror);
    body.add(box(.03,.12,.19,darkGlass,sx*(W/2+.2),1.42,L*.3)); // mirror glass
    body.add(box(.16,.05,.05,paint,sx*(W/2+.05),1.36,L*.3)); }
  // front: grille, headlights, bumper, plate
  body.add(ov(rbox(W*.52,.3,.1,.05,kind==='luxury'?chromeMat:0x2b2f36,0,.78,L/2+.02,.3,.5),28));
  for(let i=0;i<4;i++) body.add(box(W*.48,.035,.03,0x14161a,0,.68+i*.07,L/2+.08));
  const heads=[], indicators=[], reverseLights=[];
  for(const sx of[-1,1]){ const hl=rbox(.42,.2,.09,.05,new THREE.MeshStandardMaterial(
      {color:0xfff2c4,emissive:0xffedb5,emissiveIntensity:.3,roughness:.25}),sx*W*.34,.92,L/2+.03,.25);
    body.add(hl); heads.push(hl);
    const ind=lightMesh(0xffa51f,sx*W*.47,.92,L/2+.03,.055); body.add(ind); indicators.push(ind);
    const rind=lightMesh(0xffa51f,sx*W*.47,.95,-L/2-.04,.055); body.add(rind); indicators.push(rind);
    const rev=lightMesh(0xffffff,sx*W*.18,.78,-L/2-.045,.06); body.add(rev); reverseLights.push(rev); }
  body.add(ov(rbox(W*.98,.3,.24,.08,0x2b2f36,0,.34,L/2-.02,.7),28));
  body.add(box(W*.8,.09,.16,0x14181d,0,.16,L/2+.04)); // front splitter
  body.add(box(.62,.2,.04,0xf4f1e6,0,.52,L/2+.12));
  // rear lights + bumper + plate + exhaust
  const tails=[];
  for(const sx of[-1,1]){ const tl=rbox(.44,.18,.08,.04,new THREE.MeshStandardMaterial(
      {color:0xd81f2e,emissive:0xff2e2e,emissiveIntensity:.35,roughness:.3}),sx*W*.33,.95,-L/2-.02,.3);
    body.add(tl); tails.push(tl); }
  body.add(ov(rbox(W*.98,.3,.24,.08,0x2b2f36,0,.34,-L/2+.02,.7),28));
  if(kind==='hatch'||kind==='luxury'){ const lip=box(W*.72,.06,.3,paint,0,1.86,-L/2+.28); lip.rotation.x=.18; body.add(ov(lip,28)); } // spoiler lip
  if(kind==='luxury'||kind==='mpv') body.add(box(W*.6,.07,.04,new THREE.MeshStandardMaterial({color:0xd81f2e,emissive:0xff2e2e,emissiveIntensity:.5,roughness:.3}),0,.95,-L/2-.05)); // tail light bar
  body.add(box(.62,.2,.04,0xf4f1e6,0,.6,-L/2-.12));
  const exh=cyl(.05,.05,.3,chromeMat,W*.32,.24,-L/2-.08,10); exh.rotation.x=Math.PI/2; body.add(exh);
  if(kind==='mpv'||kind==='angkot') body.add(box(W*.7,.06,.5,0x2b2f36,0,2.0,-L*.32)); // roof rack hint
  // front + rear windshields (readable from chase camera)
  const rearGlass=plane(W*.72,.58,darkGlass,0,1.52,glassZ-glassLen/2-.035,0);
  rearGlass.rotation.y=Math.PI; rearGlass.rotation.x=.1; body.add(rearGlass);
  const frontGlass=plane(W*.72,.58,darkGlass,0,1.52,glassZ+glassLen/2+.035,0);
  frontGlass.rotation.x=-.12; body.add(frontGlass);
  body.add(box(W*.76,.05,.05,chromeMat,0,1.82,glassZ-glassLen/2-.04));
  // sculpted hood/fenders, side skirt, chrome window trim, plate textures, wipers
  const hood=ov(rbox(W*.82,.13,L*.24,.06,paintM,0,1.08,L*.34,.28,.2),30); hood.rotation.x=.045; body.add(hood);
  for(const sx of[-1,1]) body.add(box(.035,.03,L*.2,0x20262d,sx*W*.24,1.15,L*.34)); // hood crease lines
  for(const sx of[-1,1]){
    body.add(rbox(.09,.18,L*.62,.04,0x20262d,sx*(W/2+.015),.34,0,.62,.2));
    body.add(box(.035,.045,glassLen*.96,chromeMat,sx*(W*.455),1.79,glassZ));
    body.add(box(.035,.04,glassLen*.96,chromeMat,sx*(W*.455),1.27,glassZ));
    const fender=ov(sph(.48,paintM,sx*(W/2-.03),.72,L/2-.85,.28,.72,1.05),44); body.add(fender);
    const fenderR=ov(sph(.48,paintM,sx*(W/2-.03),.72,-L/2+.85,.28,.72,1.05),44); body.add(fenderR);
    body.add(box(.03,.045,L*.58,chromeMat,sx*(W/2+.02),.98,-.1)); // side character line
    body.add(box(.03,.5,.05,0x20262d,sx*(W/2+.01),.72,L*.3)); // front door shut line
  }
  const plateM=new THREE.MeshStandardMaterial({map:plateTex(),roughness:.45});
  body.add(plane(.66,.22,plateM,0,.52,L/2+.145,0));
  const rp=plane(.66,.22,plateM,0,.6,-L/2-.145,0); rp.rotation.y=Math.PI; body.add(rp);
  for(const dx of[-.38,.38]){ const wiper=box(.035,.025,.62,0x15181c,dx,1.28,glassZ+glassLen*.52);
    wiper.rotation.y=dx<0?.5:-.5; body.add(wiper); }
  // headlight inner reflectors / DRL strips
  for(const sx of[-1,1]){ body.add(box(.34,.035,.025,new THREE.MeshStandardMaterial({color:0xffffff,emissive:0xdff4ff,emissiveIntensity:1.6}),sx*W*.34,.99,L/2+.085));
    body.add(cyl(.075,.075,.035,chromeMat,sx*W*.28,.9,L/2+.085,16)).children;
    const lens=body.children[body.children.length-1]; lens.rotation.x=Math.PI/2; }
  // wheels + steer pivots
  const wheels=[],steerPivots=[];
  const wr=kind==='luxury'?.37:.34;
  for(const [sx,sz,front] of[[-1,1,1],[1,1,1],[-1,-1,0],[1,-1,0]]){
    const pivot=new THREE.Group(); pivot.position.set(sx*(W/2-.05),wr,sz*(L/2-.85));
    const w=wheel(wr,.24,kind==='luxury'?0xe8ecf0:0xc9ced4); w.rotation.y=Math.PI/2;
    pivot.add(w); g.add(pivot); wheels.push(w); if(front) steerPivots.push(pivot);
    const arch=new THREE.Mesh(new THREE.TorusGeometry(wr+.07,.07,8,18,Math.PI),mat(0x22262c,.8));
    arch.position.set(sx*(W/2+.01),wr,sz*(L/2-.85)); arch.rotation.y=Math.PI/2; g.add(arch); }
  // driver visible through glass
  const driver=makeHuman({}); driver.group.position.set(-.42,.48,.35); poseDriving(driver);
  driver.group.scale.setScalar(.96); g.add(driver.group);
  // interior: dashboard, seats, door trim, console, pedals (visible through glass)
  body.add(rbox(W*.78,.28,.42,.08,v4Mats.dashboard,0,1.18,L*.34,.72));
  body.add(box(.62,.34,.05,darkGlass,0,1.3,L*.31));
  for(const sx of[-1,1]){ body.add(rbox(.58,.16,.58,.06,v4Mats.leather,sx*.42,.72,.18,.85));
    const back=rbox(.58,.78,.16,.07,v4Mats.leather,sx*.42,1.08,-.12,.85); back.rotation.x=-.14; body.add(back);
    body.add(box(.34,.18,.1,v4Mats.fabric,sx*.42,1.55,-.2));
    body.add(box(.05,.55,1.35,v4Mats.dashboard,sx*(W/2-.08),.92,.15)); }
  body.add(rbox(.34,.32,1.15,.06,v4Mats.dashboard,0,.78,.25,.72));
  body.add(cyl(.035,.035,.42,0x17181a,-.42,1.12,.58,8)).children;
  const column=body.children[body.children.length-1]; column.rotation.x=.8;
  for(const dx of[-.52,-.34]) body.add(box(.13,.2,.04,0x17181a,dx,.42,.72));
  const wheelT=new THREE.Mesh(new THREE.TorusGeometry(.21,.035,8,20),mat(0x1c1f24,.7));
  wheelT.position.set(-.42,1.32,.78); wheelT.rotation.x=-.5; g.add(wheelT);
  for(const dx of[-1,1]){ const liv=plane(L*.52,.52,decalMaterial(pick(['livery_ojek','livery_kurir','livery_taksi'])),dx*(W/2+.018),.78,-.1,0);
    liv.rotation.y=dx<0?-Math.PI/2:Math.PI/2; body.add(liv); }
  g.traverse(o=>{ if(o.isMesh) o.castShadow=true; });
  return {group:g,body,lean:body,wheels,steerPivots,rider:driver,passenger:null,headlights:heads,taillights:tails,
    indicators,reverseLights,exhaustPos:V3(W*.32,.24,-L/2-.25),isCar:true,length:L,width:W,kind,wheelRadius:wr,wheelbase:L-1.7};
}
function makeVehicle(kind,opts={}){ const v=['hatch','mpv','pickup','angkot','luxury'].includes(kind)?makeCar(kind):makeMotorcycle(kind,opts);
  const prot=[v.rider&&v.rider.group,v.passenger&&v.passenger.group,v.stand,v.steer].filter(Boolean);
  mergeDirectChildren(v.group,prot);
  if(v.steer) attachOverlay(v.steer,v.group);
  registerDetailLOD(v.group); return v; }

/* ============ particles & markers ============ */
const particlePool=[];
function spawnParticle(pos,vel,life,color,size=.14,gravity=0){ let p=particlePool.find(p=>!p.active);
  if(!p){ if(particlePool.filter(q=>q.active).length>=graphicsProfile.particles) return;
    const m=new THREE.Mesh(new THREE.SphereGeometry(1,8,6),
      new THREE.MeshBasicMaterial({transparent:true,opacity:.8}));
    scene.add(m); p={mesh:m,active:false,vel:V3(0,0,0),life:0,max:1,gravity:0}; particlePool.push(p); }
  p.active=true; p.mesh.visible=true; p.mesh.position.copy(pos); p.vel.copy(vel);
  p.life=life; p.max=life; p.gravity=gravity; p.size=size;
  p.mesh.material.color.set(color); p.mesh.scale.setScalar(size); }
function updateParticles(dt){ for(const p of particlePool){ if(!p.active) continue;
  p.life-=dt; if(p.life<=0){ p.active=false; p.mesh.visible=false; continue; }
  p.vel.y+=p.gravity*dt; p.mesh.position.addScaledVector(p.vel,dt);
  const u=1-p.life/p.max; p.mesh.scale.setScalar(p.size*(1+u*1.6));
  p.mesh.material.opacity=.75*(1-u); } }
function exclamationSprite(){ const tex=canvasTex(128,160,(g,w,h)=>{
    g.fillStyle='#e02b2b'; g.beginPath(); g.arc(64,58,52,0,7); g.fill();
    g.lineWidth=7; g.strokeStyle='#fff'; g.stroke();
    g.beginPath(); g.moveTo(44,102); g.lineTo(64,146); g.lineTo(86,102); g.closePath();
    g.fillStyle='#e02b2b'; g.fill();
    g.fillStyle='#fff'; g.font='950 84px Arial'; g.textAlign='center'; g.fillText('!',64,92); });
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,depthTest:false,transparent:true}));
  s.scale.set(1.02,1.28,1); s.renderOrder=20; return s; }
function ringMarker(color=0xffd166){ const m=new THREE.Mesh(new THREE.RingGeometry(.8,1,36),
  new THREE.MeshBasicMaterial({color,transparent:true,opacity:.85,side:THREE.DoubleSide,depthWrite:false}));
  m.rotation.x=-Math.PI/2; m.position.y=.04; m.renderOrder=5; return m; }

/* ============ game state ============ */
const G={ mode:'menu', time:0, shiftTime:0, shiftLength:300, shiftEarned:0, served:0, rep:5,
  weather:save.weather||'cerah', weatherTimer:0, eventTimer:600, eventCount:0,
  customers:[], traffic:[], pedestrians:[], employees:[], spawnTimer:2, camYaw:Math.PI, camPitch:.36,
  whistleBoost:0, timing:null, paused:false, ended:false, actionPose:0, actionKind:'',clockHour:save.hour||7,day:save.day||1,rushHour:false,decor:false,riding:false,autoScale:1,perfTimer:0,zoneTimer:0,rushAnnounced:false,mission:null,missionDone:false,greenCount:0,announceTimer:35 };
const player={ human:null, pos:V3(0,0,10), heading:Math.PI, speed:0, runToggle:false };
function rebuildPlayer(){ if(player.human) scene.remove(player.human.group);
  player.human=makeHuman({female:false,vest:save.upgrades.rarevest?0xf5c542:VEST_COLORS[save.vest],cap:true,capColor:0x222831,shirt:0x2b3a55,pants:0x2b3a55});
  player.human.group.scale.setScalar(1.06); player.human.group.position.copy(player.pos); scene.add(player.human.group); }
rebuildPlayer();

/* ============ weather ============ */
let rainPoints=null;
function buildRain(){ const N=1400,pos=new Float32Array(N*3);
  for(let i=0;i<N;i++){ pos[i*3]=rand(-45,45); pos[i*3+1]=rand(0,30); pos[i*3+2]=rand(-25,40); }
  const geo=new THREE.BufferGeometry(); geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
  rainPoints=new THREE.Points(geo,new THREE.PointsMaterial({color:0xbcd9ea,size:.14,transparent:true,opacity:.75}));
  rainPoints.visible=false; scene.add(rainPoints); }
buildRain();
const WEATHER_CFG={
  cerah:{sky:0x79b9e2,fog:0xa9c9d8,sun:3.1,sunCol:0xfff0d2,sunPos:[26,40,20],hemi:.82,exp:1.16,rain:false,lamps:0,glow:8},
  mendung:{sky:0x8299a8,fog:0x93a9b4,sun:1.25,sunCol:0xdfe8ee,sunPos:[16,40,10],hemi:.72,exp:1.03,rain:false,lamps:.35,glow:14},
  hujan:{sky:0x526878,fog:0x627987,sun:.82,sunCol:0xc4d4de,sunPos:[12,38,8],hemi:.62,exp:.99,rain:true,lamps:.85,glow:22},
  senja:{sky:0xf09a52,fog:0xdd9668,sun:2.35,sunCol:0xff8f35,sunPos:[-38,11,24],hemi:.55,exp:1.12,rain:false,lamps:.95,glow:26},
  malam:{sky:0x0d1c31,fog:0x16283f,sun:.62,sunCol:0x9db8e8,sunPos:[-20,36,-14],hemi:.46,exp:1.02,rain:false,lamps:1,glow:34},
  badai:{sky:0x3d4f5e,fog:0x4c606e,sun:.55,sunCol:0xaec6d2,sunPos:[10,36,6],hemi:.55,exp:.95,rain:true,lamps:1,glow:26},
};
function setWeather(w){ G.weather=w; save.weather=w; persist();
  const c=WEATHER_CFG[w];
  if(typeof applySky==='function') applySky();
  rainPoints.visible=c.rain; AudioSys.setRain(c.rain);
  if(typeof applySky==='function') applySky();
  for(const p of puddles) p.material.opacity=c.rain?.75:0;
  if(storeSignMat) storeSignMat.emissiveIntensity=w==='malam'||w==='senja'?.95:.18;
  $('weather-label').textContent=WEATHERS[w];
  document.querySelectorAll('.weather-chip').forEach(ch=>ch.classList.toggle('sel',ch.dataset.w===w));
}
function applyGraphics(name,announce){
  if(!GRAPHICS_PROFILES[name]) name='sedang';
  save.graphics=name; graphicsProfile=GRAPHICS_PROFILES[name]; persist();
  G.autoScale=1; renderer.setPixelRatio(Math.min(devicePixelRatio||1,graphicsProfile.pixelRatio));
  document.body.classList.toggle('lowfx',name==='rendah');
  renderer.shadowMap.enabled=graphicsProfile.shadow;
  renderer.shadowMap.type=graphicsProfile.shadow&&name==='tinggi'?THREE.PCFSoftShadowMap:THREE.PCFShadowMap;
  sun.castShadow=graphicsProfile.shadow;
  if(sun.shadow.map){ sun.shadow.map.dispose(); sun.shadow.map=null; }
  sun.shadow.mapSize.set(graphicsProfile.shadowSize,graphicsProfile.shadowSize);
  scene.environment=graphicsProfile.env>0?ensureEnvironment():null;
  scene.environmentIntensity=graphicsProfile.env;
  camera.far=graphicsProfile.cameraFar; camera.updateProjectionMatrix();
  const vig=$('vignette'); if(vig){ vig.style.display=graphicsProfile.vignette?'block':'none';
    vig.style.opacity=name==='tinggi'?'1':'.62'; }
  if(rainPoints) rainPoints.geometry.setDrawRange(0,graphicsProfile.rain);
  if(window.__clouds) for(const c of window.__clouds) c.visible=graphicsProfile.clouds;
  storeGlow.visible=graphicsProfile.pointLights;
  document.querySelectorAll('.graphics-chip').forEach(ch=>ch.classList.toggle('sel',ch.dataset.g===name));
  setWeather(G.weather); resize();
  if(window.__KP_ASSETS_STARTED) loadPBRTextures(name);
  if(typeof updateZoneVisibility==='function') updateZoneVisibility(true);
  if(typeof applyDetailLOD==='function') applyDetailLOD();
  if(announce) toast('Grafis: '+graphicsProfile.label);
  return name;
}
function buildGraphicsRows(){ buildOverlayRows();
  for(const id of['graphics-row','pause-graphics-row']){
    const row=$(id); if(!row) continue; row.innerHTML='';
    for(const [key,prof] of Object.entries(GRAPHICS_PROFILES)){
      const b=document.createElement('button');
      b.className='graphics-chip'+(save.graphics===key?' sel':''); b.dataset.g=key;
      b.innerHTML=prof.label+'<small>'+prof.desc+'</small>';
      b.onclick=()=>{ AudioSys.init(); AudioSys.pop(); applyGraphics(key,true); updateOverlayVisibility(); };
      row.appendChild(b);
    }
  }
}
function updateRain(dt){ if(!rainPoints.visible) return;
  const pos=rainPoints.geometry.attributes.position;
  for(let i=0;i<pos.count;i++){ let y=pos.getY(i)-dt*26; if(y<0) y=30;
    pos.setY(i,y); pos.setX(i,pos.getX(i)+dt*2.2); if(pos.getX(i)>48) pos.setX(i,-48); }
  pos.needsUpdate=true;
  if(Math.random()<dt*7) spawnParticle(V3(player.pos.x+rand(-18,18),.06,player.pos.z+rand(-14,14)),
    V3(0,.7,0),.32,0xbcd9ea,.07,-3);
}

/* ============ customers (NPC vehicles) ============ */
let custSeq=0;
function weightedType(forceKind){ if(forceKind) return VEHICLE_TYPES.find(t=>t.kind===forceKind);
  const total=VEHICLE_TYPES.reduce((s,t)=>s+t.weight,0); let r=Math.random()*total;
  for(const t of VEHICLE_TYPES){ r-=t.weight; if(r<=0) return t; } return VEHICLE_TYPES[1]; }
function freeSlot(isCar){ const c=slots.filter(s=>!s.taken&&!s.flooded&&(!isCar||s.car||Math.random()<.5));
  return c.length?pick(c):null; }
function spawnCustomer(forceKind,opts={}){ const type=weightedType(forceKind);
  const isCar=['hatch','mpv','pickup','angkot','luxury'].includes(type.kind);
  const slot=freeSlot(isCar); if(!slot&&!opts.passOnly) return null;
  const veh=makeVehicle(type.kind); scene.add(veh.group);
  const fromLeft=Math.random()<.75;
  const startX=fromLeft?-46:46, laneZ=fromLeft?20.4:26.6;
  veh.group.position.copy(lotPoint(startX,laneZ));
  const c={ id:++custSeq, type, veh, slot, state:'arrive', t:0, speed:0, heading:lotHeading(fromLeft?Math.PI/2:-Math.PI/2), lot:save.location, personality:pickPersonality(type),
    waypoints:[], wpIndex:0, shopTime:rand(9,20)*(G.weather==='hujan'?.75:1), leaveTimer:0,
    paid:false, marker:exclamationSprite(), ring:ringMarker(), driverWalk:null, honked:false, steer:0,accel:0,bank:0,footDown:0,finalHeading:Math.PI,
    tariff:Math.round(type.tariff*(save.priceMul||1)/500)*500, vip:type.kind==='luxury', event:!!opts.event };
  c.marker.visible=false; c.ring.visible=false; scene.add(c.marker,c.ring);
  if(slot){ slot.taken=c;
    const entryX=clamp(slot.x+(fromLeft?-9:9),-30,30);
    c.waypoints=[lotPoint(entryX,laneZ),lotPoint(slot.x+(fromLeft?-4.5:4.5),13.6),
      lotPoint(slot.x,slot.z+3.4),lotPoint(slot.x,slot.z)];
  } else c.waypoints=[lotPoint(-startX,laneZ)];
  G.customers.push(c);
  if(typeof v6DecorateCustomer==='function') v6DecorateCustomer(c,opts);
  return c; }
function setState(c,s){ c.state=s; c.t=0; }
function angleDiff(a,b){ let d=a-b; while(d>Math.PI)d-=Math.PI*2; while(d<-Math.PI)d+=Math.PI*2; return d; }
function remainingPath(c){ const pos=c.veh.group.position; let d=0,px=pos.x,pz=pos.z;
  for(let i=c.wpIndex;i<c.waypoints.length;i++){ const w=c.waypoints[i]; d+=Math.hypot(w.x-px,w.z-pz); px=w.x;pz=w.z; }
  return d; }
function vehicleDims(c){ return {w:(c.veh.width||(c.veh.isCar?1.8:.78))+.12,l:(c.veh.length||2.1)+.12}; }
function resolveVehicleColliders(pos,radius=.38,ignore=null){
  let pushed=false;
  const all=[...G.customers,...G.traffic];
  for(const c of all){ if(c===ignore||!c.veh) continue;
    const vp=c.veh.group.position, dx=pos.x-vp.x, dz=pos.z-vp.z;
    const dims=vehicleDims(c), maxR=Math.hypot(dims.w,dims.l)/2+radius;
    if(dx*dx+dz*dz>maxR*maxR) continue;
    const sin=Math.sin(c.heading),cos=Math.cos(c.heading);
    // world -> vehicle local (forward = +z local)
    let lx=dx*cos-dz*sin, lz=dx*sin+dz*cos;
    const hx=dims.w/2, hz=dims.l/2;
    const cx=clamp(lx,-hx,hx), cz=clamp(lz,-hz,hz);
    let ox=lx-cx, oz=lz-cz; const d2=ox*ox+oz*oz;
    if(d2>radius*radius) continue;
    if(d2<1e-6){
      const px=hx-Math.abs(lx), pz=hz-Math.abs(lz);
      if(px<pz) lx=(lx<0?-1:1)*(hx+radius); else lz=(lz<0?-1:1)*(hz+radius);
    }else{ const d=Math.sqrt(d2); lx=cx+ox/d*radius; lz=cz+oz/d*radius; }
    pos.x=vp.x+lx*cos+lz*sin;
    pos.z=vp.z-lx*sin+lz*cos;
    pushed=true;
  }
  pos.x=clamp(pos.x,-190,190); pos.z=clamp(pos.z,-30,118);
  return pushed;
}
function obstacleSpeedCap(c,maxSpeed){
  const pos=c.veh.group.position, gear=c.gear||1;
  const fwd=V3(Math.sin(c.heading)*gear,0,Math.cos(c.heading)*gear);
  const side=V3(Math.cos(c.heading),0,-Math.sin(c.heading));
  const dims=vehicleDims(c);
  const points=[];
  if(G.mode==='play') points.push(player.pos);
  for(const e of G.employees) points.push(e.human.group.position);
  for(const p of G.pedestrians) points.push(p.human.group.position);
  for(const o of [...G.customers,...G.traffic]) if(o!==c&&o.veh) points.push(o.veh.group.position);
  let cap=maxSpeed;
  for(const p of points){
    const rel=V3(p.x-pos.x,0,p.z-pos.z);
    const ahead=rel.dot(fwd), lateral=Math.abs(rel.dot(side));
    const corridor=dims.w/2+.28;
    if(ahead>0&&ahead<5.5&&lateral<corridor){
      const safe=Math.max(ahead>dims.l/2+.55?.7:0,(ahead-(dims.l/2+.75))*1.15);
      cap=Math.min(cap,safe);
      if(ahead<3.2&&Math.random()<.012) AudioSys.horn(c.veh.isCar);
    }
  }
  return cap;
}
function exitRoute(c,flee=false){
  const pos=c.veh.group.position;
  const localPos=worldToLot(pos,LOT_SITES[c.lot||save.location]);
  const slotX=c.slot?c.slot.x:localPos.x, slotZ=c.slot?c.slot.z:localPos.z;
  const dir=slotX>2?1:slotX<-2?-1:(Math.random()<.5?-1:1);
  const laneZ=dir>0?20.4:26.6;
  const aisleZ=c.veh.isCar?13.4:12.7;
  const reverseX=slotX+dir*(c.veh.isCar?.85:.45);
  const speedMul=flee?1.45:1;
  const site=LOT_SITES[c.lot||save.location];
  const lp=(x,z)=>{ const v=lotPoint(x,z,0,site); return {x:v.x,z:v.z}; };
  return [
    {...lp(reverseX,aisleZ),gear:-1,speed:(c.veh.isCar?1.55:1.25)*speedMul,pause:flee?.12:.5,signal:dir},
    {...lp(slotX+dir*4.6,aisleZ+.25),gear:1,speed:(c.veh.isCar?2.7:3.1)*speedMul,signal:dir},
    {...lp(clamp(slotX+dir*10.5,-34,34),dir>0?17.9:23.4),gear:1,speed:5.2*speedMul,signal:dir},
    {...lp(clamp(slotX+dir*19,-46,46),laneZ),gear:1,speed:8.2*speedMul,signal:dir},
    {...lp(dir*64,laneZ),gear:1,speed:(c.veh.isCar?11:12.5)*speedMul,signal:0},
  ];
}
function startExit(c,flee=false){
  c.exitFlee=flee; c.exitPhase='prepare'; c.exitTimer=flee?.18:.62;
  c.waypoints=exitRoute(c,flee); c.wpIndex=0; c.gear=0; c.speed=0; c.accel=0;
  c.exitDir=c.waypoints[0].signal||1;
  c.finalHeading=lotHeading(c.exitDir>0?Math.PI/2:-Math.PI/2,LOT_SITES[c.lot||save.location]);
  if(c.slot){ c.slot.taken=null; c.slot=null; }
  AudioSys.v4('sein-klik',.45);
}
function leaveWaypoints(c){ return exitRoute(c,false); }

function driveAlong(c,dt,maxSpeed,accel=7){
  const pos=c.veh.group.position;
  if(c.exitPhase==='prepare'){
    c.gear=0; c.speed=0; c.accel=0; c.steer=lerp(c.steer||0,(c.exitDir||1)*.22,1-Math.pow(.002,dt));
    c.exitTimer-=dt;
    if(c.exitTimer<=0){ c.exitPhase='drive'; AudioSys.v4('rem-mundur',.35); }
    return false;
  }
  if(c.pauseTimer>0){ c.pauseTimer-=dt; c.speed=0; c.accel=0; c.gear=0;
    c.steer=lerp(c.steer||0,(c.exitDir||1)*.3,1-Math.pow(.002,dt)); return false; }
  const target=c.waypoints[c.wpIndex]; if(!target){ c.speed=0; c.gear=0; return true; }
  const gear=target.gear||1; c.gear=gear;
  const segMax=Math.min(maxSpeed,target.speed||maxSpeed);
  const dx=target.x-pos.x,dz=target.z-pos.z,dist=Math.hypot(dx,dz);
  const travelHeading=Math.atan2(dx,dz);
  const desiredHeading=gear>0?travelHeading:travelHeading+Math.PI;
  const diff=angleDiff(desiredHeading,c.heading);
  const wheelbase=c.veh.wheelbase||1.5;
  const maxSteer=c.veh.isCar?.5:.58;
  // In reverse, steering wheel turns opposite to the desired rear swing.
  const desiredSteer=clamp(diff*1.18*gear,-maxSteer,maxSteer);
  c.steer=lerp(c.steer||0,desiredSteer,1-Math.pow(.0015,dt));
  const signedSpeed=c.speed*gear;
  let yawRate=Math.abs(c.speed)>.04?(signedSpeed/wheelbase)*Math.tan(c.steer)
    :clamp(diff,-.4,.4)*.28;
  if(c.speed>.18&&Math.abs(diff)>.12)
    yawRate+=Math.sign(diff)*(c.veh.isCar?.42:.65)*clamp(c.speed/2.2,.25,1);
  c.heading+=clamp(yawRate,-1.35,1.35)*dt;
  c.yawRate=yawRate;
  const remaining=remainingPath(c);
  const isFinal=c.wpIndex>=c.waypoints.length-1;
  const curveSpeed=segMax*clamp(1-Math.abs(diff)*.5,.4,1);
  const brakeDist=isFinal?remaining:dist;
  const brakeSpeed=Math.sqrt(Math.max(0,2*accel*1.15*Math.max(0,brakeDist-.14)));
  const waypointSpeed=(target.pause||isFinal)?brakeSpeed:Math.max(2.1,Math.min(segMax,dist*1.05+2));
  let targetSpeed=Math.max(0,Math.min(segMax,curveSpeed,waypointSpeed));
  targetSpeed=Math.min(targetSpeed,obstacleSpeedCap(c,targetSpeed));
  if(G.weather==='hujan') targetSpeed*=.82;
  const desiredAccel=clamp((targetSpeed-c.speed)*2.1,-accel*1.55,accel);
  c.accel=lerp(c.accel||0,desiredAccel,1-Math.pow(.004,dt));
  c.speed=Math.max(0,c.speed+c.accel*dt);
  pos.x+=Math.sin(c.heading)*gear*c.speed*dt;
  pos.z+=Math.cos(c.heading)*gear*c.speed*dt;
  const accept=isFinal?.18:clamp(1.15+c.speed*.16,1.15,2.3);
  if(dist<accept||(brakeDist<.16&&c.speed<.32)){
    if(target.pause&&c.wpIndex<c.waypoints.length-1){
      c.pauseTimer=target.pause; c.speed=0; c.accel=0; c.wpIndex++; return false;
    }
    if(!isFinal){ c.wpIndex++; return false; }
    c.speed=0;c.accel=0;c.gear=0;return true;
  }
  return false;
}
function updateVehicleVisual(c,dt){ const v=c.veh;
  v.group.rotation.y=c.heading;
  const speed=c.speed||0, steer=c.steer||0;
  const spin=speed*(c.gear||1)*dt/(v.wheelRadius||.32);
  for(const w of v.wheels) w.userData.spinner.rotation.z-=spin;
  if(v.steer) v.steer.rotation.y=lerp(v.steer.rotation.y,steer,1-Math.pow(.001,dt));
  if(v.steerPivots) v.steerPivots.forEach((p,i)=>{
    const track=(v.width||1.8)-.1, wb=v.wheelbase||2.8;
    const inner=Math.atan(wb/(wb/Math.max(.08,Math.tan(Math.abs(steer)))-track/2))*Math.sign(steer||1);
    const outer=Math.atan(wb/(wb/Math.max(.08,Math.tan(Math.abs(steer)))+track/2))*Math.sign(steer||1);
    const isInner=steer>0?i===1:i===0;
    p.rotation.y=lerp(p.rotation.y,Math.abs(steer)<.02?steer:(isInner?inner:outer),1-Math.pow(.001,dt)); });
  const parked=['parked','shopping','returning','leaving-soon'].includes(c.state);
  const bank=v.isCar?clamp(-(c.yawRate||0)*speed*.012,-.07,.07)
    :clamp(Math.atan2(speed*(c.yawRate||0),9.8)*.82,-.42,.42);
  c.bank=lerp(c.bank||0,parked&&!v.isCar?.075:bank,1-Math.pow(.003,dt));
  if(v.lean) v.lean.rotation.z=c.bank;
  // suspension: pitch under accel/brake + tiny road bob only while rolling
  v.body.position.y=Math.sin(G.time*10+c.id)*.006*clamp(speed/7,0,1);
  v.body.rotation.x=lerp(v.body.rotation.x,clamp(-(c.accel||0)*.008,-.045,.045),1-Math.pow(.004,dt));
  if(v.stand) v.stand.rotation.z=lerp(v.stand.rotation.z,parked?0:-1.05,1-Math.pow(.002,dt));
  // rider pose follows bars, banking and stops; passenger stays planted
  const footTarget=(!v.isCar&&(speed<1.15||(speed<3.2&&Math.abs(steer)>.34)||parked))?1:0;
  c.footDown=lerp(c.footDown||0,footTarget,1-Math.pow(.0015,dt));
  if(v.rider&&v.rider.group.visible&&!v.isCar)
    poseRider(v.rider,v.kind,{footDown:c.footDown,steer,bank:c.bank,
      bounce:Math.sin(G.time*11+c.id)*.004*clamp(speed/8,0,1)});
  if(v.passenger&&v.passenger.group.visible&&!v.isCar)
    poseRider(v.passenger,'passenger',{steer:steer*.5,bank:c.bank});
  const braking=((c.accel||0)<-1.1&&speed>.35)||c.exitPhase==='prepare'||c.pauseTimer>0;
  const tails=v.taillights||(v.taillight?[v.taillight]:[]);
  for(const t of tails) if(t.material.emissiveIntensity!==undefined) t.material.emissiveIntensity=braking?3:.45;
  const blink=(Math.sin(G.time*7.5)>0)?2.6:.12;
  const seg=c.waypoints&&c.waypoints[c.wpIndex];
  const signal=(seg&&seg.signal)||c.exitDir||0;
  const turning=['arrive','leave','flee'].includes(c.state)&&(Math.abs(steer)>.1||c.exitPhase==='prepare'||c.pauseTimer>0);
  (v.indicators||[]).forEach((ind,i)=>{
    const side=(i%2===0)?-1:1;
    const activeSide=signal!==0?signal:(steer>0?1:-1);
    ind.material.emissiveIntensity=turning&&side===activeSide?blink:.12;
  });
  for(const rl of(v.reverseLights||[])) if(rl.material.emissiveIntensity!==undefined)
    rl.material.emissiveIntensity=c.gear<0?3.2:.25;
  if(speed>.5&&Math.random()<dt*(3+speed)*graphicsProfile.particles/130){
    const p=v.exhaustPos.clone().applyMatrix4(v.group.matrixWorld);
    const back=V3(-Math.sin(c.heading),0,-Math.cos(c.heading));
    spawnParticle(p,back.multiplyScalar(.7).add(V3(rand(-.12,.12),rand(.45,.85),rand(-.12,.12))),
      rand(.45,.9),0xcfd6da,.085,.55); }
  if(c.reaction&&v.rider&&v.rider.group.visible){ c.reaction.t-=dt; const u=Math.max(0,c.reaction.t);
    const p=v.rider.parts;
    if(c.reaction.kind==='green'){ v.rider.group.position.y=.06+Math.abs(Math.sin((1.1-u)*9))*.07;
      p.armL.rotation.x=-2.5; p.armR.rotation.x=-2.5; }
    else if(c.reaction.kind==='yellow'){ p.head.rotation.x+=Math.sin((.9-u)*10)*.12; }
    else { p.head.rotation.y+=Math.sin((1-u)*14)*.22; p.armL.rotation.z=-1.15; p.armR.rotation.z=1.15; }
    if(u<=0){ c.reaction=null; v.rider.group.position.y=.06; } }
  const pos=v.group.position;
  if(c.marker&&c.marker.position) c.marker.position.set(pos.x,2.75+Math.sin(G.time*5.2)*.14,pos.z);
  if(c.ring&&c.ring.position){ c.ring.position.set(pos.x,.04,pos.z);
    const rs=1+Math.sin(G.time*5.2)*.13; if(c.ring.scale&&c.ring.scale.set)c.ring.scale.set(rs,rs,1); }
}
function removeCustomer(c){ scene.remove(c.veh.group,c.marker,c.ring);
  if(c.driverWalk&&c.driverWalk.walkers) for(const w of c.driverWalk.walkers) scene.remove(w.human.group);
  if(c.slot&&c.slot.taken===c) c.slot.taken=null;
  G.customers=G.customers.filter(x=>x!==c); }
function vehicleLocalToWorld(c,local){
  const pos=c.veh.group.position,sin=Math.sin(c.heading),cos=Math.cos(c.heading);
  return V3(pos.x+local.x*cos+local.z*sin,local.y,pos.z-local.x*sin+local.z*cos);
}
function makeMountWalker(c,isPassenger){
  const bike=!c.veh.isCar;
  const h=makeHuman({helmet:bike,bag:!isPassenger&&Math.random()<.55,
    shirt:c.type.kind==='ojek'&&!isPassenger?0x1e9e52:undefined});
  h.group.scale.setScalar(isPassenger?.96:.98);
  scene.add(h.group);
  const seat=isPassenger?V3(0,.14,-.68):(c.veh.seatPos?c.veh.seatPos.clone():V3(-.42,.1,.3));
  const sideX=c.veh.isCar?-1.28:(isPassenger?.82:.8);
  const side=V3(sideX,0,isPassenger?-.62:-.18);
  return {human:h,isPassenger,seat,side,phase:'mount',t:0};
}
function startDriverWalk(c,toStore){
  const walkers=[makeMountWalker(c,false)];
  if(c.veh.passenger) walkers.push(makeMountWalker(c,true));
  if(c.veh.rider) c.veh.rider.group.visible=false;
  if(c.veh.passenger) c.veh.passenger.group.visible=false;
  c.driverWalk={toStore,phase:toStore?'dismount':'walk-to-bike',t:0,walkers,
    target:toStore?lotPoint(rand(-2,2),-7.6,0,LOT_SITES[c.lot||save.location]):null};
  // initialise at the correct end of the transition, never teleporting in view
  for(const w of walkers){
    const local=toStore?w.seat:w.side;
    w.human.group.position.copy(vehicleLocalToWorld(c,local));
    w.human.group.rotation.y=c.heading;
    if(toStore&&!c.veh.isCar) poseRider(w.human,w.isPassenger?'passenger':c.type.kind,{footDown:1});
    else standingPose(w.human);
  }
}
function updateMountTransition(c,dt){
  const d=c.driverWalk, dur=c.veh.isCar?.85:1.18;
  d.t+=dt; const raw=clamp(d.t/dur,0,1), u=raw*raw*(3-2*raw);
  const mounting=d.phase==='mount';
  for(const w of d.walkers){
    const from=mounting?w.side:w.seat, to=mounting?w.seat:w.side;
    const local=from.clone().lerp(to,u);
    local.y+=Math.sin(raw*Math.PI)*(c.veh.isCar?.04:.13); // leg swing clearance
    w.human.group.position.copy(vehicleLocalToWorld(c,local));
    const faceOut=c.heading-Math.PI/2;
    w.human.group.rotation.y=mounting?lerp(faceOut,c.heading,u):lerp(c.heading,faceOut,u);
    if(c.veh.isCar){
      if(raw<.5) standingPose(w.human); else poseDriving(w.human);
    }else{
      poseRider(w.human,w.isPassenger?'passenger':c.type.kind,{footDown:1});
      const seated=capturePose(w.human), stand=standingPose(w.human);
      applyPoseBlend(w.human,mounting?stand:seated,mounting?seated:stand,u);
      const p=w.human.parts, swing=Math.sin(raw*Math.PI);
      // outside leg swings over seat/tank; hands stay toward bars until seated
      p.legR.rotation.x+=swing*.95; p.kneeR.rotation.x+=swing*.55;
      p.armL.rotation.x=lerp(p.armL.rotation.x,-1.02,swing*.75);
      p.armR.rotation.x=lerp(p.armR.rotation.x,-1.02,swing*.75);
      p.hips.rotation.z+=swing*.12;
    }
  }
  if(raw>=1){
    if(mounting){
      for(const w of d.walkers) scene.remove(w.human.group);
      c.driverWalk=null;
      if(c.veh.rider) c.veh.rider.group.visible=true;
      if(c.veh.passenger) c.veh.passenger.group.visible=true;
      c.footDown=1;
      return true;
    }
    d.phase='walk'; d.t=0;
    for(const w of d.walkers) standingPose(w.human);
  }
  return false;
}
function updateDriverWalk(c,dt){ const d=c.driverWalk; if(!d) return true;
  if(d.phase==='dismount'||d.phase==='mount') return updateMountTransition(c,dt);
  let allArrived=true;
  for(const w of d.walkers){
    const pos=w.human.group.position;
    const target=d.toStore?V3(d.target.x+(w.isPassenger?.65:0),0,d.target.z)
      :vehicleLocalToWorld(c,w.side);
    const dx=target.x-pos.x,dz=target.z-pos.z,dist=Math.hypot(dx,dz);
    resolveVehicleColliders(pos,.34,c);
    if(dist<.32){ animateHuman(w.human,dt,0); continue; }
    allArrived=false;
    const sp=2.45; pos.x+=dx/dist*sp*dt; pos.z+=dz/dist*sp*dt;
    const desired=Math.atan2(dx,dz);
    w.human.group.rotation.y+=clamp(angleDiff(desired,w.human.group.rotation.y),-7*dt,7*dt);
    animateHuman(w.human,dt,sp);
  }
  if(allArrived){
    if(d.toStore){
      for(const w of d.walkers) scene.remove(w.human.group);
      c.driverWalk=null; return true;
    }
    d.phase='mount'; d.t=0;
  }
  return false;
}

/* ============ HUD / feedback ============ */
let toastTimer=null;
function toast(msg,ms=2600){ const t=$('toast'); t.textContent=msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>t.classList.remove('show'),ms); }
function floater(worldPos,text,cls=''){ const v=worldPos.clone(); v.y+=2.4; v.project(camera);
  if(v.z>1) return; const el=document.createElement('div'); el.className='floater '+cls;
  el.textContent=text; el.style.left=((v.x*.5+.5)*innerWidth)+'px';
  el.style.top=((-v.y*.5+.5)*innerHeight)+'px'; $('floaters').appendChild(el);
  setTimeout(()=>el.remove(),1650); }
function updateHUD(){ $('money').textContent=fmt(save.money);
  const target=150000; $('target').textContent=fmt(G.shiftEarned)+' / '+fmt(target);
  $('target-fill').style.width=clamp(G.shiftEarned/target*100,0,100)+'%';
  $('rep').textContent='★★★★★'.slice(0,Math.round(G.rep))+'☆☆☆☆☆'.slice(0,5-Math.round(G.rep));
  $('served').textContent=G.served;
  const m=Math.floor(G.eventTimer/60),s=Math.floor(G.eventTimer%60);
  $('event-timer').textContent=m+':'+String(s).padStart(2,'0'); }
function earn(amount,pos,label,cls=''){ save.money+=amount; G.shiftEarned+=amount; save.totalEarned+=amount;
  if(amount>0&&typeof v6RecordPayment==='function') v6RecordPayment(amount);
  if(pos) floater(pos,(label||('+'+fmt(amount))),cls); persist(); updateHUD(); }
function changeRep(d){ G.rep=clamp(G.rep+d,0,5); updateHUD(); }

/* ============ timing minigame ============ */
function nearestCollectable(maxDist=4.2){ let best=null,bd=1e9;
  for(const c of G.customers){ if(c.state!=='leaving-soon'&&c.state!=='flee') continue;
    const d=c.veh.group.position.distanceTo(player.pos);
    if(d<bd){ bd=d; best=c; } }
  return bd<=maxDist+save.upgrades.vest*.5?best:null; }
function startTiming(c){ if(G.timing||c.paid) return;
  G._payCtx=c;
  const pers=PERSONALITIES[c.personality]||PERSONALITIES.normal;
  G.timing={c,pos:0,dir:1,speed:(1.15+(c.vip?.55:0)+Math.min(.5,G.served*.012))*pers.speed,
    greenLo:.5-pers.green/2,greenHi:.5+pers.green/2,yellowLo:.5-pers.yellow/2,yellowHi:.5+pers.yellow/2};
  layoutTimingZones(G.timing);
  $('timing').classList.remove('hidden');
  $('timing-title').textContent=c.state==='flee'?'Tangkap! Minta uangnya!':'Minta uang parkir!';
  $('timing-sub').textContent=c.type.label+' • '+pers.label+' • tarif '+fmt(c.tariff)+' • hijau = tip';
  AudioSys.pop(); }
function stopTiming(){ const t=G.timing; if(!t) return; G.timing=null;
  $('timing').classList.add('hidden'); const c=t.c,p=t.pos;
  const pos=c.veh.group.position;
  const pers=PERSONALITIES[c.personality]||PERSONALITIES.normal;
  if(p>=t.greenLo&&p<=t.greenHi){ const tip=Math.round(c.tariff*rand(.5,1.2)*pers.tip/500)*500;
    earn(c.tariff+tip,pos,'+'+fmt(c.tariff+tip)+' TIP!','tip'); AudioSys.coin(true); AudioSys.npc('tip'); c.reaction={kind:'green',t:1.1}; G.playerReaction={kind:'green',t:1.1};
    changeRep(.12); G.greenCount++; save.career.regulars++; territory(1.2); checkMission(c.vip?'vip':'green'); toast('Pas! Dapat tip '+fmt(tip)); }
  else if(p>=t.yellowLo&&p<=t.yellowHi){
    if(c.personality==='pura'&&!(G.whistleAt&&G.time-G.whistleAt<20)){
      earn(Math.round(c.tariff/2),pos,'+'+fmt(Math.round(c.tariff/2)),'bad');
      toast('Dia pura-pura tidak bawa uang! Pluit dulu sebelum tagih berikutnya.'); c.reaction={kind:'red',t:1};
      finishCustomer(c); return; }
    earn(c.tariff*pers.pay,pos); AudioSys.coin(false); AudioSys.npc('makasih'); c.reaction={kind:'yellow',t:.9}; changeRep(.04);
    checkMission(c.vip?'vip':'yellow'); toast('Dibayar '+fmt(c.tariff)); }
  else { AudioSys.fail(); c.reaction={kind:'red',t:1}; G.playerReaction={kind:'red',t:.8}; changeRep(-.35);
    if(c.state!=='flee'&&Math.random()<pers.flee){ if(Math.random()<.3) maybeViral(c); floater(pos,'KABUR!','bad');
      toast('Yah, dia kabur! Bunyikan pluit (Q) lalu kejar!'); startFlee(c); return; }
    earn(Math.round(c.tariff/2),pos,'+'+fmt(Math.round(c.tariff/2)),'bad');
    toast('Komplain... cuma dibayar setengah'); }
  finishCustomer(c); }
function finishCustomer(c){ c.paid=true; G.served++; checkMission('served'); c.marker.visible=false; c.ring.visible=false;
  startExit(c,false); setState(c,'leave');
  AudioSys.engine(c.veh.isCar?.7:1); AudioSys.engineFile(c.type.kind); updateHUD(); }
function startFlee(c){ if(typeof v6RecordFlee==='function') v6RecordFlee(c);
  c.marker.visible=true; c.ring.visible=true; c.ring.material.color.set(0xff4040);
  startExit(c,true); setState(c,'flee');
  AudioSys.screech(); AudioSys.engine(1.4); AudioSys.engineFile(c.type.kind); AudioSys.npc('kabur'); c.reaction={kind:'red',t:1.2}; }

/* ============ employees ============ */
function syncEmployees(){ const want=save.upgrades.hire;
  while(G.employees.length<want){ const h=makeHuman({female:false,vest:0x2e9be6,cap:true,capColor:0x1450a0});
    h.group.position.copy(lotPoint(rand(-8,8),rand(4,12))); scene.add(h.group);
    G.employees.push({human:h,target:null,cooldown:0,home:lotPoint(rand(-14,14),rand(3,12))}); }
  while(G.employees.length>want){ const e=G.employees.pop(); scene.remove(e.human.group); } }
function updateEmployees(dt){ for(const e of G.employees){ e.cooldown-=dt;
    if(!e.target||e.target.paid||e.target.state!=='leaving-soon'){
      e.target=G.customers.filter(c=>c.state==='leaving-soon'&&!c.claimedBy)
        .sort((a,b)=>a.veh.group.position.distanceTo(e.human.group.position)-
                      b.veh.group.position.distanceTo(e.human.group.position))[0]||null;
      if(e.target) e.target.claimedBy=e; }
    const dest=e.target?e.target.veh.group.position:e.home;
    const pos=e.human.group.position,dx=dest.x-pos.x,dz=dest.z-pos.z,dist=Math.hypot(dx,dz);
    if(e.target&&dist<2.6&&e.cooldown<=0){ const c=e.target; e.target=null; c.claimedBy=null; e.cooldown=2.5;
      const tip=Math.random()<.3?Math.round(c.tariff*.5/500)*500:0;
      earn(c.tariff+tip,c.veh.group.position,'Karyawan +'+fmt(c.tariff+tip),tip?'tip':'');
      AudioSys.coin(!!tip); finishCustomer(c); continue; }
    if(dist>.6){ const sp=(e.target?5.4:2.2)+save.upgrades.team*.55;
      pos.x+=dx/dist*sp*dt; pos.z+=dz/dist*sp*dt; resolveVehicleColliders(pos,.36);
      e.human.group.rotation.y=Math.atan2(dx,dz); animateHuman(e.human,dt,sp); }
    else { animateHuman(e.human,dt,0); const p=e.human.parts;
      p.armR.rotation.x=-.25+Math.sin(G.time*1.7+e.home.x)*.18; p.head.rotation.y=Math.sin(G.time*.9+e.home.z)*.24; } } }


/* ============ v4 career / territory / missions ============ */
const CAREER_RANKS=['Anak Lapak','Kang Parkir','Senior Lapak','Koordinator','Bos Parkir'];
function careerLevel(){ return clamp(1+Math.floor((save.totalEarned||0)/250000)+save.upgrades.branch,1,5); }
function updateCareer(){ save.career.level=careerLevel();
  const el=$('career-label'); if(el) el.textContent=CAREER_RANKS[save.career.level-1]+' • Wilayah '+Math.round(save.career.territory)+'%'; }
function territory(d){ save.career.territory=clamp(save.career.territory+d,0,100); persist(); updateCareer(); }
const MISSIONS=[
  {id:'vip',name:'Pelanggan VIP',desc:'Layani mobil mewah tanpa kabur',reward:30000},
  {id:'full',name:'Parkir Penuh',desc:'Layani 8 kendaraan dalam shift',reward:25000},
  {id:'calm',name:'Lapak Tertib',desc:'Jaga reputasi di atas 4,5',reward:20000},
  {id:'regular',name:'Langganan Senang',desc:'Dapat 3 tip zona hijau',reward:28000},
];
function assignMission(){ G.mission=pick(MISSIONS); G.missionDone=false; G.greenCount=0;
  setTimeout(()=>toast('MISI: '+G.mission.name+' — '+G.mission.desc,4200),900); }
function checkMission(kind){ if(!G.mission||G.missionDone) return;
  let done=false;
  if(G.mission.id==='vip'&&kind==='vip') done=true;
  if(G.mission.id==='full'&&G.served>=8) done=true;
  if(G.mission.id==='regular'&&G.greenCount>=3) done=true;
  if(done){ G.missionDone=true; earn(G.mission.reward,player.pos,'MISI +'+fmt(G.mission.reward),'tip');
    toast('Misi selesai: '+G.mission.name+' +'+fmt(G.mission.reward),4200); territory(4); } }
let rivalActor=null,officerActor=null;
function spawnRival(){ if(rivalActor) return;
  const h=makeHuman({female:false,vest:0x222831,cap:true,capColor:0xc81e2b});
  h.group.position.copy(lotPoint(-24,12)); scene.add(h.group);
  rivalActor={human:h,t:0,target:null}; AudioSys.v4('npc-saingan',.85);
  toast('Saingan kang parkir datang! Rebut tanda seru sebelum dia!',4200); }
function updateRival(dt){ if(!rivalActor) return; const r=rivalActor; r.t+=dt;
  if(!r.target||r.target.paid||r.target.state!=='leaving-soon')
    r.target=G.customers.find(c=>c.state==='leaving-soon'&&!c.claimedBy)||null;
  const dest=r.target?r.target.veh.group.position:lotPoint(-22,11);
  const pos=r.human.group.position,dx=dest.x-pos.x,dz=dest.z-pos.z,dist=Math.hypot(dx,dz);
  if(r.target&&dist<2.4){ const c=r.target; r.target=null;
    toast('Saingan mengambil pelangganmu! Wilayah turun.'); territory(-6); changeRep(-.15);
    finishCustomer(c); }
  else if(dist>.7){ const sp=r.target?5.8:2.4; pos.x+=dx/dist*sp*dt; pos.z+=dz/dist*sp*dt;
    resolveVehicleColliders(pos,.36); r.human.group.rotation.y=Math.atan2(dx,dz); animateHuman(r.human,dt,sp); }
  else animateHuman(r.human,dt,0);
  if(r.t>55){ scene.remove(r.human.group); rivalActor=null; toast('Saingan pergi. Lapak aman lagi.'); territory(2); } }
function spawnOfficer(){ if(officerActor) return;
  const h=makeHuman({female:false,shirt:0x274690,pants:0x1c2e4a,cap:true,capColor:0x1c2e4a});
  h.group.position.copy(lotPoint(26,15)); scene.add(h.group);
  officerActor={human:h,t:0}; AudioSys.v4('razia-sirene',.65);
  toast('Petugas datang! Jaga reputasi dan jangan biarkan kabur!',4200); }
function updateOfficer(dt){ if(!officerActor) return; const o=officerActor; o.t+=dt;
  const pos=o.human.group.position, dest=lotPoint(Math.sin(o.t*.22)*16,12.5);
  const dx=dest.x-pos.x,dz=dest.z-pos.z,dist=Math.hypot(dx,dz);
  if(dist>.8){ pos.x+=dx/dist*2.6*dt; pos.z+=dz/dist*2.6*dt; resolveVehicleColliders(pos,.36);
    o.human.group.rotation.y=Math.atan2(dx,dz); animateHuman(o.human,dt,2.6); }
  else animateHuman(o.human,dt,0);
  if(o.t>42){ const good=G.rep>=4.2; scene.remove(o.human.group); officerActor=null;
    if(good){ earn(20000,player.pos,'Lapak tertib +'+fmt(20000),'tip'); territory(5); toast('Petugas puas. Lapakmu tertib!'); }
    else { const fine=Math.min(save.money,15000); save.money-=fine; persist(); updateHUD();
      toast('Kena teguran petugas. Denda '+fmt(fine)); territory(-5); } } }
function updateClockAndSystems(dt){
  if(typeof updateWorldClock==='function') updateWorldClock(dt);
  G.announceTimer=(G.announceTimer||35)-dt;
  if(G.announceTimer<=0){ G.announceTimer=rand(45,80);
    AudioSys.v4(Math.random()<.5?'announcement-mart':'announcement-promo',.55); }
  updateRival(dt); updateOfficer(dt); updateCareer();
}

/* ============ ambient traffic & pedestrians ============ */
function spawnTraffic(){ const kind=pick(['bebek','matic','matic','ojek','hatch','mpv','pickup','angkot']);
  const veh=makeVehicle(kind); const fromLeft=Math.random()<.5;
  const laneZ=fromLeft?20.4:26.6;
  const southRoad=Math.random()<.3;
  veh.group.position.set(fromLeft?-185:185,0,southRoad?(fromLeft?59.4:65.6):laneZ);
  scene.add(veh.group);
  G.traffic.push({veh,speed:rand(8,14),dir:fromLeft?1:-1,heading:fromLeft?Math.PI/2:-Math.PI/2,
    id:rand(0,99),state:'traffic',waypoints:[],wpIndex:0,steer:0,accel:0,bank:0,footDown:0,marker:{visible:false},ring:{visible:false,material:{color:{set(){}}},position:V3(0,0,0),scale:{set(){}}}});
}
function spawnPedestrian(){ const h=makeHuman({bag:Math.random()<.5});
  const fromLeft=Math.random()<.5, z=pick([-6.6,30.9,56.5,69.5]);
  h.group.position.set(fromLeft?-95:95,0,z); scene.add(h.group);
  G.pedestrians.push({human:h,dir:fromLeft?1:-1,speed:rand(1.4,2.4)}); }

/* ============ events ============ */
const EVENTS=[
  {name:'Konvoi Motor',desc:'Konvoi motor mampir! Lapak ramai!',run(){ 
      for(let i=0;i<6;i++) setTimeout(()=>{ if(G.mode==='play') spawnCustomer(pick(['bebek','matic','sport'])); },i*900);
      for(let i=0;i<5;i++) setTimeout(()=>spawnTraffic(),i*500); AudioSys.horn(); }},
  {name:'Konvoi Mobil Mewah',desc:'Konvoi mobil mewah! Tarif gede, jangan sampai kabur!',run(){
      for(let i=0;i<3;i++) setTimeout(()=>{ if(G.mode==='play') spawnCustomer('luxury'); },i*1400);
      AudioSys.horn(true); }},
  {name:'Rombongan Belanja',desc:'Rombongan ibu-ibu belanja bulanan!',run(){
      for(let i=0;i<5;i++) setTimeout(()=>{ if(G.mode==='play') spawnCustomer(pick(['matic','mpv','hatch'])); },i*1100);
      AudioSys.horn(); }},
  {name:'Ojek Mangkal Bareng',desc:'Teman-teman ojek ikut mangkal, pelanggan berdatangan!',run(){
      for(let i=0;i<4;i++) setTimeout(()=>{ if(G.mode==='play') spawnCustomer('ojek'); },i*800); }},
  {name:'Hujan Dadakan',desc:'Hujan turun! Pelanggan buru-buru pulang!',run(){ setWeather('hujan'); AudioSys.v4('hujan-deras',.7);
      setTimeout(()=>{ if(G.mode==='play') setWeather(pick(['cerah','mendung','senja'])); },45000); }},
  {name:'Saingan Datang',desc:'Kang parkir saingan mencoba merebut lapak!',run(){ spawnRival(); }},
  {name:'Razia Petugas',desc:'Petugas memeriksa ketertiban lapak!',run(){ spawnOfficer(); }},
  {name:'Pelanggan VIP',desc:'Mobil mewah VIP datang, tip besar!',run(){ AudioSys.v4('vip-fanfare',.85);
      spawnCustomer('luxury'); setTimeout(()=>spawnCustomer('luxury'),1600); }},
  {name:'Mobil Mogok',desc:'Mobil mogok di jalan, lalu lintas tersendat!',run(){ AudioSys.v4('mobil-mogok',.85);
      const c=spawnCustomer(pick(['hatch','mpv','pickup'])); if(c){c.shopTime=22;} spawnTraffic(); spawnTraffic(); }},
  {name:'Parkir Penuh',desc:'Semua slot dicari pelanggan!',run(){
      for(let i=0;i<7;i++) setTimeout(()=>{ if(G.mode==='play') spawnCustomer(); },i*650); }},
];
function triggerEvent(forceIdx){ const ev=EVENTS[forceIdx??randi(0,EVENTS.length-1)];
  G.eventCount++; toast('EVENT: '+ev.name+' — '+ev.desc,4200);
  AudioSys.whistle(); AudioSys.file('event-fanfare',{volume:.85}); AudioSys.music('event');
  setTimeout(()=>{ if(G.mode==='play') AudioSys.music('shift'); },45000); ev.run(); return ev.name; }

/* ============ customer update ============ */
function updateCustomer(c,dt){ c.t+=dt; const pos=c.veh.group.position;
  switch(c.state){
    case 'arrive': { const done=driveAlong(c,dt,c.veh.isCar?7.5:8.5);
      if(!c.honked&&c.slot&&pos.distanceTo(lotPoint(c.slot.x,c.slot.z,0,LOT_SITES[c.lot||save.location]))<20){ c.honked=true; if(Math.random()<.4) AudioSys.horn(c.veh.isCar); }
      if(done){ setState(c,'parked'); AudioSys.engine(.5);
        setTimeout(()=>{ if(G.customers.includes(c)&&c.state==='parked'){ startDriverWalk(c,true); setState(c,'shopping'); } },450); }
      break; }
    case 'parked': break;
    case 'shopping': if(c.driverWalk) updateDriverWalk(c,dt);
      else { c.shopTime-=dt; if(c.shopTime<=0){ startDriverWalk(c,false); setState(c,'returning'); } }
      break;
    case 'returning': if(updateDriverWalk(c,dt)){ setState(c,'leaving-soon');
        c.leaveTimer=rand(11,16); c.marker.visible=true; c.ring.visible=true;
        c.ring.material.color.set(0xffd166); AudioSys.pop(); }
      break;
    case 'leaving-soon': c.leaveTimer-=dt;
      c.ring.material.color.set(c.leaveTimer<4?0xff4040:0xffd166);
      if(c.leaveTimer<=0&&!(G.timing&&G.timing.c===c)){ toast('Ada yang kabur tanpa bayar! Pluit (Q) lalu kejar!');
        startFlee(c); }
      break;
    case 'flee': { const done=driveAlong(c,dt,c.veh.isCar?13:15,11);
      if(Math.random()<dt*.8) AudioSys.horn(c.veh.isCar);
      if(done||pos.distanceTo(lotPoint(0,10,0,LOT_SITES[c.lot||save.location]))>72){ floater(pos,'LOLOS!','bad'); changeRep(-.5);
        toast('Dia lolos... reputasi turun'); removeCustomer(c); return; }
      break; }
    case 'leave': { const done=driveAlong(c,dt,c.veh.isCar?9:10.5);
      if(done||pos.distanceTo(lotPoint(0,10,0,LOT_SITES[c.lot||save.location]))>72) removeCustomer(c); return; }
  }
  updateVehicleVisual(c,dt);
}

/* ============ input ============ */
const keys={}; let joyVec={x:0,y:0};
addEventListener('keydown',e=>{ keys[e.code]=true;
  if(G.mode!=='play') return;
  if(e.code==='Space'||e.code==='KeyF'){ e.preventDefault(); doInteract(); }
  if(e.code==='KeyQ') doWhistle();
  if(e.code==='Escape'||e.code==='KeyP') togglePause(); });
addEventListener('keyup',e=>keys[e.code]=false);
function doInteract(){ AudioSys.init(); G.actionPose=.55; G.actionKind='tagih';
  if(G.timing){ stopTiming(); return; }
  if(typeof v5Interact==='function'&&v5Interact()) return;
  const c=nearestCollectable(); if(c) startTiming(c);
  else { // wave arm
    player.human.parts.armR.rotation.x=-2.6; AudioSys.pop(); } }
function doWhistle(){ AudioSys.init(); AudioSys.whistle(); G.actionPose=.8; G.actionKind='pluit'; document.body.classList.add('boosting');
  G.whistleBoost=2.6+save.upgrades.whistle*.7+save.upgrades.motor*1.1; G.whistleAt=G.time;
  spawnParticle(player.pos.clone().add(V3(0,1.7,0)),V3(0,1.4,0),.7,0xffd166,.16,.4);
  const fleeing=G.customers.find(c=>c.state==='flee');
  if(fleeing) toast('Pluit! Kejar yang kabur, dekati lalu TAGIH!'); }
// joystick
(()=>{ const joy=$('joystick'),knob=$('joy-knob'); let active=null;
  const setKnob=(dx,dy)=>knob.style.transform=`translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px))`;
  joy.addEventListener('pointerdown',e=>{ active=e.pointerId; joy.setPointerCapture(active); move(e); });
  joy.addEventListener('pointermove',e=>{ if(e.pointerId===active) move(e); });
  const end=e=>{ if(e.pointerId===active){ active=null; joyVec={x:0,y:0}; setKnob(0,0); } };
  joy.addEventListener('pointerup',end); joy.addEventListener('pointercancel',end);
  function move(e){ const r=joy.getBoundingClientRect();
    let dx=e.clientX-(r.left+r.width/2), dy=e.clientY-(r.top+r.height/2);
    const d=Math.hypot(dx,dy),max=r.width/2-8;
    if(d>max){ dx*=max/d; dy*=max/d; }
    joyVec={x:dx/max,y:dy/max}; setKnob(dx,dy); }
})();
// camera drag (on canvas, not joystick/buttons)
(()=>{ let drag=null;
  canvas.addEventListener('pointerdown',e=>{ drag={id:e.pointerId,x:e.clientX,y:e.clientY}; });
  canvas.addEventListener('pointermove',e=>{ if(!drag||e.pointerId!==drag.id) return;
    G.camYaw-=(e.clientX-drag.x)*.0052;
    G.camPitch=clamp(G.camPitch+(e.clientY-drag.y)*.0035,.14,1.05);
    drag.x=e.clientX; drag.y=e.clientY; });
  const end=e=>{ if(drag&&e.pointerId===drag.id) drag=null; };
  canvas.addEventListener('pointerup',end); canvas.addEventListener('pointercancel',end); })();
$('btn-interact').addEventListener('pointerdown',e=>{ e.preventDefault(); doInteract(); });
$('btn-whistle').addEventListener('pointerdown',e=>{ e.preventDefault(); doWhistle(); });
$('btn-run').addEventListener('pointerdown',e=>{ e.preventDefault();
  player.runToggle=!player.runToggle; $('btn-run').classList.toggle('on',player.runToggle); });

/* ============ player update ============ */
function updatePlayer(dt){
  if(typeof v6ValetActive==='function'&&v6ValetActive()){ v6ValetDrive(dt); return; }
  let ix=joyVec.x,iz=joyVec.y;
  if(keys.KeyW||keys.ArrowUp) iz-=1; if(keys.KeyS||keys.ArrowDown) iz+=1;
  if(keys.KeyA||keys.ArrowLeft) ix-=1; if(keys.KeyD||keys.ArrowRight) ix+=1;
  const mag=Math.hypot(ix,iz);
  const running=keys.ShiftLeft||keys.ShiftRight||player.runToggle||G.whistleBoost>0;
  const maxSpeed=((running?7.6:4.3)+save.upgrades.shoes*.45+(G.whistleBoost>0?2.4:0))*(G.riding?(2.6+(save.motorMod.engine||0)*.45):1)*(typeof v6SpeedMul==='function'?v6SpeedMul():1);
  if(mag>.12&&!G.timing){ const nx=ix/Math.max(mag,1),nz=iz/Math.max(mag,1);
    // camera-relative: forward = -iz toward camYaw
    const sin=Math.sin(G.camYaw),cos=Math.cos(G.camYaw);
    const wx=nx*cos-nz*sin, wz=-nx*sin-nz*cos;
    // note: heading convention atan2(x,z); movement dir:
    const mx=-nx*Math.cos(G.camYaw)+(-nz)*Math.sin(G.camYaw);
    const mz=nx*Math.sin(G.camYaw)+(-nz)*Math.cos(G.camYaw);
    player.pos.x+=mx*maxSpeed*Math.min(mag,1)*dt;
    player.pos.z+=mz*maxSpeed*Math.min(mag,1)*dt;
    const targetHeading=Math.atan2(mx,mz);
    let diff=targetHeading-player.heading;
    while(diff>Math.PI)diff-=Math.PI*2; while(diff<-Math.PI)diff+=Math.PI*2;
    player.heading+=clamp(diff,-11*dt,11*dt);
    player.speed=lerp(player.speed,maxSpeed*Math.min(mag,1),.2);
  } else player.speed=lerp(player.speed,0,.25);
  player.pos.x=clamp(player.pos.x,-188,188); player.pos.z=clamp(player.pos.z,-28,116);
  resolveVehicleColliders(player.pos,.38);
  if(typeof resolveStaticColliders==='function') resolveStaticColliders(player.pos,.38);
  player.human.group.position.copy(player.pos);
  player.human.group.rotation.y=player.heading;
  animateHuman(player.human,dt,player.speed);
  if(G.actionPose>0){ G.actionPose-=dt; const p=player.human.parts;
    if(G.actionKind==='pluit'){ p.armR.rotation.x=-2.25; p.elbowR.rotation.x=-.95; p.head.rotation.x=-.12; }
    else { p.armR.rotation.x=-1.55; p.elbowR.rotation.x=-.18; p.armL.rotation.x=-.55; } }
  if(G.playerReaction){ G.playerReaction.t-=dt; const p=player.human.parts;
    if(G.playerReaction.kind==='green'){ p.armL.rotation.x=-2.65; p.armR.rotation.x=-2.65;
      player.human.group.position.y=Math.abs(Math.sin(G.time*11))*.09; }
    else { p.head.rotation.y=Math.sin(G.time*13)*.2; p.armL.rotation.z=-.7; p.armR.rotation.z=.7; }
    if(G.playerReaction.t<=0) G.playerReaction=null; }
  if(player.speed>1){ G.stepTimer=(G.stepTimer||0)-dt; if(G.stepTimer<=0){ G.stepTimer=player.speed>5?.27:.4;
    AudioSys.file('footsteps',{volume:.28}); } }
  if(G.whistleBoost<=0) document.body.classList.remove('boosting');
  if(G.whistleBoost>0){ G.whistleBoost-=dt;
    if(Math.random()<dt*22) spawnParticle(player.pos.clone().add(V3(rand(-.3,.3),.15,rand(-.3,.3))),
      V3(0,rand(.6,1.4),0),.45,0xffd166,.09,-1); }
}
const camPos=new THREE.Vector3(8,3.2,16), camLook=new THREE.Vector3(0,1.5,4);
function updateCamera(dt){
  if(G.decor&&typeof decorCamera==='function'){ decorCamera(dt); return; }
  if(G.mode==='menu'){
    const t=G.time*.11;
    // low cinematic hero shot: player + matic + storefront fill the frame
    const px=2.35+Math.sin(t)*.55, pz=8.4+Math.cos(t*.7)*.35;
    player.pos.set(px,0,pz); player.heading=-.62+Math.sin(t*.6)*.08;
    player.human.group.position.copy(player.pos);
    player.human.group.rotation.y=player.heading;
    animateHuman(player.human,dt,0);
    const p=player.human.parts;
    p.armR.rotation.x=-2.45+Math.sin(G.time*2.2)*.16; p.elbowR.rotation.x=-.55;
    p.armL.rotation.x=.18; p.head.rotation.y=.28+Math.sin(G.time*.8)*.08;
    const desired=V3(px+3.15+Math.sin(t)*.5,2.05,pz+4.65);
    camPos.lerp(desired,1-Math.pow(.002,dt));
    camLook.lerp(V3(px-.25,1.28,pz-1.15),1-Math.pow(.001,dt));
    camera.position.copy(camPos); camera.lookAt(camLook);
    camera.fov=lerp(camera.fov,58,.04); camera.updateProjectionMatrix();
    return;
  }
  const running=player.speed>5.2||G.whistleBoost>0;
  const dist=G.timing?4.15:(typeof playerInHouse==='function'&&playerInHouse()?3.1:(running?6.15:5.25));
  const pitch=clamp(G.camPitch,.12,.92);
  const height=2.15+pitch*3.1;
  const back=V3(-Math.sin(G.camYaw),0,-Math.cos(G.camYaw));
  const side=V3(Math.cos(G.camYaw),0,-Math.sin(G.camYaw));
  const desired=player.pos.clone().addScaledVector(back,dist*Math.cos(pitch*.42))
    .addScaledVector(side,.62); desired.y=height;
  desired.x=clamp(desired.x,-192,192); desired.z=clamp(desired.z,-32,120);
  camPos.lerp(desired,1-Math.pow(.00045,dt));
  const look=player.pos.clone().addScaledVector(side,.18); look.y=1.42;
  if(G.timing){ const tp=G.timing.c.veh.group.position; look.lerp(V3(tp.x,1.05,tp.z),.42); }
  camLook.lerp(look,1-Math.pow(.00025,dt));
  camera.position.copy(camPos);
  if(running) camera.position.y+=Math.sin(G.time*13)*.025;
  camera.lookAt(camLook);
  const targetFov=G.timing?57:(running?68:62);
  camera.fov=lerp(camera.fov,targetFov,1-Math.pow(.001,dt)); camera.updateProjectionMatrix();
}

/* ============ minimap ============ */
function drawMinimap(){ const cv=$('minimap'); if(!cv) return; const g=cv.getContext('2d');
  const W=cv.width,H=cv.height; g.clearRect(0,0,W,H);
  g.fillStyle='#26363f'; g.beginPath(); g.arc(W/2,H/2,W/2,0,7); g.fill();
  const MS=1.55, mapX=x=>W/2+(x-player.pos.x)*MS, mapY=z=>H/2+(z-player.pos.z)*MS;
  g.save(); g.beginPath(); g.arc(W/2,H/2,W/2-3,0,7); g.clip();
  g.fillStyle='#202b33'; g.fillRect(0,mapY(56),W,13*MS);
  for(const [k,st] of Object.entries(LOT_SITES)){ g.fillStyle=k===save.location?'#ffd45e':'#3a4a52';
    g.beginPath(); g.arc(mapX(st.x),mapY(st.z+6),k===save.location?6:4.5,0,7); g.fill();
    g.fillStyle='#0c1418'; g.font='900 7px Arial'; g.textAlign='center'; g.fillText('P',mapX(st.x),mapY(st.z+6)+2.5); }
  g.fillStyle='#7ee787'; g.fillRect(mapX(HOME_POS.x-3),mapY(HOME_POS.z-3),6*MS,6*MS);
  g.fillStyle='#0c1418'; g.font='900 7px Arial'; g.textAlign='center'; g.fillText('R',mapX(HOME_POS.x),mapY(HOME_POS.z)+2.5);
  const _st=activeSite();
  g.fillStyle='#3a4a52'; g.fillRect(mapX(_st.x-29),mapY(_st.z-5.5),58*MS,22*MS);       // lot
  g.fillStyle='#202b33'; g.fillRect(0,mapY(17),W,13*MS);                        // road
  g.fillStyle='#1450a0'; g.fillRect(mapX(_st.x-19),mapY(_st.z-19.5),38*MS,11*MS);       // store
  g.strokeStyle='rgba(255,255,255,.32)'; g.lineWidth=1;
  for(const s of slots){ const wp=lotPoint(s.x,s.z); g.strokeRect(mapX(wp.x-1.2),mapY(wp.z-1.8),2.4*MS,3.6*MS); }
  for(const c of G.customers){ const x=mapX(c.veh.group.position.x),y=mapY(c.veh.group.position.z);
    g.fillStyle=c.state==='leaving-soon'?'#ff4040':c.state==='flee'?'#ff7a1a':'#ffd45e';
    g.beginPath(); g.arc(x,y,c.state==='leaving-soon'?5:3.4,0,7); g.fill();
    if(c.state==='leaving-soon'){ g.fillStyle='#fff'; g.font='900 8px Arial'; g.textAlign='center'; g.fillText('!',x,y+3); } }
  for(const e of G.employees){ g.fillStyle='#57b7ff'; g.beginPath();
    g.arc(mapX(e.human.group.position.x),mapY(e.human.group.position.z),3.4,0,7); g.fill(); }
  // player arrow
  g.translate(W/2,H/2); g.rotate(Math.atan2(Math.sin(player.heading),-Math.cos(player.heading))+Math.PI);
  g.fillStyle='#fff'; g.strokeStyle='#ff7a1a'; g.lineWidth=2;
  g.beginPath(); g.moveTo(0,-10); g.lineTo(6.5,7); g.lineTo(0,3.5); g.lineTo(-6.5,7); g.closePath(); g.fill(); g.stroke();
  g.restore();
  g.strokeStyle='rgba(255,255,255,.28)'; g.lineWidth=2;
  g.beginPath(); g.arc(W/2,H/2,W/2-2,0,7); g.stroke();
}

/* ============ shop / pause ============ */
const SHOP=[
  {key:'hire',name:'Rekrut Karyawan',desc:'Membantu menagih tanda seru terdekat (maks 3)',base:75000,max:3},
  {key:'vest',name:'Rompi Menyala',desc:'Jangkauan tagih +0,5 m per level',base:30000,max:4},
  {key:'whistle',name:'Pluit Sakti',desc:'Boost lari setelah pluit lebih lama',base:25000,max:4},
  {key:'lapak',name:'Lapak Rapi',desc:'Pelanggan datang lebih sering',base:40000,max:4},
  {key:'shoes',name:'Sepatu Lari',desc:'Kecepatan jalan & lari naik',base:28000,max:4},
  {key:'branch',name:'Buka Cabang',desc:'Naik pangkat karier + wilayah lapak',base:250000,max:3},
  {key:'team',name:'Tim Parkir',desc:'Karyawan lebih cepat + bonus wilayah',base:120000,max:3},
  {key:'motor',name:'Motor Player',desc:'Motor pribadi untuk keliling open world',base:180000,max:1},
  {key:'rarevest',name:'Rompi Emas Langka',desc:'Rompi emas, tip pelanggan naik',base:350000,max:1},
  {key:'lapakdekor',name:'Dekor Lapak',desc:'Banner, tanaman, dan lampu hias di lapak aktif',base:60000,max:3},
];
function shopPrice(item){ return item.base*(save.upgrades[item.key]+1); }
const UPGRADE_META={
  vest:{cat:'diri',stat:l=>'Jangkauan tagih '+(3.4+l*.5).toFixed(1)+' m → '+(3.9+l*.5).toFixed(1)+' m',
    icon:'<svg viewBox="0 0 24 24"><path d="M8 3l4 3 4-3 3 4-2 2v12H7V9L5 7z"/><path d="M7 13h10M12 6v15"/></svg>'},
  whistle:{cat:'diri',stat:l=>'Boost pluit '+(2.6+l*.7).toFixed(1)+'s → '+(3.3+l*.7).toFixed(1)+'s',
    icon:'<svg viewBox="0 0 24 24"><circle cx="9" cy="15" r="5"/><path d="M13 12l7-5v5h-6M9 15h.01"/></svg>'},
  shoes:{cat:'diri',stat:l=>'Lari '+(7.6+l*.65).toFixed(1)+' → '+(8.25+l*.65).toFixed(1)+' m/s',
    icon:'<svg viewBox="0 0 24 24"><path d="M3 17c4 0 6-1 8-4l2-3 3 3c2 1 5 2 5 4H3z"/><path d="M3 20h18"/></svg>'},
  lapak:{cat:'lapak',stat:l=>'Pelanggan +'+(l*22)+'% → +'+((l+1)*22)+'%',
    icon:'<svg viewBox="0 0 24 24"><path d="M4 10l2-6h12l2 6M4 10h16M6 10v10h12V10M10 20v-6h4v6"/></svg>'},
  hire:{cat:'lapak',stat:l=>l+' karyawan → '+(l+1)+' karyawan',
    icon:'<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.5 2.7-5.5 6-5.5s6 2 6 5.5M17 5a3.5 3.5 0 010 7M21 20c0-3-1.6-4.8-4-5.3"/></svg>'},
  branch:{cat:'karier',stat:l=>'Cabang '+l+' → '+(l+1)+' • pangkat naik',
    icon:'<svg viewBox="0 0 24 24"><path d="M4 21V8l8-5 8 5v13M4 21h16M9 21v-6h6v6M12 3v4"/></svg>'},
  team:{cat:'karier',stat:l=>'Tim +'+(l*55)+'% cepat → +'+((l+1)*55)+'%',
    icon:'<svg viewBox="0 0 24 24"><circle cx="7" cy="9" r="3"/><circle cx="17" cy="9" r="3"/><path d="M2 20c0-3 2.2-5 5-5s5 2 5 5M12 20c0-3 2.2-5 5-5s5 2 5 5"/></svg>'},
  rarevest:{cat:'diri',stat:()=>'Tip +25% • rompi emas',
    icon:'<svg viewBox="0 0 24 24"><path d="M8 3l4 3 4-3 3 4-2 2v12H7V9L5 7z"/><path d="M12 9l1.2 2.4L16 12l-2 2 .5 2.8L12 15.5l-2.5 1.3L10 14 8 12l2.8-.6z"/></svg>'},
  lapakdekor:{cat:'lapak',stat:l=>'Dekor lapak Lv.'+l+' → Lv.'+(l+1),
    icon:'<svg viewBox="0 0 24 24"><path d="M4 4h16M6 4v6l3-2 3 2 3-2 3 2V4M12 14v7M8 21h8"/></svg>'},
  motor:{cat:'karier',stat:()=>'Naik motor antar-lapak',
    icon:'<svg viewBox="0 0 24 24"><circle cx="6" cy="17" r="3.5"/><circle cx="18" cy="17" r="3.5"/><path d="M6 17l3-6h5l4 6M9 11l-2-4H4M14 11l2-5h3"/></svg>'},
};
let shopTab='all';
function renderShop(justBought=''){ buildGraphicsRows();
  $('pause-money').textContent=fmt(save.money);
  const pc=$('pause-career'); if(pc) pc.textContent=CAREER_RANKS[careerLevel()-1]+' • Wilayah '+Math.round(save.career.territory)+'% • Langganan '+save.career.regulars;
  document.querySelectorAll('.shop-tab').forEach(b=>b.classList.toggle('active',b.dataset.shopTab===shopTab));
  const list=$('upgrade-list'); list.innerHTML='';
  for(const u of SHOP){ const meta=UPGRADE_META[u.key]||{cat:'diri',stat:()=>'',icon:''};
    if(shopTab!=='all'&&meta.cat!==shopTab) continue;
    const lv=save.upgrades[u.key], maxed=lv>=u.max;
    const price=shopPrice(u);
    const afford=save.money>=price;
    const row=document.createElement('div');
    row.className='upgrade-item'+(maxed?' maxed':'')+(!maxed&&!afford?' cant':'')+(justBought===u.key?' bought':'');
    const pips=Array.from({length:u.max},(_,i)=>'<i class="'+(i<lv?'on':'')+'"></i>').join('');
    row.innerHTML='<div class="upgrade-icon">'+meta.icon+'</div><div class="upgrade-body"><h4>'+u.name+
      ' <span style="color:#ffd23f">Lv.'+lv+'</span></h4><p>'+u.desc+'</p><div class="level-pips">'+pips+
      '</div><div class="stat-line">'+(maxed?'Level maksimum':meta.stat(lv))+'</div></div>'+
      '<button class="upgrade-buy" '+(maxed||!afford?'disabled':'')+'><small>'+(maxed?'MAKS':afford?'BELI':'KURANG')+
      '</small>'+(maxed?'Penuh':fmt(price))+'</button>';
    const btn=row.querySelector('.upgrade-buy');
    btn.onclick=()=>{ if(save.money<price||lv>=u.max) return;
      save.money-=price; save.upgrades[u.key]++;
      syncEmployees(); if(u.key==='rarevest') rebuildPlayer(); if(u.key==='lapakdekor'&&typeof refreshLapakDekor==='function') refreshLapakDekor();
      if(u.key==='branch') territory(10);
      if(u.key==='team') territory(5);
      persist(); updateHUD(); updateCareer(); AudioSys.coin(true);
      toast(u.name+' naik ke Lv.'+save.upgrades[u.key]+'!');
      renderShop(u.key); };
    list.appendChild(row); }
}
function togglePause(force){ if(G.mode!=='play') return;
  G.paused=force!==undefined?force:!G.paused;
  $('pause').classList.toggle('hidden',!G.paused);
  if(G.paused) renderShop(); }
$('btn-pause').onclick=()=>togglePause();
document.querySelectorAll('.shop-tab').forEach(b=>b.onclick=()=>{ shopTab=b.dataset.shopTab; renderShop(); });
$('btn-resume').onclick=()=>togglePause(false);
$('btn-quit').onclick=()=>{ togglePause(false); toMenu(); };
$('btn-mute').onclick=()=>{ AudioSys.init(); AudioSys.setMuted(!save.muted);
  for(const hero of[heroMatic,heroOjek]){ if(hero.stand)hero.stand.rotation.z=0; if(hero.lean)hero.lean.rotation.z=.075; }
applyGraphics(save.graphics,false);
$('btn-mute').textContent='Suara: '+(save.muted?'Mati':'Nyala'); };
$('volume').value=save.volume*100;
$('volume').oninput=e=>{ AudioSys.init(); AudioSys.setVolume(e.target.value/100); };
$('btn-test-event').onclick=()=>{ togglePause(false); triggerEvent(); };
$('btn-weather-cycle').onclick=()=>{ const ks=Object.keys(WEATHERS);
  setWeather(ks[(ks.indexOf(G.weather)+1)%ks.length]); toast('Cuaca: '+WEATHERS[G.weather]); };
$('btn-continue').onclick=()=>{ $('shift-end').classList.add('hidden'); G.ended=false; G.shiftTime=0; G.shiftEarned=0; updateHUD(); };
$('btn-shift-menu').onclick=()=>{ $('shift-end').classList.add('hidden'); toMenu(); };

/* ============ menu wiring ============ */
function buildMenu(){ const grid=$('location-grid'); grid.innerHTML='';
  for(const [key,L] of Object.entries(LOCATIONS)){ const b=document.createElement('button');
    b.className='loc-card'+(save.location===key?' sel':''); b.dataset.loc=key;
    b.style.setProperty('--loc',L.colors[0]); b.innerHTML=
      `<b>${L.name}</b><small>${L.desc}</small>`;
    b.onclick=()=>{ AudioSys.init(); AudioSys.pop(); applyLocation(key);
      grid.querySelectorAll('.loc-card').forEach(c=>c.classList.toggle('sel',c.dataset.loc===key)); };
    grid.appendChild(b); }
  const vr=$('vest-row'); vr.innerHTML='';
  VEST_COLORS.forEach((c,i)=>{ const d=document.createElement('button'); d.className='vest-dot'+(save.vest===i?' sel':'');
    d.style.background='#'+c.toString(16).padStart(6,'0'); d.setAttribute('aria-label','Rompi '+(i+1));
    d.onclick=()=>{ save.vest=i; persist(); rebuildPlayer();
      vr.querySelectorAll('.vest-dot').forEach((x,j)=>x.classList.toggle('sel',j===i)); AudioSys.init(); AudioSys.pop(); };
    vr.appendChild(d); });
  const wr=$('weather-row'); wr.innerHTML='';
  for(const [k,label] of Object.entries(WEATHERS)){ const b=document.createElement('button');
    b.className='weather-chip'+(G.weather===k?' sel':''); b.dataset.w=k; b.textContent=label;
    b.onclick=()=>{ AudioSys.init(); setWeather(k); }; wr.appendChild(b); }
  buildGraphicsRows();
  $('menu-save').textContent='Uang tersimpan: '+fmt(save.money)+
    (save.bestShift?' • Rekor shift: '+fmt(save.bestShift):'')+
    (save.upgrades.hire?' • Karyawan: '+save.upgrades.hire:'');
}
function startShift(){ AudioSys.init(); AudioSys.music('shift'); AudioSys.ambienceFile(); AudioSys.npc('halo'); G.mode='play'; G.paused=false; G.ended=false;
  G.shiftTime=0; G.shiftEarned=0; G.served=0; G.rep=5; G.eventTimer=600; G.spawnTimer=1.2;
  for(const c of[...G.customers]) removeCustomer(c);
  G.mode='play'; applyLocation(save.location);
  player.pos.copy(lotPoint(1.4,10.2)); player.heading=lotHeading(Math.PI); G.camYaw=lotHeading(Math.PI); G.camPitch=.3;
  camPos.copy(lotPoint(2.4,15.8,2.6)); camLook.copy(lotPoint(1.2,8.4,1.4));
  // lapak langsung hidup: kendaraan terparkir, belanja, dan satu tanda seru awal
  const starter=[['matic',-7,2.2,'shopping',14],['mpv',-3.5,7.5,'shopping',18],
    ['bebek',3.5,2.2,'leaving-soon',15],['hatch',7,7.5,'shopping',11],
    ['ojek',10.5,2.2,'shopping',8],['sport',-10.5,7.5,'shopping',20]];
  for(const [kind,x,z,state,shopTime] of starter){
    const c=spawnCustomer(kind); if(!c) continue;
    if(c.slot){ c.slot.taken=null; }
    c.slot=slots.reduce((best,sl)=>Math.abs(sl.x-x)+Math.abs(sl.z-z)<Math.abs(best.x-x)+Math.abs(best.z-z)?sl:best,slots[0]);
    c.slot.taken=c; c.veh.group.position.copy(lotPoint(c.slot.x,c.slot.z));
    c.heading=lotHeading(Math.PI); c.speed=0; c.shopTime=shopTime; setState(c,state);
    if(state==='leaving-soon'){ c.leaveTimer=16; c.marker.visible=true; c.ring.visible=true; }
    else if(c.veh.rider) c.veh.rider.group.visible=false;
    if(c.veh.passenger) c.veh.passenger.group.visible=false;
  }
  syncEmployees(); setWeather(G.weather); G.rushAnnounced=false; assignMission(); updateCareer(); save.career.shifts++; persist();
  heroMatic.group.visible=heroLuxury.group.visible=heroOjek.group.visible=false;
  $('menu').classList.add('hidden'); $('hud').classList.remove('hidden');
  toast('Open world: jaga '+LOCATIONS[save.location].name+', keliling kota, pulang ke rumahmu. Target hari ini '+fmt(150000),4200);
  updateHUD(); }
function toMenu(){ AudioSys.music('menu'); G.mode='menu'; G.riding=false; G.decor=false; document.body.classList.remove('decor-mode'); $('decor').classList.add('hidden'); applyLocation(save.location); G.timing=null; $('timing').classList.add('hidden');
  $('hud').classList.add('hidden'); $('menu').classList.remove('hidden');
  heroMatic.group.visible=heroLuxury.group.visible=heroOjek.group.visible=true; buildMenu(); }
$('btn-start').onclick=startShift;

/* ============ main loop ============ */
const clock=new THREE.Clock();
let trafficTimer=1,pedTimer=2,hudTimer=0;
function animate(){ requestAnimationFrame(animate);
  const rawDt=clock.getDelta(), dt=Math.min(rawDt,.075); G.time+=dt;
  if(rawDt>0) fpsEMA=lerp(fpsEMA,Math.min(240,1/rawDt),.045);
  fpsUiTimer-=dt; if(fpsUiTimer<=0){ fpsUiTimer=.5;
    const fpsText=Math.round(fpsEMA)+' FPS';
    if($('menu-fps')) $('menu-fps').textContent=fpsText;
    if($('pause-fps')) $('pause-fps').textContent=fpsText; }
  for(const c of window.__clouds){ c.position.x+=dt*1.1; if(c.position.x>110) c.position.x=-110; }
  updateRain(dt); updateParticles(dt);
  if(G.mode==='play'&&!G.paused){
    G.shiftTime+=dt;
    if(!G.ended&&G.shiftTime>=G.shiftLength){ G.ended=true;
      save.bestShift=Math.max(save.bestShift,G.shiftEarned); persist();
      $('shift-summary').innerHTML=
        `Pendapatan shift: <b>${fmt(G.shiftEarned)}</b><br/>Target: ${fmt(150000)} ${G.shiftEarned>=150000?'— TERCAPAI!':''}<br/>`+
        `Kendaraan dilayani: ${G.served}<br/>Reputasi: ${G.rep.toFixed(1)} / 5<br/>Total uang: ${fmt(save.money)}`;
      $('shift-end').classList.remove('hidden'); AudioSys.coin(true); }
    // spawning customers
    G.spawnTimer-=dt;
    const loc=LOCATIONS[save.location];
    const maxCust=Math.min(graphicsProfile.maxCust,6+save.upgrades.lapak);
    if(G.spawnTimer<=0){ G.spawnTimer=rand(4.5,8.5)/loc.traffic/(1+save.upgrades.lapak*.22)/(G.rushHour?1.8:1)/(G.weather==='hujan'?1.25:1)*hourSpawnFactor();
      if(G.customers.filter(c=>c.state!=='leave').length<maxCust&&playerNearActiveLot()) spawnCustomer(); }
    // events every 10 minutes
    G.eventTimer-=dt; if(G.eventTimer<=0){ G.eventTimer=600; triggerEvent(); }
    // weather drift
    G.weatherTimer+=dt;
    if(G.weatherTimer>150){ G.weatherTimer=0;
      if(Math.random()<.55){ setWeather(pick(['cerah','cerah','mendung','hujan','badai']));
        toast('Cuaca berubah: '+WEATHERS[G.weather]); } }
    // timing needle
    if(G.timing){ const t=G.timing; t.pos+=t.dir*t.speed*dt;
      if(t.pos>1){ t.pos=1; t.dir=-1; } if(t.pos<0){ t.pos=0; t.dir=1; }
      $('timing-needle').style.left=`calc(${(t.pos*100).toFixed(1)}% - 3px)`; }
    updateClockAndSystems(dt); updatePlayer(dt); updateEmployees(dt);
    for(const c of[...G.customers]) updateCustomer(c,dt);
    resolveVehicleColliders(player.pos,.38);
    for(const e of G.employees) resolveVehicleColliders(e.human.group.position,.36);
    // prompt
    const near=nearestCollectable(5.5), fleeing=G.customers.find(c=>c.state==='flee');
    const prompt=$('prompt');
    if(G.timing) prompt.classList.add('hidden');
    else if(near){ prompt.textContent=near.state==='flee'?'TEKAN TAGIH!':'ADA TANDA SERU — TEKAN TAGIH!';
      prompt.classList.remove('hidden'); }
    else if(fleeing){ prompt.textContent='ADA YANG KABUR! PLUIT (Q) LALU KEJAR!';
      prompt.classList.remove('hidden'); }
    else prompt.classList.add('hidden');
    hudTimer-=dt; if(hudTimer<=0){ hudTimer=.16; updateHUD(); drawMinimap(); }
  }
  // ambient always (menu backdrop alive)
  trafficTimer-=dt; if(trafficTimer<=0){ trafficTimer=rand(2.2,5);
    if(G.traffic.length<Math.min(graphicsProfile.maxTraffic,G.rushHour?12:(isNight()?3:7))) spawnTraffic(); }
  pedTimer-=dt; if(pedTimer<=0){ pedTimer=rand(2.5,6);
    if(G.pedestrians.length<graphicsProfile.maxPeds) spawnPedestrian(); }
  for(const t of[...G.traffic]){ t.gear=1;
    const cap=obstacleSpeedCap(t,t.speed);
    t.curSpeed=lerp(t.curSpeed??t.speed,cap,1-Math.pow(.01,dt));
    t.accel=(cap-(t.curSpeed??t.speed))*2;
    const shownSpeed=t.speed; t.speed=t.curSpeed;
    t.veh.group.position.x+=t.dir*t.curSpeed*dt;
    updateVehicleVisual(t,dt); t.speed=shownSpeed;
    if(G.mode==='play') resolveVehicleColliders(player.pos,.38);
    if(Math.abs(t.veh.group.position.x)>192){ scene.remove(t.veh.group);
      G.traffic=G.traffic.filter(x=>x!==t); } }
  for(const p of[...G.pedestrians]){ p.human.group.position.x+=p.dir*p.speed*dt; resolveVehicleColliders(p.human.group.position,.34);
    p.human.group.rotation.y=p.dir>0?Math.PI/2:-Math.PI/2;
    animateHuman(p.human,dt,p.speed);
    if(Math.abs(p.human.group.position.x)>100){ scene.remove(p.human.group);
      G.pedestrians=G.pedestrians.filter(x=>x!==p); } }
  if(typeof v5Frame==='function') v5Frame(dt,rawDt);
  updateCamera(dt);
  renderer.render(scene,camera);
}
applyLocation(save.location||'martbiru');
setWeather(G.weather);
buildMenu(); updateHUD();
// hero vehicles for menu (kept in scene, repositioned each frame by camera logic vicinity)
const heroMatic=makeVehicle('matic'); heroMatic.group.position.set(.55,0,6.35); heroMatic.group.rotation.y=.95; scene.add(heroMatic.group);
const heroLuxury=makeVehicle('luxury'); heroLuxury.group.position.set(6.7,0,2.7); heroLuxury.group.rotation.y=Math.PI+.32; scene.add(heroLuxury.group);
const heroOjek=makeVehicle('ojek'); heroOjek.group.position.set(-4.7,0,4.6); heroOjek.group.rotation.y=Math.PI-.24; scene.add(heroOjek.group);
for(const hero of[heroMatic,heroOjek]){ if(hero.stand)hero.stand.rotation.z=0; if(hero.lean)hero.lean.rotation.z=.075; }
applyGraphics(save.graphics,false);
$('btn-mute').textContent='Suara: '+(save.muted?'Mati':'Nyala');

/* ============ v3 loading / intro / gallery ============ */
window.__KP_ASSETS_STARTED=true;
const introSlides=[
  ['Pagi di lapak','Rompi dipakai, pluit siap. Pelanggan pertama sebentar lagi datang.'],
  ['Baca tanda seru','Saat NPC mau cabut, tanda seru muncul. Dekati lalu tekan TAGIH.'],
  ['Zona hijau','Hentikan jarum di hijau untuk tip. Merah berarti komplain atau kabur.'],
  ['Pluit dan karyawan','Yang kabur dikejar pakai pluit. Rekrut karyawan untuk lapak yang makin ramai.']];
let introIndex=0;
function showIntro(i){ introIndex=clamp(i,0,introSlides.length-1);
  $('intro-art').src='assets/v4/art/intro'+(introIndex+1)+'.jpg';
  $('intro-title').textContent=introSlides[introIndex][0];
  $('intro-text').textContent=introSlides[introIndex][1];
  $('btn-intro-next').textContent=introIndex>=introSlides.length-1?'MULAI':'LANJUT';
  $('intro').classList.remove('hidden'); }
function hideIntro(){ $('intro').classList.add('hidden'); }
$('btn-intro').onclick=()=>{ AudioSys.init(); AudioSys.music('menu'); showIntro(0); };
$('btn-intro-next').onclick=()=>{ AudioSys.pop(); if(introIndex>=introSlides.length-1) hideIntro(); else showIntro(introIndex+1); };
$('btn-intro-skip').onclick=hideIntro;
(function buildGallery(){ const thumbs=$('gallery-thumbs'); if(!thumbs)return;
  for(let i=1;i<=8;i++){ const img=document.createElement('img');
    img.src='assets/v4/art/gallery'+i+'.jpg'; img.alt='Galeri '+i; if(i===1)img.className='sel';
    img.onclick=()=>{ $('gallery-art').src=img.src;
      thumbs.querySelectorAll('img').forEach(x=>x.classList.toggle('sel',x===img)); AudioSys.pop(); };
    thumbs.appendChild(img); } })();
$('btn-gallery').onclick=()=>{ AudioSys.init(); $('gallery').classList.remove('hidden'); };
$('btn-gallery-close').onclick=()=>$('gallery').classList.add('hidden');
(async function preloadAssets(){
  AssetSys.update();
  const artJobs=['assets/v4/art/loading.jpg','assets/v4/art/intro1.jpg','assets/v4/art/gallery1.jpg']
    .map(src=>AssetSys.track(AssetSys.image(src),src));
  await Promise.all([loadPBRTextures(save.graphics),...artJobs]);
  AssetSys.ready=true; AssetSys.update();
  setTimeout(()=>{ const l=$('loading'); if(l)l.classList.add('hidden'); },450);
})();
document.addEventListener('pointerdown',function firstAudio(){ AudioSys.init(); AudioSys.music(G.mode==='play'?'shift':'menu'); AudioSys.ambienceFile(); },{once:true});
/* animate starts after v5 init below */


/* ================= v5.0.0 OPEN WORLD ================= */
/* ---- personalities ---- */
function pickPersonality(type){
  if(type&&type.kind==='luxury') return 'vip';
  const r=Math.random();
  if(save.career.regulars>8&&r<.14) return 'langganan';
  if(r<.16) return 'pelit'; if(r<.27) return 'dermawan'; if(r<.42) return 'buru';
  if(r<.52) return 'komplain'; if(r<.6) return 'pura'; if(r<.7) return 'langganan';
  return 'normal';
}
function layoutTimingZones(t){
  const set=(id,l,w)=>{ const el=$(id); if(el){ el.style.left=(l*100)+'%'; el.style.width=(w*100)+'%'; } };
  set('zone-red-l',0,t.yellowLo); set('zone-yellow-l',t.yellowLo,t.greenLo-t.yellowLo);
  set('zone-green',t.greenLo,t.greenHi-t.greenLo); set('zone-yellow-r',t.greenHi,t.yellowHi-t.greenHi);
  set('zone-red-r',t.yellowHi,1-t.yellowHi);
}

/* ---- world clock / sky ---- */
function isNight(){ const h=G.clockHour; return h>=19.2||h<5.4; }
function hourPhase(h){ return h<5?'Tengah Malam':h<8?'Pagi':h<11?'Pagi Menjelang Siang':h<15?'Siang':h<17.5?'Sore':h<19.2?'Senja':'Malam'; }
function hourSpawnFactor(){
  const h=G.clockHour;
  if(h>=16.6&&h<=19.2) return .55;
  if(h>=22||h<5) return save.location==='warkop'?1.1:2.4;
  if(h>=19.2) return 1.5;
  if(h<7) return 1.35;
  return 1;
}
function playerNearActiveLot(){ const st=activeSite();
  return Math.hypot(player.pos.x-st.x,player.pos.z-(st.z+6))<62; }
function applySky(){
  const h=G.clockHour;
  G.rushHour=h>=16.6&&h<=19.2;
  let a=SKY_KEYS[0],b=SKY_KEYS[SKY_KEYS.length-1];
  for(let i=0;i<SKY_KEYS.length-1;i++) if(h>=SKY_KEYS[i][0]&&h<=SKY_KEYS[i+1][0]){ a=SKY_KEYS[i]; b=SKY_KEYS[i+1]; break; }
  const t=clamp((h-a[0])/Math.max(.01,b[0]-a[0]),0,1);
  const mix=(i)=>lerp(a[i],b[i],t);
  _c1.set(a[1]); _c2.set(b[1]); _c1.lerp(_c2,t);
  if(G.weather==='mendung') _c1.lerp(_c2.set(0x8299a8),.55);
  if(G.weather==='hujan') _c1.lerp(_c2.set(0x526878),.6);
  if(G.weather==='badai') _c1.lerp(_c2.set(0x35485a),.78);
  if(G.weather==='hujan') _c1.lerp(_c2.set(0x526878),.7);
  scene.background.copy(_c1);
  _c1.set(a[2]); _c2.set(b[2]); _c1.lerp(_c2,t);
  if(G.weather==='hujan') _c1.lerp(_c2.set(0x627987),.65);
  scene.fog.color.copy(_c1);
  scene.fog.near=graphicsProfile.fogNear*(G.weather==='hujan'?.62:1);
  scene.fog.far=graphicsProfile.fogFar*(G.weather==='hujan'?.72:1);
  const sunI=mix(3)*(G.weather==='hujan'?.4:G.weather==='mendung'?.55:1);
  sun.intensity=sunI; _c1.set(a[4]); _c2.set(b[4]); sun.color.copy(_c1.lerp(_c2,t));
  const ang=(h-6)/12*Math.PI; // sunrise east -> sunset west
  const dayF=clamp(Math.sin(ang),0,1);
  sun.position.set(player.pos.x+Math.cos(ang)*55,8+dayF*52,player.pos.z+26);
  sun.target.position.copy(player.pos);
  hemi.intensity=mix(5)*(G.weather==='hujan'?.8:1)*(save.graphics==='rendah'?1.22:1);
  renderer.toneMappingExposure=mix(6);
  const lamp=mix(7)*(G.weather==='hujan'?.9:1);
  hemi.color.set(0xcfe8ff).lerp(_c2.set(0xa9c8ee),lamp*.85);
  hemi.groundColor.set(0x5c6b4a).lerp(_c2.set(0x55626e),lamp*.85);
  for(const l of lampLights){ l.visible=graphicsProfile.pointLights&&lamp>.12; l.intensity=lamp*40; }
  for(const bulb of lampBulbs) bulb.emissiveIntensity=.12+lamp*2.6;
  storeGlow.visible=graphicsProfile.pointLights;
  storeGlow.intensity=6+lamp*30;
  if(storeSignMat) storeSignMat.emissiveIntensity=.16+lamp*.85;
  G.lampLevel=lamp;
  updateClockUI();
}
function updateClockUI(){
  const h=G.clockHour, hh=Math.floor(h), mm=Math.floor((h-hh)*60);
  const key=G.day*10000+hh*100+mm;
  if(key===_clockUiMin) return; _clockUiMin=key;
  const el=$('world-clock'); if(!el) return;
  const phase=hourPhase(h);
  el.innerHTML='<span class="wc-day">Hari ke-'+G.day+'</span><b>'+String(hh).padStart(2,'0')+':'+String(mm).padStart(2,'0')+'</b>'+
    '<span class="wc-phase">'+phase+(G.rushHour?' • Macet':'')+'</span><span class="wc-weather">'+(WEATHERS[G.weather]||G.weather)+'</span>';
  const legacy=$('clock-label');
  if(legacy) legacy.textContent=String(hh).padStart(2,'0')+':'+String(mm).padStart(2,'0')+(G.rushHour?' • MACET':'');
}
function updateWorldClock(dt){
  const prev=G.clockHour;
  G.clockHour+=dt*(24/600); // full day = 10 real minutes
  if(G.clockHour>=24){ G.clockHour-=24; onNewDay(); }
  G.rushHour=G.clockHour>=16.6&&G.clockHour<=19.2;
  if(G.rushHour&&!G.rushAnnounced){ G.rushAnnounced=true; AudioSys.ambienceFile();
    toast('Jam pulang kerja! Jalan macet, pelanggan berdatangan!'); }
  if(prev<16.6&&G.clockHour>=16.6) G.rushAnnounced=false;
  // needs decay slowly
  save.needs.energy=clamp(save.needs.energy-dt*.55,0,100);
  save.needs.hunger=clamp(save.needs.hunger-dt*.4,0,100);
  save.needs.clean=clamp(save.needs.clean-dt*.25,0,100);
  if(save.needs.energy<18&&!G.tiredWarned){ G.tiredWarned=true;
    toast('Kamu ngantuk berat. Pulang dan tidur di rumahmu.',4200); }
  if(save.needs.energy>40) G.tiredWarned=false;
  G.skyTimer=(G.skyTimer||0)-dt;
  if(G.skyTimer<=0){ G.skyTimer=.35; applySky(); }
  save.hour=G.clockHour; save.day=G.day;
  G.announceTimer=(G.announceTimer||35)-dt;
  if(G.announceTimer<=0){ G.announceTimer=rand(50,90);
    if(playerNearActiveLot()&&!isNight()) AudioSys.v4(Math.random()<.5?'announcement-mart':'announcement-promo',.5); }
  updateRival(dt); updateOfficer(dt); updateCareer();
  if(typeof updateStory==='function') updateStory(dt);
}
function onNewDay(){
  G.day++; save.day=G.day;
  const wages=payTeamWages();
  toast('Hari ke-'+G.day+' dimulai. Pendapatan kemarin '+fmt(G.shiftEarned)+
    (wages?' • gaji tim -'+fmt(wages):''),5200);
  if(G.shiftEarned>=150000){ earn(25000,player.pos,'Target harian +'+fmt(25000),'tip'); territory(3); }
  save.bestShift=Math.max(save.bestShift,G.shiftEarned);
  G.shiftEarned=0; G.served=0; G.shiftTime=0; assignMission();
  save.career.shifts++; persist(); updateHUD();
}

/* ---- static colliders (buildings/props) ---- */
function addCollider(x,z,hx,hz,rot=0){ staticColliders.push({x,z,hx,hz,rot}); }
function resolveStaticColliders(pos,radius=.38){
  for(const c of staticColliders){
    const dx=pos.x-c.x,dz=pos.z-c.z, maxR=Math.hypot(c.hx,c.hz)+radius;
    if(dx*dx+dz*dz>maxR*maxR) continue;
    const cos=Math.cos(c.rot),sin=Math.sin(c.rot);
    let lx=dx*cos-dz*sin, lz=dx*sin+dz*cos;
    const cx=clamp(lx,-c.hx,c.hx), cz=clamp(lz,-c.hz,c.hz);
    let ox=lx-cx,oz=lz-cz; const d2=ox*ox+oz*oz;
    if(d2>radius*radius) continue;
    if(d2<1e-6){ const px=c.hx-Math.abs(lx),pz=c.hz-Math.abs(lz);
      if(px<pz) lx=(lx<0?-1:1)*(c.hx+radius); else lz=(lz<0?-1:1)*(c.hz+radius); }
    else { const d=Math.sqrt(d2); lx=cx+ox/d*radius; lz=cz+oz/d*radius; }
    pos.x=c.x+lx*cos+lz*sin; pos.z=c.z-lx*sin+lz*cos;
  }
}
function mergeStaticGroup(root){
  root.updateMatrixWorld(true);
  const groups=new Map(),remove=[],ovGeoms=[];
  const rootInv=new THREE.Matrix4().copy(root.matrixWorld).invert();
  root.traverse(o=>{
    if(o.isMesh&&o.userData.ov&&!o.userData.ovDone){ o.userData.ovDone=true;
      const m=new THREE.Matrix4().multiplyMatrices(rootInv,o.matrixWorld);
      ovGeoms.push(overlayGeomFor(o,m)); }
    if(!o.isMesh||!o.geometry||Array.isArray(o.material)||o.material.transparent) return;
    if(o.userData&&o.userData.dynamic) return;
    let geo=o.geometry.clone(); if(geo.index) geo=geo.toNonIndexed();
    geo.applyMatrix4(o.matrixWorld);
    // bake into root-local space so group transform still applies once
    const inv=new THREE.Matrix4().copy(root.matrixWorld).invert();
    geo.applyMatrix4(inv);
    for(const attr of Object.keys(geo.attributes)) if(!['position','normal','uv'].includes(attr)) geo.deleteAttribute(attr);
    if(!geo.attributes.uv){ const count=geo.attributes.position.count;
      geo.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(count*2),2)); }
    const key=o.material.uuid+'|'+(o.castShadow?'1':'0')+(o.receiveShadow?'1':'0');
    if(!groups.has(key)) groups.set(key,{material:o.material,cast:o.castShadow,receive:o.receiveShadow,geoms:[]});
    groups.get(key).geoms.push(geo); remove.push(o);
  });
  for(const o of remove) o.parent&&o.parent.remove(o);
  for(const g of groups.values()){
    const merged=mergeGeometries(g.geoms,false); if(!merged) continue;
    const mesh=new THREE.Mesh(merged,g.material);
    mesh.castShadow=g.cast; mesh.receiveShadow=g.receive; root.add(mesh);
  }
  if(ovGeoms.length) addOverlayLine(root,ovGeoms,root);
}
function updateZoneVisibility(force){
  const view=graphicsProfile.viewDist||120;
  for(const z of OW_ZONES){
    const d=Math.hypot(player.pos.x-z.x,player.pos.z-z.z);
    z.group.visible=d<view+(z.radius||30);
  }
}

/* ---- open world construction ---- */
function owLamp(parent,x,z){
  const g=new THREE.Group(); g.position.set(x,0,z);
  g.add(cyl(.07,.1,5.6,0x39424c,0,2.8,0,7));
  g.add(box(1.5,.09,.09,0x39424c,0,5.55,.7));
  const bulb=sph(.21,new THREE.MeshStandardMaterial({color:0xfff6d8,emissive:0xffdf9e,emissiveIntensity:.15}),0,5.42,1.35);
  bulb.castShadow=false; bulb.userData.dynamic=true; g.add(bulb); lampBulbs.push(bulb.material);
  parent.add(g);
}
function owTree(parent,x,z,s=1){
  const g=new THREE.Group(); g.position.set(x,0,z); g.scale.setScalar(s);
  g.add(cyl(.15,.3,3.1,0x5d402a,0,1.55,0,8));
  const greens=[0x2f6b2e,0x3d7d35,0x4c8f3a,0x5da348];
  for(const [bx,by,bz,r] of [[0,4.15,0,1.65],[1.05,3.55,.35,1.12],[-1.02,3.7,-.3,1.08],[.25,5.05,-.2,1.05]]){
    const leaf=sph(r,new THREE.MeshStandardMaterial({color:pick(greens),roughness:.95,flatShading:true}),bx,by,bz,1,.88,1);
    g.add(leaf);
  }
  parent.add(g);
}
function buildSiteLapak(key){
  const L=LOCATIONS[key], st=LOT_SITES[key];
  const g=new THREE.Group(); g.position.set(st.x,0,st.z); g.rotation.y=st.rot;
  g.userData.noMerge=true; world.add(g);
  OW_ZONES.push({group:g,x:st.x,z:st.z,radius:34});
  const lot=plane(58,22,regPBR(new THREE.MeshStandardMaterial({roughness:.94}),'asphalt',[11,4.5]),0,0,5.5); g.add(lot);
  g.add(plane(70,4.6,regPBR(new THREE.MeshStandardMaterial({roughness:.95}),'paving',[18,5]),0,.03,-7.6));
  const lineMat=mat(0xf5f2e4,.6);
  for(const s of slots){ const w=s.car?3.1:2.4,d=s.car?5.6:3.4;
    g.add(plane(.14,d,lineMat,s.x-w/2,.012,s.z)); g.add(plane(.14,d,lineMat,s.x+w/2,.012,s.z));
    g.add(plane(w,.14,lineMat,s.x,.012,s.z-d/2));
    g.add(rbox(1.55,.18,.24,.05,0xd8d2c4,s.x,.09,s.z-(s.car?2.55:1.55),.9)); }
  // building
  const wall=regPBR(new THREE.MeshStandardMaterial({roughness:.88}),'wall',[5,2]);
  const b=new THREE.Group(); b.position.set(0,0,-14); g.add(b);
  b.add(box(38,9,.55,wall,0,4.5,-5.2));
  b.add(box(.65,9,11,wall,-18.7,4.5,0)); b.add(box(.65,9,11,wall,18.7,4.5,0));
  b.add(ov(box(38,3.7,.65,wall,0,7.15,5.2),26));
  for(const px of[-18.7,18.7]) b.add(ov(box(.9,9.4,.9,0x3c4650,px,4.7,5.2),26));
  b.add(box(39.6,.28,.4,0xffd23e,0,9.02,5.55));
  b.add(box(4.2,5.3,.65,wall,-16.9,2.65,5.2)); b.add(box(4.2,5.3,.65,wall,16.9,2.65,5.2));
  b.add(ov(box(39.4,.7,12.2,new THREE.MeshStandardMaterial({map:roofTex,roughness:.92}),0,9.3,0),26));
  const glow=plane(29,4.4,new THREE.MeshBasicMaterial({color:0xffedc4}),0,2.55,2.2,0); b.add(glow);
  const glass=new THREE.MeshPhysicalMaterial({color:0xbfe3f2,roughness:.08,transparent:true,opacity:.34});
  const glassMesh=box(30,4.6,.14,glass,0,2.55,5.56); glassMesh.userData.dynamic=true; b.add(glassMesh);
  for(let x=-15;x<=15;x+=3) b.add(ov(box(.16,4.6,.24,0x3c4650,x,2.55,5.6),26));
  b.add(box(3.4,4.2,.2,darkGlass,0,2.2,5.66));
  const shelfCols=[0xe33b3b,0x2e9be6,0xffc93e,0x37d67a,0xff7a1a];
  for(let i=0;i<9;i++){ const sx=-13+i*3.25; b.add(box(2.5,3.4,.72,0xe9e2d2,sx,1.9,4.72));
    for(let r=0;r<3;r++) for(let c=0;c<4;c++)
      b.add(rbox(.42,.52,.2,.025,pick(shelfCols),sx-.85+c*.57,.85+r*.85,5.12,.62)); }
  const signMat=new THREE.MeshStandardMaterial({map:signTexture(L.name,L.sub,L.colors),roughness:.5,
    emissive:0xffffff,emissiveIntensity:.18});
  signMat.emissiveMap=signMat.map;
  b.add(ov(box(34,3.1,.7,0x222831,0,7.3,5.4),26));
  b.add(box(34.3,.18,.85,0xffd23e,0,8.95,5.4)); b.add(box(34.3,.18,.85,0xffd23e,0,5.68,5.4));
  const face=new THREE.Mesh(new THREE.PlaneGeometry(33.4,2.8),signMat);
  face.position.set(0,7.3,5.78); face.userData.dynamic=true; b.add(face);
  lampBulbs.push(signMat);
  for(let i=0;i<14;i++){ const m=ov(box(2.55,.14,2.6,i%2?0xf4f1e6:L.accent,-16.6+i*2.55,5.35,6.6),26);
    m.rotation.x=.32; b.add(m); }
  for(const px of[-17.5,17.5]) b.add(cyl(.09,.09,5.1,0x3c4650,px,2.55,7.6,8));
  // identity props
  if(key==='warkop') for(const x of[-13,-8,8,13]){ g.add(cyl(.75,.75,.09,0x8a5a2b,x,.78,-4.8,14));
    g.add(cyl(.07,.09,.78,0x3c2a18,x,.39,-4.8,8)); }
  if(key==='pasar') for(const x of[-15,-10,10,15]){ g.add(box(3.4,1.05,1.5,0x8a5a2b,x,.55,-5));
    const canopy=box(3.8,.12,2.1,pick([0x1e7a46,0xffd23e,0xe33b3b]),x,2.35,-5); canopy.rotation.x=.16; g.add(canopy);
    for(let i=0;i<6;i++) g.add(sph(.22,pick([0xff7a1a,0x37d67a,0xe33b3b,0xffd23e]),x-1+i*.42,1.28,-5)); }
  if(key==='kampus'){ for(const x of[-8,8]) g.add(box(1.1,6.4,1.1,0xe8e2d4,x,3.2,-5.2));
    g.add(box(17.5,1,1.2,L.accent,0,6.35,-5.2)); }
  if(key==='masjid'){ for(let i=0;i<10;i++){ const x=-16+i*3.55;
      g.add(cyl(.42,.55,.55,0x0f6b5c,x,.28,-5.1,12)); g.add(sph(.55,0x2f7d35,x,.95,-5.1,1,.8,1)); } }
  for(const x of[-26,-13,13,26]) owLamp(g,x,15.6);
  for(const x of[-30,30]) owTree(g,x,-6.4,1.1);
  // gate marker ring + P sign
  const ring=ringMarker(L.accent); ring.position.set(0,.05,13.5); ring.scale.set(2.2,2.2,1);
  ring.userData.dynamic=true; g.add(ring);
  const ps=new THREE.Group(); ps.position.set(-25.5,0,13.5);
  ps.add(cyl(.06,.06,3,0x59616a,0,1.5,0,8));
  ps.add(box(1.25,1.25,.1,new THREE.MeshStandardMaterial({map:bannerTex('P','#1450a0','#ffffff')}),0,3.1,0));
  g.add(ps);
  mergeStaticGroup(g);
  const bc=lotPoint(0,-14,0,st);
  addCollider(bc.x,bc.z,19.2,5.8,st.rot);
  return g;
}
function buildOpenWorld(){
  const g=new THREE.Group(); g.userData.noMerge=true; world.add(g);
  OW_ZONES.push({group:g,x:0,z:40,radius:400});
  const grass=plane(440,240,regPBR(new THREE.MeshStandardMaterial({roughness:1}),'grass',[40,22]),0,-.08,40); g.add(grass);
  const roadMat=regPBR(new THREE.MeshStandardMaterial({roughness:.92}),'asphalt',[40,2]);
  g.add(plane(440,13,roadMat,0,-.015,23.5));
  g.add(plane(440,13,roadMat,0,-.015,62.5));
  for(const x of[-144,-72,72,144]) g.add(plane(13,150,roadMat,x,-.014,42));
  g.add(plane(13,60,roadMat,-36,-.014,62));
  const walkMat=regPBR(new THREE.MeshStandardMaterial({roughness:.95}),'paving',[40,2]);
  for(const z of[16.2,30.8,55.2,69.8]) g.add(plane(440,2.6,walkMat,0,.02,z));
  const lineMat=mat(0xf5f2e4,.6), yellowMat=mat(0xffc93e,.6);
  for(let x=-210;x<212;x+=6){ g.add(plane(3.2,.22,lineMat,x,.012,23.5)); g.add(plane(3.2,.22,lineMat,x,.012,62.5)); }
  for(const z of[17.6,29.4,56.6,68.4]) g.add(plane(440,.16,yellowMat,0,.011,z));
  for(const x of[-72,72]) for(let z=-20;z<105;z+=6) g.add(plane(.22,3.2,lineMat,x,.012,z));
  // district chunks (culled by distance)
  const chunk=(cx,cz,build)=>{
    const cg=new THREE.Group(); cg.userData.noMerge=true; world.add(cg);
    OW_ZONES.push({group:cg,x:cx,z:cz,radius:55});
    build(cg); mergeStaticGroup(cg); return cg;
  };
  const houseCols=[0xe8dcc8,0xd9e6ee,0xf0d9c9,0xdde8d2,0xe8d2e0,0xf2e3b8];
  const mkHouse=(parent,x,z,ry,w=10,h=6)=>{
    const house=new THREE.Group(); house.position.set(x,0,z); house.rotation.y=ry;
    house.add(box(w,h,8,pick(houseCols),0,h/2,0));
    const roof=cyl(.1,w*.72,2.6,pick([0x8a4632,0x9c4a34,0x6b4a2f]),0,h+1.25,0,4);
    roof.rotation.y=Math.PI/4; roof.scale.z=.78; house.add(roof);
    for(const dx of[-w/4,w/4]){ house.add(box(1.4,1.6,.12,darkGlass,dx,2.4,4.06)); }
    house.add(box(1.4,2.6,.14,0x6b4a2f,0,1.3,4.08));
    house.add(box(w*.7,.16,1.6,0x59616a,0,2.95,4.7));
    parent.add(house);
    addCollider(x,z,w/2+.2,4.2,ry);
  };
  // south residential row (player house gap at x=-36)
  for(const cx of[-120,-60,0,60,120]){
    chunk(cx,86,(cg)=>{
      for(let x=cx-24;x<=cx+24;x+=16){
        if(Math.abs(x-HOME_POS.x)<12) continue;
        mkHouse(cg,x+rand(-1.5,1.5),84+rand(-2,3),Math.PI,rand(9,12),rand(5,7.5));
      }
      for(let i=0;i<5;i++) owTree(cg,cx-26+i*13,73.5,rand(.9,1.25));
      for(const x of[cx-20,cx,cx+20]) owLamp(cg,x,70.5);
    });
  }
  // north ruko rows between lapaks
  for(const cx of[-108,-36,36,108]){
    chunk(cx,-16,(cg)=>{
      for(let i=0;i<3;i++){ const x=cx-16+i*16;
        const ruko=new THREE.Group(); ruko.position.set(x,0,-16); cg.add(ruko);
        ruko.add(box(12,8,9,pick(houseCols),0,4,0));
        ruko.add(box(12.5,.5,9.5,0x8f8a80,0,8.2,0));
        ruko.add(box(9,3,.18,darkGlass,0,1.8,4.56));
        ruko.add(box(10,1.1,.24,mat(pick([0x1450a0,0xc81e2b,0x1e7a46,0x8a5a2b,0xff7a1a]),.55),0,4.8,4.6));
        for(const dx of[-3.4,0,3.4]) ruko.add(box(1.7,1.5,.12,darkGlass,dx,6.4,4.56));
        addCollider(x,-16,6.2,4.7,0);
      }
      for(let i=0;i<4;i++) owTree(cg,cx-24+i*16,-4,rand(.9,1.2));
    });
  }
  // far background skyline (cheap, always visible silhouette)
  const cols=['#cfd8de','#e6d7c3','#c9d6c5','#e8c9c9','#d5cbe8'];
  for(let i=0;i<22;i++){ const x=-200+i*19+rand(-3,3),h=rand(12,34);
    const b=box(rand(9,14),h,10,new THREE.MeshStandardMaterial({map:facadeTex(pick(cols),'#6f96ad'),roughness:.95}),x,h/2,-52-rand(0,16));
    b.castShadow=false; g.add(b); }
  for(let i=0;i<16;i++){ const x=-190+i*25+rand(-4,4),h=rand(10,26);
    const b=box(rand(10,15),h,10,new THREE.MeshStandardMaterial({map:facadeTex(pick(cols),'#7d8fa3'),roughness:.95}),x,h/2,122+rand(0,14));
    b.castShadow=false; g.add(b); }
  mergeStaticGroup(g);
  // physical lapak sites (martbiru already built as main store)
  for(const key of Object.keys(LOT_SITES)) if(key!=='martbiru') buildSiteLapak(key);
  addCollider(0,-14,19.2,5.8,0);
  // reparent mosque dome to masjid site
  if(domeGroup){ scene.attach(domeGroup);
    const st=LOT_SITES.masjid;
    domeGroup.position.set(st.x,9.6,st.z-14*Math.cos(st.rot));
    domeGroup.rotation.y=st.rot; domeGroup.visible=true; }
}

/* ---- player house + decor ---- */
let houseGroup,houseRoof,houseWalls=[],houseFloorMesh,decorGrid,furnitureGroup;
const furnitureMeshes=new Map();
function furnitureMesh(type){
  const g=new THREE.Group();
  const wood=0x8a5a2b, fabric=pick([0x3c6e91,0xb5524a,0x4a7a5c,0x7a5c8a]);
  if(type==='sofa'){ g.add(ov(rbox(2.2,.55,.95,.12,fabric,0,.42,0,.9),30));
    g.add(ov(rbox(2.2,.75,.28,.1,fabric,0,.85,-.36,.9),30));
    for(const dx of[-1,1]) g.add(rbox(.32,.62,.95,.1,fabric,dx,.62,0,.9));
    for(const dx of[-.55,.55]) g.add(rbox(.92,.18,.72,.07,0xf0e6d2,dx,.72,.05,.95)); }
  else if(type==='tv'){ g.add(ov(box(1.7,.55,.45,wood,0,.28,0),28));
    g.add(ov(box(1.55,.92,.07,0x14181d,0,1.12,0),28));
    const scr=plane(1.42,.8,new THREE.MeshBasicMaterial({color:0x2e7db8}),0,1.12,.045,0); g.add(scr); }
  else if(type==='lampu'){ g.add(cyl(.22,.28,.06,0x39424c,0,.03,0,12));
    g.add(cyl(.035,.035,1.5,0x39424c,0,.8,0,8));
    const shade=cyl(.24,.34,.42,new THREE.MeshStandardMaterial({color:0xffe9b0,emissive:0xffd98a,emissiveIntensity:.7}),0,1.68,0,14);
    g.add(shade); lampBulbs.push(shade.material); }
  else if(type==='meja'){ g.add(ov(box(1.4,.09,.8,wood,0,.74,0),28));
    for(const dx of[-.62,.62]) for(const dz of[-.32,.32]) g.add(box(.08,.74,.08,0x6b4423,dx,.37,dz)); }
  else if(type==='kursi'){ g.add(ov(box(.7,.1,.65,fabric,0,.48,0),28));
    const back=box(.7,.85,.1,fabric,0,.95,-.3); back.rotation.x=-.14; g.add(back);
    for(const dx of[-.3,.3]) for(const dz of[-.26,.26]) g.add(box(.07,.48,.07,0x39424c,dx,.24,dz)); }
  else if(type==='kasur'){ g.add(ov(box(1.8,.32,2.4,wood,0,.18,0),28));
    g.add(ov(rbox(1.7,.3,2.3,.08,0xf4f1e6,0,.48,0,.95),30));
    g.add(rbox(1.72,.14,1.35,.06,0x3c6e91,0,.6,.42,.95));
    g.add(rbox(.68,.16,.42,.06,0xffffff,-.42,.68,-.85,.95));
    g.add(rbox(.68,.16,.42,.06,0xffffff,.42,.68,-.85,.95));
    g.add(box(1.8,1,.12,wood,0,.75,-1.22)); }
  else if(type==='lemari'){ g.add(ov(box(1.8,2.2,.65,wood,0,1.1,0),28));
    for(const dx of[-.45,.45]){ g.add(box(.82,2.02,.05,0x9c6a36,dx,1.1,.34));
      g.add(sph(.045,0xffd23f,dx>0?-.08:.08,1.1,.4)); } }
  else if(type==='karpet'){ const m=plane(2.6,1.8,new THREE.MeshStandardMaterial({color:0x9c3a3a,roughness:1}),0,.025,0);
    g.add(m); const inner=plane(2.25,1.45,new THREE.MeshStandardMaterial({color:0xd9b45b,roughness:1}),0,.032,0); g.add(inner); }
  else if(type==='tanaman'){ g.add(cyl(.26,.2,.42,0xb0603c,0,.21,0,12));
    g.add(cyl(.04,.06,.7,0x5d402a,0,.7,0,7));
    for(let i=0;i<5;i++) g.add(sph(rand(.26,.4),0x3d7d35,rand(-.3,.3),1.15+rand(0,.35),rand(-.3,.3),1,.85,1)); }
  else if(type==='poster'){ g.add(box(1.1,1.45,.05,0x222831,0,1.55,0));
    const art=plane(.96,1.3,new THREE.MeshStandardMaterial({map:posterTex('PARKIR','BOS LAPAK','#1450a0','#ffd23e')}),0,1.55,.035,0);
    g.add(art); }
  else if(type==='rak'){ g.add(ov(box(1.2,1.9,.4,wood,0,.95,0),28));
    for(let r=0;r<4;r++){ g.add(box(1.05,.06,.34,0x6b4423,0,.35+r*.48,.03));
      for(let c=0;c<5;c++) g.add(box(.13,rand(.3,.4),.26,pick([0xe33b3b,0x2e9be6,0xffc93e,0x37d67a]),-.42+c*.21,.56+r*.48,.03)); } }
  else if(type==='kulkas'){ g.add(ov(rbox(.85,1.85,.75,.05,0xdfe7ea,0,.93,0,.35,.3),28));
    g.add(box(.78,.04,.04,0x9aa5ad,0,1.28,.39));
    g.add(box(.06,.5,.05,0x59616a,.32,1,.4)); }
  g.traverse(o=>{ if(o.isMesh){ o.castShadow=false; o.receiveShadow=true; } });
  attachOverlay(g,g);
  return g;
}
function defaultHomeItems(){
  return [
    {id:'d1',type:'kasur',x:-4.6,z:2.6,rot:0},{id:'d2',type:'sofa',x:2.8,z:2.9,rot:Math.PI},
    {id:'d3',type:'tv',x:2.8,z:.6,rot:0},{id:'d4',type:'meja',x:-.6,z:2.9,rot:0},
    {id:'d5',type:'karpet',x:2.8,z:1.9,rot:0},{id:'d6',type:'lampu',x:5.4,z:3.4,rot:0},
    {id:'d7',type:'tanaman',x:-5.6,z:-3.4,rot:0},{id:'d8',type:'poster',x:0,z:4.28,rot:Math.PI},
  ];
}
function refreshFurniture(){
  if(!furnitureGroup) return;
  for(const [,m] of furnitureMeshes) furnitureGroup.remove(m);
  furnitureMeshes.clear();
  for(const item of save.home.items){
    const m=furnitureMesh(item.type);
    m.position.set(item.x,0,item.z); m.rotation.y=item.rot||0;
    m.userData.itemId=item.id;
    furnitureGroup.add(m); furnitureMeshes.set(item.id,m);
  }
  applyHomeStyle();
}
function applyHomeStyle(){
  const wallCol=WALLPAPERS[save.home.wallpaper%WALLPAPERS.length];
  for(const w of houseWalls) w.material=mat(wallCol,.92);
  if(houseFloorMesh) houseFloorMesh.material=mat(FLOORS[save.home.floor%FLOORS.length],.7);
}
function buildHouse(){
  if(!save.home.items) save.home.items=defaultHomeItems();
  houseGroup=new THREE.Group();
  houseGroup.position.set(HOME_POS.x,0,HOME_POS.z);
  scene.add(houseGroup);
  OW_ZONES.push({group:houseGroup,x:HOME_POS.x,z:HOME_POS.z,radius:40});
  const W=14,D=9,H=3.4;
  houseFloorMesh=box(W,.18,D,0xb08954,0,.09,0); houseGroup.add(houseFloorMesh);
  houseGroup.add(plane(20,14,regPBR(new THREE.MeshStandardMaterial({roughness:1}),'grass',[8,6]),0,-.03,0));
  houseGroup.add(plane(4,7,regPBR(new THREE.MeshStandardMaterial({roughness:.95}),'paving',[3,5]),0,.02,-8));
  const wallMat=mat(WALLPAPERS[save.home.wallpaper%WALLPAPERS.length],.92);
  const mkWall=(w,h,d,x,y,z)=>{ const m=ov(box(w,h,d,wallMat,x,y,z),26); houseGroup.add(m); houseWalls.push(m); return m; };
  mkWall(W,H,.3,0,H/2,D/2);                       // back (south)
  mkWall(.3,H,D,-W/2,H/2,0); mkWall(.3,H,D,W/2,H/2,0);
  mkWall(5.4,H,.3,-4.3,H/2,-D/2); mkWall(5.4,H,.3,4.3,H/2,-D/2); // front with door gap
  mkWall(3.2,1,.3,0,H-.5,-D/2);
  // windows (emissive at night via lampBulbs)
  for(const dx of[-4.3,4.3]){ const win=box(2.2,1.4,.1,new THREE.MeshStandardMaterial({color:0xbfe3f2,emissive:0xffd98a,emissiveIntensity:.1}),dx,1.9,-D/2-.08);
    houseGroup.add(win); lampBulbs.push(win.material); }
  const door=ov(box(1.5,2.5,.12,0x6b4a2f,1.05,1.25,-D/2+.35),26); door.rotation.y=-.7; houseGroup.add(door);
  const sign=box(3.4,.8,.1,new THREE.MeshStandardMaterial({map:bannerTex('RUMAHKU','#1e7a46','#ffffff')}),0,3.05,-D/2-.25);
  houseGroup.add(sign);
  houseRoof=new THREE.Group(); houseGroup.add(houseRoof);
  const roof=cyl(.1,10.5,3,0x8a4632,0,H+1.45,0,4);
  roof.rotation.y=Math.PI/4; roof.scale.set(1,1,.72); houseRoof.add(roof);
  houseRoof.add(ov(box(W+.6,.25,D+.6,0x6b4a2f,0,H+.1,0),26));
  ov(roof,30);
  // fixed bathroom + kitchen corners
  const bath=new THREE.Group(); bath.position.set(-5.6,0,-3.2); houseGroup.add(bath);
  bath.add(box(2.4,.9,1.1,0xf4f7f8,0,.45,0));
  bath.add(cyl(.32,.26,.55,0xffffff,.75,.28,.9,12));
  bath.add(cyl(.05,.05,2,0x9aa5ad,-.9,1.4,0,8));
  bath.add(sph(.16,0xc9ced4,-.9,2.45,0));
  const kitchen=new THREE.Group(); kitchen.position.set(5.5,0,-3.4); houseGroup.add(kitchen);
  kitchen.add(box(2.6,.95,.9,0xe8e2d4,0,.48,0));
  kitchen.add(box(2.7,.08,1,0x394852,0,1,0));
  kitchen.add(cyl(.3,.3,.12,0x222831,-.6,1.1,0,14));
  kitchen.add(cyl(.22,.22,.3,0xb8bec6,.55,1.2,0,12));
  // garage pad + fence + garden
  houseGroup.add(plane(5,6,regPBR(new THREE.MeshStandardMaterial({roughness:.94}),'asphalt',[4,4]),10.5,.015,-2));
  for(let x=-9;x<=9;x+=1.8){ if(Math.abs(x)<2.2) continue;
    houseGroup.add(box(.12,1,.12,0xf4f1e6,x,.5,-11)); }
  houseGroup.add(box(20,.1,.08,0xf4f1e6,0,.92,-11));
  for(let i=0;i<8;i++) houseGroup.add(sph(rand(.3,.5),0x3d7d35,-8.5+i*2.4,.4,-9.6,1,.75,1));
  owTree(houseGroup,-10,-6,1.15); owTree(houseGroup,10.5,3,1.05);
  owLamp(houseGroup,-3,-12); owLamp(houseGroup,3,-12);
  delete roof.userData.ov;
  houseRoof.traverse(o=>{ if(o.isMesh) delete o.userData.ov; });
  attachOverlay(houseGroup,houseGroup);
  ov(roof,34);
  houseRoof.children.forEach(o=>{ if(o.isMesh&&o!==roof) ov(o,26); });
  attachOverlay(houseRoof,houseGroup);
  furnitureGroup=new THREE.Group(); houseGroup.add(furnitureGroup);
  decorGrid=new THREE.GridHelper(14,28,0xffd23f,0xffffff);
  decorGrid.position.y=.22; decorGrid.scale.z=9/14;
  decorGrid.material.transparent=true; decorGrid.material.opacity=.35;
  decorGrid.visible=false; houseGroup.add(decorGrid);
  refreshFurniture();
  // colliders: walls with door gap
  addCollider(HOME_POS.x,HOME_POS.z+D/2,W/2,.35,0);
  addCollider(HOME_POS.x-W/2,HOME_POS.z,.35,D/2,0);
  addCollider(HOME_POS.x+W/2,HOME_POS.z,.35,D/2,0);
  addCollider(HOME_POS.x-4.3,HOME_POS.z-D/2,2.7,.35,0);
  addCollider(HOME_POS.x+4.3,HOME_POS.z-D/2,2.7,.35,0);
}
function playerInHouse(){
  return Math.abs(player.pos.x-HOME_POS.x)<7.4&&Math.abs(player.pos.z-HOME_POS.z)<5;
}
function sleepAtHome(){
  const earned=G.shiftEarned;
  G.day++; save.day=G.day; G.clockHour=6.2;
  save.needs.energy=100; save.needs.hunger=clamp(save.needs.hunger-18,5,100); save.needs.clean=clamp(save.needs.clean-10,0,100);
  const wages=payTeamWages();
  if(earned>=150000){ earn(25000,player.pos,'Target harian +'+fmt(25000),'tip'); territory(3); }
  save.bestShift=Math.max(save.bestShift,earned);
  G.shiftEarned=0; G.served=0; G.shiftTime=0; assignMission();
  save.hour=G.clockHour; persist(); applySky(); updateHUD();
  toast('Pagi hari ke-'+G.day+'. Pendapatan kemarin '+fmt(earned)+(wages?' • gaji tim -'+fmt(wages):''),5200);
  AudioSys.pop();
}
/* ---- decor mode (drone camera) ---- */
let decorSelectedType=null,decorSelectedId=null,decorDrag=null;
function openDecor(){
  G.decor=true; decorSelectedType=null; decorSelectedId=null;
  houseRoof.visible=false; decorGrid.visible=true;
  document.body.classList.add('decor-mode');
  $('decor').classList.remove('hidden');
  renderDecorCatalog(); updateDecorInfo();
  toast('Mode dekor: pilih furniture lalu ketuk lantai. Seret untuk geser.',4200);
}
function closeDecor(){
  G.decor=false; houseRoof.visible=true; decorGrid.visible=false;
  document.body.classList.remove('decor-mode');
  $('decor').classList.add('hidden'); persist();
}
function decorCamera(dt){
  const desired=V3(HOME_POS.x,17.5,HOME_POS.z+5.5);
  camPos.lerp(desired,1-Math.pow(.0005,dt));
  camLook.lerp(V3(HOME_POS.x,0,HOME_POS.z+1.8),1-Math.pow(.0005,dt));
  camera.position.copy(camPos); camera.lookAt(camLook);
  camera.fov=lerp(camera.fov,52,.05); camera.updateProjectionMatrix();
}
function renderDecorCatalog(){
  const list=$('decor-list'); list.innerHTML='';
  let lastCat='';
  for(const [type,f] of Object.entries(FURNITURE)){
    if(f.cat!==lastCat){ lastCat=f.cat;
      const h=document.createElement('div'); h.className='decor-cat'; h.textContent=f.cat; list.appendChild(h); }
    const b=document.createElement('button');
    b.className='decor-item'+(decorSelectedType===type?' sel':'');
    b.innerHTML='<b>'+f.name+'</b><small>'+fmt(f.price)+'</small>';
    b.onclick=()=>{ decorSelectedType=type; decorSelectedId=null; renderDecorCatalog(); updateDecorInfo(); AudioSys.pop(); };
    list.appendChild(b);
  }
}
function updateDecorInfo(){
  const el=$('decor-info'); if(!el) return;
  if(decorSelectedType){ const f=FURNITURE[decorSelectedType];
    el.textContent=f.w===0?('Ketuk tombol Terapkan untuk memasang '+f.name+' ('+fmt(f.price)+')')
      :('Ketuk lantai untuk menempatkan '+f.name+' ('+fmt(f.price)+') • Saldo '+fmt(save.money));
  } else if(decorSelectedId){ const item=save.home.items.find(i=>i.id===decorSelectedId);
    el.textContent=item?('Terpilih: '+FURNITURE[item.type].name+' — seret untuk geser, Putar/Hapus di bawah'):'';
  } else el.textContent='Pilih furniture dari katalog, atau ketuk furniture yang sudah ada. Saldo '+fmt(save.money);
  const apply=$('btn-decor-apply');
  if(apply) apply.style.display=decorSelectedType&&FURNITURE[decorSelectedType].w===0?'':'none';
}
function decorPlaceAt(local){
  const type=decorSelectedType; if(!type) return false;
  const f=FURNITURE[type];
  if(f.w===0) return false;
  if(save.money<f.price){ toast('Uang kurang untuk '+f.name); return false; }
  const x=clamp(Math.round(local.x*2)/2,-6.2,6.2), z=clamp(Math.round(local.z*2)/2,-3.7,3.7);
  if(decorOverlap(type,x,z,0,null)){ toast('Tempat itu bertabrakan dengan furniture lain'); return false; }
  save.money-=f.price;
  const item={id:'f'+Date.now()+randi(0,999),type,x,z,rot:0};
  save.home.items.push(item); refreshFurniture();
  decorSelectedId=item.id; decorSelectedType=null;
  persist(); updateHUD(); renderDecorCatalog(); updateDecorInfo();
  AudioSys.coin(false); toast(f.name+' terpasang di rumahmu');
  return true;
}
function decorOverlap(type,x,z,rot,ignoreId){
  const f=FURNITURE[type]; if(!f||f.w===0) return false;
  const swap=Math.abs(Math.sin(rot||0))>.7;
  const hw=(swap?f.d:f.w)/2, hd=(swap?f.w:f.d)/2;
  for(const item of save.home.items){
    if(item.id===ignoreId) continue;
    const of=FURNITURE[item.type]; if(!of||of.w===0||item.type==='karpet'||type==='karpet') continue;
    const oswap=Math.abs(Math.sin(item.rot||0))>.7;
    const ohw=(oswap?of.d:of.w)/2, ohd=(oswap?of.w:of.d)/2;
    if(Math.abs(x-item.x)<hw+ohw-.08&&Math.abs(z-item.z)<hd+ohd-.08) return true;
  }
  return false;
}
function decorApplyStyle(){
  const type=decorSelectedType; if(!type) return;
  const f=FURNITURE[type];
  if(save.money<f.price){ toast('Uang kurang untuk '+f.name); return; }
  save.money-=f.price;
  if(type==='wallpaper') save.home.wallpaper=(save.home.wallpaper+1)%WALLPAPERS.length;
  if(type==='lantai') save.home.floor=(save.home.floor+1)%FLOORS.length;
  applyHomeStyle(); persist(); updateHUD(); updateDecorInfo();
  AudioSys.coin(false); toast(f.name+' baru terpasang');
}
const _ray=new THREE.Raycaster(),_ndc=new THREE.Vector2();
function decorPointer(e,isDown){
  if(!G.decor) return false;
  _ndc.set((e.clientX/innerWidth)*2-1,-(e.clientY/innerHeight)*2+1);
  _ray.setFromCamera(_ndc,camera);
  const planeY=new THREE.Plane(V3(0,1,0),-.2);
  const hit=new THREE.Vector3();
  if(!_ray.ray.intersectPlane(planeY,hit)) return true;
  const local={x:hit.x-HOME_POS.x,z:hit.z-HOME_POS.z};
  if(isDown){
    // tap existing furniture?
    let best=null,bd=1e9;
    for(const item of save.home.items){
      const d=Math.hypot(local.x-item.x,local.z-item.z);
      if(d<bd){ bd=d; best=item; }
    }
    if(decorSelectedType&&FURNITURE[decorSelectedType].w>0){
      if(Math.abs(local.x)<7&&Math.abs(local.z)<4.5) decorPlaceAt(local);
      return true;
    }
    if(best&&bd<1.15){ decorSelectedId=best.id; decorDrag={id:best.id,dx:local.x-best.x,dz:local.z-best.z};
      updateDecorInfo(); }
    return true;
  }
  if(decorDrag){
    const item=save.home.items.find(i=>i.id===decorDrag.id);
    if(item){
      const nx=clamp(Math.round((local.x-decorDrag.dx)*2)/2,-6.2,6.2);
      const nz=clamp(Math.round((local.z-decorDrag.dz)*2)/2,-3.7,3.7);
      if(!decorOverlap(item.type,nx,nz,item.rot,item.id)){
        item.x=nx; item.z=nz;
        const m=furnitureMeshes.get(item.id);
        if(m) m.position.set(nx,0,nz);
      }
    }
    return true;
  }
  return true;
}

/* ---- choice dialog ---- */
let choiceCallback=null;
function showChoice(title,text,options){
  $('choice-title').textContent=title;
  $('choice-text').textContent=text;
  const box=$('choice-options'); box.innerHTML='';
  options.forEach((opt,i)=>{
    const b=document.createElement('button');
    b.className='choice-btn'+(opt.primary?' primary':'');
    b.innerHTML='<b>'+opt.label+'</b>'+(opt.desc?'<small>'+opt.desc+'</small>':'');
    b.onclick=()=>{ hideChoice(); AudioSys.pop(); if(opt.run) opt.run(); };
    box.appendChild(b);
  });
  $('choice').classList.remove('hidden');
  G.choiceOpen=true;
}
function hideChoice(){ $('choice').classList.add('hidden'); G.choiceOpen=false; }

/* ---- territory owners / story / team / viral ---- */
function ensureOwners(){
  for(const key of Object.keys(LOCATIONS)){
    if(!save.owners[key]) save.owners[key]={name:OWNER_NAMES[key],relation:key==='martbiru'?70:randi(15,45),owned:key==='martbiru'};
  }
}
function lapakOwned(key){ ensureOwners(); const o=save.owners[key]; return o.owned||o.relation>=60; }
function updateStory(dt){
  if(save.story.done||G.mode!=='play'||G.choiceOpen||G.decor||G.paused) return;
  const ch=STORY[save.story.chapter];
  if(!ch){ save.story.done=true; persist(); return; }
  if(G.storyShown===undefined||G.storyShown!==save.story.chapter){
    if(!G.storyPending){ G.storyPending=true;
      setTimeout(()=>{ G.storyPending=false;
        if(G.mode==='play'&&!G.choiceOpen&&!G.decor){ G.storyShown=save.story.chapter;
          showChoice(ch.title,ch.text,ch.choices.map(c=>({label:c.label,desc:c.desc,run:c.run}))); } },1600); }
    return;
  }
  if(ch.goal()){
    save.story.chapter++; G.storyShown=-1;
    earn(30000,player.pos,'Bab selesai +'+fmt(30000),'tip'); territory(3);
    if(save.story.chapter>=STORY.length){
      save.story.done=true;
      const ending=save.story.choice==='raja'?'RAJA LAPAK — semua lapak tunduk padamu.':'BOS PARKIR DERMAWAN — pelanggan dan karyawan menghormatimu.';
      setTimeout(()=>showChoice('Cerita Selesai','Kamu menamatkan perjalanan dari anak lapak. Ending: '+ending,
        [{label:'Lanjut bermain bebas',primary:true,run(){}}]),1200);
    } else toast('Bab cerita selesai! Lanjut: '+STORY[save.story.chapter].title,4600);
    persist();
  }
}
function ensureTeam(){
  while(save.team.length<save.upgrades.hire){
    save.team.push({name:TEAM_NAMES[save.team.length%TEAM_NAMES.length],
      trait:pick(TEAM_TRAITS),wage:40000,fatigue:randi(5,25),morale:randi(60,90),striking:false});
  }
  save.team.length=Math.min(save.team.length,save.upgrades.hire);
}
function payTeamWages(){
  ensureTeam();
  let total=0;
  for(let i=save.team.length-1;i>=0;i--){
    const t=save.team[i];
    t.fatigue=clamp(t.fatigue+rand(18,34),0,100);
    if(t.fatigue>92&&Math.random()<.4){
      if(Math.random()<.45){ toast(t.name+' kabur membawa uang setoran! Karyawan berkurang.',5200);
        save.team.splice(i,1); save.upgrades.hire=Math.max(0,save.upgrades.hire-1);
        save.money=Math.max(0,save.money-30000); syncEmployees(); continue; }
      t.striking=true; t.morale=clamp(t.morale-25,0,100);
      toast(t.name+' mogok kerja karena kelelahan! Istirahatkan timmu.',5200);
    } else if(t.striking&&t.fatigue<55){ t.striking=false; toast(t.name+' kembali bekerja.'); }
    if(t.striking) t.fatigue=clamp(t.fatigue-45,0,100);
    total+=t.wage;
  }
  if(total>0){ save.money=Math.max(0,save.money-total); persist(); updateHUD(); }
  return total;
}
function maybeViral(c){
  if(save.viral.lastDay===G.day||Math.random()<.45) return;
  save.viral.lastDay=G.day; save.viral.count++; persist();
  AudioSys.v4('npc-saingan',.7);
  showChoice('Direkam Pelanggan!',
    'Seorang pelanggan merekam keributan di lapak dan mengunggahnya. Video mulai viral. Apa yang kamu lakukan?',
    [{label:'Minta maaf di kolom komentar',desc:'Reputasi pulih, wilayah -2',run(){ changeRep(.5); territory(-2); toast('Netizen memaafkan. Lapak kembali tenang.'); }},
     {label:'Klarifikasi dengan bukti',desc:'Wilayah +4, reputasi +',run(){ changeRep(.25); territory(4); toast('Klarifikasimu dipercaya. Malah dapat pelanggan baru!'); }},
     {label:'Cuek saja',desc:'Berisiko: reputasi turun',run(){ changeRep(-.7); territory(-4); toast('Video makin viral. Reputasi lapak jatuh.'); }}]);
}
function showSystemsPanel(){
  ensureTeam(); ensureOwners();
  const owners=Object.entries(LOCATIONS).map(([k,L])=>{
    const o=save.owners[k];
    return L.name+': '+(lapakOwned(k)?'Wilayahmu':o.name+' (relasi '+Math.round(o.relation)+'%)');
  }).join(' • ');
  const team=save.team.length?save.team.map(t=>t.name+' ('+t.trait+', lelah '+Math.round(t.fatigue)+'%, moral '+Math.round(t.morale)+'%, gaji '+fmt(t.wage)+'/hari'+(t.striking?', MOGOK':'')+')').join(' • ')
    :'Belum ada karyawan. Rekrut di menu upgrade.';
  const ch=STORY[save.story.chapter];
  showChoice('Cerita, Wilayah & Tim',
    (save.story.done?'Cerita tamat. Bermain bebas.':'Cerita: '+(ch?ch.title:'-'))+
    ' | Kebutuhan — Energi '+Math.round(save.needs.energy)+'% • Lapar '+Math.round(100-save.needs.hunger)+'% • Bersih '+Math.round(save.needs.clean)+'%'+
    ' | Wilayah: '+owners+' | Tim: '+team,
    [{label:'Tutup',primary:true,run(){}}]);
}

/* ---- lapak dekor ---- */
let lapakDekorGroup=null;
function refreshLapakDekor(){
  if(lapakDekorGroup){ scene.remove(lapakDekorGroup); lapakDekorGroup=null; }
  const lv=save.upgrades.lapakdekor; if(!lv) return;
  const st=activeSite();
  lapakDekorGroup=new THREE.Group();
  lapakDekorGroup.position.set(st.x,0,st.z); lapakDekorGroup.rotation.y=st.rot;
  scene.add(lapakDekorGroup);
  const cols=[0xe33b3b,0xffc93e,0x2e9be6,0x37d67a,0xff7a1a];
  for(let row=0;row<lv;row++){
    const z=-4.6+row*8;
    for(let i=0;i<22;i++){ const x=-26+i*2.45;
      const f=box(.6,.82,.03,cols[(i+row)%5],x,4.5-Math.sin(i/21*Math.PI)*.5,z);
      f.rotation.z=rand(-.1,.1); lapakDekorGroup.add(f); }
  }
  for(let i=0;i<lv*4;i++){ const x=-24+i*(48/Math.max(1,lv*4-1));
    lapakDekorGroup.add(cyl(.5,.4,.55,0xb0603c,x,.28,-5.9,12));
    lapakDekorGroup.add(sph(.55,0x4c8f3a,x,.92,-5.9,1,.78,1)); }
  for(let i=0;i<lv*6;i++){ const x=-25+i*(50/Math.max(1,lv*6-1));
    const bulb=sph(.13,new THREE.MeshStandardMaterial({color:0xfff2cf,emissive:0xffd98a,emissiveIntensity:.4}),x,3.6,14.8);
    lapakDekorGroup.add(bulb); lampBulbs.push(bulb.material); }
}

/* ---- player motor ---- */
let playerMotor=null;
function buildPlayerMotor(){
  const mm=save.motorMod||{};
  playerMotor=makeVehicle('matic',{paint:mm.color,velg:mm.velg,
    sticker:['livery_ojek','livery_kurir','livery_taksi'][mm.sticker||0]});
  if(mm.exhaust&&playerMotor.body){ const tip=cyl(.085,.095,.34,mm.exhaust>1?0xffd23e:chromeMat,.19,.4,-.98,12);
    tip.rotation.x=Math.PI/2-.08; playerMotor.body.add(ov(tip,30)); }
  if(mm.lamp&&playerMotor.headlight){ playerMotor.headlight.material.emissiveIntensity=2.4;
    const beam=new THREE.Mesh(new THREE.ConeGeometry(.55,3.2,14,1,true),
      new THREE.MeshBasicMaterial({color:0xfff2c4,transparent:true,opacity:.13,depthWrite:false,side:THREE.DoubleSide}));
    beam.position.set(0,.82,2.1); beam.rotation.x=-Math.PI/2+.12; playerMotor.group.add(beam); }
  playerMotor.group.position.set(HOME_POS.x+10.5,0,HOME_POS.z-2);
  playerMotor.group.rotation.y=Math.PI;
  if(playerMotor.stand) playerMotor.stand.rotation.z=0;
  if(playerMotor.lean) playerMotor.lean.rotation.z=.075;
  scene.add(playerMotor.group);
}
function updateRiding(dt){
  if(!G.riding||!playerMotor) return;
  playerMotor.group.position.copy(player.pos);
  playerMotor.group.rotation.y=player.heading;
  if(playerMotor.lean) playerMotor.lean.rotation.z=clamp(-(player.turnRate||0)*player.speed*.02,-.4,.4);
  for(const w of playerMotor.wheels) w.userData.spinner.rotation.z-=player.speed*dt/(playerMotor.wheelRadius||.3);
  if(playerMotor.steer) playerMotor.steer.rotation.y=clamp((player.turnRate||0)*.35,-.5,.5);
  player.human.group.position.copy(player.pos);
  player.human.group.position.y=.06;
  poseRider(player.human,'matic',{footDown:player.speed<1.2?1:0,
    steer:playerMotor.steer?playerMotor.steer.rotation.y:0});
}
function toggleRide(){
  if(G.riding){
    G.riding=false;
    player.pos.x+=Math.cos(player.heading)*1.1;
    player.pos.z-=Math.sin(player.heading)*1.1;
    player.human.group.position.copy(player.pos); player.human.group.position.y=0;
    standingPose(player.human);
    toast('Turun dari motor.');
    return true;
  }
  if(!playerMotor) return false;
  const d=player.pos.distanceTo(playerMotor.group.position);
  if(d>3.2) return false;
  if(!save.upgrades.motor){
    showChoice('Motor Player','Motor ini terkunci. Beli upgrade Motor Player di menu upgrade untuk keliling kota naik motor.',
      [{label:'Mengerti',primary:true,run(){}}]);
    return true;
  }
  G.riding=true;
  player.pos.copy(playerMotor.group.position);
  player.heading=playerMotor.group.rotation.y;
  G.camYaw=player.heading+Math.PI;
  AudioSys.engineFile('matic'); AudioSys.engine(1.1);
  toast('Naik motor! Joystick untuk jalan, TAGIH untuk turun di dekat tujuan.');
  return true;
}

/* ---- interact dispatch ---- */
function nearestZoneGate(){
  let best=null,bd=1e9;
  for(const [key,st] of Object.entries(LOT_SITES)){
    const gate=lotPoint(0,13.5,0,st);
    const d=Math.hypot(player.pos.x-gate.x,player.pos.z-gate.z);
    if(d<bd){ bd=d; best={key,gate,d}; }
  }
  return bd<5?best:null;
}
function v5Interact(){
  if(G.decor||G.choiceOpen) return true;
  if(typeof v6Interact==='function'&&v6Interact()) return true;
  if(nearestCollectable()) return false; // tagih selalu prioritas
  // house interactions
  if(playerInHouse()){
    showChoice('Rumahku',
      'Energi '+Math.round(save.needs.energy)+'% • Lapar '+Math.round(100-save.needs.hunger)+'% • Bersih '+Math.round(save.needs.clean)+'% • Hari ke-'+G.day+' '+String(Math.floor(G.clockHour)).padStart(2,'0')+':'+String(Math.floor((G.clockHour%1)*60)).padStart(2,'0'),
      [{label:'Tidur sampai pagi',desc:'Hari +1, energi penuh',primary:true,run(){ sleepAtHome(); }},
       {label:'Makan (Rp25.000)',desc:'Perut kenyang',run(){ if(save.money>=25000){ save.money-=25000; save.needs.hunger=100; persist(); updateHUD(); toast('Makan nasi padang di rumah. Kenyang!'); } else toast('Uang kurang untuk makan.'); }},
       {label:'Mandi',desc:'Badan segar, reputasi +',run(){ save.needs.clean=100; changeRep(.1); persist(); toast('Segar! Siap jaga lapak lagi.'); }},
       {label:'Mode Dekor Rumah',desc:'Kamera drone dari atas',run(){ openDecor(); }},
       {label:'Kantor Bos Parkir',desc:'Harga, jadwal, keamanan, bisnis, ekspansi',run(){ if(typeof v6BosPanel==='function') v6BosPanel(); }},
       {label:'Keluar rumah',run(){ player.pos.set(HOME_POS.x,0,HOME_POS.z-8); }}]);
    return true;
  }
  const nearHome=Math.hypot(player.pos.x-HOME_POS.x,player.pos.z-(HOME_POS.z-7))<5;
  if(nearHome){
    showChoice('Rumahku','Rumah kecilmu di kawasan selatan. Istirahat, dekor, dan simpan hasil kerja kerasmu di sini.',
      [{label:'Masuk rumah',primary:true,run(){ player.pos.set(HOME_POS.x,0,HOME_POS.z-2.5); player.heading=0; }},
       {label:'Mode Dekor Rumah',desc:'Kamera drone dari atas',run(){ openDecor(); }},
       {label:'Nanti saja',run(){}}]);
    return true;
  }
  if(G.riding) return toggleRide();
  if(playerMotor&&player.pos.distanceTo(playerMotor.group.position)<3.2) return (typeof v6MotorMenu==='function'?v6MotorMenu():toggleRide());
  const gate=nearestZoneGate();
  if(gate&&gate.key!==save.location){
    const L=LOCATIONS[gate.key]; ensureOwners();
    const o=save.owners[gate.key];
    if(lapakOwned(gate.key)){
      showChoice(L.name,'Lapak ini wilayahmu. Jaga di sini mulai sekarang?',
        [{label:'Jaga lapak ini',primary:true,run(){ switchLapak(gate.key); }},
         {label:'Nanti saja',run(){}}]);
    } else {
      showChoice(L.name+' — wilayah '+o.name,
        'Relasi '+Math.round(o.relation)+'%. Lapak ini dikuasai '+o.name+'. Bagaimana caramu masuk?',
        [{label:'Negosiasi (Rp100.000)',desc:'Relasi +35%',run(){ if(save.money>=100000){ save.money-=100000; o.relation=clamp(o.relation+35,0,100); persist(); updateHUD();
            toast(lapakOwned(gate.key)?L.name+' sekarang wilayahmu!':'Relasi naik. '+o.name+' mulai percaya.'); if(lapakOwned(gate.key)) switchLapak(gate.key); } else toast('Uang kurang untuk negosiasi.'); }},
         {label:'Bayar setoran (Rp40.000)',desc:'Relasi +15%, boleh jaga hari ini',run(){ if(save.money>=40000){ save.money-=40000; o.relation=clamp(o.relation+15,0,100); persist(); updateHUD(); switchLapak(gate.key); } else toast('Uang kurang untuk setoran.'); }},
         {label:'Rebut wilayah!',desc:'Saingan datang, wilayah dipertaruhkan',run(){ territory(-3); switchLapak(gate.key); setTimeout(spawnRival,900); }},
         {label:'Pergi',run(){}}]);
    }
    return true;
  }
  if(gate&&gate.key===save.location&&!nearestCollectable()){
    showChoice(LOCATIONS[gate.key].name,'Kamu sedang menjaga lapak ini. Wilayah '+Math.round(save.career.territory)+'% • '+CAREER_RANKS[careerLevel()-1],
      [{label:'Lihat cerita, wilayah & tim',run(){ showSystemsPanel(); }},
       {label:'Buka upgrade',run(){ togglePause(true); }},
       {label:'Lanjut jaga',primary:true,run(){}}]);
    return true;
  }
  return false;
}
function switchLapak(key){
  for(const c of[...G.customers]) removeCustomer(c);
  for(const s of slots) s.taken=null;
  applyLocation(key); refreshLapakDekor();
  for(const e of G.employees){ e.home=lotPoint(rand(-14,14),rand(3,12));
    e.human.group.position.copy(lotPoint(rand(-8,8),rand(4,12))); e.target=null; }
  G.spawnTimer=.8;
  toast('Sekarang menjaga '+LOCATIONS[key].name+'. Pelanggan akan berdatangan.',4200);
  AudioSys.ambienceFile();
}
function updatePromptV5(){
  if(G.mode!=='play'||G.timing) return;
  const prompt=$('prompt');
  const near=nearestCollectable(5.5), fleeing=G.customers.find(c=>c.state==='flee');
  if(near||fleeing||G.customers.some(c=>c.state==='leaving-soon')) return; // core prompt handles these
  let text='';
  if(typeof v6Prompt==='function') text=v6Prompt();
  if(G.decor) text='';
  else if(playerInHouse()) text='TAGIH: ISTIRAHAT / DEKOR RUMAH';
  else if(Math.hypot(player.pos.x-HOME_POS.x,player.pos.z-(HOME_POS.z-7))<5) text='TAGIH: MASUK RUMAHKU';
  else if(G.riding) text='TAGIH: TURUN MOTOR';
  else if(!text&&playerMotor&&player.pos.distanceTo(playerMotor.group.position)<3.2) text='TAGIH: MOTOR / BENGKEL / BALAPAN';
  else { const gate=nearestZoneGate();
    if(gate) text=gate.key===save.location?'TAGIH: INFO LAPAK':'TAGIH: '+LOCATIONS[gate.key].name.toUpperCase(); }
  if(text){ if(prompt.textContent!==text) prompt.textContent=text; prompt.classList.remove('hidden'); }
  else prompt.classList.add('hidden');
}

/* ---- performance: auto quality + zone culling + metrics ---- */
function perfMetrics(){
  const info=renderer.info;
  let texBytes=0;
  for(const t of Object.values(AssetSys.textures)){
    if(t.image&&t.image.width) texBytes+=t.image.width*t.image.height*4*1.33;
  }
  return {drawCalls:info.render.calls,triangles:info.render.triangles,
    geometries:info.memory.geometries,textures:info.memory.textures,
    textureMB:+(texBytes/1048576).toFixed(1),fps:Math.round(fpsEMA),
    pixelRatio:+renderer.getPixelRatio().toFixed(2),graphics:save.graphics,autoScale:+G.autoScale.toFixed(2)};
}
function updateAutoQuality(dt){
  if(!save.autoQuality) return;
  G.perfTimer-=dt; if(G.perfTimer>0) return;
  G.perfTimer=2;
  const cap=Math.min(devicePixelRatio||1,graphicsProfile.pixelRatio);
  if(fpsEMA<24&&G.autoScale>.55){
    G.autoScale=Math.max(.55,G.autoScale-.14);
    renderer.setPixelRatio(Math.max(.45,cap*G.autoScale)); resize();
  } else if(fpsEMA>52&&G.autoScale<1){
    G.autoScale=Math.min(1,G.autoScale+.1);
    renderer.setPixelRatio(cap*G.autoScale); resize();
  }
}
let _v5FrameCount=0;
function v5Frame(dt,rawDt){
  _v5FrameCount++;
  if(typeof v6Frame==='function') v6Frame(dt);
  updateAutoQuality(dt);
  G.zoneTimer-=dt;
  if(G.zoneTimer<=0){ G.zoneTimer=.5; updateZoneVisibility(); updateOverlayVisibility(); }
  if(G.mode==='play'&&!G.paused&&!G.decor){
    updateRiding(dt);
    // employee fatigue/morale drift + striking employees idle
    ensureTeam();
    G.employees.forEach((e,i)=>{ const t=save.team[i]; if(t) e.striking=t.striking; });
    updatePromptV5();
    // midnight weird event
    if(G.clockHour>0.2&&G.clockHour<3&&Math.random()<dt*.004&&playerNearActiveLot()){
      toast('Tengah malam... pelanggan misterius datang tanpa suara.',4600);
      spawnCustomer(pick(['matic','bebek'])); AudioSys.v4('npc-saingan',.5);
    }
    // save clock periodically
    if(_v5FrameCount%600===0) persist();
  }
  if(G.mode==='menu'){ G.clockHour=(G.clockHour+dt*(24/900))%24; applySky(); }
}
/* striking employees don't collect */
const _origUpdateEmployees=updateEmployees;
updateEmployees=function(dt){
  const active=G.employees.filter(e=>!e.striking);
  const idle=G.employees.filter(e=>e.striking);
  for(const e of idle) animateHuman(e.human,dt,0);
  const saved=G.employees; G.employees=active;
  _origUpdateEmployees(dt);
  G.employees=saved;
};

/* ---- v5 init ---- */
ensureOwners(); ensureTeam();
registerDetailLOD(world);
buildHouse(); buildPlayerMotor(); refreshLapakDekor();
G.clockHour=save.hour||7; G.day=save.day||1; G.shiftLength=86400;
if(save.weather==='senja') save.weather='cerah';
if(save.weather==='malam'){ save.weather='cerah'; if(!save.hour) G.clockHour=20.5; }
G.weather=save.weather||'cerah';
applySky(); updateZoneVisibility(true);
canvas.addEventListener('pointerdown',e=>{ if(G.decor) decorPointer(e,true); });
canvas.addEventListener('pointermove',e=>{ if(G.decor&&decorDrag) decorPointer(e,false); });
canvas.addEventListener('pointerup',()=>{ if(decorDrag){ decorDrag=null; persist(); } });
$('btn-decor-close').onclick=closeDecor;
$('btn-decor-apply').onclick=decorApplyStyle;
$('btn-decor-rotate').onclick=()=>{
  const item=save.home.items.find(i=>i.id===decorSelectedId);
  if(item){ const nr=(item.rot||0)+Math.PI/4;
    if(!decorOverlap(item.type,item.x,item.z,nr,item.id)){ item.rot=nr;
      const m=furnitureMeshes.get(item.id); if(m)m.rotation.y=nr; persist(); }
    else toast('Tidak bisa diputar, bertabrakan'); }
  else toast('Pilih furniture dulu'); };
$('btn-decor-delete').onclick=()=>{
  const idx=save.home.items.findIndex(i=>i.id===decorSelectedId);
  if(idx>=0){ const item=save.home.items[idx];
    const refund=Math.round(FURNITURE[item.type].price*.5);
    save.home.items.splice(idx,1); save.money+=refund;
    decorSelectedId=null; refreshFurniture(); persist(); updateHUD(); updateDecorInfo();
    toast('Furniture dijual +'+fmt(refund)); }
  else toast('Pilih furniture dulu'); };
const _systemsBtn=$('btn-systems');
if(_systemsBtn) _systemsBtn.onclick=()=>{ togglePause(false); showSystemsPanel(); };
const _autoBtn=$('btn-auto-quality');
if(_autoBtn){ const sync=()=>_autoBtn.textContent='Auto Quality: '+(save.autoQuality?'Nyala':'Mati'); sync();
  _autoBtn.onclick=()=>{ save.autoQuality=!save.autoQuality; persist(); sync();
    if(!save.autoQuality){ G.autoScale=1; applyGraphics(save.graphics,false); } }; }


/* ================= v6.0.0 — 10 FITUR BARU ================= */
const V6_NAMES=['Pak Haji Rahman','Bu Sari Wulandari','Mas Dimas','Mbak Rina','Pak RT Amin','Bu Guru Lestari','Bang Ucok','Dek Kayyisa','Pak Sopir Bimo','Bu Warteg Ningsih','Mas Fajar','Mbak Adel'];
const V6_STORIES=[
  {need:'Anaknya sakit, dia buru-buru ke apotek. Bantu jagakan motornya dan antar sampai gerbang.',
   help:'Kamu mengantarnya sampai gerbang. Dia menangis haru.',reward:25000,rep:.4},
  {need:'Dompetnya ketinggalan di rumah. Dia janji balik lagi besok.',
   help:'Kamu membebaskan tarif hari ini. Besok dia datang membawa gorengan dan bayar dobel.',reward:30000,rep:.35},
  {need:'Dia baru kena PHK dan sedang melamar kerja di minimarket ini.',
   help:'Kamu menyemangatinya dan menunjukkan pintu HRD. Dia diterima!',reward:40000,rep:.45},
  {need:'Motornya hampir mogok, bensinnya habis di tengah jalan.',
   help:'Kamu mendorong motornya ke SPBU terdekat.',reward:20000,rep:.3},
  {need:'Dia langganan lama yang hafal jadwalmu. Hari ini dia ulang tahun.',
   help:'Kamu memberi parkir gratis + ucapan. Dia mentraktir kopi untuk timmu.',reward:35000,rep:.4},
];
const V6_BUSINESS={
  tambal:{name:'Tambal Ban',price:150000,income:9000,desc:'Pelanggan ban bocor mampir'},
  cuci:{name:'Cuci Motor',price:200000,income:12000,desc:'Motor kinclong, antrean ramai'},
  kopi:{name:'Warung Kopi',price:180000,income:11000,desc:'Kopi untuk yang menunggu'},
  jas:{name:'Jual Jas Hujan',price:100000,income:7000,desc:'Laris saat hujan'},
  helm:{name:'Penitipan Helm',price:80000,income:6000,desc:'Helm aman, pelanggan tenang'},
};
const V6_FESTIVALS={
  lebaran:{name:'Lebaran',desc:'Mudik! Kendaraan keluarga membanjiri lapak',target:300000},
  tahunbaru:{name:'Tahun Baru',desc:'Konvoi dan kembang api, lapak penuh semalaman',target:280000},
  konser:{name:'Konser Musik',desc:'Penonton konser parkir di mana-mana',target:260000},
  bola:{name:'Nobar Bola',desc:'Suporter datang berombongan',target:240000},
  pasarmalam:{name:'Pasar Malam',desc:'Pasar malam di seberang jalan',target:220000},
};
let v6TicketSeq=1000;
const V6={valet:null,incident:null,race:null,bizTimer:18,attackTimer:75,incidentTimer:55,
  storyTimer:40,festival:null,festivalDay:-1,cones:[],coneGroup:null,floodGroup:null,
  bizGroup:null,bizLoc:'',festGroup:null,lastDay:G.day,umbrellaGiven:new Set()};

function v6DecorateCustomer(c,opts={}){
  c.name=pick(V6_NAMES);
  c.ticket='KP-'+(++v6TicketSeq);
  c.payMethod=Math.random()<.45?'qris':'tunai';
  c.karcisPrinted=false;
  if(Math.random()<.14&&!opts.event){ c.story=pick(V6_STORIES); c.storyDone=false; }
  // 1) Valet Premium: sebagian mobil minta diparkirkan player
  if(c.veh.isCar&&c.slot&&!opts.event&&Math.random()<.2){
    c.valet=true;
    const st=LOT_SITES[c.lot||save.location];
    const fromLeft=c.veh.group.position.x<st.x;
    c.waypoints=[lotPoint(fromLeft?-26:26,13.8,0,st),lotPoint(fromLeft?-19:19,12.6,0,st)];
    c.wpIndex=0;
  }
}
function v6RecordPayment(amount){
  const c=G._payCtx; if(!c||c._payRecorded) return;
  c._payRecorded=true;
  if(c.payMethod==='qris'){ save.stats.qris++; toast('QRIS terbayar '+fmt(amount)+' • karcis '+c.ticket,2400); }
  else save.stats.tunai++;
  persist();
}
function v6RecordFlee(c){ if(!c._fleeRecorded){ c._fleeRecorded=true; save.stats.kabur++; persist(); } }
function v6SpeedMul(){
  let m=1;
  if(G.weather==='badai') m*=.78; else if(G.weather==='hujan') m*=.9; // jalan licin
  if(V6.floodGroup&&V6.floodGroup.visible){
    const st=activeSite(), lx=player.pos.x-st.x, lz=player.pos.z-st.z;
    if(lx>4&&lx<26&&lz>-2&&lz<11) m*=.55; // menerobos banjir
  }
  return m;
}

/* ---- 1) VALET PREMIUM ---- */
function v6ValetActive(){ return !!V6.valet; }
function v6StartValet(c){
  const slot=c.slot; if(!slot){ toast('Tidak ada slot kosong untuk valet.'); return; }
  V6.valet={c,t:0,hits:0,hitCool:0,speed:0};
  c.state='valet-drive'; c.marker.visible=false;
  const st=LOT_SITES[c.lot||save.location];
  const target=lotPoint(slot.x,slot.z,0,st);
  if(!V6.slotRing){ V6.slotRing=ringMarker(0x37d67a); V6.slotRing.scale.set(2.4,2.4,1); scene.add(V6.slotRing); }
  V6.slotRing.position.set(target.x,.05,target.z); V6.slotRing.visible=true;
  // cone sempit di sudut slot
  v6ClearValetCones();
  for(const [dx,dz] of[[-1.7,-2.6],[1.7,-2.6],[-1.7,2.6],[1.7,2.6]]){
    const cone=v6MakeCone(); const p=lotPoint(slot.x+dx,slot.z+dz,0,st);
    cone.position.copy(p); scene.add(cone); V6.valetCones.push(cone);
  }
  player.pos.copy(c.veh.group.position); player.heading=c.heading;
  G.camYaw=c.heading+Math.PI;
  toast('VALET: kemudikan mobil ke slot hijau. Joystick jalan, TAGIH saat sudah rapi di slot!',5200);
  AudioSys.engineFile(c.type.kind);
}
function v6ClearValetCones(){ if(!V6.valetCones) V6.valetCones=[];
  for(const m of V6.valetCones) scene.remove(m); V6.valetCones=[]; }
function v6MakeCone(){
  const g=new THREE.Group();
  g.add(ov(cyl(.03,.3,.72,0xff7a1a,0,.36,0,12),34));
  g.add(cyl(.17,.22,.16,0xf4f1e6,0,.4,0,12));
  g.add(box(.52,.06,.52,0x2b2f36,0,.03,0));
  attachOverlay(g,g);
  return g;
}
function v6ValetDrive(dt){
  const V=V6.valet,c=V.c; V.t+=dt; V.hitCool-=dt;
  let ix=joyVec.x,iz=joyVec.y;
  if(keys.KeyW||keys.ArrowUp) iz-=1; if(keys.KeyS||keys.ArrowDown) iz+=1;
  if(keys.KeyA||keys.ArrowLeft) ix-=1; if(keys.KeyD||keys.ArrowRight) ix+=1;
  const slippery=G.weather==='badai'?.6:G.weather==='hujan'?.8:1;
  const targetSpeed=clamp(-iz,-1,1)*(iz<0?6.5:3.2);
  V.speed=lerp(V.speed,targetSpeed,1-Math.pow(.02,dt*slippery));
  if(Math.abs(V.speed)>.15) c.heading+=ix*dt*1.15*Math.sign(V.speed)*clamp(Math.abs(V.speed)/3,.3,1);
  c.speed=Math.abs(V.speed); c.gear=V.speed<0?-1:1; c.steer=ix*.5; c.accel=(targetSpeed-V.speed)*2;
  const pos=c.veh.group.position;
  pos.x+=Math.sin(c.heading)*V.speed*dt;
  pos.z+=Math.cos(c.heading)*V.speed*dt;
  pos.x=clamp(pos.x,-188,188); pos.z=clamp(pos.z,-28,116);
  // tabrakan dengan kendaraan lain / cone
  const before=pos.clone();
  resolveVehicleColliders(pos,.95,c);
  if(typeof resolveStaticColliders==='function') resolveStaticColliders(pos,.95);
  if(before.distanceTo(pos)>.12&&Math.abs(V.speed)>1&&V.hitCool<=0){
    V.hits++; V.hitCool=1.2; V.speed*=.25;
    floater(pos,'NABRAK!','bad'); AudioSys.screech(); changeRep(-.15);
    toast('Mobil pelanggan menyenggol! Penalti valet bertambah.');
  }
  player.pos.copy(pos); player.heading=c.heading; player.speed=Math.abs(V.speed);
  player.human.group.position.copy(pos); player.human.group.position.y=.1;
  player.human.group.rotation.y=c.heading; poseDriving(player.human);
  updateVehicleVisual(c,dt);
}
function v6FinishValet(){
  const V=V6.valet,c=V.c,slot=c.slot;
  const st=LOT_SITES[c.lot||save.location];
  const target=lotPoint(slot.x,slot.z,0,st);
  const pos=c.veh.group.position;
  const dist=Math.hypot(pos.x-target.x,pos.z-target.z);
  let ang=Math.abs(angleDiff(c.heading,lotHeading(Math.PI,st)));
  ang=Math.min(ang,Math.abs(Math.PI-ang));
  if(dist>2.6){ toast('Belum masuk slot hijau. Parkirkan dulu di lingkaran hijau!'); return true; }
  const neat=clamp(100-dist*26-ang*38,5,100);
  const fast=clamp(100-Math.max(0,V.t-18)*2.2,20,100);
  const score=Math.round(neat*.7+fast*.3)-V.hits*18;
  const tip=Math.max(0,Math.round((score>82?45000:score>62?28000:score>42?14000:4000)/500)*500);
  const penalty=V.hits*12000;
  c.heading=lotHeading(Math.PI,st);
  pos.copy(target); c.speed=0; c.gear=1;
  V6.valet=null; if(V6.slotRing) V6.slotRing.visible=false; v6ClearValetCones();
  player.pos.set(pos.x+2.2,0,pos.z+1.4); player.human.group.position.copy(player.pos);
  player.human.group.position.y=0; standingPose(player.human);
  save.stats.valet++;
  if(tip>0) earn(tip,pos,'VALET +'+fmt(tip),'tip');
  if(penalty>0){ save.money=Math.max(0,save.money-penalty); persist(); updateHUD(); }
  changeRep(score>62?.3:score>42?.08:-.25);
  toast('Valet selesai! Kerapian '+Math.round(neat)+' • Kecepatan '+Math.round(fast)+
    ' • Tabrakan '+V.hits+'x • Tip '+fmt(tip)+(penalty?' • Penalti '+fmt(penalty):''),5600);
  AudioSys.coin(score>62);
  setState(c,'shopping'); c.shopTime=rand(10,18);
  if(c.veh.rider) c.veh.rider.group.visible=false;
  if(c.veh.passenger) c.veh.passenger.group.visible=false;
  return true;
}

/* ---- 3) CUACA EKSTREM: banjir + cone tumbang ---- */
function v6BuildWeatherProps(){
  if(V6.coneGroup) return;
  V6.coneGroup=new THREE.Group(); scene.add(V6.coneGroup);
  for(let i=0;i<7;i++){ const cone=v6MakeCone(); V6.coneGroup.add(cone);
    V6.cones.push({mesh:cone,fall:0,dir:rand(-1,1)}); }
  V6.floodGroup=new THREE.Group(); scene.add(V6.floodGroup);
  const waterMat=new THREE.MeshPhysicalMaterial({color:0x2e6b8a,roughness:.08,metalness:.1,
    transparent:true,opacity:.72,clearcoat:1,envMapIntensity:1.4});
  const flood=plane(24,13,waterMat,15,.07,4.5); V6.floodGroup.add(flood);
  const flood2=plane(16,7,waterMat,18,.06,13); V6.floodGroup.add(flood2);
  for(let i=0;i<14;i++){ const rip=new THREE.Mesh(new THREE.RingGeometry(rand(.3,.8),rand(.85,1.15),20),
      new THREE.MeshBasicMaterial({color:0xbfe3f2,transparent:true,opacity:.35,depthWrite:false}));
    rip.rotation.x=-Math.PI/2; rip.position.set(rand(5,25),.1,rand(-1,10)); V6.floodGroup.add(rip); }
  V6.floodGroup.visible=false;
  v6PlaceWeatherProps();
}
function v6PlaceWeatherProps(){
  const st=activeSite();
  if(V6.coneGroup){ V6.coneGroup.position.set(st.x,0,st.z); V6.coneGroup.rotation.y=st.rot; }
  if(V6.floodGroup){ V6.floodGroup.position.set(st.x,0,st.z); V6.floodGroup.rotation.y=st.rot; }
  const spots=[[-24,13],[-16,14.5],[-6,14.8],[4,14.8],[14,14.5],[24,13],[0,15.6]];
  V6.cones.forEach((c,i)=>{ c.mesh.position.set(spots[i][0],0,spots[i][1]); });
}
function v6UpdateWeather(dt){
  v6BuildWeatherProps();
  if(V6._weatherLoc!==save.location){ V6._weatherLoc=save.location; v6PlaceWeatherProps(); }
  const storm=G.weather==='badai';
  V6.floodGroup.visible=storm;
  for(const s of slots) s.flooded=storm&&s.x>4;
  for(const c of V6.cones){
    const target=storm?1:0;
    c.fall=lerp(c.fall,target,1-Math.pow(.05,dt));
    c.mesh.rotation.z=c.fall*1.45*c.dir;
    c.mesh.position.y=c.fall*.16;
    if(storm&&Math.random()<dt*.25) c.dir=rand(-1,1);
  }
  if(storm&&!V6._stormToast){ V6._stormToast=true;
    toast('HUJAN DERAS! Jalan licin, sebagian lapak banjir, cone beterbangan. Slot kanan tertutup!',5600); }
  if(!storm) V6._stormToast=false;
}

/* ---- 4) KEJADIAN JALANAN ---- */
const V6_INCIDENTS=[
  {kind:'kecelakaan',title:'Kecelakaan Kecil',text:'Dua motor bersenggolan di depan lapak. Pengendaranya jatuh tapi sadar.',
   help:'Kamu menolong, mengatur lalu lintas, dan memanggil ambulans.',reward:30000,rep:.45,money:'Kamu fokus menagih. Orang-orang merekam kamu yang cuek.'},
  {kind:'mogok',title:'Motor Mogok',text:'Motor pelanggan mogok tepat di gerbang, menghalangi jalan masuk.',
   help:'Kamu membantu mendorong dan mengecek busi. Motor menyala lagi!',reward:22000,rep:.3,money:'Kamu membiarkannya. Antrean masuk lapak jadi macet.'},
  {kind:'banbocor',title:'Ban Bocor',text:'Ban motor pelanggan kempes total. Dia tidak punya uang tunai.',
   help:'Kamu menambal bannya (atau mengantar ke tambal ban).',reward:18000,rep:.3,money:'Kamu menyuruhnya pergi. Dia mendorong motornya jauh-jauh.'},
  {kind:'kunci',title:'Kunci Hilang',text:'Pelanggan panik: kunci motornya hilang entah di mana.',
   help:'Kamu membantu mencari — ketemu di bawah jok motor sebelah!',reward:20000,rep:.35,money:'Kamu cuek. Dia menangis di lapakmu.'},
  {kind:'dompet',title:'Dompet Tertinggal',text:'Ada dompet tertinggal di atas jok motor pelanggan yang sudah pergi.',
   help:'Kamu menyimpan dan mengumumkannya. Pemiliknya kembali dan memberi imbalan.',reward:35000,rep:.5,money:'Kamu mengambil isinya. Hati-hati, CCTV minimarket merekam.'},
  {kind:'anak',title:'Anak Hilang',text:'Seorang anak kecil menangis, terpisah dari ibunya di keramaian.',
   help:'Kamu menenangkannya dan mengumumkan lewat pengeras suara. Ibunya datang berlari!',reward:40000,rep:.6,money:'Kamu membiarkannya. Petugas menegurmu.'},
];
function v6SpawnIncident(forceIdx){
  if(V6.incident||G.mode!=='play') return null;
  const def=V6_INCIDENTS[forceIdx??randi(0,V6_INCIDENTS.length-1)];
  const st=activeSite();
  const human=makeHuman({bag:Math.random()<.5});
  const pos=lotPoint(rand(-16,16),15.2,0,st);
  human.group.position.copy(pos); scene.add(human.group);
  let veh=null;
  if(['kecelakaan','mogok','banbocor'].includes(def.kind)){
    veh=makeVehicle(pick(['matic','bebek']));
    veh.group.position.copy(pos).add(V3(1.6,0,.6));
    veh.group.rotation.y=rand(0,6.28);
    if(def.kind==='kecelakaan'&&veh.lean) veh.lean.rotation.z=.5;
    if(veh.rider) veh.rider.group.visible=false;
    scene.add(veh.group);
  }
  const ring=ringMarker(0xffa51f); ring.position.set(pos.x,.05,pos.z); ring.scale.set(1.8,1.8,1);
  scene.add(ring);
  V6.incident={def,human,veh,ring,pos,t:0};
  toast('KEJADIAN: '+def.title+' di depan lapak! Dekati dan tekan TAGIH.',5200);
  AudioSys.whistle();
  return def.kind;
}
function v6ResolveIncident(help){
  const inc=V6.incident; if(!inc) return;
  const def=inc.def;
  if(help){
    save.stats.helped++;
    earn(def.reward,inc.pos,'DIBANTU +'+fmt(def.reward),'tip');
    changeRep(def.rep); territory(2);
    toast(def.help+' Imbalan '+fmt(def.reward),5600);
    AudioSys.coin(true);
  } else {
    const gain=randi(10,30)*1000;
    earn(gain,inc.pos,'+'+fmt(gain),'bad');
    changeRep(-.45); territory(-3);
    toast(def.money+' Kamu tetap dapat '+fmt(gain)+' dari tagihan lain.',5600);
    AudioSys.fail();
  }
  persist();
  scene.remove(inc.human.group,inc.ring);
  if(inc.veh) scene.remove(inc.veh.group);
  V6.incident=null;
}

/* ---- 5) BENGKEL + BALAPAN ---- */
function v6MotorMenu(){
  if(!save.upgrades.motor) return toggleRide();
  showChoice('Motor Player','Motor matic kesayanganmu. Mesin level '+(save.motorMod.engine||0)+
    ' • Menang balapan: '+save.stats.raceWins+'x',
    [{label:'Naik motor',primary:true,run(){ toggleRide(); }},
     {label:'Bengkel Modifikasi',desc:'Warna, velg, knalpot, lampu, stiker, mesin',run(){ v6BengkelPanel(); }},
     {label:'Balapan Antarlapak',desc:'Ke lapak tujuan lalu kembali, lawan waktu',run(){ v6StartRace(); }},
     {label:'Nanti saja',run(){}}]);
  return true;
}
function v6RebuildPlayerMotor(){
  if(!playerMotor) return;
  const pos=playerMotor.group.position.clone(), rot=playerMotor.group.rotation.y;
  scene.remove(playerMotor.group);
  buildPlayerMotor();
  playerMotor.group.position.copy(pos); playerMotor.group.rotation.y=rot;
}
function v6BengkelPanel(){
  const mm=save.motorMod;
  const buy=(label,price,apply)=>({label:label+' — '+fmt(price),
    desc:save.money>=price?'Saldo cukup':'Saldo kurang',
    run(){ if(save.money<price){ toast('Uang kurang. Saldo '+fmt(save.money)); return; }
      save.money-=price; apply(); persist(); updateHUD(); v6RebuildPlayerMotor();
      toast('Modifikasi terpasang!'); AudioSys.coin(false); v6BengkelPanel(); }});
  showChoice('Bengkel Modifikasi','Saldo '+fmt(save.money)+' • Mesin lv '+mm.engine+
    ' • Knalpot lv '+mm.exhaust+' • Lampu lv '+mm.lamp,
    [buy('Cat Merah Sport',60000,()=>mm.color=0xe33b3b),
     buy('Cat Biru Metalik',60000,()=>mm.color=0x2e9be6),
     buy('Cat Hitam Doff',60000,()=>mm.color=0x222831),
     buy('Cat Hijau Toska',60000,()=>mm.color=0x1e9e52),
     buy('Velg Emas',90000,()=>mm.velg=0xf5c542),
     buy('Velg Chrome',90000,()=>mm.velg=0xe8ecf0),
     buy('Knalpot Racing',120000,()=>mm.exhaust=Math.min(2,mm.exhaust+1)),
     buy('Lampu LED Terang',80000,()=>mm.lamp=Math.min(2,mm.lamp+1)),
     buy('Stiker Livery Baru',50000,()=>mm.sticker=((mm.sticker||0)+1)%3),
     buy('Upgrade Mesin',200000,()=>mm.engine=Math.min(3,mm.engine+1)),
     {label:'Selesai',primary:true,run(){}}]);
}
function v6StartRace(){
  if(V6.race){ toast('Balapan sedang berjalan!'); return; }
  const others=Object.keys(LOT_SITES).filter(k=>k!==save.location);
  const destKey=pick(others), st=LOT_SITES[destKey];
  const gate=lotPoint(0,13.5,0,st);
  V6.race={destKey,gate,phase:'pergi',t:0,par:75-(save.motorMod.engine||0)*7};
  if(!G.riding) toggleRide();
  toast('BALAPAN: ke gerbang '+LOCATIONS[destKey].name+' lalu kembali ke lapakmu! Target di bawah '+V6.race.par+' detik.',6200);
  AudioSys.whistle();
}
function v6UpdateRace(dt){
  const R=V6.race; if(!R) return;
  R.t+=dt;
  const target=R.phase==='pergi'?R.gate:lotPoint(0,13.5,0,activeSite());
  const d=Math.hypot(player.pos.x-target.x,player.pos.z-target.z);
  if(d<6){
    if(R.phase==='pergi'){ R.phase='pulang';
      toast('Sampai '+LOCATIONS[R.destKey].name+'! Sekarang kembali ke lapakmu. Waktu '+R.t.toFixed(1)+' detik!',4600);
      AudioSys.coin(false);
    } else {
      const win=R.t<=R.par;
      const prize=win?120000:30000;
      if(win) save.stats.raceWins++;
      earn(prize,player.pos,(win?'MENANG BALAPAN +':'Balapan selesai +')+fmt(prize),win?'tip':'');
      territory(win?5:1); changeRep(win?.25:.05);
      toast('Balapan selesai '+R.t.toFixed(1)+' detik (target '+R.par+'). '+
        (win?'Kamu menang! Hadiah ':'Hadiah hiburan ')+fmt(prize),6000);
      persist(); V6.race=null;
    }
  }
  if(R&&R.t>240){ toast('Balapan dibatalkan, kelamaan.'); V6.race=null; }
}

/* ---- 6) BISNIS SAMPINGAN ---- */
function v6RefreshBusinessProps(){
  if(V6.bizGroup){ scene.remove(V6.bizGroup); V6.bizGroup=null; }
  const owned=Object.entries(save.business).filter(([,lv])=>lv>0);
  if(!owned.length||!lapakOwned(save.location)) return;
  const st=activeSite();
  const g=new THREE.Group(); g.position.set(st.x,0,st.z); g.rotation.y=st.rot;
  scene.add(g); V6.bizGroup=g; V6.bizLoc=save.location;
  const cols={tambal:0x39424c,cuci:0x2e9be6,kopi:0x8a5a2b,jas:0xffc93e,helm:0x37d67a};
  owned.forEach(([key,lv],i)=>{
    const x=-25+i*5.2, stall=new THREE.Group(); stall.position.set(x,0,-6.2); g.add(stall);
    stall.add(ov(box(3.6,1.05,1.5,0xe8e2d4,0,.55,0),26));
    const canopy=ov(box(4,.12,2.2,cols[key],0,2.5,0),26); canopy.rotation.x=.14; stall.add(canopy);
    for(const dx of[-1.8,1.8]) stall.add(cyl(.06,.06,2.5,0x3c4650,dx,1.25,.9,8));
    const sign=box(3.2,.62,.08,new THREE.MeshStandardMaterial({
      map:bannerTex(V6_BUSINESS[key].name.toUpperCase(),'#222831','#ffd23e'),roughness:.55}),0,2.05,.78);
    stall.add(sign);
    if(key==='helm') for(let h=0;h<4;h++) stall.add(sph(.24,pick([0xe33b3b,0x2e9be6,0xf4f1e6,0xffc93e]),-1.2+h*.8,1.32,0,1,.85,1));
    if(key==='kopi') for(let h=0;h<3;h++) stall.add(cyl(.14,.11,.24,0xf4f1e6,-.8+h*.8,1.2,.3,10));
    if(key==='tambal'){ const tire=new THREE.Mesh(new THREE.TorusGeometry(.42,.16,10,22),tireMat);
      tire.position.set(1.9,.45,.4); stall.add(ov(tire,36)); }
    if(key==='cuci') stall.add(cyl(.3,.36,.7,0x2e9be6,1.9,.35,.4,12));
    if(key==='jas') for(let h=0;h<3;h++) stall.add(box(.5,.8,.06,pick([0xffc93e,0x2e9be6,0xe33b3b]),-1+h,1.55,.7));
    attachOverlay(stall,stall);
  });
}
function v6BusinessIncome(dt){
  V6.bizTimer-=dt; if(V6.bizTimer>0) return;
  V6.bizTimer=20;
  let total=0; const parts=[];
  for(const [key,lv] of Object.entries(save.business)){
    if(!lv) continue;
    let inc=V6_BUSINESS[key].income*lv;
    if(key==='jas'&&(G.weather==='hujan'||G.weather==='badai')) inc*=2.6;
    if(key==='kopi'&&isNight()) inc*=1.7;
    if(V6.festival) inc*=1.6;
    total+=Math.round(inc/500)*500; parts.push(V6_BUSINESS[key].name);
  }
  if(total>0){ earn(total,player.pos,'Bisnis +'+fmt(total),'tip');
    toast('Pendapatan bisnis sampingan ('+parts.join(', ')+'): +'+fmt(total),4200); }
}
function v6BusinessPanel(){
  const opts=Object.entries(V6_BUSINESS).map(([key,b])=>{
    const lv=save.business[key], price=b.price*(lv+1);
    return {label:b.name+' lv '+lv+' → '+(lv+1)+' — '+fmt(price),
      desc:b.desc+' • pemasukan ~'+fmt(b.income*(lv+1))+'/20 dtk',
      run(){ if(!lapakOwned(save.location)){ toast('Bisnis hanya bisa dibuka di lapak yang kamu kuasai.'); return; }
        if(save.money<price){ toast('Uang kurang. Saldo '+fmt(save.money)); return; }
        save.money-=price; save.business[key]++; persist(); updateHUD();
        v6RefreshBusinessProps(); toast(b.name+' dibuka di '+LOCATIONS[save.location].name+'!');
        AudioSys.coin(true); v6BusinessPanel(); }};
  });
  opts.push({label:'Kembali',primary:true,run(){ v6BosPanel(); }});
  showChoice('Bisnis Sampingan','Saldo '+fmt(save.money)+' • Lapak aktif: '+LOCATIONS[save.location].name+
    (lapakOwned(save.location)?' (wilayahmu)':' (BUKAN wilayahmu — kuasai dulu)'),opts);
}

/* ---- 7) PEREBUTAN WILAYAH DINAMIS ---- */
function v6TerritoryAttack(forceKey){
  ensureOwners();
  const ownedKeys=Object.keys(LOCATIONS).filter(k=>lapakOwned(k)&&k!==save.location);
  const key=forceKey||(ownedKeys.length?pick(ownedKeys):null);
  if(!key) return null;
  const L=LOCATIONS[key];
  const guard=(save.upgrades.hire>0?1:0)+(save.security.camera?1:0)+(save.security.fence?1:0);
  if(guard>=2){
    territory(2);
    toast('Rival menyerang '+L.name+' saat kamu pergi, tapi karyawan/kamera/pagar menahan mereka. Wilayah aman!',6000);
    AudioSys.whistle(); return 'repelled';
  }
  showChoice('Lapak Diserang!',
    'Rival menyerang '+L.name+' saat kamu tidak di sana. Pertahananmu lemah (karyawan/kamera/pagar: '+guard+'/3).',
    [{label:'Duel pluit jarak jauh',desc:'Peluang menang dari pluit + reputasi',primary:true,run(){
        const chance=.45+save.upgrades.whistle*.09+G.rep*.05;
        if(Math.random()<chance){ territory(4); changeRep(.2);
          toast('Pluitmu menggelegar! Rival mundur dari '+L.name+'. Wilayah naik.'); AudioSys.whistle(); }
        else { territory(-9); save.owners[key].relation=clamp(save.owners[key].relation-18,0,100);
          toast('Kalah duel pluit. '+L.name+' diganggu rival, relasi turun.'); persist(); } }},
     {label:'Negosiasi (Rp60.000)',desc:'Rival pergi, relasi terjaga',run(){
        if(save.money>=60000){ save.money-=60000; persist(); updateHUD();
          toast('Negosiasi berhasil. '+L.name+' aman untuk sekarang.'); }
        else { territory(-7); toast('Uang kurang! Rival mengobrak-abrik '+L.name+'.'); } }},
     {label:'Biarkan saja',desc:'Wilayah turun besar',run(){
        territory(-12); save.owners[key].relation=clamp(save.owners[key].relation-25,0,100);
        persist(); toast(L.name+' kehilangan pelanggan. Wilayah turun.'); }}]);
  return 'attack';
}

/* ---- 9) FESTIVAL / HARI BESAR ---- */
function v6StartFestival(type){
  const f=V6_FESTIVALS[type]; if(!f) return null;
  V6.festival={type,...f}; V6.festivalDay=G.day;
  if(V6.festGroup) scene.remove(V6.festGroup);
  const st=activeSite();
  const g=new THREE.Group(); g.position.set(st.x,0,st.z); g.rotation.y=st.rot;
  scene.add(g); V6.festGroup=g;
  const cols=[0xe33b3b,0xffc93e,0x2e9be6,0x37d67a,0xe87aa1,0xff7a1a];
  for(let row=0;row<3;row++){ const z=-3+row*8;
    for(let i=0;i<24;i++){ const x=-27+i*2.35;
      const flag=box(.62,.85,.03,cols[(i+row)%6],x,4.9-Math.sin(i/23*Math.PI)*.7,z);
      flag.rotation.z=rand(-.12,.12); g.add(flag); } }
  for(let i=0;i<16;i++){ const x=-26+i*3.45;
    const bulb=sph(.15,new THREE.MeshStandardMaterial({color:0xfff2cf,emissive:pick(cols),emissiveIntensity:1.6}),x,3.9,14.6);
    g.add(bulb); lampBulbs.push(bulb.material); }
  const banner=box(11,1.5,.12,new THREE.MeshStandardMaterial({
    map:bannerTex(f.name.toUpperCase(),'#c81e2b','#ffffff'),roughness:.55}),0,6.4,13.8);
  g.add(ov(banner,26)); attachOverlay(g,g);
  toast('FESTIVAL '+f.name.toUpperCase()+'! '+f.desc+'. Target hari ini '+fmt(f.target)+', pelanggan membanjir!',6400);
  AudioSys.file('event-fanfare',{volume:.9});
  for(let i=0;i<5;i++) setTimeout(()=>{ if(G.mode==='play')
    spawnCustomer(pick(['luxury','mpv','angkot','matic','hatch'])); },i*1000);
  return type;
}
function v6CheckFestival(){
  if(G.day!==V6.lastDay){
    V6.lastDay=G.day;
    if(V6.festival&&V6.festivalDay!==G.day){ V6.festival=null;
      if(V6.festGroup){ scene.remove(V6.festGroup); V6.festGroup=null; }
      toast('Festival selesai. Lapak kembali normal.'); }
    const cycle=[null,null,'pasarmalam',null,'bola',null,'konser',null,'lebaran',null,'tahunbaru'];
    const type=cycle[G.day%cycle.length];
    if(type&&G.mode==='play') setTimeout(()=>v6StartFestival(type),2500);
  }
}

/* ---- 10) MODE BOS PARKIR ---- */
function v6BosPanel(){
  ensureOwners(); ensureTeam();
  const ownedCount=Object.keys(LOCATIONS).filter(k=>lapakOwned(k)).length;
  showChoice('Kantor Bos Parkir',
    'Pangkat '+CAREER_RANKS[careerLevel()-1]+' • Wilayah '+Math.round(save.career.territory)+
    '% • Lapak dikuasai '+ownedCount+'/6 • Ekspansi kota sebelah lv '+save.expansion+
    ' • Saldo '+fmt(save.money)+' • Statistik: tunai '+save.stats.tunai+' • QRIS '+save.stats.qris+
    ' • kabur '+save.stats.kabur+' • karcis '+save.stats.karcis+' • valet '+save.stats.valet+
    ' • dibantu '+save.stats.helped,
    [{label:'Atur harga parkir (sekarang x'+save.priceMul+')',desc:'Mahal = untung besar, pelanggan pelit kabur',run(){ v6PricePanel(); }},
     {label:'Jadwal karyawan ('+save.empSchedule+')',desc:'Pagi / malam / bergilir',run(){ v6SchedulePanel(); }},
     {label:'Keamanan lapak',desc:'Kamera '+save.security.camera+' • Pagar '+save.security.fence,run(){ v6SecurityPanel(); }},
     {label:'Bisnis sampingan',desc:'Tambal ban, cuci, kopi, jas hujan, helm',run(){ v6BusinessPanel(); }},
     {label:'Ekspansi kota sebelah lv '+save.expansion,desc:'Pendapatan pasif + wilayah',run(){ v6ExpansionPanel(); }},
     {label:'Adakan festival',desc:'Lebaran, konser, bola, pasar malam...',run(){ v6FestivalPanel(); }},
     {label:'Tutup',primary:true,run(){}}]);
}
function v6PricePanel(){
  const set=(mul,label)=>({label:label+' (x'+mul+')',
    desc:mul>1?'Tarif naik, risiko kabur naik':mul<1?'Tarif murah, pelanggan senang':'Tarif normal',
    run(){ save.priceMul=mul; persist(); toast('Harga parkir sekarang x'+mul+'. Berlaku untuk pelanggan baru.'); v6BosPanel(); }});
  showChoice('Atur Harga Parkir','Harga sekarang x'+save.priceMul,
    [set(.8,'Murah meriah'),set(1,'Normal'),set(1.25,'Premium'),set(1.5,'Sultan'),
     {label:'Kembali',primary:true,run(){ v6BosPanel(); }}]);
}
function v6SchedulePanel(){
  const set=(id,label,desc)=>({label,desc,run(){ save.empSchedule=id; persist();
    for(const t of save.team) t.fatigue=clamp(t.fatigue+(id==='bergilir'?-15:5),0,100);
    toast('Jadwal karyawan: '+label); v6BosPanel(); }});
  showChoice('Jadwal Karyawan','Jadwal sekarang: '+save.empSchedule+' • Karyawan: '+save.team.length,
    [set('pagi','Shift Pagi','Kuat di pagi-siang, lelah malam'),
     set('malam','Shift Malam','Kuat menjaga warkop & malam'),
     set('bergilir','Bergilir','Lelah berkurang, gaji tetap'),
     {label:'Kembali',primary:true,run(){ v6BosPanel(); }}]);
}
function v6SecurityPanel(){
  const buy=(key,name,price)=>({label:name+' — '+fmt(price),
    desc:save.security[key]?'Sudah terpasang':'Menahan serangan rival',
    run(){ if(save.security[key]){ toast(name+' sudah terpasang.'); return; }
      if(save.money<price){ toast('Uang kurang.'); return; }
      save.money-=price; save.security[key]=1; persist(); updateHUD();
      toast(name+' terpasang di semua lapakmu!'); AudioSys.coin(true); v6SecurityPanel(); }});
  showChoice('Keamanan Lapak','Kamera dan pagar menahan serangan rival saat kamu pergi. Saldo '+fmt(save.money),
    [buy('camera','Kamera CCTV',150000),buy('fence','Pagar Lapak',120000),
     {label:'Kembali',primary:true,run(){ v6BosPanel(); }}]);
}
function v6ExpansionPanel(){
  const price=400000*(save.expansion+1);
  showChoice('Ekspansi Kota Sebelah','Level '+save.expansion+' • Pendapatan pasif '+
    fmt(save.expansion*15000)+'/20 dtk • Saldo '+fmt(save.money),
    [{label:'Buka cabang kota sebelah — '+fmt(price),desc:'Pasif naik, wilayah +8',run(){
        if(save.money<price){ toast('Uang kurang. Butuh '+fmt(price)); return; }
        save.money-=price; save.expansion++; territory(8); persist(); updateHUD();
        toast('Cabang kota sebelah dibuka! Level '+save.expansion); AudioSys.coin(true); v6ExpansionPanel(); }},
     {label:'Kembali',primary:true,run(){ v6BosPanel(); }}]);
}
function v6FestivalPanel(){
  const opts=Object.entries(V6_FESTIVALS).map(([key,f])=>({
    label:'Festival '+f.name,desc:f.desc+' • target '+fmt(f.target),
    run(){ v6StartFestival(key); }}));
  opts.push({label:'Kembali',primary:true,run(){ v6BosPanel(); }});
  showChoice('Adakan Festival','Festival membuat lapak ramai dan bisnis sampingan laris.',opts);
}

/* ---- interact / prompt / frame ---- */
function v6NearestValet(){
  return G.customers.find(c=>c.state==='valet-wait'&&
    c.veh.group.position.distanceTo(player.pos)<4.6)||null;
}
function v6Interact(){
  if(V6.valet) return v6FinishValet();
  const valet=v6NearestValet();
  if(valet){ v6StartValet(valet); return true; }
  if(V6.incident&&player.pos.distanceTo(V6.incident.pos)<4.2){
    const def=V6.incident.def;
    showChoice(def.title,def.text,
      [{label:'Bantu dia',desc:'Reputasi +, imbalan mungkin',primary:true,run(){ v6ResolveIncident(true); }},
       {label:'Fokus cari uang',desc:'Dapat uang, reputasi turun',run(){ v6ResolveIncident(false); }}]);
    return true;
  }
  const near=nearestCollectable();
  if(near&&near.story&&!near.storyDone){
    const c=near;
    showChoice(c.name+' bercerita',c.story.need,
      [{label:'Bantu '+c.name,desc:'Hadiah & reputasi',primary:true,run(){
          c.storyDone=true; save.stats.helped++;
          earn(c.story.reward,c.veh.group.position,'DIBANTU +'+fmt(c.story.reward),'tip');
          changeRep(c.story.rep); territory(2); persist();
          toast(c.story.help,5600); AudioSys.coin(true);
          setTimeout(()=>{ if(G.customers.includes(c)&&!c.paid) startTiming(c); },600); }},
       {label:'Langsung tagih saja',desc:'Fokus uang',run(){ c.storyDone=true; startTiming(c); }}]);
    return true;
  }
  // payung saat hujan untuk pelanggan yang mau cabut
  if(near&&(G.weather==='hujan'||G.weather==='badai')&&!V6.umbrellaGiven.has(near.id)){
    V6.umbrellaGiven.add(near.id);
    const c=near;
    showChoice(c.name+' kehujanan','Hujan deras. '+c.name+' tidak bawa payung dan motornya jauh.',
      [{label:'Pinjamkan payung lapak',desc:'Tip + reputasi',primary:true,run(){
          earn(10000,c.veh.group.position,'PAYUNG +'+fmt(10000),'tip'); changeRep(.2);
          toast(c.name+' berterima kasih. Payung dikembalikan besok.');
          setTimeout(()=>{ if(G.customers.includes(c)&&!c.paid) startTiming(c); },600); }},
       {label:'Biarkan saja',desc:'Langsung tagih',run(){ startTiming(c); }}]);
    return true;
  }
  // cetak karcis untuk kendaraan terparkir/belanja di dekat player
  const parked=G.customers.find(c=>['shopping','parked'].includes(c.state)&&!c.karcisPrinted&&
    c.veh.group.position.distanceTo(player.pos)<3.4);
  if(parked&&!near){
    parked.karcisPrinted=true; save.stats.karcis++; persist();
    floater(parked.veh.group.position,'KARCIS '+parked.ticket,'tip');
    toast('Karcis '+parked.ticket+' dicetak untuk '+parked.name+' ('+parked.type.label+
      ', bayar '+(parked.payMethod==='qris'?'QRIS':'tunai')+').');
    changeRep(.03); AudioSys.pop();
    return true;
  }
  return false;
}
function v6Prompt(){
  if(V6.valet) return 'VALET: parkir di slot hijau, lalu TAGIH';
  if(v6NearestValet()) return 'TAGIH: VALET PREMIUM — parkirkan mobil pelanggan';
  if(V6.incident&&player.pos.distanceTo(V6.incident.pos)<6)
    return 'TAGIH: '+V6.incident.def.title.toUpperCase();
  if(V6.race) return 'BALAPAN: '+(V6.race.phase==='pergi'?'ke '+LOCATIONS[V6.race.destKey].name:'kembali ke lapakmu')+
    ' • '+V6.race.t.toFixed(0)+' dtk';
  return '';
}
function v6Frame(dt){
  if(G.mode!=='play'||G.paused) return;
  // valet arrival -> waiting
  for(const c of G.customers){
    if(c.valet&&c.state==='parked'){
      setState(c,'valet-wait'); c.speed=0;
      c.marker.visible=true; c.ring.visible=true;
      c.ring.material.color.set(0x37d67a);
      toast('VALET PREMIUM: '+c.name+' minta mobilnya diparkirkan. Dekati lalu TAGIH!',5200);
      AudioSys.horn(true);
    }
    if(c.state==='valet-wait'){ c.t+=dt;
      if(c.t>45&&!V6.valet){ c.valet=false; setState(c,'shopping'); c.shopTime=12;
        c.marker.visible=false; c.ring.visible=false;
        if(c.veh.rider) c.veh.rider.group.visible=false;
        toast(c.name+' bosan menunggu valet, parkir sendiri.'); } }
  }
  v6UpdateWeather(dt);
  v6UpdateRace(dt);
  v6BusinessIncome(dt);
  if(save.expansion>0){ V6.expTimer=(V6.expTimer||20)-dt;
    if(V6.expTimer<=0){ V6.expTimer=20;
      earn(save.expansion*15000,player.pos,'Kota sebelah +'+fmt(save.expansion*15000),'tip'); } }
  v6CheckFestival();
  // festival spawn boost
  if(V6.festival&&Math.random()<dt*.14&&playerNearActiveLot()&&
     G.customers.filter(c=>c.state!=='leave').length<graphicsProfile.maxCust+3)
    spawnCustomer(pick(['luxury','mpv','angkot','matic','hatch','ojek']));
  // kejadian jalanan berkala
  V6.incidentTimer-=dt;
  if(V6.incidentTimer<=0){ V6.incidentTimer=rand(70,130);
    if(!V6.incident&&playerNearActiveLot()&&Math.random()<.75) v6SpawnIncident(); }
  if(V6.incident){ V6.incident.t+=dt;
    const h=V6.incident.human;
    animateHuman(h,dt,0);
    h.group.rotation.y=Math.atan2(player.pos.x-h.group.position.x,player.pos.z-h.group.position.z);
    h.parts.armR.rotation.x=-2.4+Math.sin(G.time*6)*.35; // melambai minta tolong
    if(V6.incident.t>75){ toast('Kejadian di depan lapak selesai sendiri. Kamu melewatkannya.');
      scene.remove(h.group,V6.incident.ring);
      if(V6.incident.veh) scene.remove(V6.incident.veh.group);
      V6.incident=null; } }
  // serangan wilayah saat player jauh dari lapak yang dikuasai
  V6.attackTimer-=dt;
  if(V6.attackTimer<=0){ V6.attackTimer=rand(90,160);
    const st=activeSite();
    const far=Math.hypot(player.pos.x-st.x,player.pos.z-st.z)>55;
    if(far&&Math.random()<.7) v6TerritoryAttack(); }
  // pelanggan bercerita terjadwal
  V6.storyTimer-=dt;
  if(V6.storyTimer<=0){ V6.storyTimer=rand(80,140);
    if(playerNearActiveLot()){ const c=spawnCustomer(pick(['matic','bebek','hatch']));
      if(c&&!c.story){ c.story=pick(V6_STORIES); c.storyDone=false; } } }
  if(V6.bizLoc!==save.location) v6RefreshBusinessProps();
}
/* v6 init */
v6BuildWeatherProps();
v6RefreshBusinessProps();

animate();
window.__KP_BOOTED=true;

/* debug / QA hooks */
window.__game={G,save,player,applyOverlay,overlayEntries,V6,v6StartValet,v6FinishValet,v6SpawnIncident,v6ResolveIncident,v6StartFestival,v6TerritoryAttack,v6BosPanel,v6BusinessPanel,v6BengkelPanel,v6StartRace,v6MotorMenu,spawnCustomer,triggerEvent,setWeather,startShift,doInteract,doWhistle,applyGraphics,GRAPHICS_PROFILES,poseRider,driveAlong,startDriverWalk,updateDriverWalk,
  nearestCollectable,stopTiming,scene,camera,renderer,drawMinimap,AssetSys,AudioSys,loadPBRTextures,showIntro,applyLocation,resolveVehicleColliders,startExit,finishCustomer,spawnRival,spawnOfficer,renderShop,perfMetrics,resolveStaticColliders,applySky,openDecor,closeDecor,decorPlaceAt,switchLapak,showSystemsPanel,sleepAtHome,toggleRide,updateZoneVisibility,LOT_SITES,HOME_POS,FURNITURE,PERSONALITIES,STORY,refreshFurniture,decorApplyStyle,showChoice,hideChoice,
  debugMotor(kind='matic',phase='parked'){
    for(const c of[...G.customers]) removeCustomer(c);
    const c=spawnCustomer(kind); if(!c) return null;
    const slot=slots.reduce((best,sl)=>Math.abs(sl.x)+Math.abs(sl.z-2.2)<Math.abs(best.x)+Math.abs(best.z-2.2)?sl:best,slots[0]);
    if(c.slot)c.slot.taken=null; c.slot=slot; slot.taken=c;
    c.veh.group.position.set(slot.x,0,slot.z); c.heading=Math.PI; c.speed=0; c.steer=0; c.accel=0;
    if(phase==='arrive'){ c.veh.group.position.set(-19,0,20.4); c.heading=Math.PI/2; c.speed=6.5;
      c.waypoints=[V3(-9,0,20.4),V3(slot.x-4.5,0,13.6),V3(slot.x,0,slot.z+3.4),V3(slot.x,0,slot.z)]; c.wpIndex=0; setState(c,'arrive'); }
    else if(phase==='turn'){ c.veh.group.position.set(-6.2,0,13.2); c.heading=Math.PI/2; c.speed=4.2;
      c.waypoints=[V3(slot.x,0,slot.z+3.4),V3(slot.x,0,slot.z)]; c.wpIndex=0; setState(c,'arrive'); }
    else if(phase==='dismount'){ setState(c,'shopping'); startDriverWalk(c,true); }
    else if(phase==='mount'){ setState(c,'returning'); startDriverWalk(c,false); }
    else if(phase==='flee'){ c.marker.visible=true;c.ring.visible=true; startFlee(c); c.speed=4.5; }
    else { setState(c,'leaving-soon'); c.leaveTimer=30; c.marker.visible=true; c.ring.visible=true; }
    const pos=c.veh.group.position;
    const side=V3(Math.cos(c.heading),0,-Math.sin(c.heading));
    const fwd=V3(Math.sin(c.heading),0,Math.cos(c.heading));
    player.pos.copy(pos).addScaledVector(side,3.35).addScaledVector(fwd,-1.25);
    player.heading=Math.atan2(pos.x-player.pos.x,pos.z-player.pos.z);
    G.camYaw=Math.atan2(-side.x,-side.z); G.camPitch=.2;
    camPos.copy(player.pos).addScaledVector(side,5.2); camPos.y=2.35;
    camLook.set(pos.x,1,pos.z);
    updateVehicleVisual(c,.016);
    return {kind:c.type.kind,state:c.state,phase};
  },
  forceLeavingSoon(){ const c=G.customers.find(c=>c.state==='shopping'||c.state==='parked'||c.state==='arrive');
    if(!c) return null; if(c.driverWalk){ if(c.driverWalk.walkers)for(const w of c.driverWalk.walkers)scene.remove(w.human.group); c.driverWalk=null; }
    if(c.veh.rider) c.veh.rider.group.visible=true;
    c.state='leaving-soon'; c.leaveTimer=30; c.marker.visible=true; c.ring.visible=true;
    player.pos.set(c.veh.group.position.x+1.6,0,c.veh.group.position.z+1.6);
    return c.type.kind; }};
