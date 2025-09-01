const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 800,
    height: 600,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  
  // Watch for file changes in development
  if (process.env.NODE_ENV !== 'production') {
    const chokidar = require('chokidar');
    const watcher = chokidar.watch(path.join(__dirname, 'renderer'), {ignored: /^\./, persistent: true});
    
    watcher.on('change', () => {
      console.log('File changed, reloading...');
      mainWindow.webContents.send('reload');
    });
  }
}

// --- Minimal Backend ---

// In-memory graph data store
const completeGraph = {
    nodes: [
        { id: '1', label: 'Argus-1', type: 'Topic' },
        { id: '2', label: 'Argus-2', type: 'Concept' },
        { id: '3', label: 'Argus-3', type: 'Concept' },
        { id: '4', label: 'Argus-4', type: 'Concept' },
        { id: '5', label: 'Argus-5', type: 'Person' }
    ],
    edges: [
        { source: '1', target: '2', label: 'connects' },
        { source: '1', target: '3', label: 'connects' },
        { source: '2', target: '4', label: 'connects' },
        { source: '3', target: '5', label: 'connects' }
    ]
};

const partialGraph = {
    nodes: [
        { id: '6', label: 'Argus-6', type: 'Concept' },
        { id: '7', label: 'Argus-7', type: 'Method' }
    ],
    edges: [
        { source: '5', target: '6', label: 'influences' },
        { source: '1', target: '7', label: 'uses' }
    ]
};

app.whenReady().then(() => {
    // IPC handler to get the complete graph
    ipcMain.handle('get-complete-graph', async (event) => {
        console.log('Backend: get-complete-graph called');
        return completeGraph;
    });

    // IPC handler to get a partial graph
    ipcMain.handle('get-partial-graph', async (event) => {
        console.log('Backend: get-partial-graph called');
        return partialGraph;
    });
    
    createWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});