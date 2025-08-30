class ForceDirectedLayout {
    constructor(scene, camera, renderer, options = {}) {
        this.scene = scene;
        this.camera = camera;
        this.renderer = renderer;
        this.nodes = [];
        this.edges = [];

        // Physics parameters
        this.repulsionStrength = options.repulsionStrength || 100;
        this.attractionStrength = options.attractionStrength || 100;
        this.dampening = options.dampening || 0.98;
        this.centeringForce = options.centeringForce || 0.0001;
        this.minDistance = options.minDistance || 1;
        this.maxVelocity = options.maxVelocity || 2;

        // Visual parameters
        this.nodeRadius = options.nodeRadius || 0.2;
        this.sphereColor = options.sphereColor || 0x00ff00;
        this.edgeColor = options.edgeColor || 0xaabb00;
        this.hoverColor = options.hoverColor || 0xff6600; // Orange hover color

        this.isRunning = false;
        this.animationId = null;
        this.minEnergyThreshold = options.minEnergyThreshold || 0.01;
        this.energyInjection = options.energyInjection || 0.001;
        this.lastUpdateTime = 0;

        // Hover functionality
        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();
        this.hoveredNode = null;
        
        // Bind methods
        this.onMouseMove = this.onMouseMove.bind(this);
        this.onMouseLeave = this.onMouseLeave.bind(this);

        this.setupMouseEvents();
    }

    setupMouseEvents() {
        if (!this.renderer) return;
        
        const canvas = this.renderer.domElement;
        canvas.addEventListener('mousemove', this.onMouseMove);
        canvas.addEventListener('mouseleave', this.onMouseLeave);
    }

    onMouseMove(event) {
        if (!this.camera || !this.renderer) return;

        // Calculate mouse position in normalized device coordinates
        const rect = this.renderer.domElement.getBoundingClientRect();
        this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        this.checkHover();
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
            this.nodes.map(node => node.mesh)
        );

        let newHoveredNode = null;
        if (intersects.length > 0) {
            // Find the node that corresponds to the intersected mesh
            newHoveredNode = this.nodes.find(node => node.mesh === intersects[0].object);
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
                node.originalColor = node.mesh.material.color.getHex();
                node.originalScale = node.mesh.scale.x;
                // Scale up node on hover
                node.mesh.scale.setScalar(node.originalScale * 1.2);
            }
            // Set hover color
            node.mesh.material.color.setHex(this.hoverColor);
        } else {
            // Restore original color
            if (node.originalColor) {
                node.mesh.material.color.setHex(node.originalColor);
                node.mesh.scale.setScalar(node.originalScale);
            }
        }
    }

    createNode(id, data = {}) {
        // Create wireframe sphere geometry
        const geometry = new THREE.SphereGeometry(this.nodeRadius, 16, 16);
        const material = new THREE.MeshBasicMaterial({
            color: data.color || this.sphereColor,
            transparent: true,
            opacity: 0.8
        });

        const mesh = new THREE.Mesh(geometry, material);

        // Random initial position
        mesh.position.set(
            (Math.random() - 0.5) * 10,
            (Math.random() - 0.5) * 10,
            (Math.random() - 0.5) * 10
        );

        const node = {
            id: id,
            mesh: mesh,
            data: data,
            velocity: new THREE.Vector3(0, 0, 0),
            force: new THREE.Vector3(0, 0, 0),
            mass: data.mass || 1,
            fixed: data.fixed || false
        };

        this.nodes.push(node);
        this.scene.add(mesh);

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
            opacity: 0.4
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
            this.createEdge(edgeData.source, edgeData.target, edgeData.weight || 1 );
        });
    }

    calculateForces() {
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
                    .subVectors(nodeA.mesh.position, nodeB.mesh.position);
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
                .subVectors(edge.target.mesh.position, edge.source.mesh.position);
            const distance = displacement.length();

            // Hooke's law: F = k * (distance - restLength)
            const springForce = (distance - edge.restLength) * this.attractionStrength * edge.strength;
            const attractionForce = displacement.normalize().multiplyScalar(springForce);

            edge.source.force.add(attractionForce);
            edge.target.force.sub(attractionForce);
        });

        // 3. CENTERING: Weak force toward origin to prevent drift
        this.nodes.forEach(node => {
            const centeringForce = new THREE.Vector3()
                .copy(node.mesh.position)
                .multiplyScalar(-this.centeringForce);
            node.force.add(centeringForce);
        });
    }

    updatePositions(deltaTime) {
        this.nodes.forEach(node => {
            if (node.fixed) return;

            // Apply force to velocity
            const acceleration = node.force.clone().divideScalar(node.mass);
            node.velocity.add(acceleration.multiplyScalar(deltaTime));

            // Apply dampening
            node.velocity.multiplyScalar(this.dampening);

            // Limit velocity
            if (node.velocity.length() > this.maxVelocity) {
                node.velocity.normalize().multiplyScalar(this.maxVelocity);
            }

            // Update position
            node.mesh.position.add(node.velocity.clone().multiplyScalar(deltaTime));
        });

        // Update edge line positions
        this.edges.forEach(edge => {
            const positions = edge.line.geometry.attributes.position.array;

            // Source position
            positions[0] = edge.source.mesh.position.x;
            positions[1] = edge.source.mesh.position.y;
            positions[2] = edge.source.mesh.position.z;

            // Target position
            positions[3] = edge.target.mesh.position.x;
            positions[4] = edge.target.mesh.position.y;
            positions[5] = edge.target.mesh.position.z;

            edge.line.geometry.attributes.position.needsUpdate = true;
        });
    }

    update() {
        if (!this.isRunning) return;
        const currentTime = performance.now();
        const deltaTime = Math.min((performance.now() - this.lastUpdateTime) / 1000, 0.016); // Cap at 60fps
        this.lastUpdateTime = currentTime;

        this.calculateForces();
        this.updatePositions(deltaTime);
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
            this.scene.remove(node.mesh);
            node.mesh.geometry.dispose();
            node.mesh.material.dispose();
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
            totalKineticEnergy: 0
        };
    }
}