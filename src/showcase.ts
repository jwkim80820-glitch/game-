import * as T from 'three'
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js'
import {weapons} from './rules.ts'
import {replica} from './arsenal.ts'

const order=[1,4,5,6,7,8,9,10,11,12,13,14,15,16,17,0,18,19,20,21,22,2,23,24]
const details=[
 '호두나무 개머리판 · 굽은 탄창 · 개방형 가늠자','각진 슬라이드 · 후방 세로 홈','올리브색 섀시 · 대구경 조준경 · 접힌 양각대','',
 '개방형 슬라이드 · 외장 해머','짧은 슬라이드 · 전방 보조 탄창','모래색 프레임 · 매끈한 상부 덮개','육각 홈 실린더 · 통풍 리브 · 목재 손잡이','은색 대형 슬라이드 · 각진 총열 덮개',
 '와이어 개머리판 · 손잡이 아래 탄창','접이식 골격 개머리판 · 직선 탄창','원형 가늠쇠 보호대 · 곡선 탄창','경사진 하부 프레임 · 짧은 총열','상단 수평 탄창 · 일체형 몸체',
 '목재 펌프 손잡이 · 일자형 개머리판','측면 탄약 홀더 · 신축식 개머리판',
 '골격 개머리판 · 올리브색 앞손잡이','일체형 운반 손잡이 · 후방 탄창','삼각 가늠쇠 · 모듈식 레일','일체형 조준경 · 불펍 구조','사막색 상부 프레임 · 조절식 뺨 받침',
 '전방 조준경 · 경량 개머리판','타공 목재 앞손잡이 · 골격 개머리판','목재 운반 손잡이 · 녹색 탄통','벨트 급탄부 · 상단 레일 · 접이식 개머리판']
export class Showcase {
 renderer=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
 scene=new T.Scene()
 camera=new T.OrthographicCamera(-1,1,1,-1,.01,9)
 pivot=new T.Group()
 zoom=1;angle=0;tilt=0;span=1;height=1
 constructor(){
  const env=new RoomEnvironment(),pm=new T.PMREMGenerator(this.renderer)
  this.scene.environment=pm.fromScene(env,.035).texture
  this.scene.environmentIntensity=1.33;pm.dispose();env.dispose()
  const key=new T.DirectionalLight(0xfff1dc,3.4),edge=new T.DirectionalLight(0xbcdeff,4.6)
  key.position.set(2,3,4);edge.position.set(-2,2,-2)
  this.scene.add(key,edge,new T.HemisphereLight(0xddf4ff,0xa0afc2,1.36),this.pivot)
  this.camera.position.z=3
 }
 setup(i:number){
  const obj=replica(i)
  obj.rotation.y=-Math.PI/2
  const bounds=new T.Box3().setFromObject(obj,true)
  obj.position.sub(bounds.getCenter(new T.Vector3()))
  this.span=bounds.max.x-bounds.min.x;this.height=bounds.max.y-bounds.min.y
  this.pivot.clear().add(obj)
  this.angle=-.14;this.tilt=.12;this.zoom=1
 }
 draw(w:number,h:number){
  const half=Math.max(this.span*h/w,this.height)*.61/this.zoom
  Object.assign(this.camera,{left:-half*w/h,right:half*w/h,top:half,bottom:-half})
  this.camera.updateProjectionMatrix()
  this.pivot.rotation.set(this.tilt,this.angle,0,'XYZ')
  this.renderer.setSize(w,h,false)
  this.renderer.render(this.scene,this.camera)
 }
 mount(id:number,next:(id:number)=>void,range:(id:number)=>void){
  const parent=document.getElementById('inspect')!,w=weapons[id],index=order.indexOf(id)
  this.setup(id)
  parent.innerHTML=`<div class="serial">BL &nbsp; / &nbsp; ${w.kind}　 ${String(index+1).padStart(2,'0')} / 24</div><h3>${w.name}</h3>
  <div id="turntable"><button id="older" aria-label="이전 총기">‹</button><button id="newer" aria-label="다음 총기">›</button></div>
  <div class="caption">${details[id]}</div><div class="readout">${[['가격','₡ '+w.price],['탄창',w.mag+'발'],['연사력',w.rpm+' RPM'],['재장전',w.reload+'초']].map(([k,v])=>'<div>'+k+'<b>'+v+'</b></div>').join('')}</div>
  <div class="inspectBar"><span>드래그로 회전 · 휠로 확대</span><button id="restoreView">시점 초기화</button><button id="testGun">사격장에서 사용　→</button></div>`
  const area=document.getElementById('turntable')!,cv=this.renderer.domElement
  area.prepend(cv)
  const draw=()=>{const w=area.clientWidth,h=area.clientHeight;if(!w||!h)return;const r=Math.min(2,1800/w,940/h);this.draw(w*r,h*r)}
  document.getElementById('older')!.onclick=()=>next(order[(index+23)%24])
  document.getElementById('newer')!.onclick=()=>next(order[(index+1)%24])
  document.getElementById('testGun')!.onclick=()=>range(id)
  document.getElementById('restoreView')!.onclick=()=>{this.setup(id);draw()}
  cv.onpointerdown=e=>cv.setPointerCapture(e.pointerId)
  cv.onpointermove=e=>{
   if(!cv.hasPointerCapture(e.pointerId))return
   this.angle+=e.movementX*.012;this.tilt=T.MathUtils.clamp(this.tilt+e.movementY*.012,-1.5,1.5);draw()
  }
  cv.onwheel=e=>{e.preventDefault();this.zoom=T.MathUtils.clamp(this.zoom*Math.exp(-e.deltaY*.001),.6,2.8);draw()}
  this.observer?.disconnect()
  this.observer=new ResizeObserver(draw);this.observer.observe(area)
  draw()
 }
 observer?: ResizeObserver
}
let studio:Showcase
export function inspect(id:number,range:(id:number)=>void){
 studio??=new Showcase()
 const set=(i:number)=>{
  document.querySelectorAll('.armList button').forEach(btn=>btn.classList.toggle('picked',btn.getAttribute('data-act')==='gun'+i))
  document.querySelector('.armList .picked')?.scrollIntoView({block:'nearest'})
  studio.mount(i,set,range)
 }
 set(id)
}
// The viewer keeps its own graphics context; give back its large frame buffer.
export function rest(){
 studio?.observer?.disconnect()
 studio?.renderer.setSize(1,1,false)
}
export function library(){
 return '<div class="armList">'+order.map((i,j)=>(!j||weapons[order[j-1]].kind!==weapons[i].kind?'<h4>'+weapons[i].kind+'</h4>':'')+'<button data-act="gun'+i+'">'+weapons[i].name+'</button>').join('')+'</div><div id="inspect"></div>'
}
