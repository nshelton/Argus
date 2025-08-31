class ControlsManager {
    constructor(forceLayout, model, containerId, ollamaHandler = null) {
        this.forceLayout = forceLayout;
        this.model = model;
        this.container = document.getElementById(containerId);
        this.controls = new Map();
        this.ollamaHandler = ollamaHandler;
        this.ollamaInputSection = null;
        this.init();
    }

    init() {
        if (!this.container) {
            console.error('ControlsManager: Container not found');
            return;
        }

        this.createControlsSection();
    
        
        // Set up Ollama controls if handler is provided
        if (this.ollamaHandler) {
            this.setupOllamaControls();
            this.monitorOllamaConnection();
        }

        this.setupPhysicsControls();
    }

    createControlsSection() {
        // Create the physics controls section
        const controlsSection = document.createElement('div');
        controlsSection.id = 'physics-controls';
        controlsSection.innerHTML = `
            <div id="controls-container"></div>
        `;

        // Insert before the stats section
        const statsSection = this.container.querySelector('#debug-stats');
        if (statsSection) {
            this.container.insertBefore(controlsSection, statsSection);
        } else {
            this.container.appendChild(controlsSection);
        }

        this.controlsContainer = document.getElementById('controls-container');
    }

    setupOllamaControls() {
        // Create Ollama input section
        const ollamaSection = document.createElement('div');
        ollamaSection.id = 'ollama-controls';
        ollamaSection.className = 'control-group';
        ollamaSection.style.display = 'none'; // Hidden by default
        
        ollamaSection.innerHTML = `
            <div class="control-label">
                <span class="control-name">Generate Graph</span>
                <span class="control-value" id="ollama-status">Disconnected</span>
            </div>
            <div style="display: flex; gap: 5px; margin-top: 5px;">
                <input type="text" 
                       id="ollama-input" 
                       placeholder="Enter concept to explore..."
                       class="ollama-input"
                       style="flex: 1; padding: 5px; border: 1px solid #555; background: #333; color: #fff; border-radius: 3px; font-family: 'IBM Plex Mono', monospace; font-size: 11px;">
                <button id="ollama-submit" 
                        class="control-button"
                        style="padding: 5px 10px; white-space: nowrap;">
                    Generate
                </button>
            </div>
        `;

        this.controlsContainer.appendChild(ollamaSection);
        this.ollamaInputSection = ollamaSection;

        // Set up event handlers
        const input = document.getElementById('ollama-input');
        const submitButton = document.getElementById('ollama-submit');
        
        const handleSubmit = async () => {
            const inputValue = input.value.trim();
            if (!inputValue) return;
            
            submitButton.disabled = true;
            submitButton.innerHTML = 'Generating...';
            
            try {
                // Call the ThreeScene method to generate nodes
                if (window.threeScene && window.threeScene.generateNodesFromInput) {
                    await window.threeScene.generateNodesFromInput(inputValue);
                    input.value = ''; // Clear input on success
                }
            } catch (error) {
                console.error('Error generating nodes:', error);
            } finally {
                submitButton.disabled = false;
                submitButton.innerHTML = 'Generate';
            }
        };

        submitButton.addEventListener('click', handleSubmit);
        
        // Handle Enter key in input
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                handleSubmit();
            }
        });
    }

    monitorOllamaConnection() {
        // Check connection status periodically
        const checkConnection = () => {
            if (!this.ollamaHandler || !this.ollamaInputSection) return;
            
            const status = this.ollamaHandler.getConnectionStatus();
            const statusElement = document.getElementById('ollama-status');
            const inputElement = document.getElementById('ollama-input');
            const submitButton = document.getElementById('ollama-submit');
            
            if (status.connected) {
                this.ollamaInputSection.style.display = 'block';
                statusElement.textContent = 'Connected';
                statusElement.style.color = '#4CAF50';
                inputElement.disabled = false;
                submitButton.disabled = false;
            } else {
                this.ollamaInputSection.style.display = 'none';
                statusElement.textContent = `Connecting... (${status.retries}/${status.maxRetries})`;
                statusElement.style.color = '#ff9800';
                if (inputElement) inputElement.disabled = true;
                if (submitButton) submitButton.disabled = true;
            }
        };

        // Initial check
        checkConnection();
        
        // Check every 2 seconds
        this.ollamaConnectionMonitor = setInterval(checkConnection, 2000);
    }

    setupPhysicsControls() {
        // Pause/Resume Button
        const pauseButton = document.createElement('button');
        pauseButton.className = 'control-button';
        pauseButton.innerHTML = 'Pause';
        pauseButton.onclick = () => {
            if (this.forceLayout.isRunning) {
                this.forceLayout.isRunning = false;
                pauseButton.innerHTML = 'Resume';
            } else {
                this.forceLayout.isRunning = true;
                pauseButton.innerHTML = 'Pause';
            }
        };

        const clearButton = document.createElement('button');
        clearButton.className = 'control-button';
        clearButton.innerHTML = 'Clear';
        clearButton.onclick = () => {
            this.model.clear();
        };

        const shakeButton = document.createElement('button');
        shakeButton.className = 'control-button';
        shakeButton.innerHTML = 'Shake';
        shakeButton.onclick = () => {
            this.forceLayout.shake();
        };

        // 2D Mode Toggle Button
        const mode2DButton = document.createElement('button');
        mode2DButton.className = 'control-button';
        mode2DButton.innerHTML = this.forceLayout.is2D() ? '3D Mode' : '2D Mode';
        mode2DButton.onclick = () => {
            const current2DMode = this.forceLayout.is2D();
            this.forceLayout.set2DMode(!current2DMode);
            mode2DButton.innerHTML = this.forceLayout.is2D() ? '3D Mode' : '2D Mode';
            
            // Optional: Add visual feedback
            mode2DButton.style.backgroundColor = this.forceLayout.is2D() ? '#4CAF50' : '';
        };
        
        // Set initial button appearance
        mode2DButton.style.backgroundColor = this.forceLayout.is2D() ? '#4CAF50' : '';

        const buttonContainer = document.createElement('div');
        buttonContainer.className = 'control-group';
        buttonContainer.appendChild(pauseButton);
        buttonContainer.appendChild(shakeButton);
        buttonContainer.appendChild(mode2DButton);
        buttonContainer.appendChild(clearButton);
        this.controlsContainer.appendChild(buttonContainer);
        // Repulsion Strength
        this.createSlider('Repulsion', 1, 100, this.forceLayout.repulsionStrength, 1, (value) => {
            this.forceLayout.setRepulsionStrength(value);
        });

        // Attraction Strength  
        this.createSlider('Attraction', 1, 100, this.forceLayout.attractionStrength, 0.1, (value) => {
            this.forceLayout.setAttractionStrength(value);
        });

        // Dampening
        this.createSlider('Dampening', 0.8, 1.0, this.forceLayout.dampening, 0.01, (value) => {
            this.forceLayout.setDampening(value);
        });

        // Max Velocity
        this.createSlider('Max Velocity', 0.5, 5.0, this.forceLayout.maxVelocity, 0.1, (value) => {
            this.forceLayout.setMaxVelocity(value);
        });
    }

    createSlider(name, min, max, value, step, callback) {
        const sliderId = `slider-${name.toLowerCase().replace(/\s+/g, '-')}`;
        const valueId = `value-${name.toLowerCase().replace(/\s+/g, '-')}`;

        const sliderContainer = document.createElement('div');
        sliderContainer.className = 'control-group';
        sliderContainer.innerHTML = `
            <div class="control-label">
                <span class="control-name">${name}</span>
                <span class="control-value" id="${valueId}">${value}</span>
            </div>
            <input type="range" 
                   id="${sliderId}" 
                   min="${min}" 
                   max="${max}" 
                   value="${value}" 
                   step="${step}"
                   class="control-slider">
        `;

        this.controlsContainer.appendChild(sliderContainer);

        // Get references to the slider and value display
        const slider = document.getElementById(sliderId);
        const valueDisplay = document.getElementById(valueId);

        // Store control reference
        this.controls.set(name, {
            slider: slider,
            valueDisplay: valueDisplay,
            callback: callback
        });

        // Add event listener
        slider.addEventListener('input', (e) => {
            const newValue = parseFloat(e.target.value);
            valueDisplay.textContent = newValue;
            callback(newValue);
        });

        return slider;
    }

    updateValue(name, value) {
        const control = this.controls.get(name);
        if (control) {
            control.slider.value = value;
            control.valueDisplay.textContent = value;
        }
    }

    destroy() {
        // Clean up connection monitor
        if (this.ollamaConnectionMonitor) {
            clearInterval(this.ollamaConnectionMonitor);
        }
        
        // Clean up event listeners and remove controls section
        this.controls.clear();
        const controlsSection = document.getElementById('physics-controls');
        if (controlsSection) {
            controlsSection.remove();
        }
    }
}
