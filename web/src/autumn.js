import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {random,river,riverWidth,pathX,windMaterial,speciesColor,pickSpecies} from './vegetation.js';
import {lifted} from './village.js';

// The harvest layer: what makes the valley read as a lived-in autumn rather than an empty set.
// Crops drying in front of the houses, a persimmon tree in fruit, a harvested field with straw stacks,
// a granite slab bridge, and the motion of the season: falling and floating leaves, chimney smoke and a
// flock passing over the hills. Everything animated runs in the vertex shader from one time uniform.
export function createAutumn({scene,materials,land,village,leafTexture,time,wind,mobile}){
 const rand=random(2026),r=(a,b)=>a+(b-a)*rand(),group=new THREE.Group();group.name='Autumn harvest and seasonal motion';scene.add(group);
 const dummy=new THREE.Object3D(),color=new THREE.Color(),updates=[];
 // ground height under any point, from the (now upward-facing) exported valley floor
 const floor=[];land.traverse(o=>{if(o.isMesh&&o.visible&&o.name.startsWith('terrain_'))floor.push(o);});
 const cells=new Map(),tris=[],key=(i,j)=>i*4096+j;
 for(const m of floor){m.updateMatrixWorld(true);const g=m.geometry,p=g.attributes.position,idx=g.index,v=[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()];
  const count=idx?idx.count:p.count;
  for(let k=0;k<count;k+=3){for(let q=0;q<3;q++)v[q].fromBufferAttribute(p,idx?idx.getX(k+q):k+q).applyMatrix4(m.matrixWorld);
   const t=v.map(a=>[a.x,a.y,a.z]),n=tris.push(t)-1;
   const x0=Math.floor(Math.min(t[0][0],t[1][0],t[2][0])),x1=Math.floor(Math.max(t[0][0],t[1][0],t[2][0])),z0=Math.floor(Math.min(t[0][2],t[1][2],t[2][2])),z1=Math.floor(Math.max(t[0][2],t[1][2],t[2][2]));
   for(let i=x0;i<=x1;i++)for(let j=z0;j<=z1;j++){const c=key(i+2048,j+2048);let list=cells.get(c);if(!list)cells.set(c,list=[]);list.push(n);}}}
 const groundAt=(x,z,fallback=.27)=>{
  const list=cells.get(key(Math.floor(x)+2048,Math.floor(z)+2048));if(!list)return fallback;let best=-Infinity;
  for(const n of list){const [a,b,c]=tris[n],d=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);if(Math.abs(d)<1e-9)continue;
   const u=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/d,w=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/d,s=1-u-w;
   if(u>=-1e-6&&w>=-1e-6&&s>=-1e-6)best=Math.max(best,u*a[1]+w*b[1]+s*c[1]);}
  return best>-Infinity?best:fallback;};

 // Straw: a generated texture of fine vertical stalks, used for colour and relief, so stacks and sheaves
 // read as bundled fibre rather than smooth plaster.
 const strawCanvas=document.createElement('canvas');strawCanvas.width=strawCanvas.height=256;
 {const g=strawCanvas.getContext('2d');g.fillStyle='#7a5f33';g.fillRect(0,0,256,256);
  for(let i=0;i<2600;i++){const x=rand()*256,y=rand()*256,len=20+rand()*70,l=38+rand()*30,hue=36+rand()*12;g.strokeStyle=`hsl(${hue},${45+rand()*20}%,${l}%)`;g.lineWidth=.6+rand()*1.6;g.beginPath();g.moveTo(x,y);g.lineTo(x+(rand()-.5)*6,y+len);g.stroke();if(y+len>256){g.beginPath();g.moveTo(x,y-256);g.lineTo(x,y+len-256);g.stroke();}}}
 const strawMap=new THREE.CanvasTexture(strawCanvas);strawMap.colorSpace=THREE.SRGBColorSpace;strawMap.wrapS=strawMap.wrapT=THREE.RepeatWrapping;strawMap.repeat.set(5,2);strawMap.anisotropy=4;
 const strawBump=strawMap.clone();strawBump.colorSpace=THREE.NoColorSpace;
 const straw=new THREE.MeshStandardMaterial({map:strawMap,bumpMap:strawBump,bumpScale:2.2,roughness:.95,side:THREE.DoubleSide});
 const bamboo=lifted(materials.wood,[.70,.58,.38],.6,1.2,'bamboo-v1');
 const granite=lifted(materials.stone,[.42,.415,.385],.45,1.7,'bridge-granite-v1');
 const pole=materials.wood.clone();pole.color.set(0x8a7258);
 const chili=new THREE.MeshStandardMaterial({color:0xb4231a,roughness:.42});
 const corn=new THREE.MeshStandardMaterial({color:0xe6a52a,roughness:.55});
 const persimmon=new THREE.MeshStandardMaterial({color:0xea6a1c,roughness:.38});
 const driedPersimmon=new THREE.MeshStandardMaterial({color:0xb4541c,roughness:.6});
 const counts={};

 function instanced(geometry,material,poses,name,{shadow=true,tint}={}){
  const mesh=new THREE.InstancedMesh(geometry,material,poses.length);
  poses.forEach((p,i)=>{dummy.position.set(p.x,p.y,p.z);dummy.rotation.set(p.rx||0,p.ry||0,p.rz||0);dummy.scale.set(p.sx||p.s||1,p.sy||p.s||1,p.sz||p.s||1);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);if(tint)mesh.setColorAt(i,tint(p,color));});
  mesh.name=name;mesh.castShadow=shadow;mesh.receiveShadow=true;mesh.computeBoundingSphere();group.add(mesh);counts[name]=poses.length;return mesh;
 }
 const merged=(parts,material,name,shadow=true)=>{const g=mergeGeometries(parts,false);parts.forEach(p=>p.dispose());const m=new THREE.Mesh(g,material);m.name=name;m.castShadow=shadow;m.receiveShadow=true;group.add(m);return m;};
 const cyl=(a,b,r1,r2,n=6)=>{const p=new THREE.Vector3(...a),q=new THREE.Vector3(...b),g=new THREE.CylinderGeometry(r2,r1,p.distanceTo(q),n);g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),q.clone().sub(p).normalize()));g.translate(...p.add(q).multiplyScalar(.5).toArray());return g;};
 const local=(f,x,y,z)=>new THREE.Vector3(x,y,z).applyMatrix4(f.transform);

 // ---- crops drying in front of the houses (晒秋): trestles with round bamboo trays, corn and chili strings
 const trays=[],trayParts=[],poleParts=[],chilies=[],cobs=[],slices=[];
 const yardPlan=[[0,-1.55,'chili','corn'],[2,-1.45,'persimmon','chili'],[3,-1.05,'corn','chili'],[5,1.0,'chili','persimmon']];
 for(const [index,dx,a,b] of yardPlan){
  const f=village.fronts[index];if(!f)continue;const cz=f.front+1.02,cx=f.x+dx;
  const gy=groundAt(local(f,cx,0,cz).x,local(f,cx,0,cz).z)+.0;
  // two sawhorse ends joined by poles; trays rest on top
  for(const e of [-.62,.62])for(const s of [-1,1]){const p0=local(f,cx+e+s*.18,gy,cz-.2),p1=local(f,cx+e-s*.12,gy+.68,cz),p2=local(f,cx+e+s*.18,gy,cz+.2);poleParts.push(cyl(p0.toArray(),p1.toArray(),.022,.02),cyl(p2.toArray(),p1.toArray(),.022,.02));}
  for(const s of [-.16,.16]){const p0=local(f,cx-.78,gy+.68,cz+s),p1=local(f,cx+.78,gy+.68,cz+s);poleParts.push(cyl(p0.toArray(),p1.toArray(),.02,.02));}
  [[cx-.4,a],[cx+.4,b]].forEach(([tx,crop])=>{const c=local(f,tx,gy+.72,cz);trays.push({c,crop});});
 }
 // a few trays also lie on the low stone plinths and in the field corner
 for(const f of village.fronts.filter(f=>f.index===1||f.index===4)){const c=local(f,f.x-f.w*.18,.58,f.front+.5);trays.push({c,crop:f.index===1?'corn':'chili'});}
 for(const {c,crop} of trays){
  const g=new THREE.CylinderGeometry(.42,.40,.045,20);g.translate(c.x,c.y,c.z);trayParts.push(g);
  const rim=new THREE.TorusGeometry(.42,.018,4,24);rim.rotateX(Math.PI/2);rim.translate(c.x,c.y+.022,c.z);trayParts.push(rim);
  const n=crop==='chili'?95:crop==='corn'?26:30;
  for(let i=0;i<n;i++){const ang=r(0,6.28),rad=Math.sqrt(rand())*.36,x=c.x+Math.cos(ang)*rad,z=c.z+Math.sin(ang)*rad;
   if(crop==='chili')chilies.push({x,y:c.y+.035+rand()*.02,z,rx:Math.PI/2,rz:r(0,6.28),ry:0,s:r(.85,1.15)});
   else if(crop==='corn')cobs.push({x,y:c.y+.06,z,rx:Math.PI/2,rz:r(0,6.28),s:r(.85,1.05)});
   else slices.push({x,y:c.y+.035,z,sx:1,sy:.4,sz:1,s:r(.9,1.1)});}
 }
 // corn and chili strings hanging under the eaves of the bigger houses
 for(const f of village.fronts){
  if(f.index===1||f.index===4||f.index===0){
   const crop=f.index===0?'chili':'corn';
   for(let k=0;k<(f.index===0?3:6);k++){
    const lx=f.x-f.w*.42+k*(f.index===0?.12:.16),n=crop==='corn'?6:22,y0=f.eave-.18;
    for(let j=0;j<n;j++){const p=local(f,lx+r(-.02,.02),y0-j*(crop==='corn'?.15:.045),f.front+.36+r(-.02,.02));
     if(crop==='corn')cobs.push({x:p.x,y:p.y,z:p.z,ry:r(0,6.28),rz:r(-.25,.25),s:r(.9,1.1)});
     else chilies.push({x:p.x+r(-.04,.04),y:p.y,z:p.z+r(-.03,.03),rz:r(-.5,.5),rx:r(-.3,.3),s:r(.9,1.1)});}
   }
  }
 }
 if(trayParts.length)merged(trayParts,bamboo,'Round bamboo drying trays');
 if(poleParts.length)merged(poleParts,pole,'Drying trestles');
 const chiliGeometry=new THREE.CapsuleGeometry(.014,.075,2,5);chiliGeometry.translate(0,.03,0);
 instanced(chiliGeometry,chili,chilies,'Drying red chillies',{shadow:false,tint:(p,c)=>c.setHSL(.005+rand()*.02,.75,.32+rand()*.12)});
 instanced(new THREE.CapsuleGeometry(.04,.13,2,7),corn,cobs,'Drying corn cobs',{shadow:false,tint:(p,c)=>c.setHSL(.10+rand()*.03,.78,.5+rand()*.08)});
 instanced(new THREE.SphereGeometry(.045,8,5),driedPersimmon,slices,'Drying persimmon',{shadow:false});

 // ---- a persimmon tree in fruit, leaves mostly fallen, beside the lane
 {
  const tx=8.45,tz=-21.3,ty=groundAt(tx,tz),parts=[],fruit=[],leaves=[];
  parts.push(cyl([tx,ty-.1,tz],[tx+.1,ty+1.55,tz-.05],.15,.1,8));
  for(let k=0;k<6;k++){
   const a=k*1.05+r(-.2,.2),len=r(1.3,1.9),rise=r(.9,1.5),s=[tx+.1,ty+1.45+r(-.15,.2),tz-.05],e=[s[0]+Math.cos(a)*len,s[1]+rise,s[2]+Math.sin(a)*len];
   const bend=[(s[0]+e[0])/2+r(-.15,.15),(s[1]+e[1])/2+r(.0,.2),(s[2]+e[2])/2+r(-.15,.15)];parts.push(cyl(s,bend,.065,.045,6),cyl(bend,e,.045,.022,5));
   for(let j=0;j<3;j++){const t=r(.45,.95),m=[s[0]+(e[0]-s[0])*t,s[1]+(e[1]-s[1])*t,s[2]+(e[2]-s[2])*t],b=a+r(-1,1),tip=[m[0]+Math.cos(b)*r(.5,.9),m[1]+r(.2,.6),m[2]+Math.sin(b)*r(.5,.9)];parts.push(cyl(m,tip,.022,.008,4));
    for(let q=0;q<6;q++){const u=rand();fruit.push({x:m[0]+(tip[0]-m[0])*u+r(-.12,.12),y:m[1]+(tip[1]-m[1])*u-r(.05,.14),z:m[2]+(tip[2]-m[2])*u+r(-.12,.12),s:r(.85,1.15),sy:r(.78,.9)});}
    for(let q=0;q<5;q++){const u=rand();leaves.push({x:m[0]+(tip[0]-m[0])*u+r(-.2,.2),y:m[1]+(tip[1]-m[1])*u+r(-.1,.15),z:m[2]+(tip[2]-m[2])*u+r(-.2,.2),rx:r(-1.5,1.5),ry:r(0,6.28),rz:r(-1,1),s:r(.22,.34)});}
   }
  }
  merged(parts,materials.bark,'Persimmon trunk and branches');
  instanced(new THREE.SphereGeometry(.052,10,7),persimmon,fruit,'Ripe persimmons',{tint:(p,c)=>c.setHSL(.045+rand()*.025,.86,.48+rand()*.06)});
  leafTexture.colorSpace=THREE.SRGBColorSpace;
  const leafMat=windMaterial(new THREE.MeshStandardMaterial({map:leafTexture,alphaTest:.45,side:THREE.DoubleSide,roughness:.8}),time,wind,'leaf',{tint:1.25});
  instanced(new THREE.PlaneGeometry(1,1),leafMat,leaves,'Last persimmon leaves',{tint:(p,c)=>{const t=speciesColor(rand()<.6?'maple':'sweetgum',rand,.8);return c.setHSL(t.h,t.sat,t.l*.85);}});
  counts.persimmonTree={x:tx,z:tz};
 }

 // ---- the harvested field east of the creek: stubble rows, straw stacks and tied sheaves
 {
  const inField=(x,z)=>x>9.6&&x<21&&z<-2.5&&z>-19&&Math.hypot(x-12,z+14)>2.6;
  const stubble=new THREE.BufferGeometry(),sp=[],idx=[];
  for(let k=0;k<5;k++){const a=k*1.26,dx=Math.cos(a)*.035,dz=Math.sin(a)*.035,b=sp.length/3;sp.push(dx-.006,0,dz,dx+.006,0,dz,dx*1.6,1,dz*1.6);idx.push(b,b+1,b+2);}
  stubble.setAttribute('position',new THREE.Float32BufferAttribute(sp,3));stubble.setIndex(idx);stubble.computeVertexNormals();
  const tufts=[],step=mobile?.42:.3;
  for(let x=9.8;x<21;x+=step)for(let z=-18.8;z<-2.6;z+=step){if(!inField(x,z)||rand()<.08)continue;const px=x+r(-.04,.04),pz=z+r(-.04,.04);tufts.push({x:px,y:groundAt(px,pz)-.01,z:pz,ry:r(0,6.28),sx:1,sy:r(.07,.13),sz:1});}
  instanced(stubble,straw,tufts,'Rice stubble',{shadow:false,tint:(p,c)=>c.setScalar(.7+rand()*.3)});
  // straw stacks built round a centre pole, with a thatched cap
  const stackProfile=[[.02,0],[.62,.02],[.7,.45],[.66,.95],[.5,1.4],[.26,1.78],[.06,1.98],[.0,2.02]].map(([x,y])=>new THREE.Vector2(x,y));
  const stackGeometry=new THREE.LatheGeometry(stackProfile,18),sg=stackGeometry.attributes.position;
  for(let i=0;i<sg.count;i++){const x=sg.getX(i),y=sg.getY(i),z=sg.getZ(i),n=1+.06*Math.sin(y*23+Math.atan2(z,x)*7)+.04*Math.sin(y*51);sg.setXYZ(i,x*n,y,z*n);}
  stackGeometry.computeVertexNormals();
  const stacks=[];for(const [x,z] of [[15.4,-6.5],[17.6,-8.9],[14.6,-10.8],[18.6,-14.6],[16.2,-16.6]]){const s=r(.85,1.12);stacks.push({x,y:groundAt(x,z)-.03,z,ry:r(0,6.28),sx:s,sy:s*r(.9,1.1),sz:s});}
  instanced(stackGeometry,straw,stacks,'Straw stacks',{tint:(p,c)=>c.setScalar(.8+rand()*.2)});
  const poles=stacks.map(p=>({...p,y:p.y+2.0*p.sy,sx:1,sy:1,sz:1}));
  instanced(new THREE.CylinderGeometry(.025,.03,.5,5),pole,poles,'Stack poles');
  // tied sheaves standing in rows to dry: a bundle flared at the foot, tied below the ears
  const stalks=[];
  for(let k=0;k<34;k++){const a=k/34*Math.PI*2+r(-.05,.05),c=Math.cos(a),s2=Math.sin(a),pts=[[.15*r(.85,1.1),0],[.075,.2],[.036,.38],[.05,.46],[.095,.54],[.12*r(.9,1.15),.56-r(.02,.06)]];
   const pos=[],uv=[],idx=[],w=.011;
   pts.forEach(([rad,y],j)=>{pos.push(c*rad-s2*w,y,s2*rad+c*w,c*rad+s2*w,y,s2*rad-c*w);uv.push(0,j/5,1,j/5);});
   for(let j=0;j<5;j++){const b=j*2;idx.push(b,b+1,b+2,b+1,b+3,b+2);}
   const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();stalks.push(g);}
  const tie=new THREE.TorusGeometry(.04,.012,4,12);tie.rotateX(Math.PI/2);tie.translate(0,.38,0);tie.deleteAttribute('uv');tie.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(tie.attributes.position.count*2),2));stalks.push(tie);
  const sheafCore=mergeGeometries([new THREE.CylinderGeometry(.045,.15,.4,10,1,true).translate(0,.2,0),new THREE.CylinderGeometry(.085,.04,.1,10,1,true).translate(0,.45,0),new THREE.ConeGeometry(.085,.1,10,1,true).translate(0,.55,0)],false);
  const sheaves=[];for(let row=0;row<3;row++)for(let k=0;k<12;k++){const x=11+k*.55+r(-.05,.05),z=-4.4-row*.9+r(-.05,.05);if(!inField(x,z))continue;sheaves.push({x,y:groundAt(x,z)-.02,z,ry:r(0,6.28),rz:r(-.08,.08),s:r(.9,1.1)});}
  const sheaf=mergeGeometries([sheafCore.scale(.82,1,.82),...stalks],false);
  instanced(sheaf,straw,sheaves,'Drying rice sheaves',{tint:(p,c)=>c.setScalar(.8+rand()*.25)});
 }

 // ---- earthen bunds between the paddies: the exported terraces are flat slabs with square edges and a
 // dark gap between them, so a low grassy ridge of earth now runs along every edge and both sides of the ditch
 {
  const bundParts=[],tufts=[];
  const bund=(x0,z0,x1,z1,width,top,base)=>{
   const len=Math.hypot(x1-x0,z1-z0),seg=Math.max(2,Math.ceil(len/.25)),across=8,dx=(x1-x0)/len,dz=(z1-z0)/len,nx=-dz,nz=dx,pos=[],uv=[],idx=[];
   for(let j=0;j<=seg;j++)for(let i=0;i<=across;i++){const t=j/seg,u=i/across,wob=.04*Math.sin(t*len*2.3+x0)+.02*Math.sin(t*len*7.1),w=width*(1+.12*Math.sin(t*len*1.7+z0));
    const x=x0+dx*len*t+nx*(u-.5)*w,z=z0+dz*len*t+nz*(u-.5)*w,y=base+(top-base+wob*.5)*Math.pow(Math.sin(Math.PI*u),.7)+.012*Math.sin(x*9+z*7);pos.push(x,y,z);uv.push(x*.65,z*.65);}
   for(let j=0;j<seg;j++)for(let i=0;i<across;i++){const a=j*(across+1)+i,b=a+1,c=a+across+1,d=c+1;idx.push(a,c,b,b,c,d);}
   const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();bundParts.push(g);
   for(let k=0;k<len*(mobile?7:13);k++){const t=rand(),o=(rand()-.5)*width*.7,x=x0+dx*len*t+nx*o,z=z0+dz*len*t+nz*o;tufts.push({x,y:top-.02-Math.abs(o)*.25,z,ry:r(0,6.28),sx:r(.8,1.3),sy:r(.12,.26),sz:r(.8,1.3),dry:rand()<.55});}
  };
  const rows=[8,11.2,11.8,15.2,15.8,19,19.6,22.7,23.3,26.1],level=[.29,.35,.41,.47,.53];
  bund(-18.3,-7.95,.15,-7.95,.5,.37,.18);
  for(let k=0;k<4;k++){const by=(rows[k*2+1]+rows[k*2+2])/2;bund(-18.3,-by,.15,-by,.62,level[k+1]+.08,level[k]-.08);}
  bund(-18.3,-26.35,.15,-26.35,.5,level[4]+.08,level[4]-.1);
  bund(-18.15,-7.8,-18.15,-26.5,.45,.4,.17);
  for(const x of [-9.62,-8.93])bund(x,-7.9,x,-26.4,.26,.36,.19);
  const g=mergeGeometries(bundParts,false);bundParts.forEach(b=>b.dispose());
  const mesh=new THREE.Mesh(g,materials.ground);mesh.name='Earthen paddy bunds';mesh.receiveShadow=true;group.add(mesh);
  const blade=new THREE.BufferGeometry(),bp=[],bi=[];
  for(let k=0;k<7;k++){const a=k*.9,dx=Math.cos(a)*.03,dz=Math.sin(a)*.03,lean=.25+.2*(k%3),b=bp.length/3;bp.push(dx-.008,0,dz,dx+.008,0,dz,dx*(1+lean*4),1,dz*(1+lean*4));bi.push(b,b+1,b+2);}
  blade.setAttribute('position',new THREE.Float32BufferAttribute(bp,3));blade.setIndex(bi);blade.computeVertexNormals();
  const grass=windMaterial(new THREE.MeshStandardMaterial({color:0xffffff,roughness:.9,side:THREE.DoubleSide}),time,wind);
  instanced(blade,grass,tufts,'Bund grasses',{shadow:false,tint:(p,c)=>p.dry?c.setHSL(r(.09,.13),r(.36,.48),r(.30,.40)):c.setHSL(r(.17,.23),r(.3,.42),r(.24,.33))});
  // shallow water standing in the ditch between the two halves of the field
  const ditch=new THREE.Mesh(new THREE.PlaneGeometry(.42,18.5).rotateX(-Math.PI/2),new THREE.MeshStandardMaterial({color:0x26291f,roughness:.3,metalness:0,envMapIntensity:.45}));
  ditch.position.set(-9.27,.225,-17.15);ditch.receiveShadow=true;ditch.name='Ditch water';group.add(ditch);
 }

 let bridgeGroup=null;
 // ---- a granite slab bridge on stone piers, replacing the exported brick beam and its floating steps
 {
  land.traverse(o=>{if(o.name==='bridge_stone')o.visible=false;});
  const cz=-5,cx=river(5),half=riverWidth(5),left=cx-half-.95,right=cx+half+.95,parts=[];
  // the slabs rest directly on the bank tops, the way village slab bridges do, so the path runs straight on
  const deck=Math.max(groundAt(left-.2,cz),groundAt(right+.2,cz))+.17;
  const bridge=new THREE.Group();bridge.name='Granite slab bridge';bridge.userData.region='bridge';group.add(bridge);
  for(const [a,b] of [[left-.25,cx],[cx,right+.25]])for(let k=0;k<3;k++){const w=.34,g=new THREE.BoxGeometry(b-a+.12,.17,w-.02);g.translate((a+b)/2+r(-.02,.02),deck-.085+r(-.012,.012),cz+(k-1)*w);g.rotateX(r(-.006,.006));parts.push(g);}
  const stack=(x0,x1,y0,y1,depth)=>{for(let y=y0;y<y1-.02;){const h=Math.min(r(.16,.24),y1-y);let x=x0;while(x<x1-.02){const w=Math.min(r(.28,.46),x1-x);const g=new THREE.BoxGeometry(w-.02,h-.02,depth+r(-.03,.03));g.translate(x+w/2,y+h/2,cz);parts.push(g);x+=w;}y+=h;}};
  stack(cx-.3,cx+.3,-.75,deck-.17,1.25);
  stack(left-.3,left+.35,-.6,deck-.17,1.3);stack(right-.35,right+.3,-.6,deck-.17,1.3);
  const mesh=new THREE.Mesh(mergeGeometries(parts,false),granite);parts.forEach(p=>p.dispose());mesh.castShadow=true;mesh.receiveShadow=true;mesh.userData.region='bridge';bridge.add(mesh);
  const p=mesh.geometry.attributes.position,n=mesh.geometry.attributes.normal,uv=mesh.geometry.attributes.uv;
  for(let i=0;i<p.count;i++){if(Math.abs(n.getY(i))>.5)uv.setXY(i,p.getX(i)*.7,p.getZ(i)*.7);else if(Math.abs(n.getX(i))>.5)uv.setXY(i,p.getZ(i)*.7,p.getY(i)*.7);else uv.setXY(i,p.getX(i)*.7,p.getY(i)*.7);}
  counts.bridge={left,right,deck};
  bridgeGroup=bridge;
 }

 // ---- falling leaves: each instance loops from its tree's crown to the ground, drifting and fluttering
 const fallTime={value:0},flowTime=fallTime;
 {
  const sources=[[-12,9,1.1],[-11,-3,1.15],[11,4,1.2],[12,-14,1.4],[-19,-15,1.2],[20,-22,1.4],[22,13,1.3],[8.45,-21.3,.55]];
  const n=mobile?140:300,leaves=[];
  for(let i=0;i<n;i++){const [x,z,s]=sources[i%sources.length],a=r(0,6.28),d=Math.sqrt(rand())*2.2*s;leaves.push({x:x+Math.cos(a)*d,y:(i%sources.length===7?3.0:4.3*s+.6),z:z+Math.sin(a)*d});}
  const outline=new THREE.Shape();outline.moveTo(0,-.03);outline.quadraticCurveTo(.026,-.004,0,.03);outline.quadraticCurveTo(-.026,-.004,0,-.03);const geo=new THREE.ShapeGeometry(outline,3);const seeds=new Float32Array(n*2);for(let i=0;i<n;i++){seeds[i*2]=rand();seeds[i*2+1]=r(.55,1);}
  geo.setAttribute('aSeed',new THREE.InstancedBufferAttribute(seeds,2));
  const mat=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,roughness:.8});
  mat.onBeforeCompile=s=>{s.uniforms.uTime=fallTime;
   s.vertexShader='uniform float uTime;attribute vec2 aSeed;\nmat3 spin(vec3 a){vec3 c=cos(a),s=sin(a);return mat3(c.y*c.z,c.y*s.z,-s.y,s.x*s.y*c.z-c.x*s.z,s.x*s.y*s.z+c.x*c.z,s.x*c.y,c.x*s.y*c.z+s.x*s.z,c.x*s.y*s.z-s.x*c.z,c.x*c.y);}\n'+s.vertexShader
    .replace('#include <beginnormal_vertex>',`#include <beginnormal_vertex>
     float lt=fract(uTime*.045*aSeed.y+aSeed.x);vec3 ang=vec3(uTime*(1.7+aSeed.x*2.)+aSeed.x*30.,uTime*(1.1+aSeed.y)+aSeed.x*11.,uTime*.9+aSeed.x*7.);mat3 R=spin(ang);objectNormal=R*objectNormal;`)
    .replace('#include <begin_vertex>',`#include <begin_vertex>
     // instances carry only a translation (the crown the leaf starts from); fall to the ground and shrink away
     float fall=lt*lt*.2+lt*.8,h=instanceMatrix[3].y-.25;
     transformed=R*transformed*(1.-smoothstep(.93,1.,lt))*(.85+.4*aSeed.y);
     transformed+=vec3(sin(uTime*.8+aSeed.x*40.)*.45+lt*2.2,-fall*h,cos(uTime*.6+aSeed.x*23.)*.35+lt*.8);`);
  };mat.customProgramCacheKey=()=>'falling-leaves-v1';
  const mesh=instanced(geo,mat,leaves,'Falling leaves',{shadow:false,tint:(p,c)=>{const t=speciesColor(pickSpecies(rand)==='evergreen'?'turning':pickSpecies(rand),rand,.8);return c.setHSL(t.h,t.sat,t.l*.72);}});mesh.frustumCulled=false;
 }

 // ---- leaves floating down the creek toward the viewer, turning slowly on the current
 {
  const n=mobile?40:80,leaf=new THREE.Shape();leaf.moveTo(0,-.05);leaf.quadraticCurveTo(.04,-.005,0,.05);leaf.quadraticCurveTo(-.04,-.005,0,-.05);const geo=new THREE.ShapeGeometry(leaf,3);geo.rotateX(-Math.PI/2);
  const seeds=new Float32Array(n*3);for(let i=0;i<n;i++){seeds[i*3]=rand();seeds[i*3+1]=r(-.75,.75);seeds[i*3+2]=r(.7,1.2);}
  geo.setAttribute('aFloat',new THREE.InstancedBufferAttribute(seeds,3));
  const mat=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,roughness:.55});
  mat.onBeforeCompile=s=>{s.uniforms.uTime=flowTime;
   s.vertexShader='uniform float uTime;attribute vec3 aFloat;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    float along=fract(aFloat.x+uTime*.0075*aFloat.z);float by=30.-along*46.;
    float centre=2.1+1.1*sin(by*.16-.3),halfW=1.7+.25*cos(by*.22);
    float a=uTime*.25*aFloat.z+aFloat.x*40.;mat2 rot=mat2(cos(a),-sin(a),sin(a),cos(a));transformed.xz=rot*transformed.xz;
    transformed+=vec3(centre+aFloat.y*halfW*(.65+.15*sin(by*.7+aFloat.x*9.)),-.292+.006*sin(uTime*1.3+aFloat.x*20.),-by);`);
  };mat.customProgramCacheKey=()=>'floating-leaves-v1';
  const poses=Array.from({length:n},()=>({x:0,y:0,z:0}));
  const mesh=instanced(geo,mat,poses,'Leaves floating on the creek',{shadow:false,tint:(p,c)=>{const t=speciesColor(rand()<.5?'ginkgo':rand()<.5?'maple':'sweetgum',rand,.8);return c.setHSL(t.h,t.sat*.9,t.l*.85);}});mesh.frustumCulled=false;
 }

 // ---- chimney smoke: soft points rising, widening and thinning in the evening air
 const smokeUniforms={uTime:fallTime,uScale:{value:600},uColor:{value:new THREE.Color(0xd6cfc4)}};
 if(village.chimneys.length){
  const per=mobile?12:22,pos=[],seed=[];
  for(const c of village.chimneys)for(let i=0;i<per;i++){pos.push(c.x,c.y,c.z);seed.push(i/per+rand()*.02,rand());}
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('aSeed',new THREE.Float32BufferAttribute(seed,2));
  const mat=new THREE.ShaderMaterial({uniforms:smokeUniforms,transparent:true,depthWrite:false,
   vertexShader:`uniform float uTime,uScale;attribute vec2 aSeed;varying float vAlpha;
    void main(){float t=fract(uTime*.05+aSeed.x);vec3 p=position+vec3(t*t*2.6+sin(uTime*.4+aSeed.y*9.)*.18*t,t*4.2,-t*.6+cos(uTime*.3+aSeed.y*7.)*.15*t);
     vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=(.35+t*1.9)*uScale/-mv.z;
     vAlpha=smoothstep(0.,.08,t)*(1.-t)*.30;}`,
   fragmentShader:`uniform vec3 uColor;varying float vAlpha;void main(){vec2 q=gl_PointCoord-.5;float d=dot(q,q)*4.;float a=exp(-d*2.6)*vAlpha;if(a<.004)discard;gl_FragColor=vec4(uColor,a);}`});
  const smoke=new THREE.Points(geo,mat);smoke.name='Chimney smoke';smoke.frustumCulled=false;smoke.renderOrder=2;group.add(smoke);counts.smoke=pos.length/3;
 }

 // ---- a loose V of birds crossing above the far hills every minute or so
 const flock=new THREE.Group();flock.name='Passing flock';group.add(flock);
 {
  const g=new THREE.BufferGeometry(),wing=[0,0,-.05, -.55,.02,.05, 0,0,.12, 0,0,-.05, 0,0,.12, .55,.02,.05];
  g.setAttribute('position',new THREE.Float32BufferAttribute(wing,3));g.computeVertexNormals();
  const mat=new THREE.MeshBasicMaterial({color:0x2c2a26,side:THREE.DoubleSide,fog:true});
  mat.onBeforeCompile=s=>{s.uniforms.uTime=fallTime;s.vertexShader='uniform float uTime;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   float phase=instanceMatrix[3].x*1.7+instanceMatrix[3].z*2.3;transformed.y+=abs(transformed.x)*sin(uTime*7.+phase)*.9;`);};
  mat.customProgramCacheKey=()=>'flock-v1';
  const birds=[];for(let i=0;i<11;i++){const k=Math.ceil(i/2),side=i%2?1:-1;birds.push({x:side*k*2,y:r(-.3,.3),z:k*2.4+r(-.3,.3),s:r(1.6,2)});}
  const mesh=new THREE.InstancedMesh(g,mat,birds.length);birds.forEach((b,i)=>{dummy.position.set(b.x,b.y,b.z);dummy.rotation.set(0,0,0);dummy.scale.setScalar(b.s);dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);});
  mesh.frustumCulled=false;flock.add(mesh);flock.rotation.y=-Math.PI/2;flock.visible=false;
 }

 updates.push(t=>{
  fallTime.value=t;
  // the flock crosses west to east over the far hills, then rests off-screen
  const cycle=(t%70)/70;flock.visible=cycle<.55;const u=cycle/.55;flock.position.set(-75+u*150,19+Math.sin(u*3.1)*3,-62+u*10);
 });
 const dayColor=new THREE.Color(0xd6cfc4),nightColor=new THREE.Color(0x3a3f4a);
 return {group,bridge:bridgeGroup,counts,groundAt,setViewport(height){smokeUniforms.uScale.value=height;},setDusk(f){smokeUniforms.uColor.value.lerpColors(dayColor,nightColor,f);},update(t){for(const f of updates)f(t);}};
}
