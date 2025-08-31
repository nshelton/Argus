const { Text } = require('troika-three-text');

class ForceDirectedLayout {
    constructor(scene, camera, renderer, graphModel, options = {}) {
        this.scene = scene;
        this.camera = camera;
        this.renderer = renderer;
        this.graphModel = graphModel; // Reference to the GraphModel
        
        // Internal visual representations (separate from model data)
        this.visualNodes = new Map(); // modelNodeId -> visualNode
        this.visualEdges = new Map(); // modelEdgeId -> visualEdge

        // Physics parameters
        this.repulsionStrength = options.repulsionStrength || 100;
        this.attractionStrength = options.attractionStrength || 20;
        this.dampening = options.dampening || 0.99;
        this.centeringForce = options.centeringForce || 1;
        this.minDistance = options.minDistance || 1;
        this.maxVelocity = options.maxVelocity || 4;

        // Visual parameters
        this.nodeRadius = options.nodeRadius || 0.2;
        this.sphereColor = options.sphereColor || 0x00ff00;
        this.edgeColor = options.edgeColor || 0xddffdd;
        this.hoverColor = options.hoverColor || 0xffff00;

        // 2D/3D mode
        this.is2DMode = options.is2DMode || false;

        this.isRunning = false;
        this.animationId = null;
        this.lastUpdateTime = 0;

        // Performance counters
        this.performanceStats = {
            forceCalcTime: 0,
            positionUpdateTime: 0,
            totalUpdateTime: 0,
            frameCount: 0
        };

        // Hover functionality
        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();
        this.hoveredNode = null;

        // Dragging functionality
        this.isDragging = false;
        this.draggedNode = null;
        this.dragPlane = new THREE.Plane();
        this.dragIntersection = new THREE.Vector3();

        // Bind methods
        this.onMouseMove = this.onMouseMove.bind(this);
        this.onMouseLeave = this.onMouseLeave.bind(this);
        this.onMouseDown = this.onMouseDown.bind(this);
        this.onMouseUp = this.onMouseUp.bind(this);

        // Bind GraphModel event handlers
        this.onNodeAdded = this.onNodeAdded.bind(this);
        this.onNodeRemoved = this.onNodeRemoved.bind(this);
        this.onNodeUpdated = this.onNodeUpdated.bind(this);
        this.onEdgeAdded = this.onEdgeAdded.bind(this);
        this.onEdgeRemoved = this.onEdgeRemoved.bind(this);
        this.onEdgeUpdated = this.onEdgeUpdated.bind(this);
        this.onGraphCleared = this.onGraphCleared.bind(this);
        this.onGraphLoaded = this.onGraphLoaded.bind(this);

        this.setupMouseEvents();
        this.setupGraphModelListeners();
        
        // Initialize with existing graph data
        this.syncWithGraphModel();
    }

    setupGraphModelListeners() {
        if (!this.graphModel) return;

        // Listen to all GraphModel events
        this.graphModel.addEventListener(this.graphModel.eventTypes.NODE_ADDED, this.onNodeAdded);
        this.graphModel.addEventListener(this.graphModel.eventTypes.NODE_REMOVED, this.onNodeRemoved);
        this.graphModel.addEventListener(this.graphModel.eventTypes.NODE_UPDATED, this.onNodeUpdated);
        this.graphModel.addEventListener(this.graphModel.eventTypes.EDGE_ADDED, this.onEdgeAdded);
        this.graphModel.addEventListener(this.graphModel.eventTypes.EDGE_REMOVED, this.onEdgeRemoved);
        this.graphModel.addEventListener(this.graphModel.eventTypes.EDGE_UPDATED, this.onEdgeUpdated);
        this.graphModel.addEventListener(this.graphModel.eventTypes.GRAPH_CLEARED, this.onGraphCleared);
        this.graphModel.addEventListener(this.graphModel.eventTypes.GRAPH_LOADED, this.onGraphLoaded);
    }

    // GraphModel event handlers
    onNodeAdded(event) {
        const { node } = event;
        this.createVisualNode(node);
    }

    onNodeRemoved(event) {
        const { nodeId } = event;
        this.removeVisualNode(nodeId);
    }

    onNodeUpdated(event) {
        const { node, updates } = event;
        this.updateVisualNode(node, updates);
    }

    onEdgeAdded(event) {
        const { edge } = event;
        this.createVisualEdge(edge);
    }

    onEdgeRemoved(event) {
        const { edgeId } = event;
        this.removeVisualEdge(edgeId);
    }

    onEdgeUpdated(event) {
        const { edge, updates } = event;
        this.updateVisualEdge(edge, updates);
    }

    onGraphCleared(event) {
        this.clearAllVisual();
    }

    onGraphLoaded(event) {
        this.syncWithGraphModel();
    }

    // Sync the visual representation with the GraphModel
    syncWithGraphModel() {
        if (!this.graphModel) return;

        // Clear existing visual elements
        this.clearAllVisual();

        // Create visual nodes for all model nodes
        this.graphModel.getNodes().forEach(node => {
            this.createVisualNode(node);
        });

        // Create visual edges for all model edges
        this.graphModel.getEdges().forEach(edge => {
            this.createVisualEdge(edge);
        });
    }

    createVisualNode(modelNode) {
        // Create wireframe sphere geometry
        const geometry = new THREE.SphereGeometry(this.nodeRadius, 16, 16);
        
        // Determine color based on node type or confidence
        let nodeColor = this.getNodeColor(modelNode);
        
        const material = new THREE.MeshBasicMaterial({
            color: nodeColor,
            transparent: true,
            opacity: 0.8,
            renderOrder: 100,
            depthWrite: false
        });

        const nodeObject = new THREE.Object3D();
        const mesh = new THREE.Mesh(geometry, material);
        nodeObject.add(mesh);

        // Use existing position if available, otherwise random
        if (modelNode.position) {
            nodeObject.position.set(
                modelNode.position.x,
                modelNode.position.y,
                modelNode.position.z
            );
        } else {
            nodeObject.position.set(
                (Math.random() - 0.5) * 10,
                (Math.random() - 0.5) * 10,
                this.is2DMode ? 0 : (Math.random() - 0.5) * 10
            );
            
            // Update model with the initial position
            this.graphModel.updateNode(modelNode.id, {
                position: {
                    x: nodeObject.position.x,
                    y: nodeObject.position.y,
                    z: nodeObject.position.z
                }
            });
        }

        // Create text label
        const textMesh = new Text();
        textMesh.text = modelNode.label;
        textMesh.fontSize = 0.5;
        textMesh.color = nodeColor;
        textMesh.anchorX = 'center';
        textMesh.anchorY = 'middle';
        textMesh.scale.setScalar(0.5);
        textMesh.renderOrder = 300;
        textMesh.outlineWidth = 0.03;
        textMesh.font = 'IBMPlexMono-Regular.ttf';
        textMesh.sync();

        // Create visual node object
        const visualNode = {
            id: modelNode.id,
            object: nodeObject,
            geo: mesh,
            textMesh: textMesh,
            modelNode: modelNode, // Reference to model data
            velocity: new THREE.Vector3(0, 0, 0),
            force: new THREE.Vector3(0, 0, 0),
            mass: modelNode.properties?.mass || 1,
            fixed: modelNode.properties?.fixed || false,
        };

        nodeObject.add(textMesh);
        nodeObject.scale.setScalar(visualNode.mass);

        this.scene.add(nodeObject);
        this.visualNodes.set(modelNode.id, visualNode);
        
        return visualNode;
    }

    createVisualEdge(modelEdge) {
        const sourceVisualNode = this.visualNodes.get(modelEdge.source);
        const targetVisualNode = this.visualNodes.get(modelEdge.target);

        if (!sourceVisualNode || !targetVisualNode) {
            console.warn('Cannot create visual edge: source or target visual node not found');
            return null;
        }

        // Create line geometry for edge
        const geometry = new THREE.BufferGeometry();
        const positions = new Float32Array(6); // 2 vertices * 3 components
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

        // Determine edge color and opacity based on confidence or type
        const edgeColor = this.getEdgeColor(modelEdge);
        const edgeOpacity = Math.max(0.2, (modelEdge.metadata?.confidence || 0.5));

        const material = new THREE.LineBasicMaterial({
            color: edgeColor,
            transparent: true,
            opacity: edgeOpacity,
            renderOrder: 200,
            linewidth: Math.max(1, modelEdge.weight * 10),
        });

        const line = new THREE.Line(geometry, material);

        const visualEdge = {
            id: modelEdge.id,
            source: sourceVisualNode,
            target: targetVisualNode,
            line: line,
            modelEdge: modelEdge, // Reference to model data
            strength: modelEdge.weight || 0.5,
            restLength: 2.0 + (Math.random() * 1.0)
        };

        this.scene.add(line);
        this.visualEdges.set(modelEdge.id, visualEdge);

        return visualEdge;
    }

    removeVisualNode(nodeId) {
        const visualNode = this.visualNodes.get(nodeId);
        if (!visualNode) return;

        // Remove from scene
        this.scene.remove(visualNode.object);
        
        // Dispose of geometries and materials
        visualNode.geo.geometry.dispose();
        visualNode.geo.material.dispose();
        visualNode.textMesh.geometry.dispose();
        visualNode.textMesh.dispose();

        // Remove from visual nodes map
        this.visualNodes.delete(nodeId);
    }

    removeVisualEdge(edgeId) {
        const visualEdge = this.visualEdges.get(edgeId);
        if (!visualEdge) return;

        // Remove from scene
        this.scene.remove(visualEdge.line);
        
        // Dispose of geometry and material
        visualEdge.line.geometry.dispose();
        visualEdge.line.material.dispose();

        // Remove from visual edges map
        this.visualEdges.delete(edgeId);
    }

    updateVisualNode(modelNode, updates) {
        const visualNode = this.visualNodes.get(modelNode.id);
        if (!visualNode) return;

        // Update visual properties based on model changes
        if (updates.label !== undefined) {
            visualNode.textMesh.text = modelNode.label;
            visualNode.textMesh.sync();
        }

        if (updates.position !== undefined) {
            visualNode.object.position.set(
                modelNode.position.x,
                modelNode.position.y,
                modelNode.position.z
            );
        }

        if (updates.type !== undefined) {
            const newColor = this.getNodeColor(modelNode);
            visualNode.geo.material.color.setHex(newColor);
            visualNode.textMesh.color = newColor;
        }

        // Update reference to model data
        visualNode.modelNode = modelNode;
    }

    updateVisualEdge(modelEdge, updates) {
        const visualEdge = this.visualEdges.get(modelEdge.id);
        if (!visualEdge) return;

        // Update visual properties based on model changes
        if (updates.weight !== undefined) {
            visualEdge.strength = modelEdge.weight;
            visualEdge.line.material.linewidth = Math.max(1, modelEdge.weight * 10);
        }

        if (updates.label !== undefined || updates.type !== undefined) {
            const newColor = this.getEdgeColor(modelEdge);
            visualEdge.line.material.color.setHex(newColor);
        }

        // Update reference to model data
        visualEdge.modelEdge = modelEdge;
    }

    clearAllVisual() {
        // Remove all visual nodes
        this.visualNodes.forEach((visualNode, nodeId) => {
            this.removeVisualNode(nodeId);
        });

        // Remove all visual edges
        this.visualEdges.forEach((visualEdge, edgeId) => {
            this.removeVisualEdge(edgeId);
        });
    }

    // Color determination methods
    getNodeColor(modelNode) {
        // Color based on node type
        const typeColors = {
            'Topic': 0xff6b6b,
            'Person': 0x4ecdc4,
            'Place': 0x45b7d1,
            'Organization': 0x96ceb4,
            'Theory': 0xfeca57,
            'Method': 0xff9ff3,
            'Tool': 0x54a0ff,
            'Dataset': 0x5f27cd,
            'Metric': 0x00d2d3,
            'Event': 0xff6348,
            'Concept': 0x48dbfb,
            'Other': 0x9c88ff
        };

        return typeColors[modelNode.type] || this.sphereColor;
    }

    getEdgeColor(modelEdge) {
        // Color based on edge type or confidence
        if (modelEdge.metadata?.source === 'auto-generated') {
            return 0x888888; // Gray for auto-generated edges
        }
        
        const confidence = modelEdge.metadata?.confidence || 0.5;
        if (confidence > 0.8) {
            return 0x00ff00; // Green for high confidence
        } else if (confidence > 0.5) {
            return 0xffff00; // Yellow for medium confidence
        } else {
            return 0xff6666; // Red for low confidence
        }
    }

    // Mouse event handlers - updated to work with visual nodes
    onMouseMove(event) {
        if (!this.camera || !this.renderer) return;

        const rect = this.renderer.domElement.getBoundingClientRect();
        this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        if (this.isDragging && this.draggedNode) {
            this.raycaster.setFromCamera(this.mouse, this.camera);

            if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragIntersection)) {
                // Update visual position
                this.draggedNode.object.position.copy(this.dragIntersection);
                
                // Update model position
                this.graphModel.updateNode(this.draggedNode.id, {
                    position: {
                        x: this.dragIntersection.x,
                        y: this.dragIntersection.y,
                        z: this.dragIntersection.z
                    }
                });

                // Reset physics
                this.draggedNode.velocity.set(0, 0, 0);
                this.draggedNode.force.set(0, 0, 0);
            }
        } else {
            this.checkHover();
        }
    }

    checkHover() {
        this.raycaster.setFromCamera(this.mouse, this.camera);
        
        const visualNodeObjects = Array.from(this.visualNodes.values()).map(vn => vn.geo);
        const intersects = this.raycaster.intersectObjects(visualNodeObjects);

        if (intersects.length > 0) {
            const intersectedObject = intersects[0].object;
            const visualNode = Array.from(this.visualNodes.values()).find(vn => vn.geo === intersectedObject);
            
            if (visualNode && visualNode !== this.hoveredNode) {
                if (this.hoveredNode) {
                    this.setNodeHover(this.hoveredNode, false);
                }
                this.setNodeHover(visualNode, true);
                this.hoveredNode = visualNode;
            }
        } else {
            if (this.hoveredNode) {
                this.setNodeHover(this.hoveredNode, false);
                this.hoveredNode = null;
            }
        }
    }

    setNodeHover(visualNode, isHovered) {
        if (isHovered) {
            visualNode.geo.material.color.setHex(this.hoverColor);
        } else {
            const originalColor = this.getNodeColor(visualNode.modelNode);
            visualNode.geo.material.color.setHex(originalColor);
        }
    }

    // Physics calculations - updated to work with visual nodes
    calculateForces() {
        const startTime = performance.now();
        const visualNodesArray = Array.from(this.visualNodes.values());
        const visualEdgesArray = Array.from(this.visualEdges.values());

        // Reset forces
        visualNodesArray.forEach(node => {
            node.force.set(0, 0, 0);
        });

        // Repulsion forces between nodes
        for (let i = 0; i < visualNodesArray.length; i++) {
            for (let j = i + 1; j < visualNodesArray.length; j++) {
                const nodeA = visualNodesArray[i];
                const nodeB = visualNodesArray[j];

                const distance = nodeA.object.position.distanceTo(nodeB.object.position);
                if (distance < this.minDistance) continue;

                const repulsionForce = this.repulsionStrength / (distance * distance);
                const direction = new THREE.Vector3()
                    .subVectors(nodeA.object.position, nodeB.object.position)
                    .normalize();

                const force = direction.clone().multiplyScalar(repulsionForce);
                nodeA.force.add(force);
                nodeB.force.sub(force);
            }
        }

        // Attraction forces along edges
        visualEdgesArray.forEach(edge => {
            const distance = edge.source.object.position.distanceTo(edge.target.object.position);
            const displacement = distance - edge.restLength;
            
            const springForce = displacement * this.attractionStrength * edge.strength;
            const direction = new THREE.Vector3()
                .subVectors(edge.target.object.position, edge.source.object.position)
                .normalize();

            const force = direction.clone().multiplyScalar(springForce);
            edge.source.force.add(force);
            edge.target.force.sub(force);
        });

        // Centering force
        const center = new THREE.Vector3(0, 0, 0);
        visualNodesArray.forEach(node => {
            const centeringDirection = new THREE.Vector3()
                .subVectors(center, node.object.position)
                .normalize();
            const centeringForceVector = centeringDirection.multiplyScalar(this.centeringForce);
            node.force.add(centeringForceVector);
        });

        const thisDuration = performance.now() - startTime;
        this.performanceStats.forceCalcTime = 0.9 * this.performanceStats.forceCalcTime + 0.1 * thisDuration;
    }

    updatePositions(deltaTime) {
        const startTime = performance.now();
        const visualNodesArray = Array.from(this.visualNodes.values());

        visualNodesArray.forEach(visualNode => {
            if (visualNode.fixed) return;

            // Apply damping
            visualNode.velocity.multiplyScalar(this.dampening);

            // Apply force
            visualNode.velocity.add(visualNode.force.clone().multiplyScalar(deltaTime));

            // Limit maximum velocity
            if (visualNode.velocity.length() > this.maxVelocity) {
                visualNode.velocity.normalize().multiplyScalar(this.maxVelocity);
            }

            // Update position
            visualNode.object.position.add(visualNode.velocity.clone().multiplyScalar(deltaTime));

            // If in 2D mode, constrain Z coordinate to 0
            if (this.is2DMode) {
                visualNode.object.position.z = 0;
                visualNode.velocity.z = 0;
                visualNode.force.z = 0;
            }

            // Update model position
            this.graphModel.updateNode(visualNode.id, {
                position: {
                    x: visualNode.object.position.x,
                    y: visualNode.object.position.y,
                    z: visualNode.object.position.z
                }
            });
        });

        // Update edge line positions
        this.visualEdges.forEach(visualEdge => {
            const positions = visualEdge.line.geometry.attributes.position.array;

            // Source position
            positions[0] = visualEdge.source.object.position.x;
            positions[1] = visualEdge.source.object.position.y;
            positions[2] = visualEdge.source.object.position.z;

            // Target position
            positions[3] = visualEdge.target.object.position.x;
            positions[4] = visualEdge.target.object.position.y;
            positions[5] = visualEdge.target.object.position.z;

            visualEdge.line.geometry.attributes.position.needsUpdate = true;
        });

        const thisDuration = performance.now() - startTime;
        this.performanceStats.positionUpdateTime = 0.9 * this.performanceStats.positionUpdateTime + 0.1 * thisDuration;
    }

    // Rest of the methods remain similar but work with visual nodes/edges
    update() {
        this.updateLabels();

        if (!this.isRunning) return;
        const updateStartTime = performance.now();
        const currentTime = performance.now();
        const deltaTime = Math.min((performance.now() - this.lastUpdateTime) / 1000, 0.016);
        this.lastUpdateTime = currentTime;

        this.calculateForces();
        this.updatePositions(deltaTime);

        const thisDuration = performance.now() - updateStartTime;
        this.performanceStats.totalUpdateTime = 0.9 * this.performanceStats.totalUpdateTime + 0.1 * thisDuration;
        this.performanceStats.frameCount++;
    }

    updateLabels() {
        this.visualNodes.forEach(visualNode => {
            visualNode.textMesh.lookAt(this.camera.position);
            visualNode.textMesh.up.copy(this.camera.up);
        });
    }

    // 2D Mode methods
    set2DMode(enabled) {
        this.is2DMode = enabled;
        
        if (enabled) {
            this.visualNodes.forEach(visualNode => {
                visualNode.object.position.z = 0;
                visualNode.velocity.z = 0;
                visualNode.force.z = 0;
                
                // Update model
                this.graphModel.updateNode(visualNode.id, {
                    position: {
                        x: visualNode.object.position.x,
                        y: visualNode.object.position.y,
                        z: 0
                    }
                });
            });
        }
    }

    is2D() {
        return this.is2DMode;
    }

    shake() {
        this.visualNodes.forEach(visualNode => {
            const shakeVector = new THREE.Vector3(
                (Math.random() - 0.5) * 5,
                (Math.random() - 0.5) * 5,
                this.is2DMode ? 0 : (Math.random() - 0.5) * 5
            );
            visualNode.object.position.add(shakeVector);
            
            // Update model position
            this.graphModel.updateNode(visualNode.id, {
                position: {
                    x: visualNode.object.position.x,
                    y: visualNode.object.position.y,
                    z: visualNode.object.position.z
                }
            });
        });
    }

    // Parameter setters
    setRepulsionStrength(value) {
        this.repulsionStrength = value;
    }

    setAttractionStrength(value) {
        this.attractionStrength = value;
    }

    setDampening(value) {
        this.dampening = value;
    }

    setCenteringForce(value) {
        this.centeringForce = value;
    }

    setMaxVelocity(value) {
        this.maxVelocity = value;
    }

    // Lifecycle methods
    start() {
        if (this.isRunning) return;
        this.isRunning = true;
    }

    stop() {
        this.isRunning = false;
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
            this.animationId = null;
        }
    }

    destroy() {
        this.stop();
        
        // Remove GraphModel listeners
        if (this.graphModel) {
            this.graphModel.removeEventListener(this.graphModel.eventTypes.NODE_ADDED, this.onNodeAdded);
            this.graphModel.removeEventListener(this.graphModel.eventTypes.NODE_REMOVED, this.onNodeRemoved);
            this.graphModel.removeEventListener(this.graphModel.eventTypes.NODE_UPDATED, this.onNodeUpdated);
            this.graphModel.removeEventListener(this.graphModel.eventTypes.EDGE_ADDED, this.onEdgeAdded);
            this.graphModel.removeEventListener(this.graphModel.eventTypes.EDGE_REMOVED, this.onEdgeRemoved);
            this.graphModel.removeEventListener(this.graphModel.eventTypes.EDGE_UPDATED, this.onEdgeUpdated);
            this.graphModel.removeEventListener(this.graphModel.eventTypes.GRAPH_CLEARED, this.onGraphCleared);
            this.graphModel.removeEventListener(this.graphModel.eventTypes.GRAPH_LOADED, this.onGraphLoaded);
        }
        
        // Clear visual elements
        this.clearAllVisual();
        
        // Remove mouse event listeners
        if (this.renderer) {
            const canvas = this.renderer.domElement;
            canvas.removeEventListener('mousemove', this.onMouseMove);
            canvas.removeEventListener('mouseleave', this.onMouseLeave);
            canvas.removeEventListener('mousedown', this.onMouseDown);
            canvas.removeEventListener('mouseup', this.onMouseUp);
            window.removeEventListener('mouseup', this.onMouseUp);
        }
    }

    setupMouseEvents() {
        if (!this.renderer) return;

        const canvas = this.renderer.domElement;
        canvas.addEventListener('mousemove', this.onMouseMove);
        canvas.addEventListener('mouseleave', this.onMouseLeave);
        canvas.addEventListener('mousedown', this.onMouseDown);
        canvas.addEventListener('mouseup', this.onMouseUp);
        window.addEventListener('mouseup', this.onMouseUp);
    }

    onMouseLeave() {
        if (this.hoveredNode) {
            this.setNodeHover(this.hoveredNode, false);
            this.hoveredNode = null;
        }
    }

    onMouseDown(event) {
        this.raycaster.setFromCamera(this.mouse, this.camera);
        
        const visualNodeObjects = Array.from(this.visualNodes.values()).map(vn => vn.geo);
        const intersects = this.raycaster.intersectObjects(visualNodeObjects);

        if (intersects.length > 0) {
            const intersectedObject = intersects[0].object;
            const visualNode = Array.from(this.visualNodes.values()).find(vn => vn.geo === intersectedObject);
            
            if (visualNode) {
                this.isDragging = true;
                this.draggedNode = visualNode;
                
                // Create drag plane at the node's position
                this.dragPlane.setFromNormalAndCoplanarPoint(
                    this.camera.getWorldDirection(new THREE.Vector3()),
                    visualNode.object.position
                );
            }
        }
    }

    getStats() {
        return {
            performance: this.performanceStats,
            nodeCount: this.visualNodes.size,
            edgeCount: this.visualEdges.size
        };
    }

    onMouseUp() {
        this.isDragging = false;
        this.draggedNode = null;
    }
}