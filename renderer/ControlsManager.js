class ControlsManager {
    constructor(forceLayout, containerId) {
        this.forceLayout = forceLayout;
        this.container = document.getElementById(containerId);
        this.controls = new Map();
        this.init();
    }

    init() {
        if (!this.container) {
            console.error('ControlsManager: Container not found');
            return;
        }

        this.createControlsSection();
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

        const shakeButton = document.createElement('button');
        shakeButton.className = 'control-button';
        shakeButton.innerHTML = 'Shake';
        shakeButton.onclick = () => {
            this.forceLayout.shake();
        };
        

        const buttonContainer = document.createElement('div');
        buttonContainer.className = 'control-group';
        buttonContainer.appendChild(pauseButton);
        buttonContainer.appendChild(shakeButton);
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
        // Clean up event listeners and remove controls section
        this.controls.clear();
        const controlsSection = document.getElementById('physics-controls');
        if (controlsSection) {
            controlsSection.remove();
        }
    }
}
