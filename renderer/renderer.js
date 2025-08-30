const THREE = require('three');

class ThreeScene {
    constructor() {
        this.frameCount = 0;
        this.lastTime = 0;
        
        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
        this.renderer = new THREE.WebGLRenderer();
        
        // Initialize cube directly
        const geometry = new THREE.BoxGeometry(1, 1, 1);
        const material = new THREE.MeshBasicMaterial({ 
            color: 0x00ff00,
            wireframe: true 
        });
        this.cube = new THREE.Mesh(geometry, material);
        
        this.logger = new DebugLogger();
        
        this.init();
        this.setupScene();
        this.animate();
        
        this.logger.info('Three.js scene initialized');
    }

    init() {
        const canvasContainer = document.getElementById('canvas-container');
        const containerWidth = canvasContainer ? canvasContainer.clientWidth : window.innerWidth;
        const containerHeight = canvasContainer ? canvasContainer.clientHeight : window.innerHeight;
        
        this.renderer.setSize(containerWidth, containerHeight);
        this.renderer.setClearColor(0x558811);
        
        this.camera.aspect = containerWidth / containerHeight;
        this.camera.updateProjectionMatrix();
        
        // Position camera to view cube from an angle
        this.camera.position.set(0, 0, 3);
        this.camera.lookAt(0, 0, 0);
        
        this.logger.debug(`Renderer initialized: ${containerWidth}x${containerHeight}`);
        
        const container = document.getElementById('canvas-container');
        if (container) {
            container.appendChild(this.renderer.domElement);
        }

        window.addEventListener('resize', () => this.onWindowResize());
    }

    setupScene() {
        this.scene.add(this.cube);
        this.logger.info('Scene setup');
    }

    animate() {
        requestAnimationFrame(() => this.animate());
        
        // Calculate FPS
        this.frameCount++;
        const currentTime = performance.now();
        if (currentTime - this.lastTime >= 1000) {
            const fps = Math.round((this.frameCount * 1000) / (currentTime - this.lastTime));
            this.logger.updateStat('FPS', fps);
            this.frameCount = 0;
            this.lastTime = currentTime;
        }
        
        this.cube.rotation.x += 0.01;
        this.cube.rotation.y += 0.01;
        
        // Update debug stats
        this.logger.updateStat('cam ', this.camera.position.x);
        
        this.renderer.render(this.scene, this.camera);
    }

    onWindowResize() {
        const canvasContainer = document.getElementById('canvas-container');
        const containerWidth = canvasContainer ? canvasContainer.clientWidth : window.innerWidth;
        const containerHeight = canvasContainer ? canvasContainer.clientHeight : window.innerHeight;
        
        this.camera.aspect = containerWidth / containerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(containerWidth, containerHeight);
        
        this.logger.info(`Window resized: ${containerWidth}x${containerHeight}`);
    }
}

// Hot reload in development
if (process.env.NODE_ENV !== 'production') {
    const { ipcRenderer } = require('electron');
    ipcRenderer.on('reload', () => {
        window.location.reload();
    });
}

window.addEventListener('DOMContentLoaded', () => {
    new ThreeScene();
});