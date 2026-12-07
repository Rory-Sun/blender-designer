import * as THREE from 'three';
import {random,river,riverWidth} from './vegetation.js';

// Village animals with behaviour that procedural animation can carry convincingly. Each is built from a
// few shaped primitives and driven by a small state machine, not a looped clip:
// - white geese paddling a slow loop in the creek, looking about and up-ending to feed, with a V wake;
// - chickens in the yards and the stubble that walk with the head-hold-then-thrust of a real hen, peck
//   in bursts and glance around in quick snaps;
// - egrets that stalk the harvested field and the shallows with slow high steps and a sudden strike.
// Animals do not write to the (static) shadow map; soft contact shadows sit under the land animals.
const TAU=Math.PI*2;
const damp=(a,b,rate,dt)=>THREE.MathUtils.lerp(a,b,1-Math.exp(-rate*dt));
const wrapAngle=a=>THREE.MathUtils.euclideanModulo(a+Math.PI,TAU)-Math.PI;
const ease=t=>t*t*(3-2*t);

function blob(rx,ry,rz,deform,ws=20,hs=14){const g=new THREE.SphereGeometry(1,ws,hs),p=g.attributes.position,v=new THREE.Vector3();for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);if(deform)deform(v);p.setXYZ(i,v.x*rx,v.y*ry,v.z*rz);}g.computeVertexNormals();return g;}
function taperTube(points,r0,r1,seg=18,radial=10){
 const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),frames=curve.computeFrenetFrames(seg,false),pos=[],idx=[],uv=[];
 for(let i=0;i<=seg;i++){const t=i/seg,c=curve.getPointAt(t),r=r0+(r1-r0)*t,N=frames.normals[i],B=frames.binormals[i];
  for(let j=0;j<=radial;j++){const a=j/radial*TAU,ca=Math.cos(a),sa=Math.sin(a);pos.push(c.x+r*(ca*N.x+sa*B.x),c.y+r*(ca*N.y+sa*B.y),c.z+r*(ca*N.z+sa*B.z));uv.push(j/radial,t);}}
 for(let i=0;i<seg;i++)for(let j=0;j<radial;j++){const a=i*(radial+1)+j,b=a+radial+1;idx.push(a,b,a+1,a+1,b,b+1);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}
const mesh=(g,m,x=0,y=0,z=0)=>{const o=new THREE.Mesh(g,m);o.position.set(x,y,z);o.castShadow=false;o.receiveShadow=true;return o;};

export function createAnimals({scene,groundAt,mobile}){
 const rand=random(808),r=(a,b)=>a+(b-a)*rand(),group=new THREE.Group();group.name='Village animals';scene.add(group);
 const fc=document.createElement('canvas');fc.width=fc.height=256;
 {const g=fc.getContext('2d');g.fillStyle='#ffffff';g.fillRect(0,0,256,256);
  for(let row=0;row<14;row++)for(let col=0;col<12;col++){const x=col*22+(row%2)*11+r(-2,2),y=row*19+r(-2,2),w=13+r(-2,3);
   const gr=g.createLinearGradient(x,y-10,x,y+8);gr.addColorStop(0,'#ffffff');gr.addColorStop(1,`hsl(40,10%,${80+r(-4,4)}%)`);g.fillStyle=gr;
   g.beginPath();g.moveTo(x-w,y-12);g.lineTo(x-w,y);g.quadraticCurveTo(x,y+12,x+w,y);g.lineTo(x+w,y-12);g.fill();
   g.strokeStyle='rgba(120,112,98,.35)';g.lineWidth=1.2;g.beginPath();g.moveTo(x-w,y);g.quadraticCurveTo(x,y+12,x+w,y);g.stroke();}}
 const featherMap=new THREE.CanvasTexture(fc);featherMap.colorSpace=THREE.SRGBColorSpace;featherMap.wrapS=featherMap.wrapT=THREE.RepeatWrapping;featherMap.repeat.set(8,6);
 const featherBump=featherMap.clone();featherBump.colorSpace=THREE.NoColorSpace;
 const feather=new THREE.MeshStandardMaterial({color:0xd8d4ca,map:featherMap,bumpMap:featherBump,bumpScale:2.2,roughness:.9});
 const featherShade=new THREE.MeshStandardMaterial({color:0xc8c3b8,map:featherMap,bumpMap:featherBump,bumpScale:2.6,roughness:.92});
 const orange=new THREE.MeshStandardMaterial({color:0xe9822a,roughness:.5});
 const knob=new THREE.MeshStandardMaterial({color:0xc4611c,roughness:.45});
 const eye=new THREE.MeshStandardMaterial({color:0x0b0b0b,roughness:.2});
 const comb=new THREE.MeshStandardMaterial({color:0xc0261c,roughness:.6});
 const yellow=new THREE.MeshStandardMaterial({color:0xd9a536,roughness:.6});
 const black=new THREE.MeshStandardMaterial({color:0x1c1b19,roughness:.7});
 // soft round contact shadow, shared by every land animal
 const sc=document.createElement('canvas');sc.width=sc.height=64;{const g=sc.getContext('2d'),gr=g.createRadialGradient(32,32,2,32,32,31);gr.addColorStop(0,'rgba(0,0,0,.55)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);}
 const shadowMat=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(sc),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
 const contact=(size)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(size,size*1.25).rotateX(-Math.PI/2),shadowMat);m.renderOrder=1;group.add(m);return m;};
 const updates=[];

 // ---------------- geese
 const geeseGroup=new THREE.Group();geeseGroup.name='Geese';geeseGroup.userData.region='geese';group.add(geeseGroup);
 function makeGoose(){
  const g=new THREE.Group(),body=new THREE.Group();g.add(body);
  body.add(mesh(blob(.16,.12,.31,v=>{if(v.z<0){v.y+=.5*v.z*v.z;v.x*=1-.38*Math.pow(-v.z,1.4);}if(v.y<-.45)v.y=-.45+(v.y+.45)*.3;if(v.z>0)v.y+=.1*v.z;}),feather));
  for(const s of [-1,1]){const w=mesh(blob(.04,.038,.21,v=>{if(v.z<0){v.y+=.35*v.z*v.z;v.x*=1-.4*(-v.z);}}),featherShade,s*.11,.06,-.06);w.rotation.set(-.12,0,s*.28);body.add(w);}
  const neck=new THREE.Group();neck.position.set(0,.06,.2);body.add(neck);
  neck.add(mesh(taperTube([[0,-.03,-.03],[0,.09,.06],[0,.19,.06],[0,.27,.1]],.06,.034),feather));
  const head=new THREE.Group();head.position.set(0,.27,.1);neck.add(head);
  head.add(mesh(blob(.042,.046,.066),feather,0,.012,.03));
  const bill=mesh(new THREE.ConeGeometry(.024,.09,10).rotateX(Math.PI/2),orange,0,-.004,.1);head.add(bill);
  head.add(mesh(new THREE.SphereGeometry(.024,10,8),knob,0,.026,.074));
  for(const s of [-1,1])head.add(mesh(new THREE.SphereGeometry(.008,6,5),eye,s*.036,.02,.045));
  g.traverse(o=>{if(o.isMesh)o.userData.region='geese';});
  return {group:g,body,neck,head};
 }
 // The flock paddles a loop on the open water below the bridge pier: by = centre + L sin(theta),
 // drifting from bank to bank with cos(theta).
 const loop={by:1.4,L:2.7,lateral:.85},waterY=-.305;
 const loopPoint=(th,out=new THREE.Vector3())=>{const by=loop.by+loop.L*Math.sin(th),half=riverWidth(by);return out.set(river(by)+loop.lateral*half/1.9*Math.cos(th)*(.8+.2*Math.cos(2*th)),waterY,-by);};
 const wakeMaterial=()=>new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{uTime:{value:0},uStrength:{value:0}},
  vertexShader:'varying vec2 vP;void main(){vP=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`uniform float uTime,uStrength;varying vec2 vP;
   void main(){float d=.28-vP.y;if(d<0.){discard;}float arm=abs(abs(vP.x)-d*.36);
    float line=exp(-arm*arm/(.0016+d*.004))*exp(-d*1.6);float ripples=.55+.45*sin(d*38.-uTime*5.);
    float a=line*ripples*uStrength*.32;if(a<.003)discard;gl_FragColor=vec4(.86,.9,.88,a);}`});
 const geese=[];
 for(let i=0;i<3;i++){
  const goose=makeGoose(),wake=new THREE.Mesh(new THREE.PlaneGeometry(1.3,1.7).rotateX(-Math.PI/2).translate(0,0,-.55),wakeMaterial());
  wake.renderOrder=3;goose.group.add(wake);wake.position.y=-.051;
  const s=r(.94,1.06);goose.group.scale.setScalar(s);geeseGroup.add(goose.group);
  geese.push({...goose,wake,pos:new THREE.Vector3(),theta:-i*.48,yaw:0,speed:0,dabble:0,dabbleTimer:r(5,12)+i*3,dabbleLeft:0,look:0,lookTarget:0,lookTimer:r(1,3),phase:r(0,TAU),first:true});
 }
 const tmp=new THREE.Vector3(),tmp2=new THREE.Vector3(),prev=new THREE.Vector3();
 let attract=null,now=0;// a spot on the water the geese were called to, and until when
 updates.push((t,dt)=>{
  for(const [i,g] of geese.entries()){
   // feeding: up-end with the head under water, then come back up; paddling stops meanwhile
   g.dabbleTimer-=dt;if(g.dabbleTimer<=0&&g.dabbleLeft<=0){g.dabbleLeft=r(1.8,3.2);g.dabbleTimer=r(9,18);}
   if(g.dabbleLeft>0)g.dabbleLeft-=dt;
   g.dabble=damp(g.dabble,g.dabbleLeft>0?1:0,g.dabbleLeft>0?4.5:3,dt);
   // stay roughly evenly spaced: the one behind closes a gap, the one in front eases off
   const stroke=1+.22*Math.sin(t*2.6+g.phase);// each paddle stroke surges a little
   prev.copy(g.pos);let desired=null;
   if(attract&&t<attract.until){
    // called: paddle over to the spot (spread out, kept inside the channel), then feed there
    const by=-(attract.z+(i-1)*.35),half=riverWidth(by),tx=THREE.MathUtils.clamp(attract.x+(i-1)*.4,river(by)-half*.75,river(by)+half*.75),tz=-by;
    const dx=tx-g.pos.x,dz=tz-g.pos.z,dist=Math.hypot(dx,dz);
    g.speed=damp(g.speed,dist>.3?.24:0,2,dt);
    if(dist>.05){g.pos.x+=dx/dist*Math.min(dist,g.speed*stroke*dt);g.pos.z+=dz/dist*Math.min(dist,g.speed*stroke*dt);desired=Math.atan2(dx,dz);}
    if(dist<.4&&g.dabbleLeft<=0&&rand()<dt*.8)g.dabbleLeft=r(1.5,2.6);
    g.rejoin=true;
   }else{
    if(g.rejoin){// pick up the loop again from wherever this goose is now
     const by=-g.pos.z,sn=THREE.MathUtils.clamp((by-loop.by)/loop.L,-1,1),th=Math.asin(sn);g.theta=g.pos.x>=river(by)?th:Math.PI-th;g.rejoin=false;}
    // stay roughly evenly spaced: the one behind closes a gap, the one in front eases off
    const ahead=i?wrapAngle(geese[i-1].theta-g.theta):.48,spacing=THREE.MathUtils.clamp((ahead-.48)*1.5,-.5,.6);
    const target=(.115+.03*Math.sin(t*.21+i*2))*(1+spacing)*(1-.85*g.dabble);
    g.speed=damp(g.speed,target,1.5,dt);
    const arc=Math.hypot(loop.L,loop.lateral)*.9;g.theta+=g.speed*stroke*dt/arc;
    loopPoint(g.theta,tmp);loopPoint(g.theta+.02,tmp2);
    if(g.first)g.pos.copy(tmp);else g.pos.lerp(tmp,1-Math.exp(-2*dt));
    desired=Math.atan2(tmp2.x-tmp.x,tmp2.z-tmp.z);
   }
   const moved=g.pos.distanceTo(prev);if(moved>dt*.04&&!g.first)desired=Math.atan2(g.pos.x-prev.x,g.pos.z-prev.z);
   if(desired!==null)g.yaw=g.first?desired:g.yaw+wrapAngle(desired-g.yaw)*(1-Math.exp(-2.2*dt));g.first=false;
   g.group.position.set(g.pos.x,waterY+.055+.007*Math.sin(t*1.7+g.phase),g.pos.z);g.group.rotation.set(0,g.yaw,0);
   g.body.rotation.set(.55*g.dabble+.015*Math.sin(t*2.6+g.phase),0,.03*Math.sin(t*1.3+g.phase));
   // look around: hold a direction, then turn to a new one
   g.lookTimer-=dt;if(g.lookTimer<=0){g.lookTarget=r(-.9,.9)*(rand()<.3?1:.45);g.lookTimer=r(1.2,4);}
   g.look=damp(g.look,g.lookTarget*(1-g.dabble),5,dt);
   g.neck.rotation.set(2.1*g.dabble+.06*Math.sin(t*.9+g.phase),g.look*.45,0);
   g.head.rotation.set(-.35*g.dabble+.05*Math.sin(t*1.1+g.phase),g.look*.6,.08*Math.sin(t*.7+g.phase)*(1-g.dabble));
   g.wake.material.uniforms.uTime.value=t;g.wake.material.uniforms.uStrength.value=THREE.MathUtils.clamp(g.speed/.12,0,1.4);
  }
 });

 // ---------------- chickens
 function makeChicken({plumage,tail,neckColor,rooster}){
  const body=new THREE.MeshStandardMaterial({color:plumage,roughness:.9}),tailMat=new THREE.MeshStandardMaterial({color:tail,roughness:.55}),hackle=new THREE.MeshStandardMaterial({color:neckColor||plumage,roughness:.85});
  const g=new THREE.Group(),pivot=new THREE.Group();pivot.position.y=.2;g.add(pivot);
  pivot.add(mesh(blob(.095,.1,.135,v=>{if(v.z<0)v.y+=.55*v.z*v.z;if(v.y<-.6)v.y=-.6+(v.y+.6)*.4;if(v.z>.3)v.y+=.15*(v.z-.3);}),body));
  const n=rooster?7:4;for(let k=0;k<n;k++){const f=mesh(blob(.014,rooster?.11:.06,.04,v=>{v.z+=.3*v.y*v.y;}),tailMat,0,.08+(rooster?.03:0),-.11);f.rotation.set(-.5-k*.06,0,(k-(n-1)/2)*.16);pivot.add(f);}
  for(const s of [-1,1]){const w=mesh(blob(.03,.06,.1),body,s*.085,.01,-.01);w.rotation.z=s*.15;pivot.add(w);}
  const neck=new THREE.Group();neck.position.set(0,.06,.08);pivot.add(neck);
  neck.add(mesh(blob(.046,.075,.046),hackle,0,.04,.01));
  const head=new THREE.Group();head.position.set(0,.11,.03);neck.add(head);
  head.add(mesh(blob(.036,.04,.048),hackle));
  head.add(mesh(new THREE.ConeGeometry(.015,.035,8).rotateX(Math.PI/2),yellow,0,-.006,.058));
  const cn=rooster?5:3;for(let k=0;k<cn;k++)head.add(mesh(new THREE.SphereGeometry(rooster?.02:.013,8,6),comb,0,.04+(rooster?.012:0)+.006*Math.sin(k/(cn-1)*Math.PI),-.02+k*(.05/(cn-1))));
  for(const s of [-1,1]){head.add(mesh(new THREE.SphereGeometry(rooster?.014:.009,6,5),comb,s*.008,-.032,.035));head.add(mesh(new THREE.SphereGeometry(.0065,6,5),eye,s*.031,.012,.02));}
  const legs=[-1,1].map(s=>{const hip=new THREE.Group();hip.position.set(s*.035,-.06,0);pivot.add(hip);
   hip.add(mesh(new THREE.CylinderGeometry(.009,.008,.14,5).translate(0,-.07,0),yellow));
   for(const a of [-.45,0,.45]){const toe=mesh(new THREE.CylinderGeometry(.005,.004,.05,4).rotateX(Math.PI/2).translate(0,0,.022),yellow,0,-.138,0);toe.rotation.y=a;hip.add(toe);}
   return hip;});
  g.traverse(o=>{if(o.isMesh)o.userData.region='village';});
  return {group:g,pivot,neck,head,legs};
 }
 const flocks=[
  {home:[12.4,-7.7],radius:1.0,birds:[{plumage:0xa0521f,tail:0x1d2a24,neckColor:0xd9902e,rooster:true},{plumage:0x8a5a2b,tail:0x4a2e18}]},
  {home:[16.6,-11.9],radius:.9,birds:[{plumage:0xc89a5a,tail:0x6b4524},{plumage:0x2a2622,tail:0x161513}]},
  {home:[10.9,-15.9],radius:.8,birds:[{plumage:0xeeeae2,tail:0xd8d3c9},{plumage:0x8a5a2b,tail:0x4a2e18}]},
 ];
 const chickens=[];
 for(const f of flocks)for(const look of f.birds.slice(0,mobile?1:2)){
  const c=makeChicken(look),y=groundAt(f.home[0],f.home[1]);const s=look.rooster?1.08:r(.92,1);c.group.scale.setScalar(s);group.add(c.group);
  const a=r(0,TAU),x=f.home[0]+Math.cos(a)*f.radius*.5,z=f.home[1]+Math.sin(a)*f.radius*.5;
  chickens.push({...c,home:f.home,radius:f.radius,y,x,z,yaw:r(0,TAU),mode:'idle',timer:r(.5,2),phase:0,target:null,pecks:0,peckT:0,headYaw:0,headTarget:0,snapTimer:0,shadow:contact(.3*s)});
 }
 let grain=null;const dummy=new THREE.Object3D();
 const grainMesh=new THREE.InstancedMesh(new THREE.SphereGeometry(.009,5,4),new THREE.MeshStandardMaterial({color:0xd9b25a,roughness:.7}),40);grainMesh.visible=false;grainMesh.frustumCulled=false;group.add(grainMesh);
 const nearGrain=c=>grain&&now<grain.until&&Math.hypot(c.x-grain.x,c.z-grain.z)<.7;
 const chooseChickenMode=c=>{if(nearGrain(c)){c.mode='peck';c.pecks=3+Math.floor(r(0,4));c.peckT=0;return;}const p=rand();if(p<.45){const a=r(0,TAU),d=Math.sqrt(rand())*c.radius;c.target=[c.home[0]+Math.cos(a)*d,c.home[1]+Math.sin(a)*d];c.mode='walk';}else if(p<.85){c.mode='peck';c.pecks=1+Math.floor(r(1,4));c.peckT=0;}else{c.mode='idle';c.timer=r(1,2.5);}};
 updates.push((t,dt)=>{
  for(const c of chickens){
   let pitch=0,neckDrop=0,headThrust=0,bob=0,stepping=false;
   // quick glances: the head snaps to a new direction and holds it
   c.snapTimer-=dt;if(c.snapTimer<=0){c.headTarget=r(-.9,.9);c.snapTimer=r(.3,.95);}
   c.headYaw=damp(c.headYaw,c.headTarget,22,dt);
   if(c.mode==='idle'){c.timer-=dt;if(c.timer<=0)chooseChickenMode(c);}
   else if(c.mode==='peck'){
    c.peckT+=dt;const u=c.peckT%.5;const down=u<.09?ease(u/.09):u<.14?1:u<.26?1-ease((u-.14)/.12):0;
    pitch=.42*Math.min(1,c.peckT*6);neckDrop=down;c.headYaw*=1-down;
    if(c.peckT>c.pecks*.5){c.mode='idle';c.timer=r(.4,1.6);}
   }else if(c.mode==='walk'||c.mode==='rush'){
    const rush=c.mode==='rush';
    const dx=c.target[0]-c.x,dz=c.target[1]-c.z,dist=Math.hypot(dx,dz),want=Math.atan2(dx,dz),err=wrapAngle(want-c.yaw);
    c.yaw+=THREE.MathUtils.clamp(err,-(rush?8:5)*dt,(rush?8:5)*dt);
    if(dist<.04){if(rush){c.mode='peck';c.pecks=5+Math.floor(r(0,4));c.peckT=0;}else{c.mode='idle';c.timer=r(.3,1.2);}}
    else if(Math.abs(err)<(rush?.8:.5)){const v=(rush?.85:.3)*Math.min(1,dist*4);c.x+=Math.sin(c.yaw)*v*dt;c.z+=Math.cos(c.yaw)*v*dt;c.phase+=dt*(rush?6.5:3.6);stepping=true;pitch=rush?.18:0;}
    else c.phase+=dt*2.4,stepping=true;// shuffle round on the spot while turning
    // head-hold: the head stays put in the world while the body walks under it, then thrusts forward
    const half=(c.phase*2)%1;headThrust=half<.82?.03-.062*(half/.82):-.032+.062*ease((half-.82)/.18);
    bob=.006*Math.abs(Math.sin(c.phase*Math.PI*2));
   }
   c.group.position.set(c.x,c.y,c.z);c.group.rotation.y=c.yaw;
   c.pivot.position.y=.2+bob;c.pivot.rotation.set(pitch,0,stepping?.035*Math.sin(c.phase*TAU):0);
   c.neck.position.z=.08+headThrust;c.neck.rotation.set(neckDrop*1.15,c.headYaw*.35,0);
   c.head.rotation.set(-neckDrop*.2,c.headYaw*.65,.12*Math.sin(t*.8+c.home[0])*(c.mode==='idle'?1:0));
   c.legs.forEach((leg,k)=>{const sw=stepping?Math.sin(c.phase*TAU+k*Math.PI):0;leg.rotation.x=-.5*sw;leg.position.y=-.06+(stepping?Math.max(0,sw)*.018:0);});
   c.shadow.position.set(c.x,c.y+.012,c.z);c.shadow.rotation.y=c.yaw;
  }
 });

 updates.push(t=>{if(!grain)return;const left=grain.until-t;if(left<=0){grainMesh.visible=false;grain=null;return;}
  const k=Math.min(1,left/4);for(let i=0;i<grain.points.length;i++){const p=grain.points[i];dummy.position.set(p[0],p[1],p[2]);dummy.rotation.set(0,0,0);dummy.scale.setScalar(k*p[3]);dummy.updateMatrix();grainMesh.setMatrixAt(i,dummy.matrix);}grainMesh.instanceMatrix.needsUpdate=true;});

 // ---------------- egrets
 function makeEgret(){
  const g=new THREE.Group(),pivot=new THREE.Group();pivot.position.y=.5;g.add(pivot);
  pivot.add(mesh(blob(.052,.058,.165,v=>{if(v.z<0){v.y+=.12*v.z*v.z;v.x*=1-.45*(-v.z);v.y*=1-.3*(-v.z);}if(v.z>0)v.y+=.12*v.z;}),feather));
  for(const s of [-1,1]){const w=mesh(blob(.022,.042,.16,v=>{if(v.z<0){v.y-=.1*v.z*v.z;v.x*=1-.5*(-v.z);}}),featherShade,s*.04,.018,-.055);w.rotation.set(.05,s*.04,s*.1);pivot.add(w);}
  for(let k=0;k<5;k++){const plume=mesh(blob(.006,.004,.09),featherShade,(k-2)*.012,-.005,-.21);plume.rotation.x=.25+k%2*.08;pivot.add(plume);}
  const neck=new THREE.Group();neck.position.set(0,.05,.13);pivot.add(neck);
  neck.add(mesh(taperTube([[0,-.02,-.01],[0,.07,-.045],[0,.14,.0],[0,.21,.055],[0,.27,.035],[0,.31,.06]],.022,.012,24,8),feather));
  const head=new THREE.Group();head.position.set(0,.31,.06);neck.add(head);
  head.add(mesh(blob(.02,.022,.04),feather,0,.005,.01));
  head.add(mesh(new THREE.ConeGeometry(.0085,.12,8).rotateX(Math.PI/2),yellow,0,-.002,.09));
  for(const s of [-1,1])head.add(mesh(new THREE.SphereGeometry(.0055,6,5),eye,s*.02,.01,.02));
  const legs=[-1,1].map(s=>{const hip=new THREE.Group();hip.position.set(s*.03,-.03,0);pivot.add(hip);
   hip.add(mesh(new THREE.CylinderGeometry(.011,.008,.22,5).translate(0,-.11,0),black));
   const knee=new THREE.Group();knee.position.y=-.22;hip.add(knee);
   knee.add(mesh(new THREE.CylinderGeometry(.007,.006,.25,5).translate(0,-.125,0),black));
   for(const a of [-.5,0,.5]){const toe=mesh(new THREE.CylinderGeometry(.004,.003,.075,4).rotateX(Math.PI/2).translate(0,0,.034),black,0,-.248,0);toe.rotation.y=a;knee.add(toe);}
   return {hip,knee};});
  return {group:g,pivot,neck,head,legs};
 }
 const egrets=[];
 const egretSpots=[{home:[12.2,-11.7],radius:.95,base:null},{home:[river(-3)+riverWidth(-3)*.62,3.0],radius:.45,base:waterY-.13,wader:true}];
 for(const spot of egretSpots){
  const e=makeEgret(),y=spot.base??groundAt(spot.home[0],spot.home[1]);group.add(e.group);
  egrets.push({...e,...spot,y,x:spot.home[0],z:spot.home[1],yaw:spot.wader?-2.4:r(0,TAU),mode:'stand',timer:r(2,5),phase:0,target:null,strike:0,strikeT:0,look:0,lookTarget:0,lookTimer:r(1,3),shadow:spot.wader?null:contact(.42)});
 }
 updates.push((t,dt)=>{
  for(const e of egrets){
   let walking=false;
   e.lookTimer-=dt;if(e.lookTimer<=0){e.lookTarget=r(-.7,.7);e.lookTimer=r(2,5);}
   e.look=damp(e.look,e.lookTarget,2.2,dt);
   if(e.mode==='stand'){e.timer-=dt;if(e.timer<=0){const p=rand();
     if(p<(e.wader?.25:.5)){const a=r(0,TAU),d=Math.sqrt(rand())*e.radius;e.target=[e.home[0]+Math.cos(a)*d,e.home[1]+Math.sin(a)*d];e.mode='walk';}
     else if(p<.8){e.mode='strike';e.strikeT=0;}else e.timer=r(2,5);}}
   else if(e.mode==='strike'){
    // a slow lean, then the neck shoots down; a short hold, then an unhurried recovery
    e.strikeT+=dt;const u=e.strikeT;e.strike=u<.6?.25*ease(u/.6):u<.72?.25+.75*ease((u-.6)/.12):u<1.0?1:u<1.7?1-ease((u-1)/.7):0;
    if(u>1.7){e.mode='stand';e.timer=r(3,8);e.strike=0;}
   }else if(e.mode==='walk'){
    const dx=e.target[0]-e.x,dz=e.target[1]-e.z,dist=Math.hypot(dx,dz),want=Math.atan2(dx,dz),err=wrapAngle(want-e.yaw);
    e.yaw+=THREE.MathUtils.clamp(err,-1.2*dt,1.2*dt);
    if(dist<.05&&(e.phase%1)<.04){e.mode='stand';e.timer=r(3,7);}
    else{walking=true;e.phase+=dt/1.4;if(Math.abs(err)<.6&&dist>.05){const v=.17;e.x+=Math.sin(e.yaw)*v*dt;e.z+=Math.cos(e.yaw)*v*dt;}}
   }
   e.group.position.set(e.x,e.y,e.z);e.group.rotation.y=e.yaw;
   const cyc=e.phase%1,tilt=.38-.55*e.strike;// keep the legs vertical under the tilted body
   // one leg swings at a time: the left in the first half of the cycle, the right in the second
   e.legs.forEach((leg,k)=>{
    if(!walking){leg.hip.rotation.x=damp(leg.hip.rotation.x,tilt,6,dt);leg.knee.rotation.x=damp(leg.knee.rotation.x,0,6,dt);return;}
    const own=(cyc-k*.5+1)%1;
    if(own<.5){const u=own/.5;leg.hip.rotation.x=tilt+.16-.32*ease(u);leg.knee.rotation.x=1.1*Math.sin(Math.PI*u);}
    else{const u=(own-.5)/.5;leg.hip.rotation.x=tilt-.16+.32*u;leg.knee.rotation.x=0;}
   });
   const pump=walking?Math.sin(cyc*TAU*2):0;
   e.pivot.position.y=.5-(walking?.012*(1-Math.abs(Math.sin(cyc*TAU))):0);
   e.pivot.rotation.set(-.38+.55*e.strike,0,0);
   e.neck.position.z=.13+.025*pump+.05*e.strike;
   e.neck.rotation.set(.3+.04*Math.sin(t*.5+e.home[0])+1.0*e.strike,e.look*.35*(1-e.strike),0);
   e.head.rotation.set(.22*e.strike,e.look*.5*(1-e.strike),.15*Math.sin(t*.6+e.home[1])*(e.mode==='stand'?1:0));
   if(e.shadow){e.shadow.position.set(e.x,e.y+.012,e.z);e.shadow.rotation.y=e.yaw;}
  }
 });

 let last=null;
 const leader=new THREE.Vector3();
 return {group,geeseGroup,counts:{geese:geese.length,chickens:chickens.length,egrets:egrets.length},
  get leader(){return geese[0]?leader.copy(geese[0].group.position):leader;},
  // where each kind of sound should come from, for the positional audio
  voices:{goose:()=>geese[0]&&geese[0].pos.toArray(),hen:()=>{const h=chickens.filter((c,i)=>i>0);const c=h[Math.floor(rand()*h.length)];return c&&[c.x,c.y,c.z];},rooster:()=>chickens[0]&&[chickens[0].x,chickens[0].y,chickens[0].z]},
  // a handful of grain on the field: chickens within reach run over and peck at it
  feed(point){const y=groundAt(point.x,point.z);grain={x:point.x,z:point.z,until:now+11,points:Array.from({length:40},()=>{const a=r(0,TAU),d=Math.sqrt(rand())*.3;return [point.x+Math.cos(a)*d,y+.008,point.z+Math.sin(a)*d,r(.7,1.3)];})};grainMesh.visible=true;
   let n=0;for(const c of chickens){const d=Math.hypot(c.x-point.x,c.z-point.z);if(d<10){const a=r(0,TAU),o=r(.08,.3);c.target=[point.x+Math.cos(a)*o,point.z+Math.sin(a)*o];c.mode='rush';c.y=y;n++;}}return n;},
  // a call from the water: if the geese are near enough they come over to look
  call(point){const lead=geese[0];if(!lead||lead.pos.distanceTo(tmp.set(point.x,lead.pos.y,point.z))>7)return false;attract={x:point.x,z:point.z,until:now+9};return true;},
  update(t){now=t;if(last===null){last=t;}const dt=Math.min(.1,Math.max(0,t-last));last=t;for(const u of updates)u(t,dt);}};
}
