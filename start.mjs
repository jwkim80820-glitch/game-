import { serve } from './server.mjs'
const srv = serve({
  port: Number(process.env.PORT || 4177),
  host: process.env.HOST || '127.0.0.1',
  copyTo: process.env.BACKUP_DIR,
})
srv.http.on('error', (e) => {
  console.error('BREAKLINE 서버를 열 수 없습니다: ' + e.message)
  process.exit(1)
})
srv.http.on('listening', () =>
  console.log('BREAKLINE http://' + srv.http.address().address + ':' + srv.http.address().port),
)
