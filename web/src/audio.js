// Every sound is synthesised in the browser; nothing is a recording. Sounds are placed in the scene with
// PannerNodes and the listener follows the camera, so the creek is loud beside the water and fades
// toward the fields, a goose honks from where the geese are, and a hen clucks from where she is pecking.
// A quiet non-positional bed of wind stays underneath everything.
export class NatureAudio{
 constructor(){this.context=null;this.enabled=false;this.timers=[];this.scene=null;this.dusk=0;}
 async toggle(){if(!this.context)this.create();if(this.context.state==='suspended')await this.context.resume();this.enabled=!this.enabled;this.master.gain.setTargetAtTime(this.enabled?.3:0,this.context.currentTime,.3);
  if(this.enabled)this.schedule();else{for(const t of this.timers)clearTimeout(t);this.timers=[];}return this.enabled;}
 // where things are: river(by) gives the creek's centre line; animals report their own positions
 setScene(scene){this.scene=scene;}
 setDusk(f){this.dusk=f;}
 create(){
  const A=window.AudioContext||window.webkitAudioContext;if(!A)throw new Error('AUDIO_UNAVAILABLE');this.context=new A();const c=this.context;
  this.master=c.createGain();this.master.gain.value=0;this.master.connect(c.destination);
  const noise=(seconds,brown)=>{const b=c.createBuffer(1,c.sampleRate*seconds,c.sampleRate),d=b.getChannelData(0);let v=0;for(let i=0;i<d.length;i++){if(brown){v=(v+Math.random()*.04-.02)/1.018;d[i]=v*4;}else d[i]=Math.random()*2-1;}return b;};
  // wind bed, everywhere
  const wind=c.createBufferSource();wind.buffer=noise(4,true);wind.loop=true;const lp=c.createBiquadFilter();lp.type='lowpass';lp.frequency.value=900;const wg=c.createGain();wg.gain.value=.22;wind.connect(lp).connect(wg).connect(this.master);wind.start();
  // the creek: four bubbling sources along the channel, each a band of noise with a slow wobble
  this.streamBuffer=noise(3,false);this.streams=[];
  for(const by of [-14,-3,7,18]){
   const src=c.createBufferSource();src.buffer=this.streamBuffer;src.loop=true;src.loopStart=Math.random()*2;src.playbackRate.value=.9+Math.random()*.2;
   const bp=c.createBiquadFilter();bp.type='bandpass';bp.frequency.value=1700+Math.random()*900;bp.Q.value=.55;
   const g=c.createGain();g.gain.value=.55;const lfo=c.createOscillator(),depth=c.createGain();lfo.frequency.value=.2+Math.random()*.3;depth.gain.value=.18;lfo.connect(depth).connect(g.gain);lfo.start();
   const p=this.panner(3.2,1.25);src.connect(bp).connect(g).connect(p);src.start();this.streams.push({panner:p,by});
  }
 }
 panner(ref=4,rolloff=1){const p=this.context.createPanner();p.panningModel='HRTF';p.distanceModel='inverse';p.refDistance=ref;p.rolloffFactor=rolloff;p.maxDistance=200;p.connect(this.master);return p;}
 place(p,x,y,z){const t=this.context.currentTime;if(p.positionX){p.positionX.setValueAtTime(x,t);p.positionY.setValueAtTime(y,t);p.positionZ.setValueAtTime(z,t);}else p.setPosition(x,y,z);}
 // called every frame with the camera
 setListener(camera){
  if(!this.context||!this.enabled)return;const l=this.context.listener,p=camera.position,e=camera.matrixWorld.elements,t=this.context.currentTime;
  const f=[-e[8],-e[9],-e[10]],u=[e[4],e[5],e[6]];
  if(l.positionX){l.positionX.setTargetAtTime(p.x,t,.05);l.positionY.setTargetAtTime(p.y,t,.05);l.positionZ.setTargetAtTime(p.z,t,.05);l.forwardX.setTargetAtTime(f[0],t,.05);l.forwardY.setTargetAtTime(f[1],t,.05);l.forwardZ.setTargetAtTime(f[2],t,.05);l.upX.setTargetAtTime(u[0],t,.05);l.upY.setTargetAtTime(u[1],t,.05);l.upZ.setTargetAtTime(u[2],t,.05);}
  else{l.setPosition(p.x,p.y,p.z);l.setOrientation(...f,...u);}
  if(this.scene&&!this.streamsPlaced){for(const s of this.streams)this.place(s.panner,this.scene.river(s.by),-.2,-s.by);this.streamsPlaced=true;}
 }
 after(ms,fn){const id=setTimeout(()=>{this.timers=this.timers.filter(t=>t!==id);if(this.enabled)fn();},ms);this.timers.push(id);}
 schedule(){
  const loop=(name,min,max,fn)=>{const next=()=>this.after(min+Math.random()*(max-min),()=>{fn();next();});next();};
  loop('bird',4000,11000,()=>{if(this.dusk<.5)this.bird();});
  loop('cricket',300,1200,()=>{this.cricket();if(this.dusk>.5&&Math.random()<.7)this.cricket();});
  loop('goose',14000,32000,()=>this.honk());
  loop('hen',6000,14000,()=>this.cluck());
  loop('rooster',55000,95000,()=>{if(this.dusk<.3)this.crow();});
 }
 // a one-off sound source; it disconnects itself once the sound has finished
 voice(x,y,z,ref=3,rolloff=1.1){const p=this.panner(ref,rolloff);this.place(p,x,y,z);setTimeout(()=>p.disconnect(),4000);return p;}
 bird(){
  const c=this.context,s=this.scene?.treeSpot?.()||[0,5,-10],out=this.voice(...s,6,.8),base=1800+Math.random()*900,n=2+Math.floor(Math.random()*4);
  for(let i=0;i<n;i++){const at=c.currentTime+i*(.12+Math.random()*.08),o=c.createOscillator(),g=c.createGain();o.type='sine';o.frequency.setValueAtTime(base+i*90,at);o.frequency.exponentialRampToValueAtTime(base*1.6,at+.06);o.frequency.exponentialRampToValueAtTime(base*1.1,at+.13);
   g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(.05,at+.02);g.gain.exponentialRampToValueAtTime(.001,at+.15);o.connect(g).connect(out);o.start(at);o.stop(at+.16);}
 }
 // crickets sit in the grass a few metres from wherever you are
 cricket(){
  const c=this.context,l=this.context.listener,lx=l.positionX?l.positionX.value:0,lz=l.positionZ?l.positionZ.value:0,a=Math.random()*Math.PI*2,d=2.5+Math.random()*7;
  const out=this.voice(lx+Math.cos(a)*d,.2,lz+Math.sin(a)*d,2,1.2),at=c.currentTime,len=.18+Math.random()*.35,osc=c.createOscillator(),gate=c.createGain(),lfo=c.createOscillator(),depth=c.createGain(),env=c.createGain();
  osc.frequency.value=4300+Math.random()*700;lfo.type='square';lfo.frequency.value=24+Math.random()*8;depth.gain.value=.5;gate.gain.value=.5;lfo.connect(depth).connect(gate.gain);
  const peak=.02+.02*this.dusk;env.gain.setValueAtTime(0,at);env.gain.linearRampToValueAtTime(peak,at+.03);env.gain.setValueAtTime(peak,at+len-.04);env.gain.linearRampToValueAtTime(0,at+len);
  osc.connect(gate).connect(env).connect(out);osc.start(at);lfo.start(at);osc.stop(at+len+.02);lfo.stop(at+len+.02);
 }
 // a goose: two nasal "hronk"s, a sawtooth pair pushed through a vocal-tract band
 honk(){
  const g=this.scene?.goose?.();if(!g)return;const c=this.context,out=this.voice(g[0],g[1]+.3,g[2],4,1),n=1+Math.floor(Math.random()*2);
  for(let k=0;k<n;k++){const at=c.currentTime+k*(.32+Math.random()*.1),f0=300+Math.random()*50;
   const bp=c.createBiquadFilter();bp.type='bandpass';bp.frequency.value=1150;bp.Q.value=2.2;const env=c.createGain();env.gain.setValueAtTime(0,at);env.gain.linearRampToValueAtTime(.16,at+.03);env.gain.setValueAtTime(.14,at+.12);env.gain.exponentialRampToValueAtTime(.001,at+.24);
   for(const mult of [1,2.01]){const o=c.createOscillator();o.type='sawtooth';o.frequency.setValueAtTime(f0*mult*.92,at);o.frequency.linearRampToValueAtTime(f0*mult*1.08,at+.07);o.frequency.linearRampToValueAtTime(f0*mult*.95,at+.22);o.connect(bp);o.start(at);o.stop(at+.25);}
   bp.connect(env).connect(out);}
 }
 // a hen: a run of short "buk"s, the last one drawn out
 cluck(busy=false){
  const h=this.scene?.hen?.();if(!h)return;const c=this.context,out=this.voice(h[0],h[1]+.2,h[2],2.5,1.2),n=busy?4+Math.floor(Math.random()*4):2+Math.floor(Math.random()*3);
  for(let k=0;k<n;k++){const at=c.currentTime+k*(.16+Math.random()*.1),last=k===n-1,len=last?.3:.07,f=last?620:480+Math.random()*90;
   const o=c.createOscillator();o.type='triangle';o.frequency.setValueAtTime(f,at);o.frequency.exponentialRampToValueAtTime(f*(last?1.35:.8),at+len);
   const bp=c.createBiquadFilter();bp.type='bandpass';bp.frequency.value=950;bp.Q.value=1.4;const env=c.createGain();env.gain.setValueAtTime(0,at);env.gain.linearRampToValueAtTime(.22,at+.01);env.gain.exponentialRampToValueAtTime(.001,at+len);
   o.connect(bp).connect(env).connect(out);o.start(at);o.stop(at+len+.02);}
 }
 // the rooster: four rising-and-falling syllables, "o-o-o-oo", with a little vibrato
 crow(){
  const r=this.scene?.rooster?.();if(!r)return;const c=this.context,out=this.voice(r[0],r[1]+.3,r[2],6,.9),at=c.currentTime;
  const o=c.createOscillator();o.type='sawtooth';const vib=c.createOscillator(),vd=c.createGain();vib.frequency.value=7;vd.gain.value=9;vib.connect(vd).connect(o.frequency);
  const pts=[[0,480],[.12,700],[.32,640],[.42,760],[.75,900],[1.25,820],[1.55,560]];o.frequency.setValueAtTime(pts[0][1],at);for(const [t,f] of pts.slice(1))o.frequency.linearRampToValueAtTime(f,at+t);
  const f1=c.createBiquadFilter();f1.type='bandpass';f1.frequency.value=1300;f1.Q.value=3;const env=c.createGain();
  env.gain.setValueAtTime(0,at);env.gain.linearRampToValueAtTime(.09,at+.04);env.gain.linearRampToValueAtTime(.03,at+.13);env.gain.linearRampToValueAtTime(.1,at+.2);env.gain.linearRampToValueAtTime(.05,at+.38);env.gain.linearRampToValueAtTime(.12,at+.48);env.gain.setValueAtTime(.12,at+1.2);env.gain.exponentialRampToValueAtTime(.001,at+1.6);
  o.connect(f1).connect(env).connect(out);o.start(at);vib.start(at);o.stop(at+1.65);vib.stop(at+1.65);
 }
 plop(point){if(!this.enabled)return;const c=this.context,o=c.createOscillator(),g=c.createGain(),out=point?this.voice(point.x,point.y,point.z,2,1):this.master;o.frequency.setValueAtTime(500,c.currentTime);o.frequency.exponentialRampToValueAtTime(115,c.currentTime+.18);g.gain.setValueAtTime(.2,c.currentTime);g.gain.exponentialRampToValueAtTime(.001,c.currentTime+.25);o.connect(g).connect(out);o.start();o.stop(c.currentTime+.3);}
 suspend(){if(this.context&&this.enabled)this.context.suspend();}
 resume(){if(this.context&&this.enabled)this.context.resume();}
}
