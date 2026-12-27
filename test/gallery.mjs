import {chromium} from 'playwright-core'
import {writeFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
mkdirSync('.test',{recursive:true})
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']})
try{
 const p=await b.newPage({viewport:{width:1440,height:900}})
 p.on('pageerror',e=>console.error(e))
 await p.goto(new URL('../index.html',import.meta.url).href)
 await p.click('[data-act=tab2]',{timeout:12000})
 await p.waitForSelector('#turntable canvas',{timeout:9000})
 await p.screenshot({path:'.test/inspectAK.png'})
 const result=await p.evaluate(()=>{
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
 canvas.width=2400;canvas.height=1992;ctx.fillStyle='#0c1d29';ctx.fillRect(0,0,2400,1992)
 const list=[...document.querySelectorAll('.armList button')],hashes=new Set()
 list.forEach((btn,i)=>{
  btn.click()
  const c=document.querySelector('#turntable canvas')
  const x=i%4*600,y=Math.floor(i/4)*332
  ctx.save();ctx.translate(x,y)
  const grad=ctx.createRadialGradient(300,182,10,300,182,328)
  grad.addColorStop(0,'#7795a9');grad.addColorStop(1,'#1b354a')
  ctx.fillStyle=grad;ctx.fillRect(3,3,594,326)
  ctx.font='bold 22px monospace';ctx.fillStyle='#72ffe0';ctx.fillText(String(i+1).padStart(2,'0'),24,39)
  ctx.fillStyle='#f0faff';ctx.font='bold 25px Arial';ctx.fillText(btn.textContent,74,40)
  const r=Math.min(650/c.width,286/c.height)
  ctx.drawImage(c,300-c.width*r/2,182-c.height*r/2,c.width*r,c.height*r)
  ctx.restore()
  const data=ctx.getImageData(x+160,y+100,280,156).data
  hashes.add(data.reduce((s,n)=>s+n,0))
 })
 const half=document.createElement('canvas');half.width=1200;half.height=996
 half.getContext('2d').drawImage(canvas,0,0,1200,996)
 return [hashes.size,canvas.toDataURL(),half.toDataURL()]
 })
 assert.equal(result[0],24)
 for(const [i,path] of ['arsenal.png','.test/gallery.png'].entries())writeFileSync(path,Buffer.from(result[i+1].split(',')[1],'base64'))
 console.log('24 unique renders')
}finally{await b.close()}
