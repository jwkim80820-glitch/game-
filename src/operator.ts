import * as T from 'three'
import {box,beam,tube,batch,V} from './yard.ts'
import {replica,support} from './arsenal.ts'
import {model,weapons} from './rules.ts'

const kit=new Map<string,T.Group>()
const dark=0x161c22, boot=0x282a2c, trim=0x687379, buckle=0xa7a598
const ink=0x0c121b
const up=new V(0,1,0)
const pos=(x:number,y:number,z:number)=>new V(x,y,z)
function form(g:T.Group,c:number,x:number,y:number,z:number,w:number,h:number,d:number){
 const m=new T.Mesh(new T.SphereGeometry(1,12,8),new T.MeshStandardMaterial({color:c}))
 m.position.set(x,y,z);m.scale.set(w,h,d);g.add(m);return m
}
// Elliptic sections from bottom to top. Each row gives height, radii and centre offset.
function shell(g:T.Group,c:number,rows:number[][]){
 const verts:number[]=[],idx:number[]=[],uv:number[]=[]
 const n=16
 rows.forEach(([y,w,d,z=0],j)=>{
 for(let i=0;i<n;i++){
 const a=i*Math.PI*2/n
 verts.push(w*Math.cos(a),y,d*Math.sin(a)+z);uv.push(i/n,j)
 if(j){const k=j*n+i,l=j*n+(i+1)%n;idx.push(k-n,k,l,l,l-n,k-n)}
 }
 })
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(verts,3))
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals()
 g.add(new T.Mesh(geo,new T.MeshStandardMaterial({color:c,side:T.DoubleSide})))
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
 piece(upper,'torso',g=>{
 shell(g,cloth,[[-.1,.05,.05],[-.05,.194,.133],[.122,.171,.138],[.3,.211,.14],[.47,.244,.121],[.531,.157,.109],[.55,.066,.08]])
 shell(g,armor,[[.108,.163,.128],[.13,.211,.157],[.38,.239,.178],[.486,.213,.159],[.525,.123,.115]])
 shell(g,dark,[[.028,.197,.15],[.1,.201,.15],[.108,.174,.128]])
 box(g,buckle,.083,.052,.019,0,.066,-.152)
 box(g,ink,.052,.031,.011,0,.067,-.165)
 for(const s of [-1,1]){
  box(g,armor,.091,.118,.128,s*.204,.059,.014)
  box(g,web,.102,.043,.139,s*.207,.093,.014)
  beam(g,web,.064,[s*.123,.375,-.121],[s*.154,.526,-.088])
  beam(g,web,.064,[s*.154,.526,-.088],[s*.142,.478,.137])
  box(g,ink,.061,.044,.03,s*.146,.462,-.139)
  box(g,buckle,.046,.012,.033,s*.146,.465,-.142)
 }
 for(let j=-2;j<=2;j++){
 const x=j*.074,z=-.197+.012*j*j
 box(g,ink,.061,.184,.05,x,.25,z)
 box(g,web,.069,.123,.074,x,.216,z)
 box(g,armor,.071,.032,.079,x,.249,z)
 box(g,trim,.019,.025,.008,x,.211,z-.038)
 }
 box(g,dark,.23,.091,.028,0,.411,-.17)
 box(g,paint,.213,.04,.029,0,.415,-.172)
 for(const s of [-1,0,1])box(g,light,.014,.028,.008,s*.029,.414,-.19).rotation.z=.42
 form(g,armor,0,.296,.169,.197,.216,.114)
 box(g,dark,.284,.32,.115,0,.287,.221)
 box(g,web,.274,.192,.053,0,.23,.29)
 for(let j=0;j<4;j++)box(g,armor,.27,.023,.022,0,.168+j*.042,.319)
 box(g,paint,.258,.047,.022,0,.391,.283)
 for(const s of [-1,1])box(g,dark,.029,.314,.024,.091*s,.264,.315)
 box(g,dark,.078,.202,.08,-.187,.37,.186)
 tube(g,ink,.007,.237,-.21,.563,.191)
 for(let j=0;j<4;j++)form(g,j%2?cloth:armor,0,.524+.016*j,-.027,.155-j*.009,.038,.125).rotation.z=.064*(j-2)
 })
 const head=piece(upper,'head',g=>{
 shell(g,dark,[[-.156,.054,.073,-.048],[-.118,.089,.103,-.045],[-.052,.115,.125,-.015],[.07,.119,.133],[.145,.07,.08]])
 form(g,ink,0,.001,-.111,.127,.062,.064)
 for(const s of [-1,1]){
 const x=s*.055
 form(g,paint,x,.004,-.148,.054,.036,.031).rotation.y=-s*.29
 form(g,light,x,.015,-.17,.043,.009,.008).rotation.y=-s*.28
 form(g,armor,s*.122,-.009,.018,.031,.071,.06)
 form(g,dark,s*.143,-.016,.019,.018,.05,.043)
 beam(g,web,.014,[s*.136,.064,-.074],[s*.153,.004,.014])
 beam(g,web,.017,[s*.12,-.043,.003],[s*.064,-.136,-.086])
 }
 form(g,armor,0,-.086,-.124,.079,.069,.052)
 for(let j=-2;j<=2;j++)box(g,ink,.01,.047,.013,j*.019,-.089,-.173+j*j*.004)
 beam(g,ink,.009,[-.145,-.033,-.021],[-.126,-.112,-.133])
 beam(g,ink,.009,[-.126,-.112,-.133],[-.083,-.119,-.163])
 form(g,dark,-.079,-.119,-.163,.022,.014,.013)
 shell(g,armor,[[.043,.143,.174],[.078,.146,.167],[.133,.122,.141],[.166,.082,.102],[.18,0,0]])
 shell(g,dark,[[.036,.146,.177],[.054,.148,.179]])
 box(g,ink,.071,.063,.028,0,.093,-.164)
 box(g,trim,.048,.041,.018,0,.093,-.184)
 box(g,dark,.033,.029,.016,0,.093,-.196)
 box(g,paint,.152,.023,.031,0,.073,.151)
 for(const s of [-1,1]){
  box(g,web,.019,.037,.14,s*.137,.071,.001)
  for(let j=-2;j<=2;j++)box(g,dark,.021,.022,.011,s*.14,.072,j*.025)
 }
 })
 const limbs=[-1,1].map(s=>{
 const arm=piece(upper,'arm',g=>{
 form(g,cloth,0,.16,0,.093,.218,.095)
 tube(g,armor,.097,.105,0,.224,0)
 tube(g,paint,.1,.052,0,.219,0)
 form(g,armor,0,.016,0,.086,.089,.088)
 })
 const wrist=piece(upper,'wrist',g=>{
 form(g,cloth,0,.152,0,.078,.182,.077)
 for(let j=0;j<3;j++)tube(g,web,.078,.019,0,.09+j*.037,0,10)
 tube(g,dark,.063,.082,0,.254,0)
 form(g,boot,0,.321,0,.061,.082,.056)
 })
 const thigh=piece(root,'thigh'+s,g=>{
 form(g,cloth,0,.245,0,.112,.29,.126)
 tube(g,armor,.116,.052,0,.207,0)
 box(g,web,.078,.163,.157,s*.094,.274,0)
 box(g,armor,.088,.047,.166,s*.098,.32,0)
 box(g,trim,.006,.026,.036,s*.144,.284,0)
 })
 const shin=piece(root,'shin',g=>{
 form(g,cloth,0,.234,.013,.088,.256,.094)
 for(let j=0;j<4;j++)form(g,j===3?armor:web,0,.121+j*.047,0,.092,.036,.095).rotation.x=.12*(j%2?1:-1)
 form(g,dark,0,.43,-.038,.097,.102,.097)
 form(g,web,0,.43,-.099,.081,.083,.048)
 for(let j=0;j<3;j++)box(g,armor,.103,.012,.015,0,.411+j*.024,-.143)
 })
 const shoe=piece(root,'shoe',g=>{
 form(g,boot,0,.045,-.05,.096,.069,.164)
 form(g,dark,0,.113,.008,.094,.123,.103)
 box(g,ink,.168,.039,.281,0,.025,-.051)
 for(let j=0;j<4;j++)box(g,trim,.093,.009,.015,0,.108+j*.017,-.125+j*.013)
 })
 return {arm,wrist,thigh,shin,shoe,s}
 })
 const segment=(obj:T.Group,from:T.Vector3,to:T.Vector3,len:number)=>{
 const vec=to.clone().sub(from)
 obj.position.copy(from);obj.scale.y=vec.length()/len;obj.quaternion.setFromUnitVectors(up,vec.normalize())
 }
 let held=-1,crouch=0,stride=0,kick=0
 function pose(time:number,moving:boolean,low:boolean,id:number,reload:number,dt:number){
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
