// Social site windows (YouTube, TikTok...). Only Church Studio's own note (isolated world 1001) can reach this,
// never the site's scripts. It can only start a drag of the video Church Studio already picked for the post.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInIsolatedWorld(1001, 'csPost', {
  drag: () => ipcRenderer.send('web-drag'),
});
