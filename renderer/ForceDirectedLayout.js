const { Text } = require('troika-three-text');

class ForceDirectedLayout {
    constructor(scene, camera, renderer, options = {}) {
        this.scene = scene;
        this.camera = camera;
        this.renderer = renderer;
        this.nodes = [];
        this.edges = [];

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
        this.hoverColor = options.hoverColor || 0xffff00; // Orange hover color

        // 2D/3D mode
        this.is2DMode = options.is2DMode || false;

        this.numberofObjects = 0;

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

        this.setupMouseEvents();
    }

    setupMouseEvents() {
        if (!this.renderer) return;

        const canvas = this.renderer.domElement;
        canvas.addEventListener('mousemove', this.onMouseMove);
        canvas.addEventListener('mouseleave', this.onMouseLeave);
        canvas.addEventListener('mousedown', this.onMouseDown);
        canvas.addEventListener('mouseup', this.onMouseUp);
        window.addEventListener('mouseup', this.onMouseUp); // Handle mouse up outside canvas
    }

    onMouseMove(event) {
        if (!this.camera || !this.renderer) return;

        // Calculate mouse position in normalized device coordinates
        const rect = this.renderer.domElement.getBoundingClientRect();
        this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        if (this.isDragging && this.draggedNode) {
            // Handle dragging
            this.raycaster.setFromCamera(this.mouse, this.camera);

            // Find intersection with drag plane
            if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragIntersection)) {
                // Update node position
                this.draggedNode.object.position.copy(this.dragIntersection);

                // Reset velocity to prevent physics from interfering
                this.draggedNode.velocity.set(0, 0, 0);
                this.draggedNode.force.set(0, 0, 0);
            }
        } else {
            // Handle hover when not dragging
            this.checkHover();
        }
    }

    onMouseLeave() {
        // Reset hover when mouse leaves canvas
        if (this.hoveredNode) {
            this.setNodeHover(this.hoveredNode, false);
            this.hoveredNode = null;
        }
    }

    checkHover() {
        // Update the picking ray with the camera and mouse position
        this.raycaster.setFromCamera(this.mouse, this.camera);

        // Calculate objects intersecting the picking ray
        const intersects = this.raycaster.intersectObjects(
            this.nodes.map(node => node.geo)
        );

        let newHoveredNode = null;
        if (intersects.length > 0) {
            // Find the node that corresponds to the intersected mesh
            newHoveredNode = this.nodes.find(node => node.geo === intersects[0].object);
        }

        // Handle hover state changes
        if (newHoveredNode !== this.hoveredNode) {
            // Remove hover from previous node
            if (this.hoveredNode) {
                this.setNodeHover(this.hoveredNode, false);
            }

            // Add hover to new node
            if (newHoveredNode) {
                this.setNodeHover(newHoveredNode, true);
            }

            this.hoveredNode = newHoveredNode;
        }
    }

    setNodeHover(node, isHovered) {
            if (isHovered) {
            // Store original color if not already stored
            if (!node.originalColor) {
                node.originalScale = node.object.scale.x;
                node.originalColor = node.geo.material.color.getHex();
                // Scale up node on hover
            }
            node.object.scale.setScalar(node.originalScale * 1.2);

            // Set hover color
            node.geo.material.color.setHex(this.makeBrighter(node.originalColor));
            node.textMesh.color = this.makeBrighter(node.originalColor);

            // Highlight connected edges
            this.highlightConnectedEdges(node, true);
        } else {
            // Restore original color
            if (node.originalColor) {
                node.geo.material.color.setHex(node.originalColor);
                node.textMesh.color = node.originalColor;

                node.object.scale.setScalar(node.originalScale);

            }

            // Unhighlight connected edges
            this.highlightConnectedEdges(node, false);
        }
    }

    highlightConnectedEdges(node, highlight) {
        // Find all edges connected to this node
        const connectedEdges = this.edges.filter(edge =>
            edge.source === node || edge.target === node
        );

        connectedEdges.forEach(edge => {
            if (highlight) {
                // Store original edge properties if not already stored
                if (!edge.originalColor) {
                    edge.originalColor = edge.line.material.color.getHex();
                    edge.originalOpacity = edge.line.material.opacity;
                }

                // Set highlight color and opacity for edge
                edge.line.material.color.setHex(this.makeBrighter(this.originalColor));
                edge.line.material.opacity = 0.8; // Make more opaque when highlighted
            } else {
                // Restore original edge properties
                if (edge.originalColor !== undefined) {
                    edge.line.material.color.setHex(edge.originalColor);
                    edge.line.material.opacity = edge.originalOpacity;
                }
            }
        });
    }

    makeBrighter(color) {
        // Get RGB components
        const r = (color >> 16) & 0xff;
        const g = (color >> 8) & 0xff;
        const b = color & 0xff;

        // Mix with white (0xffffff)
        const mixedR = Math.floor((r + 255) / 2);
        const mixedG = Math.floor((g + 255) / 2); 
        const mixedB = Math.floor((b + 255) / 2);

        // Recombine into hex
        return (mixedR << 16) | (mixedG << 8) | mixedB;
    }

    createNode(id, data = {}) {
        // Create wireframe sphere geometry
        const geometry = new THREE.SphereGeometry(this.nodeRadius, 16, 16);
        const material = new THREE.MeshBasicMaterial({
            color: data.color || this.sphereColor,
            transparent: true,
            opacity: 0.8,
            renderOrder: 100,
            depthWrite: false
        });

        const nodeObject = new THREE.Object3D();
        const mesh = new THREE.Mesh(geometry, material);
        nodeObject.add(mesh);

        // Random initial position
        nodeObject.position.set(
            (Math.random() - 0.5) * 10,
            (Math.random() - 0.5) * 10,
            (Math.random() - 0.5) * 10
        );

        const textMesh = new Text();
        textMesh.text = data.id;
        textMesh.fontSize = 0.5;
        textMesh.color = data.color;
        textMesh.anchorX = 'center';
        textMesh.anchorY = 'middle';
        textMesh.scale.setScalar(0.5);
        textMesh.renderOrder = 300;
        textMesh.outlineWidth = 0.03;

        // Set IBM Plex Mono font
        textMesh.font = 'IBMPlexMono-Regular.ttf';

        textMesh.sync();

        const node = {
            id: id,
            object: nodeObject,
            geo: mesh,
            textMesh: textMesh,
            data: data,
            velocity: new THREE.Vector3(0, 0, 0),
            force: new THREE.Vector3(0, 0, 0),
            mass: data.mass || 1,
            fixed: data.fixed || false,
        };

        nodeObject.add(textMesh);
        nodeObject.scale.setScalar(data.mass || 1);

        this.scene.add(nodeObject);
        this.nodes.push(node);
        return node;
    }

    createEdge(sourceId, targetId, strength = 1) {
        const sourceNode = this.nodes.find(n => n.id === sourceId);
        const targetNode = this.nodes.find(n => n.id === targetId);

        if (!sourceNode || !targetNode) {
            console.warn('Cannot create edge: source or target node not found');
            return null;
        }

        // Create line geometry for edge
        const geometry = new THREE.BufferGeometry();
        const positions = new Float32Array(6); // 2 vertices * 3 components
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

        const material = new THREE.LineBasicMaterial({
            color: this.edgeColor,
            transparent: true,
            opacity: 0.4,
            renderOrder: 200,
            linewidth: 10,
        });

        const line = new THREE.Line(geometry, material);

        const edge = {
            source: sourceNode,
            target: targetNode,
            line: line,
            strength: strength,
            restLength: 2.0 + (Math.random() * 1.0) // Random rest length between 2-3 units
        };

        this.edges.push(edge);
        this.scene.add(line);
        this.numberofObjects +=1

        return edge;
    }

    addData(data) {
        // Clear existing nodes and edges
        this.clear();

        // Add nodes
        data.nodes.forEach(nodeData => {
            this.createNode(nodeData.id, nodeData);
        });

        // Add edges
        data.edges.forEach(edgeData => {
            this.createEdge(edgeData.source, edgeData.target, edgeData.weight || 1);
        });
    }

    calculateForces() {
        const startTime = performance.now();

        // Reset forces
        this.nodes.forEach(node => {
            node.force.set(0, 0, 0);
        });

        // 1. REPULSION: Every node repels every other node (N² calculation)
        for (let i = 0; i < this.nodes.length; i++) {
            for (let j = 0; j < this.nodes.length; j++) {
                if (i === j) continue; // Skip self

                const nodeA = this.nodes[i];
                const nodeB = this.nodes[j];

                const displacement = new THREE.Vector3()
                    .subVectors(nodeA.object.position, nodeB.object.position);
                let distance = displacement.length();

                if (distance < this.minDistance) {
                    // Avoid division by zero and handle overlapping nodes
                    displacement.set(
                        Math.random() - 0.5,
                        Math.random() - 0.5,
                        Math.random() - 0.5
                    ).normalize();
                    distance = this.minDistance;
                }

                // Coulomb's law: F = k / r²
                const repulsionMagnitude = this.repulsionStrength / (distance * distance);
                const repulsionForce = displacement.normalize().multiplyScalar(repulsionMagnitude);

                nodeA.force.add(repulsionForce);
            }
        }

        // 2. ATTRACTION: Only connected nodes (through edges) attract each other
        this.edges.forEach(edge => {
            const displacement = new THREE.Vector3()
                .subVectors(edge.target.object.position, edge.source.object.position);
            const distance = displacement.length();

            // Hooke's law: F = k * (distance - restLength)
            const springForce = (distance - edge.restLength) * this.attractionStrength * edge.strength;
            const attractionForce = displacement.normalize().multiplyScalar(springForce);

            edge.source.force.add(attractionForce);
            edge.target.force.sub(attractionForce);
        });

        // 3. CENTERING: Weak force toward origin to prevent drift
        const centerOfMass = new THREE.Vector3();
        this.nodes.forEach(node => {
            centerOfMass.add(node.object.position);
        });
        centerOfMass.divideScalar(this.nodes.length);

        this.nodes.forEach(node => {
            const centeringForce = new THREE.Vector3()
                .sub(centerOfMass)
                .multiplyScalar(this.centeringForce);
            node.force.add(centeringForce);
        });

        const thisDuration = performance.now() - startTime;
        this.performanceStats.forceCalcTime = 0.9 * this.performanceStats.forceCalcTime + 0.1 * thisDuration;
    }

    updatePositions(deltaTime) {
        const startTime = performance.now();
        this.nodes.forEach(node => {
            // Apply damping
            node.velocity.multiplyScalar(this.dampening);

            // Apply force
            node.velocity.add(node.force.clone().multiplyScalar(deltaTime));

            // Limit maximum velocity
            if (node.velocity.length() > this.maxVelocity) {
                node.velocity.normalize().multiplyScalar(this.maxVelocity);
            }

            // Update position
            node.object.position.add(node.velocity.clone().multiplyScalar(deltaTime));

            // If in 2D mode, constrain Z coordinate to 0
            if (this.is2DMode) {
                node.object.position.y = 0;
                node.velocity.y = 0;
                node.force.y = 0;
            }
        });

        // Update edge line positions
        this.edges.forEach(edge => {
            const positions = edge.line.geometry.attributes.position.array;

            // Source position
            positions[0] = edge.source.object.position.x;
            positions[1] = edge.source.object.position.y;
            positions[2] = edge.source.object.position.z;

            // Target position
            positions[3] = edge.target.object.position.x;
            positions[4] = edge.target.object.position.y;
            positions[5] = edge.target.object.position.z;

            edge.line.geometry.attributes.position.needsUpdate = true;
        });
        const thisDuration = performance.now() - startTime;
        this.performanceStats.positionUpdateTime = 0.9 * this.performanceStats.positionUpdateTime + 0.1 * thisDuration;
    }

    update() {

        this.updateLabels();

        if (!this.isRunning) return;
        const updateStartTime = performance.now();
        const currentTime = performance.now();
        const deltaTime = Math.min((performance.now() - this.lastUpdateTime) / 1000, 0.016); // Cap at 60fps
        this.lastUpdateTime = currentTime;

        this.calculateForces();
        this.updatePositions(deltaTime);

        const thisDuration = performance.now() - updateStartTime;
        this.performanceStats.totalUpdateTime = 0.9 * this.performanceStats.totalUpdateTime + 0.1 * thisDuration;
        this.performanceStats.frameCount++;
    }

    updateLabels() {
        this.nodes.forEach(node => {
            node.textMesh.lookAt(this.camera.position);
            node.textMesh.up.copy(this.camera.up);
        });
    }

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

    clear() {
        // Remove all nodes from scene
        this.nodes.forEach(node => {
            this.scene.remove(node.object);
            node.textMesh.geometry.dispose();
            node.textMesh.dispose();
        });

        // Remove all edges from scene
        this.edges.forEach(edge => {
            this.scene.remove(edge.line);
            edge.line.geometry.dispose();
            edge.line.material.dispose();
        });

        this.nodes = [];
        this.edges = [];
    }

    shake() {
        this.nodes.forEach(node => {
            const shakeVector = new THREE.Vector3(
                (Math.random() - 0.5) * 5,
                (Math.random() - 0.5) * 5,
                this.is2DMode ? 0 : (Math.random() - 0.5) * 5
            );
            node.object.position.add(shakeVector);
        });
    }

    // Parameter setters for real-time control
    setRepulsionStrength(value) {
        this.repulsionStrength = value;
    }

    setAttractionStrength(value) {
        this.attractionStrength = value;
    }

    setDampening(value) {
        this.dampening = value;
    }

    setMaxVelocity(value) {
        this.maxVelocity = value;
    }

    setCenteringForce(value) {
        this.centeringForce = value;
    }

    getStats() {
        return {
            nodeCount: this.nodes.length,
            edgeCount: this.edges.length,
            isRunning: this.isRunning,
            totalKineticEnergy: 0,
            performance: {
                forceCalcTime: this.performanceStats.forceCalcTime.toFixed(2),
                positionUpdateTime: this.performanceStats.positionUpdateTime.toFixed(2),
                totalUpdateTime: this.performanceStats.totalUpdateTime.toFixed(2),
                frameCount: this.performanceStats.frameCount
            }
        };
    }

    onMouseDown(event) {
        if (event.button !== 0) return; // Only left mouse button

        // Calculate mouse position
        const rect = this.renderer.domElement.getBoundingClientRect();
        this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        // Check if we're clicking on a node
        this.raycaster.setFromCamera(this.mouse, this.camera);
        const intersects = this.raycaster.intersectObjects(
            this.nodes.map(node => node.geo)
        );

        if (intersects.length > 0) {
            // Find which node was clicked
            const clickedObject = intersects[0].object;
            this.draggedNode = this.nodes.find(node => node.geo === clickedObject);

            if (this.draggedNode) {
                this.isDragging = true;

                // Store the initial camera state to restore later
                if (window.threeScene && window.threeScene.controls) {
                    this.storedCameraState = {
                        position: this.camera.position.clone(),
                        target: window.threeScene.controls.target.clone(),
                        up: this.camera.up.clone()
                    };
                }

                // Create a plane perpendicular to camera direction for dragging
                const cameraDirection = new THREE.Vector3();
                this.camera.getWorldDirection(cameraDirection);
                this.dragPlane.setFromNormalAndCoplanarPoint(
                    cameraDirection,
                    this.draggedNode.object.position
                );

                // Mark node as fixed to prevent physics from moving it
                this.draggedNode.wasFixed = this.draggedNode.fixed;
                this.draggedNode.fixed = true;
            }
        }
    }

    onMouseUp(event) {
        if (this.isDragging && this.draggedNode) {
            this.isDragging = false;

            // Restore camera state to prevent any unwanted movement
            if (this.storedCameraState && window.threeScene && window.threeScene.controls) {
                this.camera.position.copy(this.storedCameraState.position);
                this.camera.up.copy(this.storedCameraState.up);
                window.threeScene.controls.target.copy(this.storedCameraState.target);
                window.threeScene.controls.update();
                this.storedCameraState = null;
            }

            // Restore original fixed state
            this.draggedNode.fixed = this.draggedNode.wasFixed;
            delete this.draggedNode.wasFixed;

            this.draggedNode = null;
        }
    }

    // Add method to toggle 2D mode
    set2DMode(enabled) {
        this.is2DMode = enabled;
        
        if (enabled) {
            // When switching to 2D mode, flatten all nodes to Z=0
            this.nodes.forEach(node => {
                node.object.position.y = 0;
                node.velocity.y = 0;
                node.force.y = 0;
            });
        }
    }

    // Get current mode
    is2D() {
        return this.is2DMode;
    }
}