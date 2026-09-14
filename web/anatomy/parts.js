import * as THREE from 'three';

/** Batched source meshes: one draw call per system, one rigid offset per part. */
export class AnatomicalExplosion {
 constructor({scene,systems,onEnter,onExit,onChange}){
  Object.assign(this,{scene,systems,onEnter,onExit,onChange});this.root=new THREE.Group();this.root.visible=false;scene.add(this.root);
  this.active=false;this.loading=false;this.ready=false;this.amount=0;this.target=0;this.total=0;this.visibleCount=0;this.version=0;
  this.uniform={value:0};this.bounds=new THREE.Box3();this.baseBounds=new THREE.Box3();this.batches=[];
 }
 async load(){
  if(this.ready)return;if(this.promise)return this.promise;
  this.loading=true;this.onChange();
  this.promise=(async()=>{
   const responses=await Promise.all([fetch('assets/anatomical-parts.json'),fetch('assets/anatomical-parts.bin')]);
   if(responses.some(r=>!r.ok))throw new Error('部件资源读取失败，请重试');
   const [data,buffer]=await Promise.all([responses[0].json(),responses[1].arrayBuffer()]);
   if(buffer.byteLength!==data.bytes)throw new Error('部件文件不完整，请重试');
   const colors={shell:'#5a88b1',skeletal:'#a8c8df',circulatory:'#cd916b',respiratory:'#c6997e',digestive:'#dbac72',urinary:'#ba8b96',nervous:'#d2c598',muscular:'#a77d77'};
   let index=0;
   for(const group of data.groups){
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(buffer,group.p.offset,group.p.count),3));g.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(buffer,group.n.offset,group.n.count),3));g.setIndex(new THREE.BufferAttribute(new Uint32Array(buffer,group.i.offset,group.i.count),1));
    const scatter=new Float32Array(group.p.count);
    for(const part of group.parts){
     const angle=index*2.399963229728653,radius=.48+.32*((index*73)%101)/100;index++;
     const offset=new THREE.Vector3(Math.cos(angle)*radius+part.center[0]*.8,(part.center[1]-.9)*.48+Math.sin(angle*.37)*.12,Math.sin(angle)*radius*.7+part.center[2]*.65);
     for(let v=part.start;v<part.start+part.count;v++)scatter.set(offset.toArray(),v*3);
     const box=new THREE.Box3(new THREE.Vector3(...part.bounds[0]),new THREE.Vector3(...part.bounds[1]));this.baseBounds.union(box);this.bounds.union(box.clone().translate(offset));
    }
    g.setAttribute('aDisplacement',new THREE.BufferAttribute(scatter,3));g.computeBoundingSphere();
    const material=new THREE.MeshStandardMaterial({color:colors[group.system],emissive:colors[group.system],emissiveIntensity:.16,metalness:.22,roughness:.48,side:THREE.DoubleSide,transparent:group.system==='shell',opacity:group.system==='shell'?.22:1,depthWrite:group.system!=='shell'});
    material.onBeforeCompile=shader=>{shader.uniforms.uExplode=this.uniform;shader.vertexShader='attribute vec3 aDisplacement;\nuniform float uExplode;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed += aDisplacement * uExplode;');};
    material.customProgramCacheKey=()=> 'anatomical-source-explode-v1';
    const mesh=new THREE.Mesh(g,material);mesh.frustumCulled=false;this.root.add(mesh);this.batches.push({mesh,system:group.system,count:group.parts.length});
   }
   this.total=data.partCount;this.ready=true;
  })();
  try{await this.promise;}finally{this.loading=false;if(!this.ready)this.promise=null;this.onChange();}
 }
 async toggle(){if(this.loading)return;if(this.active&&this.target>0){this.setAmount(0);return;}if(this.ready){this.setAmount(1);return;}const version=++this.version;await this.load();if(version===this.version)this.setAmount(1);}
 cancel(){this.version++;this.setAmount(0);}
 setAmount(value,immediate=false){
  if(!this.ready)return;this.target=THREE.MathUtils.clamp(value,0,1);
  if(this.target>0&&!this.active){this.active=true;this.root.visible=true;this.applyFilters();this.onEnter();}
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  this.from=this.amount;this.started=performance.now();
  if(this.target===0&&this.amount===0){this.finish();return;}
  if(immediate||reduce){this.amount=this.target;this.uniform.value=this.amount;if(this.amount===0)this.finish();}
  this.onChange();
 }
 update(now){
  if(!this.active||this.amount===this.target)return;
  const t=Math.min(1,(now-this.started)/1500),ease=t*t*(3-2*t);
  this.amount=THREE.MathUtils.lerp(this.from,this.target,ease);this.uniform.value=this.amount;
  if(t===1&&this.target===0)this.finish();
  this.onChange();
 }
 finish(){this.amount=0;this.uniform.value=0;this.root.visible=false;if(this.active){this.active=false;this.onExit();}this.onChange();}
 applyFilters(){const enabled=this.systems();this.visibleCount=0;for(const b of this.batches){b.mesh.visible=enabled.has(b.system);if(b.mesh.visible)this.visibleCount+=b.count;}this.onChange();}
 get status(){return {ready:this.ready,loading:this.loading,active:this.active,amount:this.amount,target:this.target,total:this.total,visible:this.visibleCount};}
}
