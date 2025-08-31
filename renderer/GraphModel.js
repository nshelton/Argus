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
        
        // State management
        this.listeners = new Map(); // event -> [callbacks]
        this.history = []; // For undo/redo functionality
        this.maxHistorySize = options.maxHistorySize || 50;
        
        // Node/Edge ID generators
        this.nodeIdCounter = 0;
        this.edgeIdCounter = 0;
        
        // Configuration
        this.autoGenerateEdges = options.autoGenerateEdges !== false; // default true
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

        const node = {
            id: nodeData.id || this.generateNodeId(),
            label: nodeData.label || nodeData.name || 'Unnamed Node',
            type: nodeData.type || 'Concept',
            position: nodeData.position || { x: 0, y: 0, z: 0 },
            properties: nodeData.properties || {},
            metadata: {
                confidence: nodeData.confidence || 1.0,
                source: nodeData.source || 'manual',
                createdAt: new Date().toISOString(),
                ...nodeData.metadata
            }
        };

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

    // Load data from Ollama response
    loadFromOllamaResponse(ollamaData) {
        this.saveState(); // Save state before modification
        
        this.metadata.topic = ollamaData.topic;
        this.metadata.source = 'ollama';
        this.metadata.createdAt = new Date().toISOString();
        
        // Add nodes from concepts
        const nodeMap = new Map();
        ollamaData.concepts.forEach(concept => {
            const node = this.addNode({
                label: concept.name,
                type: concept.type || 'Concept',
                properties: {
                    why: concept.why,
                    relation_to_topic: concept.relation_to_topic
                },
                metadata: {
                    confidence: concept.confidence,
                    source: 'ollama'
                }
            });
            nodeMap.set(concept.name, node.id);
        });

        // Auto-generate edges based on relationships and confidence
        if (this.autoGenerateEdges) {
            this.generateEdgesFromConcepts(ollamaData.concepts, nodeMap);
        }

        this.updateLastModified();
        this.emit(this.eventTypes.GRAPH_LOADED, { source: 'ollama', data: ollamaData });
    }

    generateEdgesFromConcepts(concepts, nodeMap) {
        // Create edges between concepts based on their relationships and confidence
        const topicNodeId = this.findOrCreateTopicNode();
        
        concepts.forEach(concept => {
            const nodeId = nodeMap.get(concept.name);
            if (!nodeId) return;

            // Connect high-confidence concepts to topic
            if (concept.confidence > 0.7 && topicNodeId) {
                this.addEdge({
                    source: topicNodeId,
                    target: nodeId,
                    label: concept.relation_to_topic || 'related',
                    weight: concept.confidence,
                    metadata: { source: 'auto-generated' }
                });
            }

            // Connect similar concepts to each other
            concepts.forEach(otherConcept => {
                if (concept.name === otherConcept.name) return;
                
                const otherNodeId = nodeMap.get(otherConcept.name);
                if (!otherNodeId) return;

                // Connect concepts with similar relationships or high mutual confidence
                const shouldConnect = (
                    concept.relation_to_topic === otherConcept.relation_to_topic &&
                    concept.confidence > 0.6 && otherConcept.confidence > 0.6
                ) || (
                    concept.confidence > 0.8 && otherConcept.confidence > 0.8
                );

                if (shouldConnect && !this.edgeExists(nodeId, otherNodeId)) {
                    this.addEdge({
                        source: nodeId,
                        target: otherNodeId,
                        label: 'related',
                        weight: (concept.confidence + otherConcept.confidence) / 2,
                        metadata: { source: 'auto-generated' }
                    });
                }
            });
        });
    }

    findOrCreateTopicNode() {
        if (!this.metadata.topic) return null;

        // Look for existing topic node
        for (const [id, node] of this.nodes) {
            if (node.label.toLowerCase() === this.metadata.topic.toLowerCase()) {
                return id;
            }
        }

        // Create topic node if it doesn't exist
        const topicNode = this.addNode({
            label: this.metadata.topic,
            type: 'Topic',
            metadata: { source: 'auto-generated', isTopicNode: true }
        });

        return topicNode.id;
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

    // Import data
    import(data) {
        this.saveState(); // Save state before import
        
        this.clear();
        
        // Import nodes
        data.nodes.forEach(nodeData => {
            this.addNode(nodeData);
        });
        
        // Import edges
        data.edges.forEach(edgeData => {
            this.addEdge(edgeData);
        });
        
        this.metadata = { ...data.metadata };
        this.emit(this.eventTypes.GRAPH_LOADED, { source: 'import', data });
    }

    // LocalStorage persistence methods
    saveToLocalStorage(key = 'argus_graph_model') {
        try {
            const data = this.export();
            // Add additional persistence metadata
            const persistenceData = {
                ...data,
                version: '1.0',
                savedAt: new Date().toISOString(),
                nodeIdCounter: this.nodeIdCounter,
                edgeIdCounter: this.edgeIdCounter
            };
            
            localStorage.setItem(key, JSON.stringify(persistenceData));
            this.emit(this.eventTypes.METADATA_UPDATED, { 
                metadata: { ...this.metadata, lastSaved: persistenceData.savedAt } 
            });
            
            console.log('Graph saved to localStorage:', key);
            return true;
        } catch (error) {
            console.error('Failed to save graph to localStorage:', error);
            return false;
        }
    }

    loadFromLocalStorage(key = 'argus_graph_model') {
        try {
            const storedData = localStorage.getItem(key);
            if (!storedData) {
                console.log('No saved graph found in localStorage');
                return false;
            }

            const persistenceData = JSON.parse(storedData);
            
            // Validate data structure
            if (!persistenceData.nodes || !persistenceData.edges || !persistenceData.metadata) {
                console.warn('Invalid graph data structure in localStorage');
                return false;
            }

            // Restore ID counters to prevent ID conflicts
            this.nodeIdCounter = persistenceData.nodeIdCounter || 0;
            this.edgeIdCounter = persistenceData.edgeIdCounter || 0;

            // Import the data
            this.import({
                nodes: persistenceData.nodes,
                edges: persistenceData.edges,
                metadata: {
                    ...persistenceData.metadata,
                    lastLoaded: new Date().toISOString()
                }
            });

            console.log('Graph loaded from localStorage:', key);
            return true;
        } catch (error) {
            console.error('Failed to load graph from localStorage:', error);
            return false;
        }
    }

    // Auto-save functionality
    enableAutoSave(interval = 30000, key = 'argus_graph_model') { // Default: 30 seconds
        if (this.autoSaveInterval) {
            clearInterval(this.autoSaveInterval);
        }

        this.autoSaveKey = key;
        this.autoSaveInterval = setInterval(() => {
            if (this.hasUnsavedChanges()) {
                this.saveToLocalStorage(key);
            }
        }, interval);

        // Also save on significant events
        const autoSaveEvents = [
            this.eventTypes.NODE_ADDED,
            this.eventTypes.NODE_REMOVED,
            this.eventTypes.NODE_UPDATED,
            this.eventTypes.EDGE_ADDED,
            this.eventTypes.EDGE_REMOVED,
            this.eventTypes.GRAPH_LOADED,
            this.eventTypes.GRAPH_CLEARED
        ];

        autoSaveEvents.forEach(eventType => {
            this.addEventListener(eventType, () => {
                // Debounce auto-save to prevent excessive saves
                clearTimeout(this.autoSaveTimeout);
                this.autoSaveTimeout = setTimeout(() => {
                    this.saveToLocalStorage(key);
                }, 1000); // Wait 1 second after last change
            });
        });

        console.log('Auto-save enabled with interval:', interval);
    }

    disableAutoSave() {
        if (this.autoSaveInterval) {
            clearInterval(this.autoSaveInterval);
            this.autoSaveInterval = null;
        }
        if (this.autoSaveTimeout) {
            clearTimeout(this.autoSaveTimeout);
            this.autoSaveTimeout = null;
        }
        console.log('Auto-save disabled');
    }

    hasUnsavedChanges() {
        // Simple check: compare current lastModified with last saved time
        try {
            const stored = localStorage.getItem(this.autoSaveKey || 'argus_graph_model');
            if (!stored) return true;
            
            const storedData = JSON.parse(stored);
            return this.metadata.lastModified !== storedData.metadata?.lastModified;
        } catch {
            return true;
        }
    }

    // Clear localStorage data
    clearLocalStorage(key = 'argus_graph_model') {
        try {
            localStorage.removeItem(key);
            console.log('Cleared localStorage:', key);
            return true;
        } catch (error) {
            console.error('Failed to clear localStorage:', error);
            return false;
        }
    }

    // Get available saved graphs (if using multiple keys)
    getAvailableSavedGraphs() {
        const savedGraphs = [];
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith('argus_graph_model')) {
                try {
                    const data = JSON.parse(localStorage.getItem(key));
                    if (data.metadata && data.nodes) {
                        savedGraphs.push({
                            key,
                            topic: data.metadata.topic,
                            savedAt: data.savedAt,
                            nodeCount: data.nodes.length,
                            edgeCount: data.edges.length
                        });
                    }
                } catch (error) {
                    console.warn(`Invalid graph data in localStorage key: ${key}`);
                }
            }
        }
        return savedGraphs.sort((a, b) => new Date(b.savedAt) - new Date(a.savedAt));
    }
}
