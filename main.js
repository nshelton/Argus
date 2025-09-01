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
    
    // Watch renderer files for hot reload
    const rendererWatcher = chokidar.watch(path.join(__dirname, 'renderer'), {ignored: /^\./, persistent: true});
    rendererWatcher.on('change', () => {
      console.log('Renderer file changed, reloading...');
      mainWindow.webContents.send('reload');
    });

    // Watch main.js for full app restart
    const mainWatcher = chokidar.watch(__filename, {persistent: true});
    mainWatcher.on('change', () => {
      console.log('Main process file changed, restarting app...');
      app.relaunch();
      app.exit();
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
        { source: '3', target: '5', label: 'connects' },
        { source: '1', target: '5', label: 'connects' }
    ]
};

app.whenReady().then(() => {
    // IPC handler to get the complete graph
    ipcMain.handle('get-complete-graph', async (event) => {
        console.log('Backend: get-complete-graph called');
        return completeGraph;
    });

    // IPC handler to process query queries
    ipcMain.handle('process-query', async (event, query) => {
        console.log('Backend: process-query-query called with:', query);
        
        // Return a simple graph based on the query
        const queryGraph = {
            nodes: [
                { id: `query_root`, label: query, type: 'Topic' },
                { id: `concept_1`, label: `${query} Related 1`, type: 'Concept' },
                { id: `concept_2`, label: `${query} Related 2`, type: 'Concept' }
            ],
            edges: [
                { source: 'query_root', target: 'concept_1', label: 'connects' },
                { source: 'query_root', target: 'concept_2', label: 'connects' }
            ]
        };
        
        return queryGraph;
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