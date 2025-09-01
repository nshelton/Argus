class GraphModel {
    constructor(options = {}) {
        // Core graph data
        this.nodes = new Map(); // id -> node data
        this.edges = new Map(); // id -> edge data
        
        // Graph metadata
        this.metadata = {
            topic: null,
            source: null, // 'ollama', 'manual', 'file', etc.
            createdAt: null,
            lastModified: null
        };

        this.NodeNameToID = new Map();
        
        // State management
        this.listeners = new Map(); // event -> [callbacks]
        this.history = []; // For undo/redo functionality
        this.maxHistorySize = options.maxHistorySize || 50;
        
        // Node/Edge ID generators
        this.nodeIdCounter = 0;
        this.edgeIdCounter = 0;
        
        // Configuration
        this.autoGenerateEdges = true;
        this.maxNodes = options.maxNodes || 100;
        this.maxEdges = options.maxEdges || 200;
        
        this.initializeEventTypes();
    }

    initializeEventTypes() {
        // Define event types that views can listen to
        this.eventTypes = {
            NODE_ADDED: 'node_added',
            NODE_REMOVED: 'node_removed',
            NODE_UPDATED: 'node_updated',
            EDGE_ADDED: 'edge_added',
            EDGE_REMOVED: 'edge_removed',
            EDGE_UPDATED: 'edge_updated',
            GRAPH_CLEARED: 'graph_cleared',
            GRAPH_LOADED: 'graph_loaded',
            METADATA_UPDATED: 'metadata_updated'
        };
    }

    // Event system for notifying views of changes
    addEventListener(eventType, callback) {
        if (!this.listeners.has(eventType)) {
            this.listeners.set(eventType, []);
        }
        this.listeners.get(eventType).push(callback);
    }

    removeEventListener(eventType, callback) {
        if (this.listeners.has(eventType)) {
            const callbacks = this.listeners.get(eventType);
            const index = callbacks.indexOf(callback);
            if (index > -1) {
                callbacks.splice(index, 1);
            }
        }
    }

    emit(eventType, data = {}) {
        if (this.listeners.has(eventType)) {
            this.listeners.get(eventType).forEach(callback => {
                try {
                    callback(data);
                } catch (error) {
                    console.error(`Error in event listener for ${eventType}:`, error);
                }
            });
        }
    }

    // Node management
    addNode(nodeData) {
        if (this.nodes.size >= this.maxNodes) {
            throw new Error(`Maximum number of nodes (${this.maxNodes}) reached`);
        }

        // If a node ID is provided, check for duplicates.
        if (nodeData.id && this.nodes.has(nodeData.id)) {
            console.warn(`Node with ID ${nodeData.id} already exists. Ignoring add operation.`);
            return this.nodes.get(nodeData.id); // Return the existing node.
        }

        const node = {
            id: nodeData.id || this.generateNodeId(),
            label: nodeData.label || nodeData.name || 'Unnamed Node',
            type: nodeData.type || 'Concept',
            position: nodeData.position || { x: 0, y: 0, z: 0 },
            properties: nodeData.properties || {},
            metadata: {
                source: nodeData.source || 'manual',
                createdAt: new Date().toISOString(),
                ...nodeData.metadata
            }
        };

        this.NodeNameToID.set(node.label, node.id);

        this.saveState(); // Save state before modification
        this.nodes.set(node.id, node);
        this.updateLastModified();
        
        this.emit(this.eventTypes.NODE_ADDED, { node });
        return node;
    }

    removeNode(nodeId) {
        if (!this.nodes.has(nodeId)) {
            return false;
        }

        this.NodeNameToID.delete(node.label);

        this.saveState(); // Save state before modification
        
        const node = this.nodes.get(nodeId);
        
        // Remove all edges connected to this node
        const edgesToRemove = [];
        this.edges.forEach((edge, edgeId) => {
            if (edge.source === nodeId || edge.target === nodeId) {
                edgesToRemove.push(edgeId);
            }
        });
        
        edgesToRemove.forEach(edgeId => {
            this.edges.delete(edgeId);
            this.emit(this.eventTypes.EDGE_REMOVED, { edgeId });
        });
        
        // Remove the node
        this.nodes.delete(nodeId);
        this.updateLastModified();
        
        this.emit(this.eventTypes.NODE_REMOVED, { node, nodeId });
        return true;
    }

    updateNode(nodeId, updates) {
        if (!this.nodes.has(nodeId)) {
            return false;
        }

        this.saveState(); // Save state before modification
        
        const node = this.nodes.get(nodeId);
        const oldNode = { ...node };
        
        // Merge updates
        Object.assign(node, updates);
        node.metadata.lastModified = new Date().toISOString();
        
        this.updateLastModified();
        
        this.emit(this.eventTypes.NODE_UPDATED, { node, oldNode, updates });
        return true;
    }

    // Edge management
    addEdge(edgeData) {
        if (this.edges.size >= this.maxEdges) {
            throw new Error(`Maximum number of edges (${this.maxEdges}) reached`);
        }

        if (!this.nodes.has(edgeData.source) || !this.nodes.has(edgeData.target)) {
            console.error('Source or target node does not exist', edgeData.source, edgeData.target);
            throw new Error('Source or target node does not exist');
        }

        const edge = {
            id: edgeData.id || this.generateEdgeId(),
            source: edgeData.source,
            target: edgeData.target,
            label: edgeData.label || '',
            weight: edgeData.weight || 0.5,
            type: edgeData.type || 'association',
            properties: edgeData.properties || {},
            metadata: {
                confidence: edgeData.confidence || 1.0,
                source: edgeData.source || 'manual',
                createdAt: new Date().toISOString(),
                ...edgeData.metadata
            }
        };

        this.saveState(); // Save state before modification
        this.edges.set(edge.id, edge);
        this.updateLastModified();
        
        this.emit(this.eventTypes.EDGE_ADDED, { edge });
        return edge;
    }

    removeEdge(edgeId) {
        if (!this.edges.has(edgeId)) {
            return false;
        }

        this.saveState(); // Save state before modification
        
        const edge = this.edges.get(edgeId);
        this.edges.delete(edgeId);
        this.updateLastModified();
        
        this.emit(this.eventTypes.EDGE_REMOVED, { edge, edgeId });
        return true;
    }


    edgeExists(sourceId, targetId) {
        for (const edge of this.edges.values()) {
            if ((edge.source === sourceId && edge.target === targetId) ||
                (edge.source === targetId && edge.target === sourceId)) {
                return true;
            }
        }
        return false;
    }

    // Utility methods
    generateNodeId() {
        return `node_${++this.nodeIdCounter}`;
    }

    generateEdgeId() {
        return `edge_${++this.edgeIdCounter}`;
    }

    updateLastModified() {
        this.metadata.lastModified = new Date().toISOString();
        this.emit(this.eventTypes.METADATA_UPDATED, { metadata: this.metadata });
    }

    // State management for undo/redo
    saveState() {
        const state = {
            nodes: new Map(this.nodes),
            edges: new Map(this.edges),
            metadata: { ...this.metadata },
            timestamp: Date.now()
        };

        this.history.push(state);
        
        // Limit history size
        if (this.history.length > this.maxHistorySize) {
            this.history.shift();
        }
    }

    undo() {
        if (this.history.length === 0) return false;

        const previousState = this.history.pop();
        this.nodes = new Map(previousState.nodes);
        this.edges = new Map(previousState.edges);
        this.metadata = { ...previousState.metadata };

        this.emit(this.eventTypes.GRAPH_LOADED, { source: 'undo' });
        return true;
    }

    // Data access methods
    getNodes() {
        return Array.from(this.nodes.values());
    }

    getEdges() {
        return Array.from(this.edges.values());
    }

    getNode(nodeId) {
        return this.nodes.get(nodeId);
    }

    getEdge(edgeId) {
        return this.edges.get(edgeId);
    }

    clear() {
        this.saveState(); // Save state before clearing
        
        this.nodes.clear();
        this.edges.clear();
        this.metadata = {
            topic: null,
            source: null,
            createdAt: null,
            lastModified: null
        };

        this.emit(this.eventTypes.GRAPH_CLEARED);
    }

    // Export data for serialization
    export() {
        return {
            nodes: this.getNodes(),
            edges: this.getEdges(),
            metadata: this.metadata
        };
    }

    importFromICP(data) {
     
       console.log('Importing graph from ICP:', data);
        // this.saveState(); // Save state before import
        // this.clear();
        this.import(data);
    }

    // Import data
    import(data) {
        this.saveState(); // Save state before import
        
        // Import nodes
        let maxNodeId = 0;
        data.nodes.forEach(nodeData => {
            this.addNode(nodeData);
            if (nodeData.id && nodeData.id.startsWith('node_')) {
                const num = parseInt(nodeData.id.substring(5), 10);
                if (!isNaN(num) && num > maxNodeId) {
                    maxNodeId = num;
                }
            }
        });
        this.nodeIdCounter = Math.max(this.nodeIdCounter, maxNodeId);
        
        // Import edges
        data.edges.forEach(edgeData => {
            this.addEdge(edgeData);
        });
        
        this.metadata = { ...data.metadata };
        this.emit(this.eventTypes.GRAPH_LOADED, { source: 'import', data });
    }
}
