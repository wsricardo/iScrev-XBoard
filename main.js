const { app, BrowserWindow, desktopCapturer, net, protocol, session, shell } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.pdf': 'application/pdf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ogg': 'video/ogg'
};

// Registra protocolo seguro para suportar ES Modules e Blob URLs com origem valida
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true
    }
  }
]);

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    fullscreen: false,
    autoHideMenuBar: true, // Esconde a barra de menu padrão para maior imersão
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false, // Segurança: isola o DOM do Node
      contextIsolation: true,
      plugins: true,
      webviewTag: true // Habilita webviews para rodar YouTube isolado do file://
    }
  });

  // Abre links externos (como portal e notas) no navegador padrao
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https:') || url.startsWith('http:')) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  mainWindow.loadURL('app://xboard/index.html');
}

app.whenReady().then(() => {
  const srcRoot = path.resolve(__dirname, 'src');

  protocol.handle('app', async (request) => {
    try {
      const urlObj = new URL(request.url);
      let relativePath = decodeURIComponent(urlObj.pathname).replace(/^\/+/, '');
      if (!relativePath) {
        relativePath = 'index.html';
      }

      const targetPath = path.resolve(srcRoot, relativePath);
      if (targetPath !== srcRoot && !targetPath.startsWith(srcRoot + path.sep)) {
        return new Response('Forbidden', { status: 403 });
      }

      const response = await net.fetch(pathToFileURL(targetPath).toString());
      const ext = path.extname(targetPath).toLowerCase();
      const mimeType = MIME_TYPES[ext];

      if (!mimeType || response.status === 204 || response.status === 304) {
        return response;
      }

      const headers = new Headers(response.headers);
      headers.set('content-type', mimeType);

      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers
      });
    } catch (err) {
      console.error('Erro ao servir recurso via protocolo app://:', err);
      return new Response('Not Found', { status: 404 });
    }
  });

  // Concede permissoes de media (microfone) automaticamente
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    if (permission === 'media') {
      return callback(true);
    }
    callback(true);
  });

  // Configura o handler para o getDisplayMedia no Electron
  session.defaultSession.setDisplayMediaRequestHandler((request, callback) => {
    desktopCapturer.getSources({ types: ['screen'] }).then((sources) => {
      // Captura a primeira tela disponivel (tela principal)
      callback({ video: sources[0], audio: 'loopback' });
    }).catch(err => {
      console.error('Erro no desktopCapturer:', err);
    });
  });

  createWindow();

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit();
});
