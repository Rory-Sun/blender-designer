import * as THREE from 'three';
import {random} from './vegetation.js';

// The night sky: a few thousand stars on a dome inside the sky box and a soft moon, both fading in with
// dusk. They are unlit, additive and ignore fog, so they cost almost nothing by day (opacity 0, hidden).
export function createNight(scene){
 const rand=random(1949),n=2600,pos=new Float32Array(n*3),seed=new Float32Array(n);
 for(let i=0;i<n;i++){const u=rand(),v=Math.pow(rand(),.65),th=u*Math.PI*2,phi=Math.acos(v),r=300;
  pos.set([r*Math.sin(phi)*Math.cos(th),r*Math.cos(phi)+6,r*Math.sin(phi)*Math.sin(th)],i*3);seed[i]=rand();}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('aSeed',new THREE.BufferAttribute(seed,1));
 const uniforms={uOpacity:{value:0},uTime:{value:0}};
 const stars=new THREE.Points(g,new THREE.ShaderMaterial({uniforms,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,fog:false,
  vertexShader:`attribute float aSeed;uniform float uTime;varying float vA;
   void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;
    float big=step(.985,aSeed);gl_PointSize=mix(1.6,3.2,big)+aSeed*.8;
    float horizon=smoothstep(4.,60.,position.y);vA=(.5+.5*fract(aSeed*91.7))*horizon*(.75+.25*sin(uTime*(1.5+aSeed*3.)+aSeed*40.));}`,
  fragmentShader:`uniform float uOpacity;varying float vA;void main(){vec2 q=gl_PointCoord-.5;float a=smoothstep(.25,0.,dot(q,q))*vA*uOpacity;if(a<.003)discard;gl_FragColor=vec4(vec3(.85,.9,1.),a);}`}));
 stars.name='Stars';stars.frustumCulled=false;stars.renderOrder=-1;stars.visible=false;scene.add(stars);
 // moon: a pale disc with a faint halo
 const c=document.createElement('canvas');c.width=c.height=128;{const x=c.getContext('2d');let gr=x.createRadialGradient(64,64,0,64,64,64);gr.addColorStop(0,'rgba(255,250,235,1)');gr.addColorStop(.16,'rgba(250,246,232,1)');gr.addColorStop(.2,'rgba(200,214,240,.35)');gr.addColorStop(1,'rgba(160,180,230,0)');x.fillStyle=gr;x.fillRect(0,0,128,128);}
 const moon=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false,fog:false,blending:THREE.AdditiveBlending,opacity:0}));
 moon.scale.setScalar(34);moon.name='Moon';moon.visible=false;scene.add(moon);
 return {setDusk(f,moonDirection){const a=THREE.MathUtils.smoothstep(f,.45,1);uniforms.uOpacity.value=a;stars.visible=a>.002;moon.material.opacity=a;moon.visible=a>.002;if(moonDirection)moon.position.copy(moonDirection).multiplyScalar(290);},
  update(t){uniforms.uTime.value=t;}};
}
