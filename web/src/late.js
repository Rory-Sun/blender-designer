import * as THREE from 'three';

// Second-wave textures. A texture made here exists at once with a 1-pixel stand-in image (a flat normal,
// white, or transparent), so materials compile with it during loading and the scene can open without it.
// startLateLoads() then fetches the real images in the background and swaps each one in; swapping an
// image only re-uploads the texture, it never changes a shader, so nothing recompiles mid-session.
const queue=[];
let started=false;
const stand=(r,g,b,a)=>{const c=document.createElement('canvas');c.width=c.height=1;const x=c.getContext('2d');x.fillStyle=`rgba(${r},${g},${b},${a})`;x.fillRect(0,0,1,1);return c;};
const STANDINS={normal:()=>stand(128,128,255,1),white:()=>stand(255,255,255,1),clear:()=>stand(0,0,0,0)};
export function lateTexture(url,kind='white'){
 const texture=new THREE.Texture(STANDINS[kind]());texture.needsUpdate=true;
 const job=()=>new THREE.ImageLoader().loadAsync(url).then(image=>{texture.image=image;texture.needsUpdate=true;}).catch(()=>{});
 if(started)job();else queue.push(job);
 return texture;
}
export function startLateLoads(){if(started)return;started=true;for(const job of queue.splice(0))job();}
