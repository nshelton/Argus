const THREE = require('three');
const { TrackballControls } = require('three/examples/jsm/controls/TrackballControls.js');
const Stats = require('stats.js');

class ThreeScene {
    constructor() {
        this.frameCount = 0;
        this.lastTime = 0;
        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
        this.renderer = new THREE.WebGLRenderer({
            antialias: true,
            alpha: true
        });

        this.logger = new DebugLogger();

        // Initialize GraphModel first
        this.graphModel = new GraphModel();

        // Try to load existing graph from localStorage
        const hasExistingGraph = this.graphModel.loadFromLocalStorage();
        
        // Enable auto-save (saves every 30 seconds and on changes)
        this.graphModel.enableAutoSave(30000);

        // Initialize Ollama handler
        this.ollamaHandler = new OllamaHandler({
            logger: this.logger,
            retryInterval: 2000, // 2 seconds
            maxRetries: 10
        });

        // Initialize stats
        this.stats = new Stats();
        this.setupStats();

        // Initialize force-directed layout with GraphModel
        this.forceLayout = new ForceDirectedLayout(this.scene, this.camera, this.renderer, this.graphModel);

        // Initialize controls manager
        this.controlsManager = null;

        this.init();
        this.setupControls();
        this.setupScene();

        // Populate with test data after everything is initialized
        // Only populate test data if no existing graph was loaded
        if (!hasExistingGraph) {
            this.populateTestData();
        }

        this.forceLayout.start();

        this.animate();

        this.logger.info('Three.js scene with force-directed layout initialized');
    }

    // Add method to populate test data
    populateTestData() {
        this.logger.info('Populating GraphModel with test data...');

        // Create a sample knowledge graph about "Machine Learning"
        const testData = {
            topic: "Machine Learning",
            concepts: [
                {
                    name: "Neural Networks",
                    type: "Theory",
                    relation_to_topic: "narrower",
                    why: "Core architecture for deep learning systems",
                    confidence: 0.95
                },
                {
                    name: "Python",
                    type: "Tool",
                    relation_to_topic: "associated",
                    why: "Primary programming language for ML development",
                    confidence: 0.9
                },
                {
                    name: "TensorFlow",
                    type: "Tool",
                    relation_to_topic: "associated",
                    why: "Popular framework for building ML models",
                    confidence: 0.85
                },
                {
                    name: "Data Preprocessing",
                    type: "Method",
                    relation_to_topic: "narrower",
                    why: "Essential step before training models",
                    confidence: 0.8
                },
                {
                    name: "Supervised Learning",
                    type: "Theory",
                    relation_to_topic: "narrower",
                    why: "Learning paradigm using labeled data",
                    confidence: 0.9
                },
                {
                    name: "Artificial Intelligence",
                    type: "Concept",
                    relation_to_topic: "broader",
                    why: "Broader field encompassing ML",
                    confidence: 0.95
                },
                {
                    name: "Deep Learning",
                    type: "Theory",
                    relation_to_topic: "narrower",
                    why: "Subset of ML using neural networks",
                    confidence: 0.9
                },
                {
                    name: "Scikit-learn",
                    type: "Tool",
                    relation_to_topic: "associated",
                    why: "Library for traditional ML algorithms",
                    confidence: 0.8
                },
                {
                    name: "Feature Engineering",
                    type: "Method",
                    relation_to_topic: "narrower",
                    why: "Process of selecting relevant input variables",
                    confidence: 0.75
                },
                {
                    name: "Cross Validation",
                    type: "Method",
                    relation_to_topic: "narrower",
                    why: "Technique for assessing model performance",
                    confidence: 0.85
                }
            ]
        };

        // Load the test data into GraphModel
        this.graphModel.loadFromOllamaResponse(testData);

        // Start the physics simulation

        this.logger.info(`Loaded test graph with ${testData.concepts.length} concepts`);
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

    setupStats() {
        // Set stats panel (0: fps, 1: ms, 2: mb)
        this.stats.showPanel(0); // 0 = FPS panel

        // Style the stats
        this.stats.dom.style.position = 'absolute';
        this.stats.dom.style.left = '0px';
        this.stats.dom.style.top = '0px';
        this.stats.dom.style.zIndex = '100';

        // Add to DOM
        document.body.appendChild(this.stats.dom);

        this.logger.info('Stats.js performance monitor initialized');
    }

    setupScene() {
        // Set background color
        this.scene.background = new THREE.Color(0x222222);

        // Add coordinate system helpers (optional)
        this.addCoordinateHelpers();
    }

    addCoordinateHelpers() {
        // add reference grid lines and stuff
        const lineMaterial = new THREE.LineBasicMaterial({
            color: 0x333333,
            depthWrite: false,
            renderOrder: -1,
        });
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
        var circlexz = new THREE.Line(circleGeometry, lineMaterial);
        // this.scene.add(circlexz);

        var circlexy = new THREE.Line(circleGeometry, lineMaterial);
        circlexy.rotateY(Math.PI / 2);
        // this.scene.add(circlexy);

        var circleyz = new THREE.Line(circleGeometry, lineMaterial);
        circleyz.rotateX(Math.PI / 2);
        this.scene.add(circleyz);
    }

    animate() {
        // Begin stats monitoring
        this.stats.begin();

        requestAnimationFrame(() => this.animate());

        const currentTime = performance.now();
        if (currentTime - this.lastTime >= 16.67) { // ~60fps
            const deltaTime = (currentTime - this.lastTime) / 1000;

            this.forceLayout.update(deltaTime);

            this.lastTime = currentTime;
        }

        // Only update trackball controls if not dragging
        if (!this.forceLayout.isDragging) {
            this.controls.update();
        }

        // Update debug stats
        const layoutStats = this.forceLayout.getStats();
        this.frameCount = 0;
        this.lastTime = currentTime;
        this.logger.updateStat('Nodes', layoutStats.nodeCount.toFixed(0));
        this.logger.updateStat('Edges', layoutStats.edgeCount.toFixed(0));

        // Update performance stats
        this.logger.updateStat('Force Calc', `${layoutStats.performance.forceCalcTime.toFixed(2)}ms`);
        this.logger.updateStat('Position Update', `${layoutStats.performance.positionUpdateTime.toFixed(2)}ms`);
        this.logger.updateStat('Total Physics', `${layoutStats.performance.totalUpdateTime.toFixed(0)}ms`);
        this.logger.updateStat('Complexity', `${layoutStats.nodeCount * layoutStats.nodeCount}`);

        this.renderer.render(this.scene, this.camera);
        this.forceLayout.update();
        // End stats monitoring
        this.stats.end();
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
        // This method can now load predefined test scenarios
        this.loadTestScenario(datasetName);
    }

    // Updated method to generate nodes from user input using GraphModel
    async generateNodesFromInput(inputString) {
        try {
            const ollamaResponse = await this.ollamaHandler.generateGraphNodes(inputString);

            // Load the response directly into GraphModel
            this.graphModel.clear(); // Clear existing data
            this.graphModel.loadFromOllamaResponse(ollamaResponse);

            // Start the physics simulation
            this.forceLayout.start();

            return ollamaResponse;
        } catch (error) {
            this.logger.addLogEntry(`Failed to generate nodes: ${error.message}`, 'error');
            throw error;
        }
    }

    // Add method to manually add nodes/edges for testing
    addTestNode(label, type = 'Concept') {
        const node = this.graphModel.addNode({
            label: label,
            type: type,
            metadata: { source: 'manual-test' }
        });

        this.logger.info(`Added test node: ${label}`);
        return node;
    }

    addTestEdge(sourceNodeId, targetNodeId, label = 'related') {
        const edge = this.graphModel.addEdge({
            source: sourceNodeId,
            target: targetNodeId,
            label: label,
            weight: Math.random() * 0.5 + 0.5, // Random weight between 0.5-1.0
            metadata: { source: 'manual-test' }
        });

        this.logger.info(`Added test edge: ${sourceNodeId} -> ${targetNodeId}`);
        return edge;
    }

    // Add method to manually save graph
    saveGraph(key = 'argus_graph_model') {
        const success = this.graphModel.saveToLocalStorage(key);
        if (success) {
            this.logger.info('Graph saved successfully');
        } else {
            this.logger.error('Failed to save graph');
        }
        return success;
    }

    // Add method to manually load graph
    loadGraph(key = 'argus_graph_model') {
        const success = this.graphModel.loadFromLocalStorage(key);
        if (success) {
            this.logger.info('Graph loaded successfully');
            // Restart the force layout with new data
            this.forceLayout.restart();
        } else {
            this.logger.error('Failed to load graph');
        }
        return success;
    }

    // Add method to get available saved graphs
    getSavedGraphs() {
        return this.graphModel.getAvailableSavedGraphs();
    }

    // Add method to clear saved data
    clearSavedGraph(key = 'argus_graph_model') {
        const success = this.graphModel.clearLocalStorage(key);
        if (success) {
            this.logger.info('Saved graph cleared');
        }
        return success;
    }

    // Add method to clear and reset
    clearGraph() {
        this.graphModel.clear();
        this.logger.info('Graph cleared');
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
    const threeScene = new ThreeScene();
    window.threeScene = threeScene; // Make it globally accessible for controls management

    // Add some global helper functions for testing in console
    window.testFunctions = {
        loadMachineLearning: () => threeScene.loadTestScenario('machine-learning'),
        loadWebDev: () => threeScene.loadTestScenario('web-development'),
        loadPhysics: () => threeScene.loadTestScenario('physics'),
        loadSmall: () => threeScene.loadTestScenario('small-graph'),
        clearGraph: () => threeScene.clearGraph(),
        addNode: (label, type) => threeScene.addTestNode(label, type),
        toggle2D: () => threeScene.forceLayout.set2DMode(!threeScene.forceLayout.is2D()),
        getGraphData: () => threeScene.graphModel.export(),
        saveGraph: (key) => threeScene.saveGraph(key),
        loadGraph: (key) => threeScene.loadGraph(key),
        getSavedGraphs: () => threeScene.getSavedGraphs(),
        clearSavedGraph: (key) => threeScene.clearSavedGraph(key),
        enableAutoSave: () => threeScene.graphModel.enableAutoSave(),
        disableAutoSave: () => threeScene.graphModel.disableAutoSave()
    };

    console.log('Test functions available:', Object.keys(window.testFunctions));
});