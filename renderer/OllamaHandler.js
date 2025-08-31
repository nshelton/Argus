// Add these imports at the top if using ES modules, or require statements for CommonJS
// Since you're using CommonJS, you'll need:
// const { z } = require('zod');
// const { zodToJsonSchema } = require('zod-to-json-schema');

class OllamaHandler {
    constructor(options = {}) {
        // Configuration
        this.host = options.host || 'localhost';
        this.port = options.port || 11434;
        this.baseUrl = `http://${this.host}:${this.port}`;
        
        // Connection state
        this.isConnected = false;
        this.connectionCheckInterval = null;
        this.retryInterval = options.retryInterval || 1000; // 1 second
        this.maxRetries = options.maxRetries || 5;
        this.currentRetries = 0;
        
        // Logging
        this.logger = options.logger || null;
        
        // Zod initialization state
        this.z = null;
        this.zodToJsonSchema = null;
        this.zodInitialized = false;
        
        // Initialize Zod synchronously since we're using CommonJS
        this.initializeZod();
        
        // Initialize connection check
        this.checkConnection();
        this.startConnectionMonitoring();
        
        this.log('OllamaHandler initialized', 'info');
    }

    log(message, level = 'info') {
        if (this.logger) {
            this.logger.addLogEntry(`[Ollama] ${message}`, level);
        } else {
            console.log(`[Ollama] ${message}`);
        }
    }

    initializeZod() {
        try {
            this.log('Initializing Zod...', 'info');
            
            // Use CommonJS require instead of dynamic import
            const { z } = require('zod');
            const { zodToJsonSchema } = require('zod-to-json-schema');
            
            this.z = z;
            this.zodToJsonSchema = zodToJsonSchema;
            this.zodInitialized = true;
            
            this.log('Zod initialized successfully', 'info');
        } catch (error) {
            this.log(`Failed to initialize Zod: ${error.message}`, 'error');
            this.log('Make sure to install zod and zod-to-json-schema: npm install zod zod-to-json-schema', 'info');
        }
    }

    async ensureZodReady() {
        if (this.zodInitialized) {
            return;
        }
        
        if (!this.zodInitialized) {
            this.initializeZod();
        }
        
        if (!this.zodInitialized) {
            throw new Error('Failed to initialize Zod');
        }
    }

    async checkConnection() {
        try {
            const response = await this.makeRequest('/api/tags', 'GET');
            if (response.ok) {
                const responseData = await response.json();
                const models = responseData.models;
                var modelNames = [];
                for (const model of models) {
                    modelNames.push(model.name);
                }
                if (this.logger) {
                    this.logger.info('Connected to Ollama successfully');
                    this.logger.info(`Available models:\n  - ${modelNames.join('\n  - ')}`);
                }
                this.isConnected = true;
                this.currentRetries = 0;
                this.log('Connected to Ollama successfully', 'info');
                return true;
            } else {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }
        } catch (error) {
            this.isConnected = false;
            this.currentRetries++;
            this.log(`Connection failed: ${error.message} (attempt ${this.currentRetries}/${this.maxRetries})`, 'warn');
            return false;
        }
    }

    startConnectionMonitoring() {
        if (this.connectionCheckInterval) {
            clearInterval(this.connectionCheckInterval);
        }
        
        this.connectionCheckInterval = setInterval(async () => {
            if (!this.isConnected && this.currentRetries < this.maxRetries) {
                await this.checkConnection();
            } else if (this.currentRetries >= this.maxRetries) {
                this.log(`Max retries (${this.maxRetries}) reached. Stopping connection attempts.`, 'error');
                this.stopConnectionMonitoring();
            }
        }, this.retryInterval);
    }

    stopConnectionMonitoring() {
        if (this.connectionCheckInterval) {
            clearInterval(this.connectionCheckInterval);
            this.connectionCheckInterval = null;
        }
    }

    async makeRequest(endpoint, method = 'GET', body = null) {
        const url = `${this.baseUrl}${endpoint}`;
        
        const options = {
            method: method,
            headers: {
                'Content-Type': 'application/json',
            }
        };
        
        if (body) {
            options.body = JSON.stringify(body);
        }

        return fetch(url, options);
    }

    // Define schemas for graph node generation
    createGraphNodeSchema() {
        if (!this.zodInitialized || !this.z) {
            throw new Error('Zod not initialized. Please check that zod and zod-to-json-schema are installed.');
        }

        const NodeSchema = this.z.object({
            id: this.z.string().describe('Unique identifier for the node'),
            label: this.z.string().describe('Display label for the node'),
            type: this.z.string().describe('Type of node (character, location, concept, etc.)'),
            description: this.z.string().optional().describe('Optional description of the node'),
            properties: this.z.record(this.z.any()).optional().describe('Additional properties')
        });

        const EdgeSchema = this.z.object({
            source: this.z.string().describe('Source node ID'),
            target: this.z.string().describe('Target node ID'),
            label: this.z.string().optional().describe('Relationship label'),
            weight: this.z.number().min(0).max(1).default(0.5).describe('Edge weight for layout')
        });

        const GraphDataSchema = this.z.object({
            nodes: this.z.array(NodeSchema).describe('Array of graph nodes'),
            edges: this.z.array(EdgeSchema).describe('Array of graph edges')
        });

        return GraphDataSchema;
    }

    async generateGraphNodes(inputString, model = 'llama3.2') {
        if (!this.isConnected) {
            throw new Error('Not connected to Ollama');
        }

        if (!this.zodInitialized) {
            throw new Error('Zod not initialized. Please check that zod and zod-to-json-schema are installed.');
        }

        this.log(`Generating graph nodes for "${inputString}" with model ${model}`, 'info');

        try {
            // Create the schema
            const GraphDataSchema = this.createGraphNodeSchema();
            const jsonSchema = this.zodToJsonSchema(GraphDataSchema);

            // Prepare the prompt
            const messages = [{
                role: 'user',
                content: `Analyze the following text and extract entities and relationships to create a knowledge graph. 
                
Text: "${inputString}"

Please identify:
- Key entities (people, places, concepts, objects)
- Relationships between these entities
- Return the data as a structured graph with nodes and edges in JSON format.

Make sure each node has a unique ID and descriptive label. Edges should connect related nodes with appropriate relationship labels.`
            }];

            // Make the request to Ollama
            const requestBody = {
                model: model,
                messages: messages,
                format: jsonSchema,
                stream: false,
                options: {
                    temperature: 0.3 // Slightly more deterministic for structured output
                }
            };

            const response = await this.makeRequest('/api/chat', 'POST', requestBody);
            
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }

            const responseData = await response.json();
            
            // Parse and validate the response
            try {
                const parsedContent = JSON.parse(responseData.message.content);
                const validatedGraphData = GraphDataSchema.parse(parsedContent);
                
                this.log(`Successfully generated ${validatedGraphData.nodes.length} nodes and ${validatedGraphData.edges.length} edges`, 'info');
                return validatedGraphData;
                
            } catch (parseError) {
                this.log(`Failed to parse or validate response: ${parseError.message}`, 'error');
                this.log(`Raw response: ${responseData.message.content}`, 'debug');
                throw new Error(`Generated invalid response: ${parseError.message}`);
            }

        } catch (error) {
            this.log(`Error generating graph nodes: ${error.message}`, 'error');
            throw error;
        }
    }

    // Alternative method for custom schemas
    async generateWithCustomSchema(inputString, schema, prompt, model = 'llama3.2') {
        if (!this.isConnected) {
            throw new Error('Not connected to Ollama');
        }

        if (!this.zodInitialized) {
            throw new Error('Zod not initialized');
        }

        try {
            const jsonSchema = this.zodToJsonSchema(schema);

            const messages = [{
                role: 'user',
                content: prompt || inputString
            }];

            const requestBody = {
                model: model,
                messages: messages,
                format: jsonSchema,
                stream: false,
                options: {
                    temperature: 0.1
                }
            };

            const response = await this.makeRequest('/api/chat', 'POST', requestBody);
            
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }

            const responseData = await response.json();
            const parsedContent = JSON.parse(responseData.message.content);
            const validatedData = schema.parse(parsedContent);
            
            return validatedData;

        } catch (error) {
            this.log(`Error generating with custom schema: ${error.message}`, 'error');
            throw error;
        }
    }

    // Check if Zod is ready for use
    isZodReady() {
        return this.zodInitialized;
    }

    async getAvailableModels() {
        if (!this.isConnected) {
            throw new Error('Not connected to Ollama');
        }

        try {
            const response = await this.makeRequest('/api/tags', 'GET');
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }
            
            const data = await response.json();
            return data.models || [];
        } catch (error) {
            this.log(`Error fetching models: ${error.message}`, 'error');
            throw error;
        }
    }

    getConnectionStatus() {
        return {
            connected: this.isConnected,
            host: this.host,
            port: this.port,
            retries: this.currentRetries,
            maxRetries: this.maxRetries,
            zodReady: this.zodInitialized
        };
    }

    // Clean up method
    destroy() {
        this.stopConnectionMonitoring();
        this.log('OllamaHandler destroyed', 'info');
    }
}