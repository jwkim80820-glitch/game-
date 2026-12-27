import {build} from 'esbuild'
import {mkdirSync,writeFileSync,copyFileSync} from 'node:fs'
const root='release/server/'
mkdirSync(root+'release',{recursive:true})
await build({entryPoints:['start.mjs'],bundle:true,format:'cjs',platform:'node',target:'node24',external:['bufferutil','utf-8-validate'],outfile:root+'breakline.cjs'})
for(const f of ['index.html','download.html','CREDITS.md','DEPLOY.md','preview.png','release/Breakline-Setup.exe','release/Breakline-Setup.exe.blockmap','release/latest.yml'])copyFileSync(f,root+f)
writeFileSync(root+'snapshot.cjs',`const {DatabaseSync,backup}=require('node:sqlite')
const {mkdirSync}=require('node:fs')
const {join}=require('node:path')
const dir=process.env.BACKUP_DIR
if(!dir)throw Error('Set BACKUP_DIR to a mounted backup location')
mkdirSync(dir,{recursive:true})
const db=new DatabaseSync('data/breakline.sqlite',{readOnly:true})
backup(db,join(dir,new Date().toISOString().slice(0,10)+'-scheduled.sqlite')).finally(()=>db.close())
`)
writeFileSync(root+'Caddyfile.example','game.example.org {\n  reverse_proxy 127.0.0.1:4177\n}\n')
writeFileSync(root+'breakline.service.example',`[Unit]
Description=Breakline
After=network-online.target
[Service]
WorkingDirectory=/opt/breakline
ExecStart=/usr/bin/node /opt/breakline/breakline.cjs
User=breakline
Restart=on-failure
Environment=BACKUP_DIR=/mnt/offsite/breakline
[Install]
WantedBy=multi-user.target
`)
writeFileSync(root+'backup.cron.example','0 3 * * * cd /opt/breakline && BACKUP_DIR=/mnt/offsite/breakline /usr/bin/node snapshot.cjs\n')
