import {readFileSync,writeFileSync} from 'node:fs'
import {chromium} from 'playwright-core'
import {build} from 'esbuild'
const read=f=>readFileSync('src/'+f,'utf8')
const result=await build({stdin:{contents:read('main.ts').trim().replace(/requestAnimationFrame\(frame\)$/, `
window.capture=function(zoom){
 const c=document.createElement("canvas");c.width=4*430;c.height=6*232
 const g=c.getContext('2d')
 view.background=new T.Color(0x96a6b4)
 let n=0
 for(let i=0;i<25;i++){
 if(i===3)continue
 equip(i);lastShot=-10;draw=0;aim=zoom;animate(.016)
 renderer.clear();drawWeapon()
 const x=(n%4)*430,y=Math.floor(n/4)*232
 g.drawImage(canvas,canvas.width*(zoom?.26:.44),canvas.height*.39,canvas.width*.52,canvas.height*.61,x,y,428,230)
 g.fillStyle='#1e2a3a';g.font='bold 18px Arial';g.fillText(weapons[i].name,x+8,y+22)
 n++
 }
 return c.toDataURL()
}
`),resolveDir:'src',loader:'ts'},bundle:true,write:false,define:{SAMPLES:'{}'}})
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const p=await b.newPage({viewport:{width:1024,height:640}})
 p.on('pageerror',console.error)
 await p.setContent(read('page.html').replace('/*style*/',()=>read('style.css')+read('hub.css')))
 await p.addScriptTag({content:result.outputFiles[0].text})
 for(const [i,file] of ['hands','sights'].entries()){
 const data=await p.evaluate(i=>window.capture(i),i)
 writeFileSync('.test/'+file+'.png',Buffer.from(data.split(',')[1],'base64'))
 }
}finally{await b.close()}
