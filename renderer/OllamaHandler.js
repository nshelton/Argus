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
                this.logger.info('Connected to Ollama successfully');
                this.logger.info(`Available models\n${modelNames.join('\n  - ')}`);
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
        // Only start monitoring if not connected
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

    async generateGraphNodes(inputString, model = 'llama3.2') {

        this.logger.info(`Generating graph nodes for ${inputString} with model ${model}`);
     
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
            maxRetries: this.maxRetries
        };
    }

    // Clean up method
    destroy() {
        this.stopConnectionMonitoring();
        this.log('OllamaHandler destroyed', 'info');
    }
}