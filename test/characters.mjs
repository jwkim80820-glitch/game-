import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import {mkdirSync} from 'node:fs'
mkdirSync('.test',{recursive:true})
await build({stdin:{contents:`import * as T from 'three'
import {operator} from './src/operator.ts'
import {RoomEnvironment} from 'three/examples/jsm/environments/RoomEnvironment.js'
const scene=new T.Scene(),renderer=new T.WebGLRenderer({antialias:true})
renderer.setSize(1760,960)
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
document.body.appendChild(renderer.domElement)
const env=new RoomEnvironment(),pm=new T.PMREMGenerator(renderer)
scene.environment=pm.fromScene(env,.05).texture;scene.environmentIntensity=.65
const key=new T.DirectionalLight(0xffefcf,2.65),edge=new T.DirectionalLight(0xc2eaff,3.95)
key.position.set(4,6,4);edge.position.set(-2,2,-2)
scene.add(key,edge,new T.HemisphereLight(0xbcdfee,0xa0afc2,1.25))
key.castShadow=true;key.shadow.mapSize.set(2048,2048);key.shadow.normalBias=.004
const plane=new T.Mesh(new T.PlaneGeometry(100,100),new T.MeshStandardMaterial({color:0x385569}))
plane.rotation.x=-Math.PI/2;plane.receiveShadow=true;scene.add(plane)
scene.background=new T.Color(0x263b4b);scene.fog=new T.FogExp2(0x263b4b,.06)
const camera=new T.PerspectiveCamera(29,1760/960,.05,50)
camera.position.set(0,1.23,4.72);camera.lookAt(0,.85,0)
for(let i=0;i<3;i++){
 const a=operator(i===1?1:0);scene.add(a.root)
 a.pose(.3,false,i===1,[0,20,2][i],0,1)
 a.root.position.set([-1.18,.16,1.29][i],0,i===1?.52:0)
 a.root.rotation.y=[-2.38,2.26,.41][i]
 a.root.traverse(o=>{if(o.isMesh&&!o.material.transparent)o.castShadow=true})
}
renderer.render(scene,camera)`,resolveDir:process.cwd()},bundle:true,outfile:'.test/actors.js'})
const b=await chromium.launch({ channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const p=await b.newPage({viewport:{width:1760,height:960}})
 p.on('pageerror',console.error)
 await p.setContent('<style>body{margin:0}</style>')
 await p.addScriptTag({path:'.test/actors.js'})
 await p.waitForSelector('canvas')
 await p.screenshot({path:'characters.png'})
 await p.screenshot({path:'.test/characters.png'})
}finally{await b.close()}
