import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {random} from './vegetation.js';
import {houses,houseAngles} from './village-layout.js';

// A southern Chinese hill village: rammed-earth and whitewashed houses under small grey tiles. Roofs
// are concave (steep at the ridge, flatter at the eaves), whitewashed houses have stepped horse-head
// gable walls, windows are timber lattices and doors sit in granite frames. Geometry, not a painted
// facade, gives the eaves, lattices and openings their depth.

// The photo textures are tan and dark; whitewash and granite keep only their luminance detail and take
// their colour from here.
export function lifted(source,tint,base,gain,key){const m=source.clone();m.color.set(0xffffff);
 m.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
  diffuseColor.rgb=vec3(${tint.map(v=>v.toFixed(3)).join(',')})*(${base.toFixed(2)}+${gain.toFixed(2)}*dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)));`);};
 m.customProgramCacheKey=()=>key;return m;}

export function createVillage(scene, materials) {
 const rand=random(619), batches=new Map(), tiles=[], dummy=new THREE.Object3D(), chimneys=[], fronts=[];
 let weather=null;
 const timber=materials.wood.clone();timber.color.set(0x7a6650);
 const lattice=materials.wood.clone();lattice.color.set(0x4e3c2b);
 const doorWood=materials.wood.clone();doorWood.color.set(0x5a4130);
 const lime=lifted(materials.plaster,[.72,.70,.66],.80,.6,'whitewash-v1');lime.normalScale.set(.45,.45);lime.vertexColors=true;
 const clay=materials.earthwall.clone();clay.color.set(0xc9a06a);clay.normalScale.set(.7,.7);clay.vertexColors=true;
 // Rammed earth is built in courses about 40 cm deep; each course reads as a band with a darker seam.
 clay.onBeforeCompile=s=>{
  s.vertexShader='varying vec3 vWallPos;\n'+s.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\n vWallPos=(modelMatrix*vec4(transformed,1.)).xyz;');
  s.fragmentShader='varying vec3 vWallPos;\n'+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
   float course=vWallPos.y/.41+.10*sin(vWallPos.x*1.9+vWallPos.z*1.4);
   float layer=fract(course);
   float seam=smoothstep(0.,.07,layer)*smoothstep(1.,.92,layer);
   diffuseColor.rgb*=mix(.74,1.,seam)*(.92+.08*sin(floor(course)*12.9898));`);
 };clay.customProgramCacheKey=()=>'rammed-earth-v1';
 const tileMat=materials.roof.clone();tileMat.color.set(0x9ba1a1);tileMat.normalScale.set(.5,.5);
 const underlay=new THREE.MeshStandardMaterial({color:0x2c2f2f,roughness:.95,side:THREE.DoubleSide});
 const ridgeMat=new THREE.MeshStandardMaterial({color:0x3e4243,roughness:.9});
 const stone=materials.stone.clone();stone.color.set(0x9a958a);
 const granite=lifted(materials.stone,[.62,.60,.56],.62,1.6,'granite-v1');granite.normalScale.set(.4,.4);
 const interior=new THREE.MeshStandardMaterial({color:0x0d0d0b,roughness:1});
 const lampFor=()=>new THREE.MeshStandardMaterial({color:0x0d0b08,emissive:0xf09040,emissiveIntensity:0,roughness:1});
 const houseLights=[],lanternMat=new THREE.MeshStandardMaterial({color:0x8e1f14,emissive:0xff5a1e,emissiveIntensity:.12,roughness:.7});
 let lamp=null,lampLit=null;
 const red=new THREE.MeshStandardMaterial({color:0x9a2b20,roughness:.85});
 const pottery=new THREE.MeshStandardMaterial({color:0x75604b,roughness:.95,side:THREE.DoubleSide});
 const metal=new THREE.MeshStandardMaterial({color:0x373b32,roughness:.7,metalness:.6});
 function add(g,m,x=0,y=0,z=0,rx=0,ry=0,rz=0){dummy.position.set(x,y,z);dummy.rotation.set(rx,ry,rz);dummy.scale.set(1,1,1);dummy.updateMatrix();g.applyMatrix4(dummy.matrix);
  if(m===lime||m===clay){
   const p=g.attributes.position,colors=[];
   for(let i=0;i<p.count;i++){const px=p.getX(i),py=p.getY(i),pz=p.getZ(i),grain=.5+.5*Math.sin(px*15.7+pz*9.1+Math.sin(py*11.));
    let shade=1;
    if(weather){
     // rising damp at the foot, grime under the eaves and streaks below each window sill
     const damp=(1-THREE.MathUtils.smoothstep(py,weather.base,weather.base+.62+grain*.2))*(m===lime?.30:.18);
     const eaves=THREE.MathUtils.smoothstep(py,weather.top-.5,weather.top)*(.06+grain*.08);
     let runoff=0;for(const o of weather.windows){const below=o.y-o.h/2-py;if(below>0&&below<.8)runoff+=Math.exp(-Math.pow((px-o.x)/(o.w*.42),4))*Math.exp(-below*4)*(.07+grain*.08);}
     shade=1-damp-eaves-runoff;
    }
    colors.push(shade,shade*(1-(1-shade)*.08),shade*(1-(1-shade)*.25));
   }g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  }const a=batches.get(m)||[];a.push(g);batches.set(m,a);}
 function box(x,y,z,w,h,d,m,rx=0,ry=0,rz=0){add(new THREE.BoxGeometry(w,h,d,...((m===lime||m===clay)?[Math.max(1,Math.ceil(w*5)),Math.max(1,Math.ceil(h*5)),1]:[1,1,1])),m,x,y,z,rx,ry,rz);}
 function beam(a,b,r,m=timber){const p=new THREE.Vector3(...a),q=new THREE.Vector3(...b),g=new THREE.CylinderGeometry(r,r*1.07,p.distanceTo(q),6);g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),q.clone().sub(p).normalize()));add(g,m,...p.add(q).multiplyScalar(.5).toArray());}
 function ribbon(rows,point,m){const p=[],uv=[],idx=[];for(let j=0;j<=rows;j++)for(let i=0;i<2;i++){const q=point(j/rows,i);p.push(...q);uv.push(i,j/rows);}
  for(let j=0;j<rows;j++){const a=j*2;idx.push(a,a+2,a+1,a+1,a+2,a+3);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();add(g,m);}
 function windowAt(cx,cy,z,w,h,glow){
  box(cx,cy,z-.11,w,h,.05,glow?lampLit:lamp);
  // frame, then a lattice of thin bars: three mullions and three transoms
  box(cx-w/2-.035,cy,z,.07,h+.07,.12,timber);box(cx+w/2+.035,cy,z,.07,h+.07,.12,timber);
  box(cx,cy+h/2+.035,z,w+.14,.07,.13,timber);
  for(let i=1;i<4;i++){box(cx-w/2+i*w/4,cy,z-.02,.022,h,.035,lattice);box(cx,cy-h/2+i*h/4,z-.02,w,.022,.035,lattice);}
  box(cx,cy-h/2-.045,z+.03,w+.2,.07,.2,granite);
 }
 function doorAt(cx,cy,z,w,h,festive){
  box(cx,cy,z-.12,w,h,.05,interior);
  for(const side of [-1,1]){
   const lx=cx+side*w/4;box(lx,cy,z-.06,w/2-.012,h-.02,.06,doorWood);
   for(let k=-1;k<=1;k+=2)box(lx+k*w*.09,cy,z-.025,.012,h-.06,.012,lattice);
   add(new THREE.TorusGeometry(.034,.007,5,10),metal,cx+side*.07,cy+.05,z-.02);
  }
  box(cx-w/2-.08,cy,z,.16,h+.05,.24,granite);box(cx+w/2+.08,cy,z,.16,h+.05,.24,granite);
  box(cx,cy+h/2+.1,z,w+.48,.2,.26,granite);box(cx,cy-h/2-.03,z+.07,w+.32,.07,.32,granite);
  if(festive){
   // faded red couplets either side and a short banner above, as on nearly every village door
   for(const side of [-1,1])box(cx+side*(w/2+.29),cy+.12,z+.005,.19,1.25,.012,red);
   box(cx,cy+h/2+.34,z+.005,w*.8,.19,.012,red);
  }
 }

 houses.forEach(([x,z,w,d,h,type],houseIndex)=>{
  const batchStarts=new Map([...batches].map(([m,gs])=>[m,gs.length])),tileStart=tiles.length,chimneyStart=chimneys.length;
  const base=.52,top=base+h,front=z+d/2,back=z-d/2,wall=type===0?clay:type===2?timber:lime,horseHead=type===1;
  weather={base,top,windows:[]};
  // rough stone plinth with irregular coursed blocks on the face
  box(x,.32,z,w+.14,.42,d+.14,stone);
  for(let row=0;row<2;row++)for(let col=0;col<Math.ceil(w/.42);col++){const bw=.30+rand()*.16,bx=x-w/2+(col+.5)*.42-(row%2)*.18;if(Math.abs(bx-x)>w/2)continue;box(bx,.2+row*.17,front+.08,bw,.14+rand()*.03,.14,stone);}
  box(x,base+h/2,back,w,h,.24,wall);box(x-w/2+.11,base+h/2,z,.22,h,d,wall);box(x+w/2-.11,base+h/2,z,.22,h,d,wall);
  const glow=houseIndex===0||houseIndex===4;
  lamp=lampFor();lampLit=lampFor();lampLit.emissiveIntensity=.75;houseLights.push({lamp,lampLit,base:glow?.75:0,at:[.32,.55,.4,.7,.47,.62,.78][houseIndex%7]});
  const openings=[{x:x-.05,y:base+.98,w:1.02,h:1.96,door:true},{x:x-w*.31,y:base+1.5,w:.62,h:.66,glow},{x:x+w*.31,y:base+1.5,w:.62,h:.66}];
  if(h>3.3)for(const dx of [-w*.28,w*.28])openings.push({x:x+dx,y:base+2.85,w:.52,h:.46});
  weather.windows=openings.filter(o=>!o.door);
  const xs=[x-w/2,x+w/2,...openings.flatMap(o=>[o.x-o.w/2,o.x+o.w/2])].sort((a,b)=>a-b),ys=[base,top,...openings.flatMap(o=>[o.y-o.h/2,o.y+o.h/2])].sort((a,b)=>a-b);
  for(let i=0;i<xs.length-1;i++)for(let j=0;j<ys.length-1;j++){
   const cx=(xs[i]+xs[i+1])/2,cy=(ys[j]+ys[j+1])/2;
   if(!openings.some(o=>Math.abs(cx-o.x)<o.w/2-.001&&Math.abs(cy-o.y)<o.h/2-.001))box(cx,cy,front-.08,xs[i+1]-xs[i],ys[j+1]-ys[j],.24,wall);
  }
  for(const o of openings){if(o.door)doorAt(o.x,o.y,front+.06,o.w,o.h,houseIndex<4);else windowAt(o.x,o.y,front+.06,o.w,o.h,o.glow);}
  box(x-.05,.34,front+.34,1.6,.16,.5,granite);
  if(houseIndex===0||houseIndex===2)for(const side of [-1,1]){const lx=x-.05+side*.78,ly=base+2.32,lz=front+.42;
   add(new THREE.LatheGeometry([0,.05,.11,.14,.15,.14,.11,.05,0].map((r,k)=>new THREE.Vector2(r,k*.034)),12),lanternMat,lx,ly-.14,lz);
   box(lx,ly+.02,lz,.07,.03,.07,timber);box(lx,ly-.165,lz,.07,.03,.07,timber);beam([lx,ly+.03,lz],[lx,ly+.28,lz-.18],.006,timber);}

  // Concave roof profile: drop(t) = R(1-(1-t)^1.35) from the ridge (t=0) to the eave (t=1).
  const rise=d*.34,overhang=.62,span=d/2+overhang,gable=horseHead?0:.38,tw=(d/2)/span,R=(rise-.04)/(1-Math.pow(1-tw,1.35));
  const profile=t=>top+rise-R*(1-Math.pow(1-t,1.35)),slopeAt=t=>Math.atan(R*1.35*Math.pow(1-t,.35)/span);
  const x0=x-w/2-gable+(horseHead?.24:0),x1=x+w/2+gable-(horseHead?.24:0);
  for(const side of [-1,1]){
   ribbon(14,(t,i)=>[i?x1:x0,profile(t)-.05,z+side*t*span],underlay);
   // eave board and exposed rafter ends under the overhang
   const eaveY=profile(1);box(x,eaveY-.08,z+side*(span-.02),x1-x0,.1,.06,timber);
   for(let tx=x0+.12;tx<x1-.05;tx+=.3)beam([tx,profile(tw)-.12,z+side*(d/2-.05)],[tx,eaveY-.12,z+side*(span-.06)],.03);
   // small grey tiles laid in convex runs down the slope, each following the local pitch
   let s=0;
   for(let t=0;t<=1.0001;t+=.005){
    s+=span*.005/Math.cos(slopeAt(t));if(s<.2)continue;s=0;
    for(let tx=x0+.1;tx<x1-.05;tx+=.205)tiles.push({x:tx,y:profile(t)+.035,z:z+side*t*span,rx:Math.PI/2+side*slopeAt(t),shade:.62+rand()*.24});
   }
  }
  // main ridge with upturned ends
  const ridgeL=x1-x0;box(x,top+rise+.07,z,ridgeL,.2,.26,ridgeMat);
  for(const e of [-1,1])box(x+e*(ridgeL/2-.08),top+rise+.2,z,.36,.12,.22,ridgeMat,0,0,e*.55);
  if(horseHead){
   // stepped horse-head gables rise above the roofline and carry their own tiled caps
   const tiers=[[0,d*.17,top+rise+.42],[d*.17,d*.36,profile(d*.17/span)+.34],[d*.36,d/2+.12,profile(d*.36/span)+.3]];
   for(const e of [-1,1]){
    const gx=x+e*(w/2-.11);
    for(const [a,b,hY] of tiers)for(const side of (a===0?[0]:[-1,1])){
     const zc=a===0?z:z+side*(a+b)/2,len=a===0?2*b:b-a;
     box(gx,(top+hY)/2,zc,.26,hY-top,len,lime);
     box(gx,hY+.05,zc,.44,.1,len+.08,ridgeMat);
     // each tier ends in an upturned cap, the 'horse head'
     if(a>0)box(gx,hY+.12,z+side*(b+.02),.4,.08,.26,ridgeMat,-side*.45,0,0);
    }
   }
  }else{
   for(const side of [-1,1]){
    const shape=new THREE.Shape();shape.moveTo(-d/2,0);shape.lineTo(d/2,0);shape.lineTo(0,rise-.06);shape.closePath();const g=new THREE.ShapeGeometry(shape);g.rotateY(Math.PI/2);add(g,wall,x+side*(w/2-.012),top,z);
    // purlin ends project through the overhanging gable
    for(const t of [0,.45,.8])for(const s2 of (t===0?[0]:[-1,1]))beam([x+side*(w/2-.1),profile(t)-.14,z+s2*t*span],[x+side*(w/2+gable+.05),profile(t)-.14,z+s2*t*span],.06);
   }
  }
  if(houseIndex===1||houseIndex===4){const cx=x+w*.23,cz=z-.45,cy=top+rise*.7;box(cx,cy+.25,cz,.42,1.0,.46,stone);box(cx,cy+.8,cz,.52,.09,.56,ridgeMat);chimneys.push(new THREE.Vector3(cx,cy+.9,cz));}
  // a bench, stacked firewood and open earthenware pots, clear of each doorway
  if(houseIndex===0||houseIndex===2){const bx=x+w*.34,bz=front+.62;box(bx,.77,bz,.83,.075,.30,timber);for(const dx of [-.29,.29])box(bx+dx,.52,bz,.075,.46,.23,timber);}
  if(houseIndex===1||houseIndex===4){for(let row=0;row<3;row++)for(let col=0;col<4-row;col++){const lx=x-w*.38+col*.14+row*.07,ly=.40+row*.125;beam([lx,ly,front+.23],[lx+.02,ly+.012,front+.70+rand()*.12],.065,timber);}}
  if(houseIndex<3){const px=x-w*.41,pz=front+.5;
   const pot=new THREE.LatheGeometry([new THREE.Vector2(.08,0),new THREE.Vector2(.14,.045),new THREE.Vector2(.16,.21),new THREE.Vector2(.12,.29),new THREE.Vector2(.13,.31),new THREE.Vector2(.105,.31),new THREE.Vector2(.095,.27)],12);
   add(pot,pottery,px,.34,pz);add(new THREE.CircleGeometry(.096,16),interior,px,.58,pz,-Math.PI/2);
  }
  // Transform complete houses together so openings, eaves and tiles stay attached while breaking up
  // the repeated street alignment.
  const yaw=houseAngles[houseIndex];
  const transform=new THREE.Matrix4().makeTranslation(x,0,z).multiply(new THREE.Matrix4().makeRotationY(yaw)).multiply(new THREE.Matrix4().makeTranslation(-x,0,-z));
  for(const [m,gs] of batches)for(let i=batchStarts.get(m)||0;i<gs.length;i++)gs[i].applyMatrix4(transform);
  for(let i=tileStart;i<tiles.length;i++){const t=tiles[i],v=new THREE.Vector3(t.x,t.y,t.z).applyMatrix4(transform);t.x=v.x;t.y=v.y;t.z=v.z;t.yaw=yaw;}
  for(let i=chimneyStart;i<chimneys.length;i++)chimneys[i].applyMatrix4(transform);
  fronts.push({x,z,front,w,d,eave:profile(1),span,yaw,transform,index:houseIndex,type});
  weather=null;
 });
 const group=new THREE.Group();group.name='Southern hill village';group.userData.region='village';
 for(const [mat,gs] of batches){const g=mergeGeometries(gs,false);for(const part of gs)part.dispose();if(!g)continue;
  // consistent metre-scale texture coordinates on every face
  const p=g.attributes.position,n=g.attributes.normal,uv=g.attributes.uv;
  for(let i=0;i<p.count;i++){if(Math.abs(n.getY(i))>.5)uv.setXY(i,p.getX(i)*.65,p.getZ(i)*.65);else if(Math.abs(n.getX(i))>.5)uv.setXY(i,p.getZ(i)*.65,p.getY(i)*.65);else uv.setXY(i,p.getX(i)*.65,p.getY(i)*.65);}
  const mesh=new THREE.Mesh(g,mat);mesh.castShadow=!houseLights.some(l=>l.lamp===mat||l.lampLit===mat)&&mat!==lanternMat;mesh.receiveShadow=true;mesh.userData.region='village';group.add(mesh);
 }
 const tileGeometry=new THREE.CylinderGeometry(.11,.10,.27,6,1,true,Math.PI/2,Math.PI);tileGeometry.scale(1,1,.45);
 const tileMesh=new THREE.InstancedMesh(tileGeometry,tileMat,tiles.length),color=new THREE.Color();
 tiles.forEach((t,i)=>{dummy.position.set(t.x,t.y,t.z);dummy.rotation.set(t.rx+(rand()-.5)*.04,(rand()-.5)*.03,(rand()-.5)*.03);dummy.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),t.yaw||0));dummy.scale.set(.96+rand()*.08,.97+rand()*.06,1);dummy.updateMatrix();tileMesh.setMatrixAt(i,dummy.matrix);tileMesh.setColorAt(i,color.setRGB(t.shade,t.shade*1.01,t.shade*1.02));});
 tileMesh.castShadow=true;tileMesh.receiveShadow=true;tileMesh.userData.region='village';tileMesh.name='Small grey roof tiles';tileMesh.computeBoundingSphere();group.add(tileMesh);
 // dusk 0..1: each house switches its lights on at its own moment as night falls; lanterns glow red
 function setDusk(f){for(const l of houseLights){const on=THREE.MathUtils.smoothstep(f,l.at,l.at+.08);l.lamp.emissiveIntensity=on*.85;l.lampLit.emissiveIntensity=Math.max(l.base*(1-f),on*1.0);}lanternMat.emissiveIntensity=.12+THREE.MathUtils.smoothstep(f,.35,.6)*1.3;}
 scene.add(group);return {group,chimneys,fronts,setDusk,counts:{houses:houses.length,roofTiles:tiles.length}};
}
