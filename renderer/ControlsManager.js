class ControlsManager {
    constructor(forceLayout, model, containerId, logger) {
        this.forceLayout = forceLayout;
        this.model = model;
        this.logger = logger;
        this.container = document.getElementById(containerId);
        this.controls = new Map();
        this.queryInputSection = null;
        this.init();
    }

    init() {
        if (!this.container) {
            console.error('ControlsManager: Container not found');
            return;
        }

        this.createControlsSection();

        this.setupQueryControls();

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

    setupQueryControls() {
        // Create query input section
        const querySection = document.createElement('div');
        querySection.id = 'query-controls';
        querySection.className = 'control-group';
        querySection.style.display = 'block'; // Show by default

        querySection.innerHTML = `
            <div class="control-label">
                <span class="control-name">Generate Graph</span>
            </div>
            <div style="display: flex; gap: 5px; margin-top: 5px;">
                <input type="text" 
                       id="query-input" 
                       placeholder="Enter concept to explore..."
                       class="query-input"
                       style="flex: 1; padding: 5px; border: 1px solid #555; background: #333; color: #fff; border-radius: 3px; font-family: 'IBM Plex Mono', monospace; font-size: 11px;">
                <button id="query-submit" 
                        class="control-button"
                        style="padding: 5px 10px; white-space: nowrap;">
                    Generate
                </button>
            </div>
        `;

        this.controlsContainer.appendChild(querySection);
        this.queryInputSection = querySection;

        // Set up event handlers
        const input = document.getElementById('query-input');
        const submitButton = document.getElementById('query-submit');

        const handleSubmit = async () => {
            const inputValue = input.value.trim();
            if (!inputValue) return;

            this.logger.info(`Submitting query: ${inputValue}`);

            try {
                fetch(`http://127.0.0.1:5050/api/data?value=${encodeURIComponent(inputValue)}`, {
                    method: 'GET',
                    headers: {
                        'Content-Type': 'application/json'
                    }
                })
                .then(res => res.json())
                .then(({ success, data }) => {
                  if (success) {
                    this.logger.info(`Received data: ${data}`);
                    this.model.import(data);
                  } else {
                    this.logger.info(`error receiving data`);

                  }
                });

            } catch (error) {
                console.error('Error processing query with backend:', error);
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
        if (this.queryConnectionMonitor) {
            clearInterval(this.queryConnectionMonitor);
        }

        // Clean up event listeners and remove controls section
        this.controls.clear();
        const controlsSection = document.getElementById('physics-controls');
        if (controlsSection) {
            controlsSection.remove();
        }
    }
}
