import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {projectUV} from './material.ts'
import {support} from './arsenal.ts'
import {model} from './rules.ts'

const templates=new Map<string,T.Mesh>()
const V=T.Vector3
const leather=0x242528,cloth=0x484740,edge=0x696659,pad=0x191d20,trim=0x373633
let weave:T.MeshStandardMaterial
function fabric(){
 if(weave)return weave
 const c=document.createElement('canvas');c.width=c.height=512
 const g=c.getContext('2d')!,data=g.createImageData(512,512)
 let seed=676
 for(let y=0;y<512;y++)for(let x=0;x<512;x++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  const n=197+42*(seed/4294967296)+17*Math.sin((x+y)*Math.PI/3.2)+10*Math.cos((x-y)*Math.PI/4)
  data.data.set([n,n,n,255],4*(x+y*512))
 }
 g.putImageData(data,0,0)
 const tex=new T.CanvasTexture(c);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8
 return weave=new T.MeshStandardMaterial({map:tex,bumpMap:tex,bumpScale:.00037,vertexColors:true,roughness:.84,side:T.DoubleSide})
}
// Millimetres in the local frame of the hand, +Z points back towards the elbow.
function glove(style:string){
 const source=templates.get(style)
 if(source)return source.clone()
 const pieces:T.BufferGeometry[]=[]
 function part(geo:T.BufferGeometry,c:number){
  const {position,normal}=geo.attributes,colors=new T.BufferAttribute(new Float32Array(position.count*3),3),col=new T.Color(c)
  for(let i=0;i<position.count;i++){
   const k=.83+.18*normal.getY(i)+.1*normal.getZ(i)
   colors.setXYZ(i,col.r*k,col.g*k,col.b*k)
  }
  geo.setAttribute('color',colors)
  pieces.push(geo.index?geo.toNonIndexed():geo)
 }
 function oval(c:number,x:number,y:number,z:number,w:number,h:number,d:number,rx=0,ry=0,rz=0){
  part(new T.SphereGeometry(1,20,13).scale(w,h,d).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z),c)
 }
 function path(c:number,r:number,points:number[][],segs=22,sides=12){
  const line=new T.CatmullRomCurve3(points.map(a=>new V(...a)))
  part(new T.TubeGeometry(line,segs,r,sides,false),c)
 }
 function seam(points:number[][]){
  path(pad,1.21,points,24,6)
  const curve=new T.CatmullRomCurve3(points.map(p=>new V(...p)))
  const n=Math.ceil(curve.getLength()/5)
  for(let j=0;j<n;j++)path(edge,.92,[curve.getPointAt(j/n).toArray(),curve.getPointAt((j+.6)/n).toArray()],2,5)
 }
 const right=style==='right',pistol=style==='pistol',vertical=style==='vertical'
 // A continuous, tapered forearm with a sculpted cuff and fabric compression folds.
 const start=right?new V(26,-13,37):pistol?new V(-44,-12,31):new V(-54,-21,38)
 const dir=(right?new V(.52,-.56,.71):pistol?new V(-.57,-.57,.66):new V(-.5,-.36,.83)).normalize()
 const across=new V().crossVectors(dir,new V(0,1,0)).normalize(),top=new V().crossVectors(across,dir).normalize()
 const point=(d:number,a:number,w:number,h:number)=>start.clone().addScaledVector(dir,d).addScaledVector(top,Math.cos(a)*h).addScaledVector(across,Math.sin(a)*w)
 function band(c:number,rows:number[][],fold=0){
  const verts:number[]=[],indices:number[]=[],uv:number[]=[]
  const n=40
  rows.forEach(([dist,w,h],j)=>{
   for(let i=0;i<n;i++){
    const a=i*2*Math.PI/n,crinkle=fold*(Math.sin(4*a+j*.6)*.7+Math.cos(7*a-j*.13)*.45)
    verts.push(...point(dist+fold*1.4*Math.sin(a*2+j*.4),a,w+crinkle,h+crinkle).toArray());uv.push(i/n,j)
    const k=j*n+i,l=j*n+(i+1)%n
    if(j)indices.push(k-n,k,l,l,l-n,k-n)
   }
  })
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();part(geo,c)
 }
 band(leather,[[-36,18,12],[-19,36,26],[0,41,33],[29,41,34],[68,40,37]])
 band(trim,[[14,41,33],[16,45,36],[18,46,37],[46,45,39],[49,41,37]])
 for(const d of [19,25,40,45])band(pad,[[d-1,45,37],[d,46,39],[d+1,45,37]])
 band(pad,[[44,38,35],[54,43,39],[81,46,42],[100,43,39]])
 band(0x485048,[[76,41,37],[78,49,42],[82,55,51],[88,55,53],[93,51,48],[97,52,48],[102,59,52],[109,61,54],[121,58,51],[136,54,53],[151,64,57],[177,61,56],[217,69,62],[244,64,58],[257,68,62],[264,76,64],[285,75,67],[313,68,67],[370,76,72],[640,88,79]],3.2)
 for(const d of [55,60,65,70,75])band(trim,[[d-1,43,39],[d,45,41],[d+1,43,39]])
 if(right||pistol){
  const s=right?1:-1
  oval(cloth,s*24,0,9,23,48,40,.21)
  oval(leather,s*8,3,26,31,41,23,.23)
  for(let i=0;i<4;i++){
   const y=28-i*19,z=-16+i*3
   const finger=[[s*33,y,7],[s*29,y,z],[s*16,y,z-11],[-s*6,y-2,z-13],[-s*21,y-4,z]]
   path(i===0?trim:leather,10.3,finger)
   oval(trim,-s*21,y-4,z,10,10,12)
   oval(pad,s*39,y,z+8,10,9,14)
  }
  if(right){
   path(leather,13,[[26,12,27],[9,29,34],[-15,30,23],[-25,32,5],[-26,35,-21]])
   oval(trim,-26,35,-23,13,12,15)
   for(let i=0;i<4;i++)oval(pad,34,23-i*15,20,9,7,17,.26,.24)
  }else{
   path(trim,13,[[-24,0,21],[-29,19,17],[-27,33,3],[-24,41,-27],[-24,44,-48]])
   oval(leather,-24,44,-48,13,12,15)
   path(pad,3,[[-38,18,16],[-36,34,0],[-35,42,-24],[-36,44,-47]])
   for(let j=0;j<3;j++)oval(pad,-33,46,-21+j*7,4.4,5,2.1,.25,-.09,-.47)
  }
 }else if(vertical){
   oval(cloth,-31,-2,3,26,43,33,.16)
   oval(leather,-10,-3,21,39,42,22)
   for(let i=0;i<4;i++){
     const y=26-i*19
     path(i%2?leather:trim,10.6,[[-35,y,-4],[-26,y,-25],[-4,y,-31],[22,y,-27],[31,y,-9]])
     oval(pad,-40,y,-10,12,10,15)
     oval(trim,31,y,-9,11,10,14)
   }
   path(cloth,14,[[-43,-8,28],[-46,11,19],[-39,26,7],[-35,35,-23]])
   oval(trim,-35,35,-24,14,13,18)
   seam([[-46,41,-24],[-49,35,-11],[-54,23,8],[-56,16,22]])
 }else{
  oval(leather,-23,-6,2,33,28,46,.04,.18,-.19)
  oval(cloth,-42,0,6,20,29,46,.13,-.29,.14)
  oval(trim,-43,-6,23,20,27,34,.21,-.39)
  // Fingers curl under the fore-end. The thumb sits along its visible left side.
  for(let i=0;i<4;i++){
   const z=-33+i*21,h=i===3?9:11
   const points=[[-42,-9,z],[-22,-20,z],[9,-19,z],[29,-10,z],[35,6-i*2,z],[32,18-i*3,z]]
   path(i%2?leather:trim,h,points)
   oval(leather,32,18-i*3,z,h,h,h)
   oval(pad,-48,-8,z+3,14,17,11)
  }
  path(cloth,16,[[-49,-9,30],[-53,7,15],[-48,22,0],[-40,29,-25],[-39,31,-53]])
  oval(trim,-39,31,-55,15.6,15.7,19,.02,-.09)
  oval(leather,-52,23,-33,6,10,27,.05,.12,.26)
  oval(pad,-50,36,-17,9,6,17,.29,-.17,-.41)
  oval(trim,-51,35,-17,7,6.6,15,.29,-.17,-.41)
  seam([[-56,31,-50],[-57,30,-34],[-62,24,-11],[-66,13,4],[-67,2,21],[-69,0,37]])
  seam([[-43,46,-52],[-46,45,-37],[-47,42,-20],[-50,37,-5],[-53,29,11],[-59,18,31]])
  for(let i=0;i<3;i++)oval(leather,-60,12+i*3,10-i*5,6,8,2.3,.35,-.19,.24)
  oval(cloth,-48,0,41,29,22,28,.45,-.21)
  for(let i=0;i<4;i++)oval(pad,-68-i*1.5,-3-i*3,32+i*5,6,12,2.6,.43,-.26,.18)
  for(let j=0;j<4;j++) {
   const z=11+j*6
   oval(pad,-48,24-j*2.3,z,13,4.4,2.64,.34,-.03,-.17)
  }
  seam([[-40,26,17],[-34,20,32],[-32,11,40],[-32,4,50],[-36,-3,63]])
  path(pad,1.8,[[-55,42,-27],[-48,45,-26],[-39,44,-27],[-31,42,-27]])
 }
 const geo=mergeGeometries(pieces);projectUV(geo,103);geo.scale(.001,.001,.001)
 const m=new T.Mesh(geo,fabric());m.name=right?'grip':'support'
 templates.set(style,m);return m.clone()
}
export function hands(id:number){
 const group=new T.Group(),right=glove('right')
 right.position.set(.001,id===3?-.014:model(id)===1?-.064:-.074,.009)
 group.add(right)
 if(id===3)return group
 const sidearm=model(id)===1,vertical=[10,12,13,19].includes(id)
 const left=glove(sidearm?'pistol':vertical?'vertical':'fore')
 const drop=[.032,.087,.044,0,.087,.087,.087,.095,.091,.038,.061,.029,.069,.067,.061,.051,.035,.036,.043,.057,.039,.045,.036,.035,.039]
 left.position.set(sidearm?-.012:.004,sidearm?-.071:-drop[id],-support[id]*.01+(sidearm?.035:id===0?.056:0))
 group.add(left)
 return group
}
