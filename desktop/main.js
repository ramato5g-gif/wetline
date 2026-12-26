// Finestra Windows del gioco: index.html e' lo stesso file della versione per browser
const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('path'), fs = require('fs');
const smoke = process.env.WETLINE_SMOKE; // usato solo dal controllo automatico: scrive l'esito e si chiude
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (smoke) app.commandLine.appendSwitch('enable-unsafe-swiftshader');
if (!smoke && !app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  const w = new BrowserWindow({ width: 1280, height: 720, fullscreen: !smoke, backgroundColor: '#050607', title: 'Wetline', webPreferences: { contextIsolation: true, sandbox: true, backgroundThrottling: false } });
  app.on('second-instance', () => { if (w.isMinimized()) w.restore(); w.focus(); });
  w.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  w.webContents.on('will-navigate', e => e.preventDefault());
  w.webContents.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && i.key === 'F11') { w.setFullScreen(!w.isFullScreen()); e.preventDefault(); } });
  w.loadFile(path.join(__dirname, 'index.html'));
  if (smoke) w.webContents.once('did-finish-load', async () => {
    let r = {}; try {
      r = await w.webContents.executeJavaScript(`(async()=>{const t=Date.now();while(!(window.G&&G.ui&&G.ui.page)&&Date.now()-t<120000)await new Promise(r=>setTimeout(r,300));let pads=true;try{navigator.getGamepads()}catch(e){pads=false}G.opt.scale=.25;G.opt.msaa=0;G.opt.dyn=0;G.applyOpt();const menu=G.ui.page;await G.start();G.inp.k.KeyW=1;const q=Date.now();while(!(G.go&&G.p.vx>5)&&Date.now()-q<150000)await new Promise(r=>setTimeout(r,300));return{menu,state:G.state,kmh:Math.round(G.p.vx*3.6),pads,saves:(()=>{try{localStorage.setItem('t','1');return localStorage.getItem('t')==='1'}catch(e){return false}})()}})()`);
      fs.writeFileSync(smoke + '.png', (await w.webContents.capturePage()).toPNG());
    } catch (e) { r = { error: String(e) }; }
    fs.writeFileSync(smoke, JSON.stringify(r)); app.exit(r.state === 'race' && r.kmh > 5 ? 0 : 1);
  });
});
app.on('window-all-closed', () => app.quit());
