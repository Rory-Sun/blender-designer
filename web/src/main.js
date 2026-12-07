import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {Sky} from 'three/addons/objects/Sky.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {createVegetation,prefetchForest,hillHeight,random,river,riverWidth} from './vegetation.js';
import {createCreek} from './water.js';
import {NatureAudio} from './audio.js';
import {createVillage} from './village.js';
import {createAnimals} from './animals.js';
import {createHabitat} from './habitat.js';
import {createNatureAssets,prefetchNature} from './nature-assets.js';
import {createAutumn} from './autumn.js';
import {lateTexture,startLateLoads} from './late.js';
import {createNight} from './night.js';

const $=id=>document.getElementById(id),canvas=$('world'),stage=$('stage'),params=new URLSearchParams(location.search),mobile=innerWidth<720;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const state={ready:false,selected:'overview',light:'sunset',motion:!reduced.matches,audio:false,frames:0,fps:0,error:null,quality:mobile?'balanced':'high',is3D:true};
let natureAssets,autumn,night;
let composer,renderer,controls,camera,scene,creek,animals,village,nature,sun,hemi,sky,environmentTarget,pmrem,transition=null,lightTransition=null,last=0,elapsed=0,lastRender=0,raf=0,disposed=false;
const time={value:0},wind={value:.7},clock={frames:0,time:0},pickables=[],raycaster=new THREE.Raycaster(),pointer=new THREE.Vector2(),v3=new THREE.Vector3(),audio=new NatureAudio();
const presets={
 overview:{position:[-5.7,2.85,12.8],target:[.5,1.2,-10.5]},
 bridge:{position:[-2.7,2.35,1.9],target:[2.63,.55,-5]},
 rice:{position:[-9.5,2.45,-3.0],target:[-5.2,.88,-14.8]},
 geese:{position:[-1.3,1.15,2.6],target:[2.0,-.15,-1.2]},
 village:{position:[2.5,2.9,-15.8],target:[6.8,2.25,-24.3]}
};
const details={overview:['溪畔秋日','拖动环绕 · 滚轮拉近 · 点击探索'],bridge:['溪上的石桥','石板上的苔痕，记录着日复一日的水声。'],rice:['风经过稻田','稻穗微微俯身，阳光落在叶尖。'],geese:['溪里的白鹅','三只白鹅顺着溪水慢慢地游，不时把头扎进水里找吃的。点一下水面，它们会游过来看看。'],village:['山脚的农舍','灰瓦、土墙与树影，是山村熟悉的颜色。点一下溪东收割过的田，撒把谷子喂鸡。']};
const hotspotDefs=[{id:'bridge',label:'石桥',pos:new THREE.Vector3(2.6,1.25,-5)},{id:'geese',label:'白鹅',pos:new THREE.Vector3(2,.6,-1.4)},{id:'village',label:'农舍',pos:new THREE.Vector3(5.3,3.55,-22.2)}];
const modes={sunset:{label:'暖夕',sun:0xffb86b,sky:0xcdb995,energy:3.6,hemi:.78,elevation:13,azimuth:258,exposure:.86,fog:.0085},day:{label:'晴日',sun:0xfff0d2,sky:0xbcd3dc,energy:3.3,hemi:.8,elevation:44,azimuth:330,exposure:.8,fog:.008},mist:{label:'晨雾',sun:0xf6e4bd,sky:0xc9cfc8,energy:2.0,hemi:.85,elevation:18,azimuth:300,exposure:.85,fog:.016},
 night:{label:'入夜',sun:0x8fa8dc,sky:0x1c2738,energy:1.25,hemi:.42,elevation:38,azimuth:115,exposure:1.3,fog:.012,skyElevation:-10,skyAzimuth:250,dusk:1,duration:8000}};
// the sky's own sun sets in the west at night while the light (now moonlight) comes from the east
for(const m of Object.values(modes)){m.dusk??=0;m.skyElevation??=m.elevation;m.skyAzimuth??=m.azimuth;m.duration??=1600;}
// where the moon hangs in the sky: ahead and to the right of the opening view, above the far hills
const MOON=new THREE.Vector3().setFromSphericalCoords(1,THREE.MathUtils.degToRad(90-15),THREE.MathUtils.degToRad(160));
const currentLight={...modes.sunset,sun:new THREE.Color(modes.sunset.sun),sky:new THREE.Color(modes.sunset.sky)};
function progress(value,label){const n=Math.max(Number($('progress').dataset.value||0),value);$('progress').dataset.value=n;$('progress').style.width=n+'%';$('loading-label').textContent=label;}
function textureSet(loader,prefix){return loader.loadAsync(`./assets/${prefix}-color.webp`).then(map=>[map,lateTexture(`./assets/${prefix}-normal.webp`,'normal'),lateTexture(`./assets/${prefix}-rough.webp`,'white')]);}
function materialFrom(maps,options={}){const [map,normalMap,roughnessMap]=maps;map.colorSpace=THREE.SRGBColorSpace;for(const t of maps){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());}return new THREE.MeshStandardMaterial({map,normalMap,roughnessMap,normalScale:new THREE.Vector2(.65,.65),roughness:.93,...options});}
// Part of the exported valley floor has downward-facing triangles (the paddies and the bank west of the
// path); back-face culling dropped them and left black holes onto the sunken base terrain. Flip any
// triangle whose face normal points down so the ground is continuous.
function faceUp(mesh){
 const g=mesh.geometry,p=g.attributes.position,idx=g.index;if(!idx)return 0;const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();let flipped=0;
 for(let i=0;i<idx.count;i+=3){a.fromBufferAttribute(p,idx.getX(i));b.fromBufferAttribute(p,idx.getX(i+1));c.fromBufferAttribute(p,idx.getX(i+2));b.sub(a);c.sub(a);const n=b.clone().cross(c);if(n.y<-.2*n.length()){const t=idx.getX(i+1);idx.setX(i+1,idx.getX(i+2));idx.setX(i+2,t);flipped++;}}
 if(flipped){idx.needsUpdate=true;g.computeVertexNormals();}return flipped;
}
function addMountains(material){
 const g=new THREE.PlaneGeometry(210,220,130,140);g.rotateX(-Math.PI/2);g.translate(0,0,-40);const p=g.attributes.position,colors=[];const c=new THREE.Color();
 for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),h=hillHeight(x,z);p.setY(i,h);g.attributes.uv.setXY(i,x*.13,z*.13);const f=(Math.sin(x*.34+z*.57)+1)*.5;c.setHSL(.15-f*.06,.30+f*.14,.27+f*.05);colors.push(c.r,c.g,c.b);}
 g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeVertexNormals();
 const mat=material.clone();mat.vertexColors=true;mat.color.set(0xa4b380);const o=new THREE.Mesh(g,mat);o.name='Mountain valley terrain';o.receiveShadow=true;scene.add(o);
}
function setEnvironment(){if(!pmrem)return;const env=new THREE.Scene();env.add(sky.clone());const next=pmrem.fromScene(env,.025,.1,500);scene.environment=next.texture;if(environmentTarget)environmentTarget.dispose();environmentTarget=next;}
function lighting(force=false){
 const m=currentLight,phi=THREE.MathUtils.degToRad(90-m.elevation),theta=THREE.MathUtils.degToRad(m.azimuth),direction=new THREE.Vector3().setFromSphericalCoords(1,phi,theta);
 sun.position.copy(direction).multiplyScalar(70).add(new THREE.Vector3(0,0,-8));sun.color.copy(m.sun);sun.intensity=m.energy;hemi.intensity=m.hemi;scene.fog.color.copy(m.sky);scene.fog.density=m.fog;renderer.setClearColor(m.sky);renderer.toneMappingExposure=m.exposure;
 const skyPhi=THREE.MathUtils.degToRad(90-m.skyElevation),skyTheta=THREE.MathUtils.degToRad(m.skyAzimuth);sky.material.uniforms.sunPosition.value.setFromSphericalCoords(1,skyPhi,skyTheta);
 if(village)village.setDusk(m.dusk);audio.setDusk(m.dusk);if(autumn)autumn.setDusk(m.dusk);if(night)night.setDusk(m.dusk,MOON);sky.material.uniforms.turbidity.value=2.6;sky.material.uniforms.rayleigh.value=1.2;
 // in mist there is no blue sky to see: the background is the mist itself, so fogged hills never end in a hard band
 sky.visible=state.light!=='mist';
 if(creek){creek.mesh.material.uniforms.sunDirection.value.copy(direction);creek.mesh.material.uniforms.sunColor.value.copy(m.sun);}
 renderer.shadowMap.needsUpdate=true;if(force)setEnvironment();
}
function setLight(next){if(!modes[next])return;state.light=next;const target=modes[next];$('light-label').textContent=target.label;$('lighting').setAttribute('aria-label','切换光照，当前'+target.label);lightTransition={start:performance.now(),from:{...currentLight,sun:currentLight.sun.clone(),sky:currentLight.sky.clone()},to:target};announce('光照已切换为'+target.label);}
function announce(text){$('live-status').textContent=text;}
function toast(text){$('toast').textContent=text;$('toast').classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('toast').classList.remove('show'),2300);}
function focus(id,{instant=false}={}){if(!presets[id]||!state.ready)return;state.selected=id;document.querySelectorAll('[data-view]').forEach(b=>{const active=b.dataset.view===id;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});document.querySelectorAll('.hotspot').forEach(b=>b.classList.toggle('selected',b.dataset.object===id));$('detail-title').textContent=details[id][0];$('detail-copy').textContent=details[id][1];$('detail').classList.toggle('visible',id!=='overview');$('help').classList.toggle('muted',id!=='overview');
 const offset=new THREE.Vector3();const p={position:new THREE.Vector3(...presets[id].position).add(offset).toArray(),target:new THREE.Vector3(...presets[id].target).add(offset).toArray()};if(instant||reduced.matches){camera.position.fromArray(p.position);controls.target.fromArray(p.target);controls.update();transition=null;}else transition={start:performance.now(),from:camera.position.clone(),targetFrom:controls.target.clone(),to:new THREE.Vector3(...p.position),targetTo:new THREE.Vector3(...p.target)};
 announce('已聚焦：'+details[id][0]);}
function updateHotspots(){
 for(const h of hotspotDefs){if(h.id==='geese'&&animals)h.pos.copy(animals.leader).add(new THREE.Vector3(0,.75,0));const p=h.pos.clone().project(camera),el=h.element;const visible=p.z<1&&p.z>-1&&Math.abs(p.x)<.94&&Math.abs(p.y)<.83&&camera.position.distanceTo(h.pos)<75;el.hidden=!visible;if(visible){el.style.transform=`translate(${(p.x*.5+.5)*innerWidth}px,${(-p.y*.5+.5)*innerHeight}px) translate(-50%,-50%)`;}}
}
function setupInteraction(){
 for(const h of hotspotDefs){const b=document.createElement('button');b.type='button';b.className='hotspot';b.dataset.object=h.id;b.innerHTML=`<span class="hotspot-dot"></span><span class="hotspot-label">${h.label}</span>`;b.setAttribute('aria-label','探索'+h.label);b.addEventListener('click',()=>focus(h.id));$('hotspots').appendChild(b);h.element=b;}
 document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>focus(b.dataset.view)));
 $('reset').addEventListener('click',()=>focus('overview'));
 let down=null,hoverAt=0;
 function intersects(e){const rect=canvas.getBoundingClientRect();pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);raycaster.setFromCamera(pointer,camera);return raycaster.intersectObjects(pickables,true);}
 canvas.addEventListener('pointerdown',e=>{down={x:e.clientX,y:e.clientY};});
 canvas.addEventListener('pointerup',e=>{if(!down||Math.hypot(e.clientX-down.x,e.clientY-down.y)>6){down=null;return;}down=null;if(!state.ready)return;const hit=intersects(e)[0];if(!hit)return;let region=hit.object.userData.region;for(let o=hit.object;!region&&o.parent;o=o.parent)region=o.parent.userData.region;if(region==='water'){creek.ripple(hit.point,elapsed);audio.plop(hit.point);const came=animals?.call(hit.point);if(came&&audio.enabled)setTimeout(()=>audio.honk(),700);toast(came?'白鹅游过来看看':'水面荡开了涟漪');announce(came?'白鹅朝涟漪游过来':'溪水泛起涟漪');}
  else if(region==='field'&&animals){const n=animals.feed(hit.point);if(n&&audio.enabled){audio.cluck(true);setTimeout(()=>audio.cluck(true),1800);}toast(n?'撒了一把谷子，鸡跑过来了':'撒了一把谷子');announce('在收割过的田里撒了一把谷子');}else if(region==='bridge'||region==='village'||region==='geese'||region==='rice')focus(region);});
 canvas.addEventListener('pointermove',e=>{if(!state.ready||performance.now()-hoverAt<120)return;hoverAt=performance.now();canvas.style.cursor=intersects(e).length?'pointer':'grab';});
 controls.addEventListener('start',()=>{transition=null;document.body.classList.add('interacting');});controls.addEventListener('end',()=>document.body.classList.remove('interacting'));
 $('lighting').addEventListener('click',()=>{const keys=['mist','day','sunset','night'];setLight(keys[(keys.indexOf(state.light)+1)%keys.length]);});
 $('motion').addEventListener('click',()=>setMotion(!state.motion));
 $('sound').addEventListener('click',async()=>{try{state.audio=await audio.toggle();$('sound').setAttribute('aria-pressed',String(state.audio));$('sound').setAttribute('aria-label',state.audio?'关闭自然声音':'开启自然声音');$('sound').classList.toggle('on',state.audio);toast(state.audio?'听见溪流与鸟鸣':'自然声音已关闭');}catch{toast('当前浏览器暂不支持声音');}});
 $('fullscreen').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{document.body.classList.toggle('immersive');}syncFullscreen();});
 document.addEventListener('fullscreenchange',syncFullscreen);
 document.addEventListener('keydown',e=>{if(['INPUT','TEXTAREA'].includes(document.activeElement.tagName))return;if(e.key.toLowerCase()==='r')focus('overview');if(['1','2','3','4'].includes(e.key))focus(['overview','bridge','rice','geese'][Number(e.key)-1]);if(e.code==='Space'&&!e.repeat&&document.activeElement.tagName!=='BUTTON'){e.preventDefault();setMotion(!state.motion);}if(e.key==='Escape'){document.body.classList.remove('immersive');syncFullscreen();if(state.selected!=='overview')focus('overview');}});
}
function syncFullscreen(){const active=!!document.fullscreenElement||document.body.classList.contains('immersive');$('fullscreen').setAttribute('aria-pressed',String(active));$('fullscreen').setAttribute('aria-label',active?'退出全屏':'进入全屏');resize();}
function setMotion(value){state.motion=!!value;$('motion').setAttribute('aria-label',state.motion?'暂停自然动效':'播放自然动效');$('motion').setAttribute('aria-pressed',String(!state.motion));$('motion-icon').innerHTML=state.motion?'<path d="M8 5v14M16 5v14"/>':'<path d="m8 5 11 7-11 7Z"/>';announce(state.motion?'自然动效已播放':'自然动效已暂停，相机仍可操作');}
function resize(){if(!renderer)return;camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setPixelRatio(Math.min(devicePixelRatio||1,state.quality==='balanced'?1:1.4));renderer.setSize(innerWidth,innerHeight);if(composer){composer.setPixelRatio(renderer.getPixelRatio());composer.setSize(innerWidth,innerHeight);}if(autumn)autumn.setViewport(innerHeight*renderer.getPixelRatio()*camera.projectionMatrix.elements[5]/2);if(state.ready)updateHotspots();}
function animate(now){
 raf=requestAnimationFrame(animate);if(disposed||document.hidden)return;if(now-lastRender<1000/30)return;const dt=last?Math.min((now-last)/1000,.08):0;last=now;lastRender=now;if(state.motion)elapsed+=dt;time.value=elapsed;
 if(transition){const t=Math.min(1,(now-transition.start)/1500),e=t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;camera.position.lerpVectors(transition.from,transition.to,e);controls.target.lerpVectors(transition.targetFrom,transition.targetTo,e);if(t===1)transition=null;}
 if(lightTransition){const t=Math.min(1,(now-lightTransition.start)/lightTransition.to.duration),e=t*t*(3-2*t),f=lightTransition.from,to=lightTransition.to;for(const k of ['energy','hemi','elevation','azimuth','exposure','fog','dusk','skyElevation','skyAzimuth'])currentLight[k]=THREE.MathUtils.lerp(f[k],to[k],e);currentLight.sun.lerpColors(f.sun,new THREE.Color(to.sun),e);currentLight.sky.lerpColors(f.sky,new THREE.Color(to.sky),e);lighting(t===1);if(t===1)lightTransition=null;}
 controls.update(dt);controls.target.y=THREE.MathUtils.clamp(controls.target.y,.45,12);camera.position.y=Math.max(.7,camera.position.y);
 if(creek)creek.update(elapsed);if(night)night.update(elapsed);audio.setListener(camera);if(autumn)autumn.update(elapsed);if(animals)animals.update(elapsed);
 updateHotspots();if(composer)composer.render(dt);else renderer.render(scene,camera);state.frames++;clock.frames++;clock.time+=dt;if(clock.time>2){state.fps=Math.round(clock.frames/clock.time);clock.time=0;clock.frames=0;}
}
// Film finish on desktop: a soft highlight bloom for the low sun on water and backlit leaves, then tone
// mapping, then a gentle vignette. Phones (and ?post=0) render straight to the canvas.
const Grade={uniforms:{tDiffuse:{value:null},uVignette:{value:.32}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`uniform sampler2D tDiffuse;uniform float uVignette;varying vec2 vUv;
 void main(){vec4 c=texture2D(tDiffuse,vUv);vec2 q=vUv-.5;float v=1.-uVignette*smoothstep(.18,.85,dot(q,q)*2.2);
  float l=dot(c.rgb,vec3(.2126,.7152,.0722));c.rgb=mix(vec3(l),c.rgb,1.06);c.rgb=(c.rgb-.5)*1.04+.5;
  c.rgb*=v;c.rgb+=vec3(.012,.006,-.004)*(1.-l);gl_FragColor=vec4(clamp(c.rgb,0.,1.),c.a);}`};
function setupComposer(){
 if(mobile||params.get('post')==='0')return;
 const target=new THREE.WebGLRenderTarget(innerWidth,innerHeight,{type:THREE.HalfFloatType,samples:4});
 composer=new EffectComposer(renderer,target);composer.setPixelRatio(renderer.getPixelRatio());composer.setSize(innerWidth,innerHeight);
 composer.addPass(new RenderPass(scene,camera));
 composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.12,.5,.95));
 composer.addPass(new OutputPass());composer.addPass(new ShaderPass(Grade));
}
async function init(){
 try{
  progress(4,'沿着溪流，走进山野');
  renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;/* PCFSoft is deprecated and silently becomes PCF at render time; naming PCF keeps precompiled programs valid */renderer.shadowMap.autoUpdate=false;
  scene=new THREE.Scene();scene.environmentIntensity=.25;scene.fog=new THREE.FogExp2(0xb5c9ca,.01);
  camera=new THREE.PerspectiveCamera(48,innerWidth/innerHeight,.12,420);camera.position.fromArray(presets.overview.position);
  controls=new OrbitControls(camera,canvas);controls.target.fromArray(presets.overview.target);controls.enableDamping=!reduced.matches;controls.dampingFactor=.08;controls.rotateSpeed=.6;controls.zoomSpeed=.8;controls.enablePan=true;controls.minDistance=2;controls.maxDistance=66;controls.minPolarAngle=.12;controls.maxPolarAngle=1.52;controls.maxTargetRadius=44;controls.cursor.set(0,1,-9);controls.update();resize();
  hemi=new THREE.HemisphereLight(0xcbe0e4,0x5b6036,1.3);scene.add(hemi);
  sun=new THREE.DirectionalLight(0xffd69a,3.4);sun.target.position.set(0,0,-8);scene.add(sun,sun.target);sun.castShadow=true;sun.shadow.mapSize.set(mobile?1024:2048,mobile?1024:2048);Object.assign(sun.shadow.camera,{left:-32,right:32,top:34,bottom:-34,near:1,far:150});sun.shadow.bias=-.00025;sun.shadow.normalBias=.015;sun.shadow.radius=2;
  sky=new Sky();sky.scale.setScalar(350);sky.material.uniforms.mieCoefficient.value=.004;sky.material.uniforms.mieDirectionalG.value=.78;scene.add(sky);pmrem=new THREE.PMREMGenerator(renderer);
  prefetchForest();
  const loader=new THREE.TextureLoader(),gltfLoader=new GLTFLoader();let completed=0;const loaded=p=>p.then(v=>{completed++;progress(10+completed*5,'阳光正落在草木之间');return v;});
  const [stone,plaster,ground,soil,bark,roof,wood,leaf,normal,land]=await Promise.all([textureSet(loader,'stone'),textureSet(loader,'wall-detail'),textureSet(loader,'ground'),textureSet(loader,'soil'),textureSet(loader,'bark'),textureSet(loader,'slate-detail'),textureSet(loader,'wood'),loader.loadAsync('./assets/leaves.webp'),loader.loadAsync('./assets/water-normal.webp'),gltfLoader.loadAsync('./assets/countryside.glb')].map(loaded));
  // Two waves: what the first view needs has arrived, so the rest (relief maps, the far forest, the scanned
  // plants and stones) downloads while the scene is built and while the visitor is already looking around.
  startLateLoads();prefetchNature();
  const materials={stone:materialFrom(stone,{color:0xc6c3aa}),plaster:materialFrom(plaster,{color:0xe9e1c7}),ground:materialFrom(ground,{color:0xc3c9a4}),soil:materialFrom(soil,{color:0xe0cba4}),bark:materialFrom(bark,{color:0xb7b399}),roof:materialFrom(roof,{color:0x9eaa9c}),wood:materialFrom(wood,{color:0x9a8870}),dark:new THREE.MeshStandardMaterial({color:0x182219,roughness:.95})};materials.earthwall=materials.plaster.clone();materials.earthwall.color.set(0xd5bc85);materials.rock=materials.stone.clone();materials.rock.color.set(0x969d88);
  scene.add(land.scene);land.scene.traverse(o=>{if(!o.isMesh)return;if(o.userData.region==='village'||o.name.startsWith('village_')){o.visible=false;return;}const key=o.userData.surface||o.name.split('_').at(-1);if(key==='soil'){o.visible=false;return;}if(o.name==='terrain_ground'||o.name==='terrain_soil')faceUp(o);o.material=materials[key]||materials.stone;o.castShadow=key!=='ground'&&key!=='soil';o.receiveShadow=true;o.userData.region=o.userData.region||o.name.split('_')[0];if(['bridge','village'].includes(o.userData.region))pickables.push(o);});
  // load-phase timings (ms) for diagnosing slow starts: window.__timings
  const T=window.__timings=[];let tp=performance.now();const mark=n=>{const now=performance.now();T.push([n,Math.round(now-tp)]);tp=now;};mark('textures+models');
  addMountains(materials.ground);mark('mountains');
  createHabitat(scene,materials,mobile);mark('habitat');
  progress(73,'草木随风，溪水有声');
  nature=await createVegetation({scene,materials,leafTexture:leaf,time,wind,mobile});mark('vegetation');
  village=createVillage(scene,materials);pickables.push(village.group);mark('village');
  autumn=createAutumn({scene,materials,land:land.scene,village,leafTexture:leaf,time,wind,mobile});pickables.push(autumn.bridge);mark('autumn');
  animals=createAnimals({scene,groundAt:autumn.groundAt,mobile});pickables.push(animals.geeseGroup);
  const treeSpots=[[-12,9],[-11,-3],[11,4],[12,-14],[-19,-15],[20,-22],[22,13],[8.4,-21.3]];
  audio.setScene({river,...animals.voices,treeSpot:()=>{const t=treeSpots[Math.floor(Math.random()*treeSpots.length)];return [t[0],4.5,t[1]];}});mark('animals');
  night=createNight(scene);
  lighting();const direction=sun.position.clone().sub(sun.target.position).normalize();creek=createCreek(scene,normal,direction,mobile);mark('creek');pickables.push(creek.mesh);
  // the harvested field east of the creek: clicking it scatters grain for the chickens
  const fieldProxy=new THREE.Mesh(new THREE.BoxGeometry(11.4,.8,16.5),new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false}));fieldProxy.position.set(15.3,.25,-10.75);fieldProxy.userData.region='field';scene.add(fieldProxy);pickables.push(fieldProxy);
  const riceProxy=new THREE.Mesh(new THREE.BoxGeometry(18,1.0,18),new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false}));riceProxy.position.set(-9,.76,-17);riceProxy.userData.region='rice';scene.add(riceProxy);pickables.push(riceProxy);
  resize();setEnvironment();setupComposer();setupInteraction();setMotion(state.motion);mark('env+composer');
  progress(92,'风景即将展开');// Precompile for the targets the scene is really drawn into. Programs depend on the render target
  // (an off-screen target gets no tone mapping and linear output), and the composer and the water's mirror
  // both draw off-screen; compiling only for the canvas left ~50 programs to compile synchronously on the
  // first frame, freezing the page for several seconds.
  const offscreen=composer?composer.readBuffer:new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType});
  renderer.setRenderTarget(offscreen);const compiling=[renderer.compileAsync(scene,camera)];renderer.setRenderTarget(null);
  if(!composer)compiling.push(renderer.compileAsync(scene,camera));
  await Promise.all(compiling);mark('compile');renderer.shadowMap.needsUpdate=true;
  state.ready=true;document.body.dataset.ready='true';updateHotspots();const before=renderer.info.programs.length;if(composer)composer.render(0);else renderer.render(scene,camera);mark('firstRender');T.push(['programs',before+'→'+renderer.info.programs.length]);progress(100,'欢迎来到溪畔');$('loading').classList.add('complete');setTimeout(()=>$('loading').hidden=true,550);announce('三维场景已就绪。拖动环绕，滚轮拉近，点击物体探索。');
  raf=requestAnimationFrame(animate);
  // the scanned grasses, ferns and stones join once downloaded, compiled off the main path before they appear
  createNatureAssets({scene,land:land.scene,time,wind,mobile}).then(async assets=>{
   renderer.setRenderTarget(offscreen);const pending=renderer.compileAsync(assets.group,camera,scene);renderer.setRenderTarget(null);await pending;
   assets.apply();natureAssets=assets;renderer.shadowMap.needsUpdate=true;T.push(['natureAssets',Math.round(performance.now()-tp)]);
  }).catch(error=>console.warn('Scanned plants unavailable',error));
 }catch(error){state.error=String(error.message||error);console.error('Countryside initialization failed',error);$('loading').classList.add('error');$('loading-label').textContent='暂时没能展开三维风景';$('load-error').hidden=false;$('retry').addEventListener('click',()=>location.reload());}
}
window.addEventListener('resize',resize);document.addEventListener('visibilitychange',()=>{last=0;if(document.hidden)audio.suspend();else audio.resume();});reduced.addEventListener('change',e=>{if(e.matches)setMotion(false);if(controls)controls.enableDamping=!e.matches;});
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();state.ready=false;toast('画面正在恢复，请稍候');});canvas.addEventListener('webglcontextrestored',()=>location.reload());
window.addEventListener('pagehide',()=>{disposed=true;cancelAnimationFrame(raf);audio.suspend();});
window.exhibit=Object.freeze({getState:()=>({...state,camera:camera?.position.toArray(),target:controls?.target.toArray(),ripples:creek?.total||0,nature:nature?.counts,natureAssets:natureAssets?.counts,autumn:autumn?.counts,village:village?.counts,animals:animals?.counts,renderInfo:renderer?{calls:renderer.info.render.calls,triangles:renderer.info.render.triangles}:null}),focus,setLight,setMotion,feed:(x,z)=>animals?.feed(new THREE.Vector3(x,0,z)),callGeese:(x,z)=>animals?.call(new THREE.Vector3(x,0,z)),project:id=>{const h=hotspotDefs.find(h=>h.id===id);if(!h||!camera)return null;const p=h.pos.clone().project(camera);return{x:(p.x*.5+.5)*innerWidth,y:(-p.y*.5+.5)*innerHeight};}});
if(params.has("debug"))window.__debug={get audio(){return audio;},get scene(){return scene;},get camera(){return camera;},get renderer(){return renderer;},get controls(){return controls;},THREE};
init();
