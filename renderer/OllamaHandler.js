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
        
        // Ollama client
        this.ollama = null;
        
        // Initialize libraries
        this.initializeLibraries();
        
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

    initializeLibraries() {
        try {
            this.log('Initializing libraries...', 'info');
            
            // Initialize Ollama client
            const { Ollama } = require('ollama');
            this.ollama = new Ollama({ 
                host: this.baseUrl 
            });
            
            // Initialize Zod
            const { z } = require('zod');
            const { zodToJsonSchema } = require('zod-to-json-schema');
            
            this.z = z;
            this.zodToJsonSchema = zodToJsonSchema;
            this.zodInitialized = true;
            
            this.log('Libraries initialized successfully', 'info');
        } catch (error) {
            this.log(`Failed to initialize libraries: ${error.message}`, 'error');
            this.log('Make sure to install: npm install ollama zod zod-to-json-schema', 'info');
        }
    }

    async checkConnection() {
        try {
            if (!this.ollama) {
                throw new Error('Ollama client not initialized');
            }

            // Use ollama.list() to check connection and get available models
            const response = await this.ollama.list();
            const models = response.models || [];
            const modelNames = models.map(model => model.name);
            
            if (this.logger) {
                this.logger.info('Connected to Ollama successfully');
                this.logger.info(`Available models:\n  - ${modelNames.join('\n  - ')}`);
            }
            
            this.isConnected = true;
            this.currentRetries = 0;
            this.log('Connected to Ollama successfully', 'info');
            return true;
            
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

    // Create schema for structured graph generation
    createGraphNodeSchema() {
        if (!this.zodInitialized || !this.z) {
            throw new Error('Zod not initialized. Please check that zod and zod-to-json-schema are installed.');
        }

        const ConceptSchema = this.z.object({
            name: this.z.string().describe('Canonical short name of the concept'),
            // type: this.z.enum(['Person', 'Place', 'Organization', 'Theory', 'Method', 'Tool', 'Dataset', 'Metric', 'Event', 'Concept', 'Other']).describe('Type of concept'),
            why: this.z.string().max(100).describe('Brief explanation (≤ 15 words)'),
            confidence: this.z.number().min(0).max(1).describe('Confidence level from 0 to 1')
        });

        const GraphDataSchema = this.z.object({
            topic: this.z.string().describe('The main topic being explored'),
            concepts: this.z.array(ConceptSchema).max(10).describe('Array of related concepts')
        });

        return GraphDataSchema;
    }

    async generateGraphNodes(inputString, model = 'gemma3:1b') {
        if (!this.isConnected) {
            throw new Error('Not connected to Ollama');
        }

        if (!this.zodInitialized || !this.ollama) {
            throw new Error('Libraries not initialized. Please check that ollama and zod are installed.');
        }

        this.log(`Generating graph nodes for "${inputString}" with model ${model}`, 'info');

        try {
            // Create the schema for structured output
            const GraphDataSchema = this.createGraphNodeSchema();
            const jsonSchema = this.zodToJsonSchema(GraphDataSchema);

            const prompt = `System: You are a careful ontology builder. You list only well-known concepts and abstain when unsure.

Topic: ${inputString}

Return up to 10 related concepts with:
• name (canonical short name)
• why (≤ 15 words)
• confidence (0–1)

Rules: No duplicates. No obscure trivia. If unsure, omit.a

Output must be valid JSON matching the required schema.`;

            // Start timing the request
            const requestStartTime = performance.now();

            // Use ollama.generate with format for structured output
            const response = await this.ollama.generate({
                model: model,
                prompt: prompt,
                format: jsonSchema,
                stream: false,
                options: {
                    temperature: 0.1
                }
            });

            // Calculate request duration
            const requestEndTime = performance.now();
            const requestDuration = (requestEndTime - requestStartTime)/1000;
            
            this.log(`Request completed in ${requestDuration.toFixed(2)}s`, 'debug');

            // Parse and validate the response
            try {
                const parsedContent = JSON.parse(response.response);
                const validatedGraphData = GraphDataSchema.parse(parsedContent);
                
                this.log(`Successfully generated ${validatedGraphData.concepts.length} concepts for topic: ${validatedGraphData.topic}`, 'info');
                
                console.log(validatedGraphData);
                return validatedGraphData;

            } catch (parseError) {
                this.log(`Failed to parse or validate response: ${parseError.message}`, 'error');
                this.log(`Raw response: ${response.response}`, 'debug');
                throw new Error(`Generated invalid response: ${parseError.message}`);
            }

        } catch (error) {
            this.log(`Error generating graph nodes: ${error.message}`, 'error');
            throw error;
        }
    }

    // Method for custom schemas with the chat API
    async generateWithCustomSchema(inputString, schema, prompt, model = 'gemma2:2b') {
        if (!this.isConnected) {
            throw new Error('Not connected to Ollama');
        }

        if (!this.zodInitialized || !this.ollama) {
            throw new Error('Libraries not initialized');
        }

        try {
            const jsonSchema = this.zodToJsonSchema(schema);

            const messages = [{
                role: 'user',
                content: prompt || inputString
            }];

            const response = await this.ollama.chat({
                model: model,
                messages: messages,
                format: jsonSchema,
                stream: false,
                options: {
                    temperature: 0.1
                }
            });

            const parsedContent = JSON.parse(response.message.content);
            const validatedData = schema.parse(parsedContent);
            
            return validatedData;

        } catch (error) {
            this.log(`Error generating with custom schema: ${error.message}`, 'error');
            throw error;
        }
    }

    // Check if libraries are ready for use
    isZodReady() {
        return this.zodInitialized;
    }

    isOllamaReady() {
        return this.ollama !== null;
    }

    async getAvailableModels() {
        if (!this.isConnected || !this.ollama) {
            throw new Error('Not connected to Ollama');
        }

        try {
            const response = await this.ollama.list();
            return response.models || [];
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
            zodReady: this.zodInitialized,
            ollamaReady: this.ollama !== null
        };
    }

    // Clean up method
    destroy() {
        this.stopConnectionMonitoring();
        this.log('OllamaHandler destroyed', 'info');
    }
}