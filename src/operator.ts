import * as T from 'three'
import {box,beam,tube,batch,V} from './yard.ts'
import {replica,support} from './arsenal.ts'
import {model,weapons} from './rules.ts'
import {loft} from './shape.ts'

const kit=new Map<string,T.Group>()
const dark=0x161c22, boot=0x282a2c, trim=0x687379, buckle=0xa7a598
const ink=0x0c121b, skinTone=0xa9785c
const up=new V(0,1,0)
const pos=(x:number,y:number,z:number)=>new V(x,y,z)
function form(g:T.Group,c:number,x:number,y:number,z:number,w:number,h:number,d:number){
 const m=new T.Mesh(new T.SphereGeometry(1,12,8),new T.MeshStandardMaterial({color:c}))
 m.position.set(x,y,z);m.scale.set(w,h,d);g.add(m);return m
}
let contact:T.Mesh|undefined
function shadow(){
 if(!contact){
 const c=document.createElement('canvas');c.width=c.height=128
 const ctx=c.getContext('2d')!,grad=ctx.createRadialGradient(64,64,1,64,64,64)
 grad.addColorStop(0,'#101420a8');grad.addColorStop(.52,'#10142055');grad.addColorStop(1,'#10142000')
 ctx.fillStyle=grad;ctx.fillRect(0,0,128,128)
 contact=new T.Mesh(new T.PlaneGeometry(1.22,1.4),new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false}))
 contact.rotation.x=-Math.PI/2;contact.position.y=.023
 }
 return contact.clone()
}
export function operator(team:number){
 const root=new T.Group(),upper=new T.Group(),gun=new T.Group()
 const cloth=team?0x82634c:0x415770, armor=team?0x493b32:0x283644, web=team?0x745640:0x445968
 const paint=team?0xff5422:0x1db5e2,light=team?0xffbe57:0x87faff
 function piece(parent:T.Group,id:string,build:(g:T.Group)=>void){
 const key=team+id
 if(!kit.has(key)){
 const g=new T.Group();build(g);batch(g,true)
 const m=g.children[0] as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
 m.material.metalness=.09;m.material.roughness=.76;m.castShadow=false
 kit.set(key,g)
 }
 const obj=kit.get(key)!.clone();parent.add(obj);return obj
 }
 root.add(upper,shadow());upper.add(gun)
 // One lofted surface. Each row is [x, y, z, half width, half depth].
 function skin(g:T.Group,c:number,rows:number[][],options:Parameters<typeof loft>[2]={}){
  const m=new T.Mesh(loft(rows.map(r=>r.slice(0,3)),rows.map(r=>r.slice(3)),{up:[1,0,0],...options,segs:Math.ceil((options.segs??14)*.55),sides:Math.ceil((options.sides??16)*.6)}),
   new T.MeshStandardMaterial({color:c}))
  g.add(m);return m
 }
 // Cloth gathers where a limb bends.
 const creases=(from:number,to:number)=>(t:number,angle:number)=>t>from&&t<to?1+.06*Math.sin((t-from)*95+Math.sin(angle*2)*2):1
 piece(upper,'torso',g=>{
  // Pelvis, waist, ribcage, chest and the slope of the shoulders.
  skin(g,cloth,[[0,-.11,.004,.09,.07],[0,-.015,.006,.172,.118],[0,.075,.008,.158,.112],[0,.165,.006,.15,.11],
   [0,.255,.004,.176,.128],[0,.345,0,.208,.142],[0,.43,.002,.226,.132],[0,.5,.012,.17,.108],[0,.575,.008,.066,.066]],{square:2.5,segs:28,sides:24})
  // Plate carrier wrapped around the ribs, with shoulder straps.
  skin(g,armor,[[0,.125,.004,.17,.14],[0,.22,0,.19,.156],[0,.32,-.004,.2,.168],[0,.415,0,.188,.158],[0,.45,.004,.16,.13]],{square:4,cap:.12,sides:24})
  for(const s of [-1,1]){
   skin(g,web,[[s*.108,.405,-.158,.036,.012],[s*.13,.5,-.108,.038,.014],[s*.14,.535,-.004,.04,.015],[s*.128,.49,.104,.038,.014],[s*.11,.41,.158,.036,.012]],{segs:18,sides:10,square:4})
   box(g,buckle,.05,.014,.02,s*.119,.452,-.142).rotation.x=-.5
  }
  // Duty belt, buckle and side pouches.
  skin(g,dark,[[0,.03,.006,.178,.126],[0,.062,.006,.176,.126],[0,.095,.008,.167,.121]],{square:2.6,cap:.08,sides:24})
  box(g,buckle,.064,.042,.016,0,.062,-.124)
  for(const s of [-1,1]){
   skin(g,armor,[[s*.19,.0,.02,.028,.047],[s*.192,.052,.02,.033,.054],[s*.19,.1,.02,.029,.048]],{square:5,cap:.35})
   box(g,web,.064,.012,.1,s*.19,.092,.02)
  }
  // Three magazine pouches with flaps and pull tabs.
  for(let j=-1;j<=1;j++){
   const x=j*.089,z=-.172+.02*Math.abs(j)
   skin(g,web,[[x,.155,z,.038,.022],[x,.215,z-.006,.041,.028],[x,.27,z-.004,.039,.024]],{square:5,cap:.3})
   box(g,armor,.078,.03,.052,x,.274,z-.006)
   box(g,ink,.022,.05,.008,x,.258,z-.035)
  }
  // Name tape and team stripe.
  box(g,dark,.2,.062,.014,0,.375,-.172).rotation.x=-.05
  box(g,paint,.17,.02,.016,0,.378,-.176).rotation.x=-.05
  // Pack, radio and antenna.
  skin(g,dark,[[0,.14,.19,.11,.05],[0,.22,.215,.132,.072],[0,.33,.212,.128,.068],[0,.405,.185,.098,.042]],{square:3.6,sides:20})
  skin(g,web,[[0,.175,.268,.092,.022],[0,.235,.284,.098,.028],[0,.3,.27,.09,.022]],{square:4})
  for(const s of [-1,1])box(g,armor,.022,.24,.012,s*.078,.26,.29)
  box(g,paint,.19,.03,.012,0,.355,.282)
  box(g,dark,.058,.15,.05,-.162,.37,.168)
  tube(g,ink,.006,.2,-.168,.545,.172)
 })
 const head=piece(upper,'head',g=>{
  // Neck, jaw and skull under a balaclava; only the eyes are bare.
  skin(g,dark,[[0,-.19,.012,.062,.062],[0,-.13,.006,.058,.062],[0,-.092,-.016,.072,.086],[0,-.048,-.012,.094,.11],
   [0,.004,-.004,.104,.118],[0,.055,0,.108,.122],[0,.108,.004,.094,.108],[0,.146,.008,.05,.062]],{segs:24,sides:22})
  skin(g,skinTone,[[-.066,.006,-.103,.016,.012],[-.033,.01,-.116,.021,.013],[0,.008,-.115,.016,.012],[.033,.01,-.116,.021,.013],[.066,.006,-.103,.016,.012]],{up:[0,1,0],segs:12,sides:10})
  skin(g,dark,[[0,-.008,-.116,.011,.012],[0,-.036,-.128,.017,.016],[0,-.052,-.112,.014,.012]],{segs:6,sides:10})
  // Ballistic goggles: one curved lens in a frame, with the strap around the head.
  const arc=[[-.098,.014,-.082],[-.062,.016,-.122],[0,.015,-.134],[.062,.016,-.122],[.098,.014,-.082]]
  const band=(c:number,h:number,d:number,out:number)=>skin(g,c,arc.map(([x,y,z])=>[x*out,y,z*out,h,d]),{up:[0,1,0],segs:20,sides:12,square:3})
  band(ink,.029,.009,1)
  band(paint,.022,.008,1.05)
  box(g,light,.1,.004,.004,0,.027,-.149)
  for(const s of [-1,1]){
   beam(g,web,.022,[s*.098,.016,-.082],[s*.116,.024,.012])
   // Ear cup, microphone boom and chin strap.
   skin(g,armor,[[s*.108,-.044,.018,.012,.03],[s*.124,-.004,.02,.022,.044],[s*.11,.042,.018,.012,.03]],{up:[1,0,0],segs:10,sides:14})
   beam(g,dark,.014,[s*.118,-.035,.012],[s*.066,-.112,-.072])
  }
  beam(g,ink,.008,[-.124,-.028,-.004],[-.09,-.078,-.1])
  beam(g,ink,.008,[-.09,-.078,-.1],[-.032,-.078,-.13])
  form(g,ink,-.032,-.078,-.13,.016,.012,.012)
  // Helmet: a single dome cut low at the back, with rim, night-vision mount and rails.
  skin(g,armor,[[0,.048,.008,.134,.152],[0,.085,.01,.136,.154],[0,.125,.01,.12,.138],[0,.158,.01,.092,.106],[0,.178,.01,.045,.052]],{cap:.25,sides:24,segs:20})
  skin(g,dark,[[0,.042,.008,.138,.156],[0,.055,.008,.14,.158],[0,.066,.009,.137,.155]],{cap:0,sides:24,segs:4})
  skin(g,armor,[[0,-.012,.098,.098,.052],[0,.02,.09,.112,.062],[0,.055,.07,.124,.085]],{cap:.2})
  box(g,ink,.056,.05,.018,0,.098,-.143).rotation.x=.3
  box(g,trim,.034,.03,.012,0,.1,-.155).rotation.x=.3
  box(g,paint,.11,.02,.014,0,.075,.163)
  for(const s of [-1,1]){
   box(g,web,.014,.028,.13,s*.136,.078,.008)
   for(let j=-2;j<=2;j++)box(g,ink,.017,.016,.01,s*.138,.079,.008+j*.024)
  }
 })
 const limbs=[-1,1].map(s=>{
  const arm=piece(upper,'arm',g=>{
   // Elbow to shoulder: joint, biceps and the round of the deltoid.
   skin(g,cloth,[[0,-.012,0,.056,.058],[0,.07,0,.064,.067],[0,.165,.002,.072,.076],[0,.255,0,.078,.079],[0,.322,0,.066,.066]],{bump:creases(0,.3)})
   skin(g,paint,[[0,.182,.002,.076,.08],[0,.2,.002,.077,.081],[0,.218,.001,.078,.08]],{cap:.06,segs:4})
   skin(g,armor,[[0,-.022,.012,.05,.05],[0,.012,.02,.064,.056],[0,.052,.012,.05,.05]],{square:3})
  })
  const wrist=piece(upper,'wrist',g=>{
   skin(g,cloth,[[0,0,0,.055,.058],[0,.075,0,.062,.063],[0,.15,0,.049,.052],[0,.235,0,.035,.038]],{bump:creases(0,.35)})
   // Glove: cuff, palm, knuckle guard, curled fingers and thumb.
   skin(g,dark,[[0,.218,0,.041,.043],[0,.245,0,.043,.045],[0,.268,0,.037,.039]],{cap:.1,segs:4})
   skin(g,boot,[[0,.258,0,.034,.024],[0,.298,-.002,.045,.028],[0,.338,-.004,.043,.024]],{square:3})
   box(g,dark,.078,.022,.022,0,.332,.02)
   for(let j=0;j<4;j++){
    const x=(j-1.5)*.021
    skin(g,boot,[[x,.33,.004,.0115,.0115],[x,.368,-.004,.011,.011],[x,.366,-.033,.01,.01],[x,.338,-.04,.009,.009]],{segs:10,sides:8})
   }
   skin(g,boot,[[.03,.272,-.012,.016,.016],[.043,.31,-.028,.013,.013],[.028,.34,-.038,.01,.01]],{segs:8,sides:8})
  })
  const thigh=piece(root,'thigh'+s,g=>{
   // Knee to hip.
   skin(g,cloth,[[0,-.015,0,.064,.068],[0,.11,.004,.074,.08],[0,.23,.006,.09,.098],[0,.35,.004,.102,.108],[0,.455,0,.087,.092]],{bump:creases(0,.22)})
   skin(g,dark,[[0,.268,.004,.098,.105],[0,.29,.004,.1,.108],[0,.312,.004,.103,.11]],{cap:.05,segs:3})
   skin(g,web,[[s*.092,.19,.006,.026,.052],[s*.104,.262,.006,.03,.064],[s*.104,.33,.006,.026,.056]],{square:5,cap:.3})
   box(g,armor,.036,.022,.12,s*.118,.318,.006)
   box(g,trim,.006,.018,.03,s*.138,.317,-.02)
  })
  const shin=piece(root,'shin',g=>{
   // Ankle to knee, with the calf behind and the trouser leg bloused into the boot.
   skin(g,cloth,[[0,.012,0,.052,.058],[0,.085,.002,.064,.07],[0,.14,.006,.056,.062],[0,.245,.02,.072,.084],[0,.34,.012,.07,.078],[0,.435,0,.064,.068]],{bump:creases(0,.3),segs:22})
   skin(g,armor,[[0,.352,-.052,.046,.018],[0,.392,-.066,.064,.028],[0,.438,-.07,.066,.03],[0,.488,-.05,.042,.018]],{square:2.6,segs:12})
   skin(g,dark,[[0,.412,-.084,.04,.012],[0,.436,-.092,.044,.014],[0,.462,-.084,.038,.012]],{square:3,segs:6})
   for(const y of [.375,.468])skin(g,ink,[[0,y-.009,0,.069,.074],[0,y+.009,0,.069,.074]],{cap:.05,segs:2})
  })
  const shoe=piece(root,'shoe',g=>{
   // Boot upper from heel to toe cap, ankle collar, sole and laces.
   skin(g,boot,[[0,.062,.078,.046,.052],[0,.066,.02,.062,.066],[0,.058,-.056,.062,.05],[0,.046,-.124,.062,.038],[0,.04,-.175,.046,.03]],{up:[1,0,0],square:2.6,segs:18})
   skin(g,boot,[[0,.07,.022,.064,.07],[0,.125,.024,.059,.064],[0,.18,.02,.064,.07]],{cap:.15})
   skin(g,ink,[[0,.018,.092,.054,.018],[0,.018,.02,.072,.019],[0,.018,-.08,.072,.019],[0,.018,-.19,.048,.017]],{up:[1,0,0],square:4,cap:.4,segs:14})
   for(let j=0;j<4;j++)box(g,trim,.062,.007,.012,0,.142-j*.019,-.046-j*.022).rotation.x=-.7
  })
  return {arm,wrist,thigh,shin,shoe,s}
 })
 const segment=(obj:T.Group,from:T.Vector3,to:T.Vector3,len:number)=>{
 const vec=to.clone().sub(from)
 obj.position.copy(from);obj.scale.y=vec.length()/len;obj.quaternion.setFromUnitVectors(up,vec.normalize())
 }
 let held=-1,crouch=0,stride=0,kick=0
 function pose(time:number,moving:boolean,low:boolean,id:number,reload:number,dt:number,ease=false){
 if(id!==held){held=id;gun.clear().add(replica(id))}
 const t=1-Math.exp(-dt*18)
 crouch+=t*(+low-crouch);stride+=t*(+moving-stride);kick*=Math.exp(-dt*19)
 const hip=.923-crouch*.55+stride*.026*Math.sin(time*24)
 upper.position.set(0,hip,.075*crouch)
 head.position.set(.046,.724,-.09-.092*crouch)
 head.rotation.z=-.086
 const loading=reload?Math.sin(Math.PI*reload/weapons[id].reload):0
 const pistol=model(id)===1
 gun.position.set(pistol?.02:.101,.519+.012*Math.sin(time*4)-.134*loading,(pistol?-.58:-.294)+kick*.048)
 gun.rotation.set(-.038-.52*loading+kick*.12,.035,-.32*loading)
 // Off duty: the muzzle hangs down across the body instead of pointing at the viewer.
 if(ease){gun.position.set(.075,.33+.006*Math.sin(time*1.7),-.27);gun.rotation.set(-.62,.62,.12);head.rotation.z=0}
 for(const {s,thigh,shin,shoe,arm,wrist} of limbs){
 const step=Math.sin(time*12)*s*stride,lift=Math.max(0,Math.cos(time*12)*s)*stride*.135
 const ankle=pos(s*(.174+crouch*.043),.094+lift,s*(.083+.245*crouch)+step*.28)
 const joint=pos(.109*s,hip,upper.position.z)
 const knee=joint.clone().lerp(ankle,.5),vec=ankle.clone().sub(joint)
 const bend=Math.sqrt(Math.max(.005,.435**2-vec.lengthSq()*.25))
 knee.addScaledVector(pos(s*.27,vec.z/Math.min(-.06,vec.y),-1).normalize(),bend)
 segment(thigh,knee,joint,.45);segment(shin,ankle,knee,.43)
 shoe.position.copy(ankle);shoe.position.y=lift;shoe.rotation.y=-s*.18
 const shoulder=pos(s*.225,.459,0)
 const hand=pos(s*.027,-.073,s<0?-support[id]*.01:0).applyEuler(gun.rotation).add(gun.position)
 if(id===3&&s<0)hand.set(-.241,.256,-.427)
 const elbow=shoulder.clone().lerp(hand,.48)
 elbow.x+=s*(pistol?.122:.159);elbow.y-=Math.sqrt(Math.max(.002,.321**2-shoulder.distanceToSquared(hand)*.25))
 segment(arm,elbow,shoulder,.32);segment(wrist,elbow,hand,.318)
 }
 }
 return {root,pose,fire:()=>{kick=1}}
}
