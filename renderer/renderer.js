const THREE = require('three');
const { TrackballControls } = require('three/examples/jsm/controls/TrackballControls.js');

class ThreeScene {
    constructor() {
        this.frameCount = 0;
        this.lastTime = 0;
        
        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
        this.renderer = new THREE.WebGLRenderer();
        
        this.logger = new DebugLogger();
        
        // Initialize force-directed layout
        this.forceLayout = new ForceDirectedLayout(this.scene, this.camera, this.renderer);
        
        // Initialize controls manager
        this.controlsManager = null;
        
        this.init();
        this.setupControls();
        this.setupScene();
        this.animate();
        
        this.logger.info('Three.js scene with force-directed layout initialized');
    }

    init() {
        const canvasContainer = document.getElementById('canvas-container');
        const containerWidth = canvasContainer ? canvasContainer.clientWidth : window.innerWidth;
        const containerHeight = canvasContainer ? canvasContainer.clientHeight : window.innerHeight;
        
        this.renderer.setSize(containerWidth, containerHeight);
        this.renderer.setClearColor(0x222222);
        
        this.camera.aspect = containerWidth / containerHeight;
        this.camera.updateProjectionMatrix();
        
        // Position camera to view the network
        this.camera.position.set(8, 8, 8);
        this.camera.lookAt(0, 0, 0);
        
        this.logger.debug(`Renderer initialized: ${containerWidth}x${containerHeight}`);
        
        const container = document.getElementById('canvas-container');
        if (container) {
            container.appendChild(this.renderer.domElement);
        } 

        window.addEventListener('resize', () => this.onWindowResize());
    }

    setupControls() {
        // Initialize TrackballControls
        this.controls = new TrackballControls(this.camera, this.renderer.domElement);
        
        // Configure trackball parameters
        this.controls.rotateSpeed = 4.0;
        this.controls.zoomSpeed = 4;
        this.controls.panSpeed = 0.8;
        
        this.controls.staticMoving = true;
        this.controls.dynamicDampingFactor = 0.1;
        
        this.controls.keys = ['KeyA', 'KeyS', 'KeyD'];
        
        this.logger.info('TrackballControls initialized');
    }

    setupScene() {
        // Load Shakespeare character network
        const shakespeareData = ShakespeareData.getDataset('ROMEO_JULIET');
        this.forceLayout.addData(shakespeareData);
        this.forceLayout.start();
        
        this.logger.info('Scene setup with Hamlet character network');

        // Initialize controls manager
        this.controlsManager = new ControlsManager(this.forceLayout, 'debug-panel');
        this.logger.info('Physics controls initialized');

        // add axis lines
        const lineMaterial = new THREE.LineBasicMaterial({color: 0x444444});
        const lineGeometry = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(-100, 0, 0),
            new THREE.Vector3(100, 0, 0)
        ]);
        const xAxis = new THREE.Line(lineGeometry, lineMaterial);
        xAxis.rotateX(Math.PI / 2);
        this.scene.add(xAxis);
        const yAxis = new THREE.Line(lineGeometry, lineMaterial);
        yAxis.rotateY(Math.PI / 2);
        this.scene.add(yAxis);
        const zAxis = new THREE.Line(lineGeometry, lineMaterial);
        zAxis.rotateZ(Math.PI / 2);
        this.scene.add(zAxis);


        var circlePoints = []
        for (let i = 0; i < 101; i++) {
            const angle = (i / 100) * Math.PI * 2;
            circlePoints.push(new THREE.Vector3(10 * Math.cos(angle), 10 * Math.sin(angle), 0));
        }
        var circleGeometry = new THREE.BufferGeometry().setFromPoints(circlePoints);
        var circleMaterial = new THREE.LineBasicMaterial({color: 0x444444});
        var circlexz = new THREE.Line(circleGeometry, circleMaterial);
        // this.scene.add(circlexz);

        var circlexy = new THREE.Line(circleGeometry, circleMaterial);
        circlexy.rotateY(Math.PI / 2);
        // this.scene.add(circlexy);

        var circleyz = new THREE.Line(circleGeometry, circleMaterial);
        circleyz.rotateX(Math.PI / 2);
        this.scene.add(circleyz);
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
        
        // Update trackball controls
        this.controls.update();
        
        // Update debug stats
        const layoutStats = this.forceLayout.getStats();
        this.logger.updateStat('Nodes', layoutStats.nodeCount);
        this.logger.updateStat('Edges', layoutStats.edgeCount);
        this.logger.updateStat('Energy', layoutStats.totalKineticEnergy.toFixed(2));
        this.logger.updateStat('Running', layoutStats.isRunning ? 'Yes' : 'No');
        
        this.renderer.render(this.scene, this.camera);

        this.forceLayout.update();
    }

    onWindowResize() {
        const canvasContainer = document.getElementById('canvas-container');
        const containerWidth = canvasContainer ? canvasContainer.clientWidth : window.innerWidth;
        const containerHeight = canvasContainer ? canvasContainer.clientHeight : window.innerHeight;
        
        this.camera.aspect = containerWidth / containerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(containerWidth, containerHeight);
        
        // Update controls on resize
        this.controls.handleResize();
        
        this.logger.info(`Window resized: ${containerWidth}x${containerHeight}`);
    }

    loadDataset(datasetName) {
        this.forceLayout.stop();
        const shakespeareData = ShakespeareData.getDataset(datasetName);
        this.forceLayout.addData(shakespeareData);
        this.forceLayout.start();
        this.logger.info(`Loaded ${datasetName} character network`);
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