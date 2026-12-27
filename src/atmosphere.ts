import * as T from 'three'
import {layouts} from './maps.ts'

// Drawn after the opaque scene, so the cloud shader only runs where sky is visible.
export function skyDome(horizon:number,zenith:number){
 const sky=new T.Mesh(new T.SphereGeometry(172,36,22),new T.ShaderMaterial({
 side:T.BackSide,depthWrite:false,
 uniforms:{h:{value:new T.Color(horizon)},c:{value:new T.Color(zenith)}},
 vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec3 v; uniform vec3 h,c;
 float hash(vec2 p){vec3 a=fract(p.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
 float noise(vec2 p){vec2 u=fract(p),i=floor(p);u=u*u*(3.-2.*u);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),u.x),u.y);}
 void main(){
 vec3 ray=normalize(v);float y=max(0.,ray.y);
 vec2 p=ray.xz/(.08+y)*1.93;
 float f=0.,weight=.52;
 for(int i=0;i<5;i++){
 f+=noise(p)*weight;
 p=mat2(1.66,-1.22,1.22,1.66)*p+3.07;
 weight*=.505;
 }
 vec3 base=mix(h,c,smoothstep(-.06,.63,y));
 vec3 cloud=mix(h,vec3(1.,.964,.92),smoothstep(.39,.77,f));
 float a=smoothstep(.46,.68,f)*smoothstep(.01,.22,y);
 float sun=max(0.,dot(ray,normalize(vec3(-.64,.54,.53))));
 gl_FragColor=vec4(mix(base,cloud,a*.88)+vec3(1.,.86,.68)*(.25*pow(sun,16.)+.74*pow(sun,212.)),1.);
 #include <colorspace_fragment>
 }`
 }))
 sky.renderOrder=2
 return sky
}
// Baked soft contact, ground markings and weathering, in map coordinates.
export function groundDetail(scene:T.Scene,id:number){
 const range=id===3,market=id===1,snow=id===2
 const w=range?28:66,h=range?50:96,cx=range?-3.9:0,cz=range?-10:0
 const canvas=document.createElement('canvas')
 canvas.width=range?1024:1536;canvas.height=range?1536:2304
 const g=canvas.getContext('2d')!
 g.scale(canvas.width/w,canvas.height/h);g.translate(w/2-cx,h/2-cz)
 let seed=84
 const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
 if(market){
  for(let i=-60;i<=60;i++)for(let j=-22;j<=22;j++){
   const x=j*1.6+(i%2)*.8,z=i*.8
   g.fillStyle=rand()>.56?'#51372524':'#fff3c71b';g.fillRect(x,z,1.6,.8)
   g.lineWidth=.035;g.strokeStyle='#36232168';g.strokeRect(x,z,1.6,.8)
   g.fillStyle='#ffddb869';g.fillRect(x+.04,z+.04,1.52,.03)
  }
 }
 if(!market){
 for(const x of range?[3.65,-5.9]:[-22,0,22]){
  for(const s of [-1,1]){
   g.save();g.translate(x+s*.94,0)
   for(let i=-245;i<245;i++){
    const z=i*.203,drift=.55*Math.sin(z*.24)+.85*Math.cos(z*.104)
    g.fillStyle=snow?'#47627d21':'#15161920'
    g.fillRect(drift-.17,z,.34,.21)
    g.fillStyle=snow?'#384c6943':'#05081535'
    if(snow||rand()>.24)for(const sign of [-1,1]){
     g.save();g.translate(drift+.082*sign,z);g.rotate(.36*sign);g.fillRect(-.083,-.055,.17,.089);g.restore()
    }
   }
   g.restore()
  }
 }
 }
 for(let i=0;i<320;i++){
 const x=rand()*w+cx-w/2,z=rand()*h+cz-h/2
 const r=.28+rand()*1.5
 const gradient=g.createRadialGradient(x,z,0,x,z,r)
 gradient.addColorStop(0,snow?'#58718d36':'#14171930');gradient.addColorStop(1,'#18202300')
 g.fillStyle=gradient;g.fillRect(x-r,z-r,r*2,r*2)
 }
 if(!snow){
 for(let i=0;i<155;i++){
 let x=rand()*w+cx-w/2,z=rand()*h+cz-h/2
 const a=rand()*6
 g.beginPath();g.moveTo(x,z)
 for(let j=0;j<18;j++){x+=.091*Math.sin(a)+rand()*.176-.088;z+=.081*Math.cos(a)+rand()*.17-.085;g.lineTo(x,z)}
 g.strokeStyle='#13191e62';g.lineWidth=.034;g.stroke()
 }
 for(const x of range?[8.3,-7.6]:market?[-3.19,3.19,-21.2,21.2]:[-7,7,24,-24]){
 for(let z=-45;z<47;z+=6){
 g.fillStyle='#12191f95';g.fillRect(x-.23,z,.46,5.99)
 g.fillStyle='#182431';g.fillRect(x-.18,z+.02,.36,5.92)
 g.fillStyle='#76818a';for(let i=0;i<50;i++)g.fillRect(x-.173,z+i*.118+.06,.35,.056)
 }}
 }else{
 for(const x of [2,7,-5,-11,21,-22]){
 for(let i=-75;i<75;i++){
 g.save();g.translate(x+.22*(i%2)+Math.sin(i*.17),i*.63)
 g.rotate(Math.cos(i*.17)*.23+.16*(i%2))
 g.fillStyle='#42547452';g.fillRect(-.067,-.08,.134,.188);g.fillRect(-.068,.156,.136,.084);g.restore()
 }}
 }
 for(let i=0;i<12000;i++){
 g.fillStyle=rand()>.5?'#fcf2d442':'#111e2a55';g.fillRect(rand()*w+cx-w*.5,rand()*h+cz-h*.5,rand()*.102,rand()*.072)
 }
 const blocks=range?[{x:-12,z:-10,w:8,d:22},{x:0,z:-30,w:21,d:6}]:layouts[id]
 for(const b of blocks){
 const x=b.x-b.w/2,z=b.z-b.d/2
 for(const [blur,alpha] of [[32,.38],[12,.52],[4,.64]]){
 g.shadowBlur=blur;g.shadowColor='rgba(14,20,30,'+alpha+')';g.fillStyle='#172030';g.fillRect(x+.04,z+.04,b.w-.08,b.d-.08)
 }
 g.shadowBlur=0
 }
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8
 const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({transparent:true,map:tex,depthWrite:false,roughness:.85,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}))
 m.receiveShadow=true;m.rotation.x=-Math.PI*.5;m.position.set(cx,range?.001:-.006,cz)
 scene.add(m)
}
