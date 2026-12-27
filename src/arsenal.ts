import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { projectUV,surface } from './material.ts'
import { model,weapons } from './rules.ts'
import { loft } from './shape.ts'

// Local art space: grip at the origin, muzzle to the right in profile.
// Only the visible exterior is modelled. Coordinates are artistic proportions.
const ink=0x0d0f12,rubber=0x1c1e20,poly=0x2a2c2d,steel=0x45484b,blue=0x2b2f34,
 alloy=0x70747a,bright=0xb4b8bc,walnut=0x5f3119,amber=0x7d431f,olive=0x565c40,sand=0x97805c,
 brass=0xb78d49,crimson=0x8e2723,white=0xdfe8c4
const sides=[-1,1]
// Roughness and metalness for each finish. Metalness stays moderate: the arenas have no reflection map.
function finish(c:number):[number,number]{
 if(c===walnut||c===amber)return [.46,0]
 if(c===rubber||c===0x604f39)return [.86,0]
 if(c===poly||c===olive||c===sand||c===0x796044||c===0xa69c87||c===0x857e6c)return [.63,.03]
 if(c===brass||c===0xbb9456)return [.3,.62]
 if(c===alloy||c===bright)return [.27,.66]
 if(c===crimson||c===white||c===0xff983c)return [.55,0]
 return [.38,.58]
}
// A subclass keeps the shader change when a material is cloned.
export class GunMaterial extends T.MeshStandardMaterial{
 onBeforeCompile(shader:T.WebGLProgramParametersWithUniforms){
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nattribute vec2 surf;varying vec2 vSurf;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvSurf=surf;')
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>','#include <common>\nvarying vec2 vSurf;')
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor*=vSurf.x;')
   .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor*=vSurf.y;')
 }
 customProgramCacheKey(){return 'gun-finish'}
}
const cache=new Map<number,T.Group>()
export const support=[35,5,34,0,5,5,5,5,6,10,20,22,14,14,35,34,29,10,29,15,30,32,36,34,34]

function build(index:number){
 const root=new T.Group()
 root.name=weapons[index].name
 const layers=new Map<string,T.BufferGeometry[]>()
 let layer='body',end=0,line=0
 function put(c:number,geo:T.BufferGeometry,x:number,y:number,z=0,rx=0,ry=0,rz=0){
  const g=geo.index?geo.toNonIndexed():geo
  g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z)
  const {position,normal}=g.attributes
  const colors=new T.BufferAttribute(new Float32Array(position.count*3),3)
  const shade=new T.Color(c)
  for(let j=0;j<position.count;j++){
   const ny=normal.getY(j),nz=normal.getZ(j),px=position.getX(j),py=position.getY(j)
   const edge=Math.abs(nz)>.14&&Math.abs(nz)<.94
   const grain=c===walnut||c===amber?1+.14*Math.sin(py*16+Math.sin(px*.35+py*2)*2)+.08*Math.sin(py*34+px*.8):1
   const mul=(.88+.12*ny+(edge?.16:0))*grain
   colors.setXYZ(j,shade.r*mul,shade.g*mul,shade.b*mul)
  }
  g.setAttribute('color',colors)
  const surf=new Float32Array(position.count*2),[rough,metal]=finish(c)
  for(let j=0;j<position.count;j++)surf.set([rough,metal],j*2)
  g.setAttribute('surf',new T.BufferAttribute(surf,2))
  const name=(c===walnut||c===amber)&&layer==='body'?'wood':layer
  if(!layers.has(name))layers.set(name,[])
  layers.get(name)!.push(g)
 }
 function plate(c:number,width:number,outline:number[],z=0,r=.34){
  const shape=new T.Shape()
  for(let i=0;i<outline.length;i+=2){
   if(!i)shape.moveTo(outline[i],outline[i+1]);else shape.lineTo(outline[i],outline[i+1])
  }
  shape.closePath()
  const v=Math.min(width*.28,r)
  put(c,new T.ExtrudeGeometry(shape,{depth:width-2*v,bevelEnabled:v>0,bevelSegments:1,bevelSize:v,bevelThickness:v,bevelOffset:-v}),0,0,z-width/2+v)
 }
 function b(c:number,x:number,y:number,w:number,h:number,d:number,z=0,angle=0,r=.11){
  const corner=Math.min(r,w*.29,h*.29,d*.29)
  put(c,corner>.055?new RoundedBoxGeometry(w,h,d,1,corner):new T.BoxGeometry(w,h,d),x,y,z,0,0,angle)
 }
 function rod(c:number,x:number,y:number,length:number,r:number,z=0,axis='x',n=r>.8?18:10){
  put(c,new T.CylinderGeometry(r,r,length,n),x,y,z,axis==='z'?Math.PI/2:0,0,axis==='x'?Math.PI/2:0)
 }
 function link(c:number,x:number,y:number,u:number,v:number,h:number,d:number,z=0){
   b(c,(x+u)/2,(y+v)/2,Math.hypot(u-x,v-y)+h*.4,h,d,z,Math.atan2(v-y,u-x))
 }
 function pin(x:number,y:number,z:number,r=.34){
  rod(ink,x,y,2*z+.09,r,0,'z',12)
  rod(alloy,x,y,2*z+.14,r*.67,0,'z',8)
  rod(ink,x,y,2*z+.16,r*.32,0,'z',6)
 }
 function cuts(x:number,y:number,n:number,dx:number,height:number,z:number,slant=0,c=ink,w=.21){
  for(let i=0;i<n;i++)b(c,x+i*dx,y,w,height,z*2,0,slant,0)
 }
 function rail(x:number,y:number,len:number){
  b(ink,x+len/2,y,len,.52,2.65)
  for(let i=.36;i<len;i+=1.04)b(steel,x+i,y+.39,.68,.4,2.95,0,0,.07)
 }
 function muzzle(x:number,to:number,r=1.04,tip=1.48,ports=3){
  end=to
  rod(steel,(x+to)/2,0,to-x,r*.9)
  rod(steel,to-5,0,.7,r*1.12)
  if(!ports){rod(ink,to-.3,0,.6,r);rod(0x04070b,to+.02,0,.06,r*.5);return}
  const long=2.2+ports*.6
  rod(blue,to-long/2,0,long,tip)
  rod(steel,to-long+.2,0,.4,tip*1.06)
  for(let i=0;i<6;i++){
   const a=i*Math.PI/3+Math.PI/6
   put(0x07090b,new T.BoxGeometry(long*.55,.28,tip*.42),to-long*.38,Math.sin(a)*(tip-.08),Math.cos(a)*(tip-.08),Math.PI/2-a)
  }
  rod(ink,to,0,.25,tip*.9);rod(0x04070b,to+.14,0,.05,tip*.5)
 }
 function bar(c:number,points:number[][],r:number,wide=1,z=0){
   const path=new T.CatmullRomCurve3(points.map(([x,y])=>new T.Vector3(x,y,0)))
   put(c,new T.TubeGeometry(path,10,r,6,false).scale(1,1,wide),0,0,z)
 }
 function trigger(x:number,y:number,w=5,d=1.25){
  bar(ink,[[x,y+.2],[x+.4,y-2.1],[x+1.4,y-3.3],[x+w*.6,y-3.45],[x+w,y-3],[x+w+.7,y+.1]],.27,d*1.6)
  bar(steel,[[x+2.7,y],[x+2.25,y-1.1],[x+2.35,y-1.9],[x+3,y-2.55]],.26,1.3)
 }
 function grip(x=0,y=-3,c=poly,tilt=3,len=11){
  const grooves=(t:number,angle:number)=>1+.075*Math.sin((t-.14)*Math.PI*6.4)*Math.max(0,Math.cos(angle))**4*(t>.14&&t<.8?1:0)
  put(c,loft([[x,y+.7,0],[x-tilt*.22,y-len*.2,0],[x-tilt*.58,y-len*.58,0],[x-tilt,y-len+.5,0]],
    [[2.15,1.5],[1.95,1.62],[2.25,1.86],[2.5,1.82]],{segs:18,sides:14,up:[1,0,0],square:3.2,cap:.35,bump:grooves}),0,0)
  for(const s of sides){
   for(let j=0;j<9;j++)b(c===walnut?amber:rubber,x-tilt*(.22+.065*j),y-2.4-j*(len-4)/9,2.5,.2,.1,s*1.78,.14,0)
  }
  pin(x-tilt*.82,y-len+1.9,1.84,.24)
 }
 function mag(x:number,y:number,w:number,h:number,bend:number,c=steel,slant=0){
   layer='mag'
   const u=(t:number)=>x+t*t*bend+t*slant
   const v=(t:number,f:number)=>y-h*t+f*w*(2*bend*t+slant)/h*.86
   const strip=(lo:number,hi:number,from:number,to:number)=>{
    const out:number[]=[]
    for(const f of [lo,hi])for(let j=0;j<7;j++){
     const t=from+(to-from)*(f===lo?j:6-j)/6
     out.push(u(t)+w*f,v(t,f))
    }
    return out
   }
   plate(c,3.28,strip(-.5,.5,0,1))
   plate(ink,3.55,strip(-.52,.52,.95,1.01))
   for(const s of sides)for(const i of [-.31,0,.31])plate(c===ink?steel:rubber,.12,strip(i-.044,i+.044,.1,.89),s*1.67,.03)
   layer='body'
 }
 function stock(type:string,x:number,c:number,len=28){
  layer='stock'
  const l=x-len
  if(type==='wire'||type==='frame'){
   link(c,l,1,x,1,1.14,2.2)
   link(c,l,-8,x,-1,.91,2.14)
   if(type==='frame')plate(c,3.21,[l,2,x,2,x-1,-1,l+8,-2,l+4,-6,l,-7])
   b(ink,l,-4,1.7,12,3.74,0,0,.45)
  }else if(type==='ar'){
   rod(steel,x-len*.5,0,len,1.58)
   plate(c,4.45,[l,2,l+16,2,l+17,1,l+16,-2,l+5,-3,l+2,-9,l,-10])
   link(c,l+1,-9,l+13,-2,1.18,3)
   b(ink,l-1,-4,1.55,12.7,4.69,0,.05,.34)
   b(black,l+9,-3.6,6,.92,3.45,0,.1)
   pin(l+4,-1,2.3)
  }else{
   const drop=type==='classic'?5:1.3
   plate(c,4.28,[x,1.4,x-4,.87,l+5,2.5-drop,l,2-drop,l+.55,-10-drop,l+4,-9-drop,x-7,-4,x,-3],0,.34)
   b(rubber,l-.46,-4-drop,1.45,12.5,4.72,0,.048,.31)
   if(type==='cheek')b(poly,l+10,1.62,15,2.59,4.95,0,0,.49)
   pin(l+3,-3.5,2.12)
  }
  layer='body'
 }
 function irons(a:number,bx:number,h:number,base:number,hood=false){
    line=h
    if(model(index)!==1 && index!==17){
      b(blue,bx,base*.48,1.33,base,1.44)
      b(steel,a,base*.48,2.1,base,2.78)
    }
    b(rubber,a,base+.36,2.46,.82,3.6)
    for(const s of sides){
     b(ink,a,h-.56,1.89,1.24,.94,s*1.18)
     b(white,a-.96,h-.29,.08,.24,.33,s*1.18)
    }
    b(steel,bx,(h+base)*.5,1.15,h-base,.44)
    b(0xff983c,bx-.59,h-.15,.09,.33,.28)
    if(hood)put(ink,new T.TorusGeometry(1.48,.24,8,20),bx,h,0,0,Math.PI/2)
 }
 function redDot(x:number,h:number,style=0){
   line=h+4.15
   b(ink,x,h+.65,7.68,1.99,4.75)
   b(steel,x,h+.33,7.84,.27,4.84)
   for(const s of sides){
    b(rubber,x+1.57,h+2.21,2.11,1.54,.69,s*2.44)
    rod(ink,x+1.62,h+2.16,.37,.39,s*2.84,'z')
    rod(alloy,x+1.62,h+2.16,.39,.24,s*2.84,'z')
   }
   b(steel,x,h+1.52,6.5,1.26,4.31)
   for(const offset of [-2.3,2.3])pin(x+offset,h+.77,2.49,.45)
   if(style===1){
    for(const a of [0,1,2,3,4])put(a===2?steel:ink,new T.TorusGeometry(2.19,.39,8,24),x+a*.61,line,0,0,Math.PI/2)
    rod(steel,x+1,line+2.58,.65,.89,0,'y')
    rod(ink,x+1,line,.63,.93,2.5,'z')
   }else{
    const shade=style===2?sand:blue,depth=style===2?3.65:1.43
    for(const s of sides){
      b(shade,x+1.57,line,depth,4.4,.53,s*2.46)
      put(shade,new T.BoxGeometry(depth,1.72,.54),x+1.57,line+2.47,s*2.06,-s*.76)
    }
    b(shade,x+1.57,line+3,depth,.53,3.81)
    b(ink,x-2,h+1.65,2.9,1.49,4.27)
    for(const s of sides){
     rod(rubber,x-3.5,h+1.74,.28,.55,s)
     b(bright,x-3.65,h+1.74,.06,.09,.55,s)
    }
    b(bright,x-3.65,h+1.74,.06,.55,.09,1)
   }
   const glass=new T.Mesh(new T.CircleGeometry(1.92,24),new T.MeshBasicMaterial({color:0x58cbde,transparent:true,opacity:.13,side:T.DoubleSide,depthWrite:false}))
   glass.rotation.y=Math.PI/2;glass.position.set(x+1.6,line,0);root.add(glass)
   root.userData.dot=true
 }
 function scope(x:number,h:number,l:number,r:number,c=ink){
   line=h+r+.89
   rod(c,x,line,l,r*.58)
   for(const s of sides){
     const at=x+s*l*.39
     b(ink,x+s*l*.17,h+1.42,2.35,3,3.3)
     rod(steel,x+s*l*.17,line,2.1,r*.71)
     rod(c,at,line,l*.235,r)
     for(let j=0;j<5;j++)rod(j===2?alloy:steel,at+s*(l*.06-j*.47),line,.21,r+.13)
     rod(rubber,x+s*l*.514,line,.76,r*1.01)
     rod(0x0e263d,x+s*(l*.514+.41),line,.14,r*.88)
     rod(0x2a5763,x+s*(l*.514+.51),line,.12,r*.72)
   }
   if(l>20){
     rod(ink,x,line+r*.7,3.2,1.71,0,'y')
     rod(steel,x,line+r*.72+1,1.17,1.9,0,'y')
     rod(rubber,x,line,6.2,1.47,0,'z')
     for(let i=0;i<24;i++)rod(bright,x+Math.sin(i*.262)*1.91,line+r*.72+1,.58,.05,Math.cos(i*.262)*1.91,'y',5)
   }
 }
 function rivets(z:number,points:number[]){
  for(let i=0;i<points.length;i+=2)pin(points[i],points[i+1],z)
 }
 function fore(x:number,l:number,c:number,slots=6){
   plate(c,5.05,[x,2,x+l-1,2,x+l,1,x+l,-1.4,x+l-1,-2.65,x+.7,-2.65,x,-1],0,.26)
   for(let i=0;i<slots;i++)b(ink,x+1.54+i*(l-2.5)/slots,.33,(l-3)*.64/slots,.92,5.13,0,0,.2)
   for(let j=0;j<2;j++)b(steel,x+l*.5,-1.27-j*.53,l-1,.17,5.19)
 }
 function knife(){
   b(ink,2,0,14,4,2.8,0,0,.45)
   cuts(-3,0,9,1.34,4.14,1.46,-.14,poly,.55)
   plate(alloy,1.2,[8,2,25,2,32,0,24,-2,8,-2])
   plate(bright,1.27,[8,-1,24,-.87,32,0,24,-2,8,-2])
   b(steel,9,.5,1,9,3)
 }
 const black=ink

 // Sidearms. Each slide has a separate top profile, sight radius and back plate.
 function handgun(slide:number,frame:number,length:number,top:number,tilt:number,open=false){
   grip(.18,-.8,frame,tilt,10.1)
   trigger(.68,-1.18,4.89,.89)
   plate(frame,3.02,[-3,0,length-.7,0,length-.9,-1.45,6,-1.93,2,-1.91,1,-3.48,-2.4,-3.09,-2.3,-1.42,-3,-1.19])
   layer='bolt'
   plate(slide,3.14,[-3.34,.03,-3.34,top-.55,-2.68,top,length-1.24,top,length,top-.97,length,.03],0,.138)
   b(ink,-3.47,top*.49,.25,top*.73,2.58)
   for(let i=0;i<7;i++) b(steel,-3.62,top*(.24+i*.082),.07,.064,2.12)
   b(ink,4.6,top-.65,4.77,1.4,2.9)
   b(alloy,4.47,top-.51,4.24,1.36,2.61)
   for(const s of sides){
     b(ink,2.44,top*.54,3.57,.46,.057,s*1.578)
     b(alloy,2.49,top*.54,3.15,.11,.066,s*1.61)
   }
   if(open||index===5){
    rod(steel,-3.82,1,1.39,.68,0,'z')
    link(steel,-3.78,.66,-4.25,2.24,.45,1.16)
    rod(ink,-4.25,2.24,1.19,.29,0,'z')
   }
   if(open){
    b(ink,9,top,11.39,.28,2)
    rod(ink,9,top-.37,12,1.02)
    rod(alloy,6,top-.37,6,.87)
    b(slide,1,top+.11,6,.64,2.78)
   }else{
    b(ink,4.61,top+.078,4.77,.21,2.32)
    b(steel,4.65,top+.173,4.28,.13,2.04)
    b(ink,6.11,top+.25,.076,.03,1.98)
    for(let j=0;j<3;j++)b(alloy,3.44+j*.19,top+.25,.061,.025,.64)
   }
   cuts(-2.61,top/2,8,.42,top*.77,1.61,index===1?0:-.26,ink,.17)
   line=top+.91
   b(ink,-1.86,top+.17,1.49,.4,2.88)
   for (const side of sides){
    b(rubber,-1.86,top+.59,1.3,.76,.84,side*.94)
    b(white,-2.52,top+.62,.09,.24,.27,side*.94)
   }
   b(ink,length-1.68,top+.45,1.26,.91,.42)
   b(white,length-2.32,top+.7,.09,.22,.22)
   layer='body'
   b(ink,3.75,-.6,2.89,.46,3.33)
   pin(1,-.78,1.62,.29)
   rod(ink,length,1.37,1.17,.86)
   rod(0x050709,length+.56,1.37,.18,.56)
   b(rubber,.31-tilt,-11.13,5.76,.81,4.07)
   end=length+.66
 }
 switch(index){
  case 1: // Glock
    handgun(blue,rubber,15.9,2.49,2.7)
    b(poly,10.7,-1.56,7.41,.69,2.96)
    cuts(9,-1.67,3,1.52,.52,1.59,0)
    for(let j=0;j<4;j++)b(steel,-3.61,.7+j*.32,.08,.113,1.86)
    break
  case 4: // Beretta
    handgun(steel,poly,17.4,2.19,2.26,true)
    rod(steel,-1.42,1.37,3.62,.56,0,'z')
    link(alloy,-1.42,1.36,.71,1.89,.48,3.67)
    for(const s of sides)rod(steel,-1.17,-6.12,.17,1,s*1.98,'z')
    rod(ink,-1.18,-6.13,4.26,.66,0,'z')
    break
  case 5: // CZ
    handgun(steel,blue,14.7,1.92,2.04)
    plate(blue,3.25,[-2.6,-1.16,-2.59,.67,14.14,.67,14.14,-.46,5,-1.54])
    link(steel,-1.63,-10.12,-3.42,-15.9,3.66,3.3)
    b(ink,-3.48,-16,4.38,.68,3.53,0,.21)
    link(ink,11,-1.01,8.46,-9.76,3.17,3.2)
    cuts(9.05,-7.85,4,.35,2.46,1.66,-.31,alloy,.09)
    break
  case 6: // Five-seveN
    handgun(poly,sand,17.83,2.9,2.02)
    plate(sand,3.11,[4,-1.21,17.01,-.58,16.14,-1.99,10,-2.13,6,-2.47])
    b(ink,-3.31,1.22,1.16,2.43,3.78)
    cuts(12.1,1.32,5,.64,1.31,1.64,-.38)
    pin(5.2,-1.2,1.65,.42)
    break
  case 7: // Python
    plate(alloy,3.2,[-4,2,-1,3.82,8,3.82,9,-2,6,-3.14,-1.32,-3,-4,-.4])
    grip(-.52,-2.24,walnut,3.84,10.45)
    trigger(.1,-2.2,5.6)
    rod(bright,13.7,1.48,15,1.47)
    b(alloy,14.11,-.04,14.51,1.57,2.57)
    b(bright,13.8,3.42,14.18,1.29,1.92)
    cuts(9.1,3.48,6,2.06,.71,1.02,0,ink,1.48)
    rod(ink,21.26,1.49,.23,1.14)
    link(steel,-3,2,-5,3.75,.8,1)
    link(steel,-3,.66,-1.14,1.15,.72,3.82)
    layer='bolt'
    rod(steel,3.88,.42,5.3,2.58)
    rod(bright,3.6,.42,4.68,2.65,0,'x',30)
    for(let j=0;j<6;j++){
     const a=j*Math.PI/3
     rod(steel,4.13,.42+Math.sin(a)*2.36,3.12,.4,Math.cos(a)*2.36)
     rod(brass,1.12,.42+Math.sin(a)*1.75,.24,.59,Math.cos(a)*1.75)
    }
    layer='body';irons(-1.25,20,5.83,4);end=21.5
    break
  case 8: // Desert Eagle
    handgun(alloy,rubber,20.43,3.45,2.93)
    plate(bright,3.28,[6,3.47,7,4.06,19.88,4.06,20.46,3.26,20.46,1.05,6,1.05])
    b(steel,13.27,2.02,13.66,.22,3.43)
    rail(6.38,4.17,11)
    link(steel,-1.75,2.79,.06,1.73,.63,3.85)
    b(ink,11,-1.63,10.45,.64,3.14)
    pin(3.74,-1,1.7,.46)
    break
  case 9: // MAC-10
    plate(blue,5.34,[-5,-3,-5,3,14,3,14,-2.4,8,-2.4,5,-3])
    b(steel,4,.42,19.66,.36,5.51)
    grip(0,-2.44,rubber,1.12)
    trigger(1,-2.92,5);mag(-.77,-10,3.71,10,0,ink,-.97)
    stock('wire',-5,alloy,19)
    layer='bolt';rod(rubber,3.44,3.54,1.57,1.18,0,'y');layer='body'
    irons(-3.59,12.22,5.9,4.16)
    muzzle(14,29,2.09,2.18,2);cuts(14.7,0,5,.52,2.4,2.13)
    b(ink,6,1.42,7.46,1.45,5.38);pin(-3,-1,2.76)
    break
  case 10: // UMP
    stock('frame',-7,poly,27)
    plate(poly,5.1,[-7,2.7,25.2,2.7,25.2,-2.3,16,-3,16,-6,9,-6,7,-3,-7,-3])
    grip();trigger(1,-2.85)
    mag(12.61,-5,5.2,19,.6,rubber,2)
    b(ink,21,.2,8,4.72,5.32)
    cuts(17.94,.25,5,1.47,2.38,2.75,0,steel,.82)
    b(rubber,20,-7.31,3.1,9.7,3.17)
    rail(-6,3,23);redDot(3,3.65)
    muzzle(24,34,1.5,1.75);rivets(2.58,[-5,-1,6,-.5,10,-4])
    break
  case 11: // MP5
    stock('solid',-8,rubber,27)
    rod(blue,4,0,24,2.36)
    plate(poly,4.04,[-7,0,15,0,15,-6,9,-6,7,-3,-6,-3])
    grip();trigger(1,-2.83)
    mag(12,-4,4.51,17.8,5,blue,-1.2)
    plate(rubber,5.12,[14,1.24,32,1.57,32,-1.52,14,-3.53],0,.28)
    rod(steel,20,2.09,25,1.05)
    rod(steel,28,2.12,7.8,.51,0,'z')
    muzzle(31,39,1.17,1.41,1)
    irons(-5.5,32,5.57,3.8,true)
    rod(ink,-5.52,3.47,2.23,1.54,0,'y')
    rivets(2.2,[-5,-1,6,-1,13,-4]);break
  case 12: // Vector
    stock('frame',-6,ink,26)
    plate(sand,5.31,[-6,3,23,3,24,1,21,-4,17,-14,9,-14,6,-10,10,-2,-6,-2])
    plate(rubber,5.49,[10,-2,22,-2,17,-13.86,9,-13.86,7,-10])
    plate(poly,5.6,[15,-2.69,21,-2.69,17,-12,12,-12])
    grip(-1,-1.61,ink,2);trigger(.03,-1.8,5)
    link(black,1,-11,12,-13,1.58,3.78)
    mag(11,-11,4.49,13,0,poly,-4)
    b(ink,18,-5,7,1.3,5.75)
    rail(-6,3.29,29);redDot(4,4,2);muzzle(22,31,1.35,1.83)
    rivets(2.76,[-4,1,6,1,10,-8,16,-11,19,1]);break
  case 13: // P90
    plate(blue,5.9,[-27,2,17,2,21,-1,20,-5,13,-5,10,-2,-15,-2,-19,-7,-15,-11,-6,-11,-4,-5,0,-3,2,-4,-2,-15,-27,-15],0,.45)
    b(ink,-27.5,-6,1.68,17,6.5,0,0,.51)
    grip(1,-2,poly,3,12);trigger(1,-1.76)
    link(poly,-3,-14,14,-13,2,5.41);link(poly,14,-13,19,-4,3.36,5.04)
    link(blue,11,-2,8,-13,3.73,5.02)
    layer='mag';b(0x604f39,-5,3.35,38,2.66,4.67,0,0,.49)
    for(let i=0;i<28;i++)b(0xbb9456,-21+i*1.09,3.51,.68,1.59,4.72,0,.09)
    layer='body'
    link(steel,14,1,11,6,3.7,5.7);rail(-2,6,19)
    redDot(6,6.6,1);muzzle(20,25,1.49,1.64)
    rivets(3,[-23,-5,-12,-13,-5,-13,14,-2]);break
  case 14: // 870
    stock('classic',-9,walnut,33)
    plate(blue,4.24,[-10,1,-7,1.98,15,1.98,15,-4,-7,-4,-10,-2])
    trigger(-3,-4,6);muzzle(13,69,1.28,1.32,0)
    rod(black,34,-2.55,42,1.37)
    layer='bolt';b(amber,33,-2.23,20,4.63,5.14,0,0,.68)
    cuts(25.2,-2.19,17,.99,4.56,2.63,0,walnut,.34);layer='body'
    for(let j=0;j<2;j++)b(blue,51+j*2,-1.33,1.45,5.43,3.13)
    b(ink,7,0,10.3,2,4.3);pin(-3,-2,2.21)
    irons(-4.5,67,3.88,2.08);break
  case 15: // M4 semi-auto
    stock('ar',-7,poly,29);grip(0,-3);trigger(1,-3)
    plate(steel,4.34,[-7,1.13,-5,2.44,18,2.44,19,-4,2,-4,-7,-2])
    rail(-6,2.87,15)
    muzzle(17,64,1.43,1.69,1);rod(ink,40,-3,44,1.39)
    b(steel,58,-1.32,2.83,6.27,3.4)
    b(poly,33,-1.86,24,5.66,5.1,0,0,.59)
    cuts(23,-1.85,15,1.43,4.02,2.62,-.38,ink,.45)
    for(let i=0;i<5;i++){
     rod(crimson,2.19+i*2.04,-.45,6,.89,-2.84,'y')
     rod(brass,2.19+i*2.04,2.25,1.14,.92,-2.84,'y')
    }
    irons(-4.67,59,5.72,3.93,true);break

  case 0: // AK
    stock('classic',-10,walnut,30)
    plate(blue,4.54,[-10,2,19,2,19,-2,16,-3,-10,-4.25])
    rod(steel,2.24,1.8,24.8,2.22)
    for(const x of [-8.5,-7.95,-2.9,-2.35,3.41,3.97,9.54,10.1]) rod(blue,x,1.8,.27,2.29)
    b(ink,-10.19,.36,.61,5.81,4.19)
    b(steel,-10.57,1.74,.98,1.79,2.22)
    b(ink,-11.08,1.74,.09,.96,1.32)
    for (let i=0;i<4;i++) b(alloy,-11.14,1.41+i*.21,.04,.076,1.28)
    for (const x of [19.94,36.12]) b(blue,x,.43,.87,6.58,5.51)
    b(ink,14,4.52,7.39,.72,2.13)
    for(let i=0;i<7;i++) b(alloy,14.83+i*.38,4.91,.13,.06,1.39)
    b(ink,3,-2,25,1,4.76)
    grip(0,-3.4,walnut);trigger(1,-3.6)
    mag(11,-2.46,7.12,20,7,blue,-1.7)
    muzzle(33,58,1.13,1.38,1)
    rod(steel,30,2.01,26,1.18)
    link(steel,41.2,2.4,44,0,1.85,2.68)
    plate(amber,5.15,[19,0,38,0,37,-2.7,34,-3,29,-2.35,20,-2.4],0,.38)
    rod(walnut,28,2.26,15.9,2.13)
    for(const s of sides){
     b(ink,5,.07,13,1.45,.27,s*2.21)
     b(steel,5,.38,12.6,.54,.29,s*2.24)
     b(black,3.6,-.11,6.93,.94,.26,s*2.37)
     b(alloy,4,.117,5.68,.073,.11,s*2.49)
     for(let j=0;j<4;j++)b(ink,8+j*.7,-2.66,.31,.38,.13,s*2.31)
    }
    for(let j=0;j<5;j++)pin(-6+j*4.3,-2.75,2.33,.295)
    b(steel,13.61,3.68,9.47,1.72,3.77)
    rod(steel,40.7,2.09,2.13,1.5)
    rod(blue,50.18,0,2.56,1.61)
    cuts(22,.2,5,2.77,.76,2.57,0,ink,1.86)
    b(steel,18,1.48,3.54,4.2,4.96)
    link(steel,-6,-2,11,1,.62,.59,2.4)
    link(blue,49,0,52,5.51,1.04,1.38)
    irons(13,52,6.4,4.61,true)
    rivets(2.32,[-8,-2.4,-5,-2,7,-1.21,14,-.69,17,1])
    layer='bolt';rod(ink,6,1,7.53,.5,1.4,'z');layer='body'
    break
  case 16: // Galil
    stock('frame',-9,ink,30)
    b(blue,5,0,28,7.26,4.83)
    grip(0,-3);trigger(1,-3.63)
    mag(12,-3,7.42,20.59,5.04,poly,-1)
    fore(19,20,olive,7);rail(-9,3.9,47);redDot(7,4.6)
    b(olive,3,-2,20,2.76,5.03)
    b(ink,4,.76,14,1.82,4.95)
    muzzle(38,59,1.34,1.95)
    link(blue,42,0,41,4.51,1.47,2.4)
    rivets(2.52,[-6,-1,2,-1,13,-1,16,1]);break
  case 17: // FAMAS
    stock('solid',-22,poly,13)
    plate(blue,5.19,[-24,2,16,2,16,-2.61,6,-4,-7,-4,-9,-6,-22,-6])
    b(rubber,-24,1.5,17,3.4,5.64)
    mag(-14,-4,6.25,15,1,steel,-1)
    grip(0,-3,poly,2.5);trigger(1,-3)
    link(poly,0,-13,7,-12,1.08,1.87);link(poly,7,-12,13,-3,1.3,1.98)
    link(ink,-22,1,-17,7.1,3,3.93);link(ink,10,7,14,1,3.45,4.12)
    b(poly,-3.9,7.48,32.65,2.45,3.9)
    b(steel,-4,7.98,28,.28,4.03)
    irons(-18,11,10.3,8.72)
    muzzle(14,39,1.32,1.73,4)
    for(const s of sides)link(steel,10,3.1,30,.5,.82,.81,s*2.63)
    break
  case 18: // M4A1
    stock('ar',-8,rubber,27)
    grip(0,-3);trigger(1,-3.2)
    plate(blue,4.63,[-8,2.41,16,2.41,16,-5.72,9,-6.31,7,-3.22,-4,-3.64,-8,-.82])
    rod(steel,4,.87,23.7,1.85)
    b(ink,5,.32,11,1.86,4.73)
    b(steel,5,-.15,10.9,.99,4.88)
    mag(12,-4.89,6.7,15.82,3,steel,-.4)
    fore(16,21,poly,8)
    rail(-8,3,45);rail(17,-3.32,20);redDot(4,3.58,2)
    for(const s of sides)cuts(17,.08,20,1,2.6,2.79,0,rubber,.61)
    muzzle(36,57,1.16,1.65)
    link(ink,37,0,39,5.61,1.03,1.49);link(ink,43,0,39,5.61,1.03,1.52)
    b(black,-7,2.52,1.76,.84,7.8)
    rivets(2.37,[-4.7,-.96,1.1,-1,9,-2.44,14,-1.5]);break
  case 19: // AUG
    stock('solid',-24,olive,11)
    plate(olive,5.59,[-28,2.55,8,2.55,15,.31,13,-3.2,4,-3.57,-4,-4.41,-10,-7.85,-28,-8.72],0,.44)
    grip(0,-2,olive,2,12)
    link(olive,-1,-13,6,-13,1.89,2.3);link(olive,6,-13,11,-3,1.96,2.39)
    trigger(1,-3.45);mag(-14,-5.7,7,15.52,4,0x67563a)
    rod(steel,10,1.21,18,2.11)
    muzzle(14,43,1.32,1.96)
    rod(olive,16,-6.57,10.83,1.9,0,'y')
    link(steel,-8,2,-4,6.76,2.9,3.6)
    link(steel,11,2,8,6.5,3.61,3.6)
    scope(3,4,18.56,1.8,blue);root.userData.scope=true
    b(ink,-14,0,8.45,1.88,5.73)
    pin(-23,-3,2.79);break
  case 20: // SCAR
    stock('cheek',-8,sand,31)
    plate(sand,5.28,[-9,2.4,-7,3.54,36,3.54,38,1,37,-1.98,-9,-1.98])
    plate(0x796044,4.71,[-7,-1,18,-1,17,-6,9,-6,6,-3,-4,-4])
    b(poly,-9,-.9,2.25,8.3,5.56)
    grip(0,-3,sand);trigger(1,-3);mag(13,-5,8.47,14,.72,ink,1)
    b(rubber,6,1,22,1.4,5.47);b(steel,12,1,10,.52,5.59)
    rail(-8,3.9,45);rail(20,-2.88,17)
    cuts(20,.8,7,2.33,1.36,2.71,0,ink,1.39)
    muzzle(37,63,1.21,1.96,3);redDot(5,4.51,1)
    rivets(2.69,[-7,1,0,-1,19,-1,35,-1])
    rod(ink,6,1,10,.44,-1.68,'z')
    break
  case 2: // AWM
    stock('cheek',-15,olive,23)
    plate(olive,5.64,[-16,.35,39,.35,37,-4,13,-5,2,-3.81,-6,-4,-13,-9,-17,-9],0,.39)
    grip(-1,-2,olive,2);trigger(1,-4)
    link(olive,-13,-8,-4,-13,2.07,4)
    mag(11,-4,9,7,.12,ink)
    rod(steel,7,1.21,31,2.12)
    rail(-6,3.55,24);scope(6,4.14,35.8,3.72)
    muzzle(22,84,1.61,2.42,3)
    rod(ink,-3,2,8,.63,1,'z')
    link(steel,-3,2,1,-4,.98,1.13,4.27);rod(ink,1,-4,2.8,1.55,4.5)
    rivets(2.88,[-12,-2,6,-1.31,16,-2,24,-1.31,32,-1.22,36,-1.33])
    for(const s of sides)link(blue,36,-3,57,-5,.96,.96,s*2.59)
    break
  case 21: // Scout
    stock('cheek',-10,0x857e6c,25)
    plate(0xa69c87,5.2,[-13,1,38,1,34,-3.59,10,-4.48,-1,-3,-9,-10,-13,-8],0,.33)
    trigger(-2,-3.1,6);grip(-4,-2,poly,4,8)
    mag(8,-3.52,7.31,5.22,.1,rubber)
    rod(blue,6,1.29,28,1.84)
    muzzle(20,60,1.18,1.37,1)
    rail(4,3.31,27);scope(16,4,23,2.59,steel)
    rod(ink,-2,2,9.11,.54,1,'z');rod(poly,-2,2,1.77,1.39,5.66)
    link(steel,16,-2,33,-2,.89,5.4)
    cuts(19,-2,7,2,.86,2.77,-.4,ink,.52);break
  case 22: // SVD
    stock('frame',-8,walnut,31)
    b(poly,-29,2,12,4.5,4.2,0,0,.56)
    link(walnut,-12,0,-7,-11,3.36,3.39)
    link(walnut,-9,-10,-3,-11,2.24,3.58)
    grip(-1,-3,walnut,1.94,9);trigger(1,-3)
    b(blue,6,0,28,6,4.94);rod(steel,4,2,24,1.99)
    mag(11,-2.89,8.1,10.4,2,blue)
    fore(20,27,amber,7)
    for(let j=0;j<7;j++)b(ink,22.4+j*3.51,.48,1.98,1.31,5.25)
    muzzle(46,84,1.2,1.71,5)
    rod(blue,51,1.99,16,1.04)
    link(steel,76,0,77,5,1.39,1.57)
    b(blue,3,3,10,3,4);scope(3,4,30,2.93,0x4a584a)
    rod(ink,-15,line,6.95,2.92)
    break
  case 23: case 24:{
    const pkm=index===23
    stock(pkm?'frame':'ar',-11,pkm?walnut:poly,pkm?32:28)
    grip(-1,-4,pkm?walnut:rubber);trigger(1,-4)
    if(pkm){
      plate(blue,6.22,[-11,2.4,25,2.4,24,-4,-7,-4,-11,-2])
      rod(steel,8,2.6,34,2.84)
      rod(blue,42,-2.14,35,1.23)
      muzzle(24,76,1.56,2.22,5)
      irons(-6,68,7.61,5.79,true)
      link(steel,66,0,68,6,1.16,1.7)
    }else{
      plate(poly,6.73,[-11,1.14,-9,3.3,22,3.3,26,1.16,23,-5,-8,-5])
      b(olive,6,3.41,29,2.9,6.92)
      fore(24,22,olive,8);rail(-7,5,26);redDot(3,5.66,2)
      muzzle(44,61,1.46,1.84)
      cuts(26,-1,11,1.64,1.47,2.71,-.31,steel,.45)
    }
    const boxColor=pkm?olive:0x796a4c
    layer='mag'
    b(boxColor,14,-11,16,14,11.7,0,0,.53)
    b(steel,14,-5,16.4,1,12)
    for(let j=0;j<3;j++)b(0x424940,9+j*5,-11,1.2,11,11.96)
    for(let j=0;j<11;j++){
      const z=-3-6*Math.sin(j*.21),y=1.99-j*.93
      rod(brass,12,y,8.85,.56,z)
      rod(blue,10,y,2.16,.604,z)
      rod(amber,16.59,y,1.96,.416,z)
    }
    layer='body'
    link(steel,26,1,27,7,1.24,1.44);link(steel,27,7,39,8,1.25,1.32)
    link(pkm?walnut:rubber,29,7.1,39,7.9,2.25,2.15)
    for(const s of sides)link(steel,end-10,-1,end-32,-5,1.29,1.21,s*2.6)
    rivets(3.43,[-8,0,-4,-3,6,-2,21,-1])
    break
  }
  case 3: knife();break
  default:throw Error('Unknown weapon')
 }
 for(const [part,geos] of layers){
  const geo=mergeGeometries(geos)
  projectUV(geo,14)
  geo.rotateY(Math.PI/2).scale(.01,.01,.01)
  const map=surface(part==='wood'?'wood':'gun')
  const m=new T.Mesh(geo,new GunMaterial({vertexColors:true,metalness:1,roughness:1,map,bumpMap:map,bumpScale:.00039}))
  m.name=part;root.add(m)
 }
 for(const child of root.children)if(!child.name){
    child.position.multiplyScalar(.01).applyAxisAngle(new T.Vector3(0,1,0),Math.PI/2)
    child.rotation.y=0;child.scale.setScalar(.01)
 }
 root.userData.muzzle=end*.01;root.userData.line=line*.01
 return root
}
export function replica(index:number){
 let master=cache.get(index)
 if(!master){master=build(index);cache.set(index,master)}
 return master.clone()
}
