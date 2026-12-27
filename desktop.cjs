const { app, BrowserWindow, Menu, shell } = require('electron')
const { join } = require('node:path')
const { serve } = require('./runtime.cjs')
let server, win
app.whenReady().then(() => {
  server = serve({
    root: __dirname,
    dir: join(app.getPath('userData'), 'server'),
    port: process.env.BL_TEST ? 0 : 4199,
  })
  server.http.once('error', () => {
    require('electron').dialog.showErrorBox(
      'BREAKLINE',
      '로컬 서버 포트 4199를 사용할 수 없습니다. 이미 실행 중인 창을 확인하세요.',
    )
    app.quit()
  })
  server.http.once('listening', () => {
    const origin = process.env.BREAKLINE_SERVER?.startsWith('https://')
      ? new URL(process.env.BREAKLINE_SERVER).origin
      : 'http://127.0.0.1:' + server.http.address().port
    win = new BrowserWindow({
      width: 1440,
      height: 900,
      minWidth: 960,
      minHeight: 600,
      backgroundColor: '#1b231f',
      show: !process.env.BL_TEST,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
    })
    Menu.setApplicationMenu(null)
    win.webContents.setWindowOpenHandler(({ url }) => {
      if (url.startsWith('https://opengameart.org/content/')) shell.openExternal(url)
      return { action: 'deny' }
    })
    win.webContents.on('will-navigate', (e, url) => {
      if (new URL(url).origin !== origin) e.preventDefault()
    })
    win.loadURL(origin)
    if (process.env.BL_TEST) {
      win.webContents.once('did-finish-load', async () => {
        const ready = await win.webContents.executeJavaScript(
          "!!document.querySelector('.launch') && !document.getElementById('error').textContent",
        )
        console.log('Lobby ready', ready)
        app.exit(ready ? 0 : 1)
      })
    }
    if (app.isPackaged && process.env.BREAKLINE_UPDATES?.startsWith('https://')) {
      const { autoUpdater } = require('electron-updater')
      autoUpdater.setFeedURL({ provider: 'generic', url: process.env.BREAKLINE_UPDATES })
      autoUpdater.on('error', (err) => console.error(err.message))
      autoUpdater.checkForUpdatesAndNotify().catch(console.error)
    }
  })
})
app.on('window-all-closed', () => app.quit())
app.on('before-quit', () => server?.close())
