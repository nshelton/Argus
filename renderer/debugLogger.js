class DebugLogger {
    constructor() {
        this.maxLogs = 100;
        this.logsContainer = document.getElementById('debug-logs');
        this.statsContainer = document.getElementById('stats-container');
        this.statElements = new Map(); // Track created stat elements
        
        this.setupInputHandler();
    }

    formatTimestamp() {
        const now = new Date();
        return `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}.${now.getMilliseconds().toString().padStart(3, '0')}`;
    }

    addLogEntry(message, level = 'info') {
        if (!this.logsContainer) return;

        const logEntry = document.createElement('div');
        logEntry.className = `log-entry log-${level}`;
        
        logEntry.innerHTML = `
            <span class="log-timestamp">[${this.formatTimestamp()}]</span> ${message}
        `;

        this.logsContainer.appendChild(logEntry);

        // Limit number of logs
        const entries = this.logsContainer.querySelectorAll('.log-entry');
        if (entries.length > this.maxLogs) {
            entries[0].remove();
        }

        // Auto-scroll to bottom
        this.logsContainer.scrollTop = this.logsContainer.scrollHeight;
    }

    info(message) {
        this.addLogEntry(message, 'info');
    }

    warn(message) {
        this.addLogEntry(message, 'warn');
    }

    error(message) {
        this.addLogEntry(message, 'error');
    }

    debug(message) {
        this.addLogEntry(message, 'debug');
    }

    updateStat(key, value) {
        // Check if stat element already exists
        if (!this.statElements.has(key)) {
            // Create new stat line
            const statLine = document.createElement('div');
            statLine.className = 'stat-line';
            
            const label = document.createElement('span');
            label.className = 'stat-label';
            label.textContent = `${key}:`;
            
            const valueSpan = document.createElement('span');
            valueSpan.className = 'stat-value';
            valueSpan.textContent = '0';
            
            statLine.appendChild(label);
            statLine.appendChild(valueSpan);
            
            if (this.statsContainer) {
                this.statsContainer.appendChild(statLine);
            }
            
            // Store reference to the value element
            this.statElements.set(key, valueSpan);
        }
        
        // Update the value
        const element = this.statElements.get(key);
        if (element) {
            element.textContent = typeof value === 'number' ? value.toFixed(2) : value.toString();
        }
    }

    clear() {
        if (this.logsContainer) {
            this.logsContainer.innerHTML = '';
        }
    }

    setupInputHandler() {
        const input = document.getElementById('debug-text-input');
        const button = document.getElementById('debug-go-button');
        
        const handleInput = () => {
            const value = input.value.trim().toLowerCase();
            if (value) {
                this.processCommand(value);
                input.value = ''; // Clear the input
            }
        };

        // Handle button click
        if (button) {
            button.addEventListener('click', handleInput);
        }

        // Handle Enter key press
        if (input) {
            input.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') {
                    handleInput();
                }
            });
        }
    }

    processCommand(command) {
        this.info(`Command: "${command}"`);
        
        // Make commands available to the scene via a global callback
        if (window.sceneCommandHandler) {
            window.sceneCommandHandler(command);
        } else {
            this.warn('Scene command handler not available');
        }
    }
}