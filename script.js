// ============================================
// EcoPulse - Environmental Data That Breathes
// Enhanced Dashboard JavaScript (MQTT WebSocket)
// ============================================

// Configuration
const CONFIG = {
    // MQTT Configuration
    mqttBroker: 'wss://q9ff1c91.ala.asia-southeast1.emqxsl.com:8084/mqtt',
    mqttUsername: 'ecopulse',
    mqttPassword: 'ecopulse',
    mqttStatusTopic: 'ecopulse/esp32_01/status',
    mqttCommandTopic: 'ecopulse/esp32_01/command',
    
    animationDuration: 400, // Animation duration in ms
    simulationMode: false, // Start in live mode (changed from simulation)
    simulationSpeed: 1, // 1x = normal speed
    reconnectInterval: 5000, // Reconnect every 5 seconds if disconnected
};

// State Management
const state = {
    pumpMode: 0,  // 0=Auto, 1=On, 2=Off
    lightMode: 0, // 0=Auto, 1=On, 2=Off
    lastUpdate: null,
    connectionStatus: 'connecting',
    currentSection: 'overview',
    mqttClient: null,
    reconnectTimer: null,
    simulationData: {
        temp: { min: 18, max: 26, current: 22 },
        hum: { min: 40, max: 70, current: 55 },
        soil: { min: 300, max: 800, current: 500 },
        light_val: { min: 200, max: 800, current: 500 },
    },
    dataHistory: {
        temp: [],
        hum: [],
        soil: [],
        light_val: [],
    },
    data: {
        temp: null,
        hum: null,
        soil: null,
        light_val: null,
        tank: null,
        pump: null,
        bulb: null,
    }
};

// Thresholds for status indicators
const THRESHOLDS = {
    temp: { normal: [15, 30], warning: [10, 35] },
    hum: { normal: [30, 80], warning: [20, 90] },
    soil: { normal: [200, 900], warning: [100, 1000] },
    light_val: { normal: [100, 1000], warning: [50, 1200] },
};

// ============================================
// DOM Elements
// ============================================

const elements = {
    // Top bar
    modeIndicator: document.getElementById('modeIndicator'),
    modeText: document.getElementById('modeText'),
    connectionStatus: document.getElementById('connectionStatus'),
    connectionText: document.getElementById('connectionText'),
    timeDisplay: document.getElementById('timeDisplay'),
    
    // Sensor displays
    temp: document.getElementById('temp'),
    hum: document.getElementById('hum'),
    soil: document.getElementById('soil'),
    light: document.getElementById('light'),
    tank: document.getElementById('tank'),
    pumpState: document.getElementById('pumpState'),
    bulbState: document.getElementById('bulbState'),
    
    // Mode displays
    pumpModeText: document.getElementById('pumpModeText'),
    lightModeText: document.getElementById('lightModeText'),
    
    // Navigation
    navItems: document.querySelectorAll('.nav-item'),
    sections: document.querySelectorAll('.content-section'),
    
    // Charts
    tempHumidityChart: document.getElementById('tempHumidityChart'),
    soilChart: document.getElementById('soilChart'),
    lightChart: document.getElementById('lightChart'),
    
    // Logs
    logsContainer: document.getElementById('logsContainer'),
    
    // Simulation
    dataSpeed: document.getElementById('dataSpeed'),
    speedValue: document.getElementById('speedValue'),
    scenarioButtons: document.querySelectorAll('.scenario-btn'),
    dataModeRadios: document.querySelectorAll('input[name="dataMode"]'),
};

// ============================================
// MQTT Connection Management
// ============================================

/**
 * Initialize MQTT connection
 */
function initMQTT() {
    // Don't connect in simulation mode
    if (CONFIG.simulationMode) {
        updateConnectionStatus('connected');
        addLog('info', 'Running in simulation mode', 'System');
        return;
    }

    // Clear any existing reconnect timer
    if (state.reconnectTimer) {
        clearTimeout(state.reconnectTimer);
        state.reconnectTimer = null;
    }

    updateConnectionStatus('connecting');
    addLog('info', 'Connecting to MQTT broker...', 'MQTT');

    try {
        // Create MQTT client
        const clientId = 'ecopulse_dashboard_' + Math.random().toString(16).substr(2, 8);
        
        state.mqttClient = mqtt.connect(CONFIG.mqttBroker, {
            clientId: clientId,
            username: CONFIG.mqttUsername,
            password: CONFIG.mqttPassword,
            clean: true,
            reconnectPeriod: 0, // We handle reconnection manually
            connectTimeout: 10000,
            keepalive: 60,
        });

        // Connection successful
        state.mqttClient.on('connect', () => {
            console.log('MQTT connected');
            
            // Stop simulation immediately when MQTT connects
            stopSimulation();
            CONFIG.simulationMode = false;
            updateModeIndicator('live');
            addLog('info', 'Switched to live mode - simulation stopped', 'MQTT');
            
            updateConnectionStatus('connected');
            addLog('success', 'MQTT broker connected', 'MQTT');

            // Subscribe to status topic
            state.mqttClient.subscribe(CONFIG.mqttStatusTopic, { qos: 1 }, (err) => {
                if (err) {
                    console.error('MQTT subscription error:', err);
                    addLog('error', `Failed to subscribe to ${CONFIG.mqttStatusTopic}`, 'MQTT');
                } else {
                    addLog('success', `Subscribed to ${CONFIG.mqttStatusTopic}`, 'MQTT');
                }
            });
        });

        // Handle incoming messages
        state.mqttClient.on('message', (topic, message) => {
            if (topic === CONFIG.mqttStatusTopic) {
                try {
                    const data = JSON.parse(message.toString());
                    handleMQTTMessage(data);
                } catch (error) {
                    console.error('Error parsing MQTT message:', error);
                    addLog('error', 'Failed to parse sensor data', 'MQTT');
                }
            }
        });

        // Connection closed
        state.mqttClient.on('close', () => {
            console.log('MQTT connection closed');
            updateConnectionStatus('disconnected');
            addLog('warning', 'MQTT connection closed', 'MQTT');
            scheduleReconnect();
        });

        // Connection error
        state.mqttClient.on('error', (error) => {
            console.error('MQTT error:', error);
            updateConnectionStatus('disconnected');
            addLog('error', `MQTT error: ${error.message}`, 'MQTT');
            scheduleReconnect();
        });

        // Offline event
        state.mqttClient.on('offline', () => {
            console.log('MQTT offline');
            updateConnectionStatus('disconnected');
            addLog('warning', 'MQTT connection offline', 'MQTT');
        });

    } catch (error) {
        console.error('Failed to initialize MQTT:', error);
        updateConnectionStatus('disconnected');
        addLog('error', `Failed to initialize MQTT: ${error.message}`, 'MQTT');
        scheduleReconnect();
    }
}

/**
 * Handle incoming MQTT message
 */
function handleMQTTMessage(data) {
    // Only process MQTT messages if not in simulation mode
    if (CONFIG.simulationMode) {
        console.warn('Received MQTT message but simulation mode is active - ignoring');
        return;
    }
    
    // Stop simulation if it's still running (safety check)
    stopSimulation();
    
    // Update state with received data
    state.data = data;
    state.lastUpdate = Date.now();
    
    // Update UI with sensor data
    updateUI(data);
    
    // Add to history for charts
    addToHistory(data);
    
    // Update mode states if received
    if (data.pumpMode !== undefined) {
        state.pumpMode = data.pumpMode;
        updateModeDisplay(data.pumpMode, 'pump');
        updateActiveButton(data.pumpMode, 'pump');
    }
    
    if (data.lightMode !== undefined) {
        state.lightMode = data.lightMode;
        updateModeDisplay(data.lightMode, 'light');
        updateActiveButton(data.lightMode, 'light');
    }
}

/**
 * Schedule reconnection attempt
 */
function scheduleReconnect() {
    if (state.reconnectTimer) return; // Already scheduled
    
    if (CONFIG.simulationMode) return; // Don't reconnect in simulation mode
    
    state.reconnectTimer = setTimeout(() => {
        state.reconnectTimer = null;
        if (!state.mqttClient || !state.mqttClient.connected) {
            addLog('info', 'Attempting to reconnect to MQTT...', 'MQTT');
            // Disconnect existing client if any
            if (state.mqttClient) {
                try {
                    state.mqttClient.end();
                } catch (e) {
                    // Ignore errors during cleanup
                }
            }
            initMQTT();
        }
    }, CONFIG.reconnectInterval);
}

/**
 * Disconnect MQTT client
 */
function disconnectMQTT() {
    if (state.reconnectTimer) {
        clearTimeout(state.reconnectTimer);
        state.reconnectTimer = null;
    }
    
    if (state.mqttClient) {
        try {
            state.mqttClient.end();
            state.mqttClient = null;
        } catch (error) {
            console.error('Error disconnecting MQTT:', error);
        }
    }
}

// ============================================
// Mobile Menu Toggle
// ============================================

function initMobileMenu() {
    const menuToggle = document.getElementById('mobileMenuToggle');
    const sidebar = document.querySelector('.sidebar');
    
    if (menuToggle && sidebar) {
        menuToggle.addEventListener('click', (e) => {
            e.stopPropagation();
            sidebar.classList.toggle('mobile-open');
            menuToggle.classList.toggle('active');
        });
        
        // Close menu when clicking outside
        document.addEventListener('click', (e) => {
            if (sidebar.classList.contains('mobile-open') && 
                !sidebar.contains(e.target) && 
                !menuToggle.contains(e.target)) {
                sidebar.classList.remove('mobile-open');
                menuToggle.classList.remove('active');
            }
        });
        
        // Close menu when clicking a nav item on mobile
        elements.navItems.forEach(item => {
            item.addEventListener('click', () => {
                if (window.innerWidth <= 1024) {
                    sidebar.classList.remove('mobile-open');
                    menuToggle.classList.remove('active');
                }
            });
        });
        
        // Close menu on window resize
        window.addEventListener('resize', () => {
            if (window.innerWidth > 1024) {
                sidebar.classList.remove('mobile-open');
                menuToggle.classList.remove('active');
            }
        });
    }
}

// ============================================
// Navigation System
// ============================================

function initNavigation() {
    elements.navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const section = item.getAttribute('data-section');
            switchSection(section);
        });
    });
}

function switchSection(sectionId) {
    // Update active nav item
    elements.navItems.forEach(item => {
        if (item.getAttribute('data-section') === sectionId) {
            item.classList.add('active');
        } else {
            item.classList.remove('active');
        }
    });
    
    // Update active section
    elements.sections.forEach(section => {
        if (section.id === sectionId) {
            section.classList.add('active');
        } else {
            section.classList.remove('active');
        }
    });
    
    state.currentSection = sectionId;
    
    // Initialize charts if switching to analytics
    if (sectionId === 'analytics') {
        initCharts();
    }
    
    // Update settings page if switching to settings
    if (sectionId === 'settings') {
        updateSettingsPage();
    }
}

// ============================================
// Time Display
// ============================================

function updateTime() {
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    
    if (elements.timeDisplay) {
        elements.timeDisplay.textContent = `${hours}:${minutes}:${seconds}`;
    }
}

// Update time every second
setInterval(updateTime, 1000);
updateTime();

// ============================================
// Mode Indicator
// ============================================

function updateModeIndicator(mode) {
    if (elements.modeText) {
        elements.modeText.textContent = mode === 'simulation' ? 'SIMULATION MODE' : 'LIVE MODE';
    }
}

updateModeIndicator(CONFIG.simulationMode ? 'simulation' : 'live');

// ============================================
// Utility Functions
// ============================================

/**
 * Animate numeric value changes with breathing effect
 */
function animateValue(element, newValue, suffix = '', decimals = 1) {
    if (!element) return;
    
    const oldText = element.innerText.replace(/[^0-9.-]/g, '');
    const oldValue = parseFloat(oldText) || 0;
    const newNum = parseFloat(newValue) || 0;

    if (isNaN(oldValue) || isNaN(newNum) || oldText === '--') {
        element.innerText = newValue + suffix;
        element.classList.add('updating');
        setTimeout(() => element.classList.remove('updating'), 400);
        return;
    }

    const duration = CONFIG.animationDuration;
    const start = Date.now();
    const difference = newNum - oldValue;

    function update() {
        const now = Date.now();
        const progress = Math.min((now - start) / duration, 1);
        const easeOutQuart = 1 - Math.pow(1 - progress, 4);
        const current = oldValue + (difference * easeOutQuart);

        if (suffix.includes('%') || suffix.includes('°C')) {
            element.innerText = current.toFixed(decimals) + suffix;
        } else {
            element.innerText = Math.round(current) + suffix;
        }

        if (progress < 1) {
            requestAnimationFrame(update);
        } else {
            element.innerText = newValue + suffix;
            element.classList.add('updating');
            setTimeout(() => element.classList.remove('updating'), 400);
        }
    }

    update();
}

/**
 * Determine status (normal, warning, critical)
 */
function getStatus(sensor, value) {
    if (value === null || value === undefined || isNaN(value)) return 'unknown';
    
    const threshold = THRESHOLDS[sensor];
    if (!threshold) return 'normal';
    
    if (value >= threshold.normal[0] && value <= threshold.normal[1]) {
        return 'normal';
    } else if (value >= threshold.warning[0] && value <= threshold.warning[1]) {
        return 'warning';
    } else {
        return 'critical';
    }
}

/**
 * Update KPI card status styling
 */
function updateCardStatus(card, status) {
    if (!card) return;
    
    card.classList.remove('status-normal', 'status-warning', 'status-critical');
    
    if (status === 'warning') {
        card.classList.add('status-warning');
    } else if (status === 'critical') {
        card.classList.add('status-critical');
    }
    
    // Add breathing animation on value change
    if (status === 'normal') {
        card.classList.add('breathing');
        setTimeout(() => card.classList.remove('breathing'), 1500);
    }
}

/**
 * Update connection status indicator
 */
function updateConnectionStatus(status) {
    state.connectionStatus = status;
    const statusDot = elements.connectionStatus;
    const statusText = elements.connectionText;

    if (!statusDot || !statusText) return;

    statusDot.classList.remove('connected', 'disconnected');

    switch (status) {
        case 'connected':
            statusDot.classList.add('connected');
            statusText.textContent = 'Connected';
            break;
        case 'disconnected':
            statusDot.classList.add('disconnected');
            statusText.textContent = 'Disconnected';
            break;
        default:
            statusText.textContent = 'Connecting...';
    }
    
    // Update settings page
    updateSettingsPage();
}

/**
 * Update active button state for pump or light
 */
function updateActiveButton(mode, target) {
    const buttons = target === 'pump' 
        ? {
            auto: document.getElementById('btnPumpAuto'),
            on: document.getElementById('btnPumpOn'),
            off: document.getElementById('btnPumpOff')
        }
        : {
            auto: document.getElementById('btnLightAuto'),
            on: document.getElementById('btnLightOn'),
            off: document.getElementById('btnLightOff')
        };

    // Remove active class from all buttons
    if (buttons.auto) buttons.auto.classList.remove('active');
    if (buttons.on) buttons.on.classList.remove('active');
    if (buttons.off) buttons.off.classList.remove('active');

    // Add active class to current mode button
    switch (mode) {
        case 0:
            if (buttons.auto) buttons.auto.classList.add('active');
            break;
        case 1:
            if (buttons.on) buttons.on.classList.add('active');
            break;
        case 2:
            if (buttons.off) buttons.off.classList.add('active');
            break;
    }
}

/**
 * Update mode display text
 */
function updateModeDisplay(mode, target) {
    const modeTexts = {
        0: 'AUTO',
        1: 'MANUAL ON',
        2: 'MANUAL OFF'
    };
    
    const modeElement = target === 'pump' ? elements.pumpModeText : elements.lightModeText;
    
    if (modeElement) {
        modeElement.textContent = modeTexts[mode] || 'UNKNOWN';
    }
}

// ============================================
// Data Management & Simulation
// ============================================

/**
 * Generate simulation data
 */
function generateSimulationData() {
    const sim = state.simulationData;
    
    // Add small random variation
    const change = () => (Math.random() - 0.5) * 2;
    
    // Update current values with gradual drift
    sim.temp.current = Math.max(sim.temp.min, Math.min(sim.temp.max, sim.temp.current + change()));
    sim.hum.current = Math.max(sim.hum.min, Math.min(sim.hum.max, sim.hum.current + change() * 2));
    sim.soil.current = Math.max(sim.soil.min, Math.min(sim.soil.max, sim.soil.current + change() * 10));
    sim.light_val.current = Math.max(sim.light_val.min, Math.min(sim.light_val.max, sim.light_val.current + change() * 20));
    
    // Simulate tank (randomly full or empty)
    const tankFull = Math.random() > 0.1 ? 0 : 1; // 90% chance full
    
    // Simulate pump and bulb based on modes
    const pumpRunning = state.pumpMode === 1 ? 1 : (state.pumpMode === 0 && sim.soil.current < 300 ? 1 : 0);
    const bulbOn = state.lightMode === 1 ? 1 : (state.lightMode === 0 && sim.light_val.current < 200 ? 1 : 0);
    
    return {
        temp: parseFloat(sim.temp.current.toFixed(1)),
        hum: parseFloat(sim.hum.current.toFixed(1)),
        soil: Math.round(sim.soil.current),
        light_val: Math.round(sim.light_val.current),
        tank: tankFull,
        pump: pumpRunning,
        bulb: bulbOn,
    };
}

/**
 * Add data point to history for charts
 */
function addToHistory(data) {
    const now = Date.now();
    const maxHistory = 100; // Keep last 100 data points
    
    Object.keys(state.dataHistory).forEach(key => {
        if (data[key] !== null && data[key] !== undefined) {
            state.dataHistory[key].push({ time: now, value: data[key] });
            if (state.dataHistory[key].length > maxHistory) {
                state.dataHistory[key].shift();
            }
        }
    });
}

/**
 * Update all UI elements with sensor data
 */
function updateUI(data) {
    // Temperature
    if (data.temp !== null && !isNaN(data.temp) && elements.temp) {
        const tempCard = document.querySelector('.kpi-card[data-sensor="temp"]');
        const status = getStatus('temp', data.temp);
        updateCardStatus(tempCard, status);
        animateValue(elements.temp, data.temp, '°C', 1);
    }

    // Humidity
    if (data.hum !== null && !isNaN(data.hum) && elements.hum) {
        const humCard = document.querySelector('.kpi-card[data-sensor="hum"]');
        const status = getStatus('hum', data.hum);
        updateCardStatus(humCard, status);
        animateValue(elements.hum, data.hum, '%', 1);
    }

    // Soil Moisture
    if (data.soil !== null && !isNaN(data.soil) && elements.soil) {
        const soilCard = document.querySelector('.kpi-card[data-sensor="soil"]');
        const status = getStatus('soil', data.soil);
        updateCardStatus(soilCard, status);
        animateValue(elements.soil, data.soil, '', 0);
    }

    // Light Level
    if (data.light_val !== null && !isNaN(data.light_val) && elements.light) {
        const lightCard = document.querySelector('.kpi-card[data-sensor="light"]');
        const status = getStatus('light_val', data.light_val);
        updateCardStatus(lightCard, status);
        animateValue(elements.light, data.light_val, ' lux', 0);
    }

    // Water Tank Status
    if (data.tank !== null && data.tank !== undefined && elements.tank) {
        const isFull = data.tank == 0;
        const tankText = isFull ? 'FULL' : 'EMPTY';
        elements.tank.textContent = tankText;
        elements.tank.className = 'status-value ' + (isFull ? 'status-ok' : 'status-danger');
    }

    // Pump Status
    if (data.pump !== null && data.pump !== undefined && elements.pumpState) {
        const isRunning = data.pump == 1;
        const pumpText = isRunning ? 'RUNNING' : 'STOPPED';
        elements.pumpState.textContent = pumpText;
        elements.pumpState.className = 'status-value ' + (isRunning ? 'status-ok' : '');
    }

    // Light Bulb Status
    if (data.bulb !== null && data.bulb !== undefined && elements.bulbState) {
        const isOn = data.bulb == 1;
        const bulbText = isOn ? 'ON' : 'OFF';
        elements.bulbState.textContent = bulbText;
        elements.bulbState.className = 'status-value ' + (isOn ? 'status-ok' : '');
    }
    
    // Update charts (always update for live feel)
    updateCharts();
}

/**
 * Show error state when connection fails
 */
function showErrorState() {
    if (elements.temp) elements.temp.textContent = '--';
    if (elements.hum) elements.hum.textContent = '--';
    if (elements.soil) elements.soil.textContent = '--';
    if (elements.light) elements.light.textContent = '--';
    if (elements.tank) {
        elements.tank.textContent = '--';
        elements.tank.className = 'status-value';
    }
    if (elements.pumpState) {
        elements.pumpState.textContent = '--';
        elements.pumpState.className = 'status-value';
    }
    if (elements.bulbState) {
        elements.bulbState.textContent = '--';
        elements.bulbState.className = 'status-value';
    }
}

// ============================================
// Control Functions
// ============================================

/**
 * Set system mode (Auto, Manual On, Manual Off)
 */
function setMode(mode, target) {
    if (!target || (target !== 'pump' && target !== 'light')) {
        console.error('Invalid target. Must be "pump" or "light"');
        showFeedback('Invalid target', 'error');
        return;
    }

    if (mode < 0 || mode > 2) {
        console.error('Invalid mode. Must be 0, 1, or 2');
        showFeedback('Invalid mode', 'error');
        return;
    }

    // If in simulation mode, just update local state
    if (CONFIG.simulationMode) {
        if (target === 'pump') {
            state.pumpMode = mode;
        } else {
            state.lightMode = mode;
        }
        updateModeDisplay(mode, target);
        updateActiveButton(mode, target);
        addLog('info', `${target === 'pump' ? 'Pump' : 'Light'} mode set to ${mode === 0 ? 'AUTO' : mode === 1 ? 'ON' : 'OFF'}`, 'Control');
        return;
    }

    // Publish command via MQTT
    if (!state.mqttClient || !state.mqttClient.connected) {
        showFeedback('Not connected to MQTT broker', 'error');
        addLog('error', 'Cannot send command: MQTT not connected', 'Control');
        return;
    }

    try {
        // Create command payload
        const command = {
            target: target,
            mode: mode,
            timestamp: Date.now()
        };

        // Publish to command topic
        state.mqttClient.publish(CONFIG.mqttCommandTopic, JSON.stringify(command), { qos: 1 }, (error) => {
            if (error) {
                console.error('Error publishing command:', error);
                showFeedback('Failed to send command', 'error');
                addLog('error', `Failed to send ${target} command`, 'MQTT');
            } else {
                // Optimistically update UI (ESP32 should confirm via status message)
                if (target === 'pump') {
                    state.pumpMode = mode;
                } else {
                    state.lightMode = mode;
                }
                
                updateModeDisplay(mode, target);
                updateActiveButton(mode, target);
                
                const targetName = target === 'pump' ? 'Pump' : 'Light';
                showFeedback(`${targetName} command sent successfully`);
                addLog('success', `${targetName} command sent: ${mode === 0 ? 'AUTO' : mode === 1 ? 'ON' : 'OFF'}`, 'MQTT');
            }
        });
    } catch (error) {
        console.error('Error in setMode:', error);
        showFeedback('Failed to send command', 'error');
        addLog('error', `Failed to send ${target} command: ${error.message}`, 'Control');
    }
}

/**
 * Show user feedback message
 */
function showFeedback(message, type = 'success') {
    let feedbackEl = document.getElementById('feedback');
    if (!feedbackEl) {
        feedbackEl = document.createElement('div');
        feedbackEl.id = 'feedback';
        feedbackEl.style.cssText = `
            position: fixed;
            top: 100px;
            right: 32px;
            padding: 12px 24px;
            border-radius: 12px;
            color: white;
            font-weight: 600;
            z-index: 1000;
            animation: slideIn 0.3s ease-out;
            font-family: 'Inter', sans-serif;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
        `;
        document.body.appendChild(feedbackEl);
    }

    feedbackEl.textContent = message;
    feedbackEl.style.background = type === 'error' ? '#fc8181' : '#48bb78';
    feedbackEl.style.display = 'block';

    setTimeout(() => {
        feedbackEl.style.animation = 'slideOut 0.3s ease-out';
        setTimeout(() => {
            feedbackEl.style.display = 'none';
        }, 300);
    }, 3000);
}

// ============================================
// Logs System
// ============================================

function addLog(type, message, source = 'System') {
    if (!elements.logsContainer) return;
    
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    
    const icons = {
        info: 'ℹ️',
        warning: '⚠️',
        error: '❌',
        success: '✅',
    };
    
    const logEntry = document.createElement('div');
    logEntry.className = 'log-entry';
    logEntry.innerHTML = `
        <span class="log-time">${time}</span>
        <span class="log-icon ${type}">${icons[type] || icons.info}</span>
        <span class="log-message">${message}</span>
        <span class="log-source">${source}</span>
    `;
    
    elements.logsContainer.insertBefore(logEntry, elements.logsContainer.firstChild);
    
    // Keep only last 50 logs
    while (elements.logsContainer.children.length > 50) {
        elements.logsContainer.removeChild(elements.logsContainer.lastChild);
    }
}

// ============================================
// Charts (Enhanced Canvas Implementation)
// ============================================

const chartState = {
    hoveredIndex: null,
    tooltip: null,
};

function initCharts() {
    // Initialize tooltip element
    if (!chartState.tooltip) {
        chartState.tooltip = document.createElement('div');
        chartState.tooltip.id = 'chart-tooltip';
        chartState.tooltip.style.cssText = `
            position: absolute;
            background: rgba(26, 31, 46, 0.95);
            border: 1px solid rgba(32, 201, 151, 0.3);
            border-radius: 8px;
            padding: 8px 12px;
            color: #f7fafc;
            font-size: 0.75rem;
            pointer-events: none;
            z-index: 1000;
            display: none;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
            font-family: 'Inter', sans-serif;
        `;
        document.body.appendChild(chartState.tooltip);
    }
    
    // Add mouse event listeners to charts
    [elements.tempHumidityChart, elements.soilChart, elements.lightChart].forEach(canvas => {
        if (canvas) {
            canvas.addEventListener('mousemove', handleChartMouseMove);
            canvas.addEventListener('mouseleave', handleChartMouseLeave);
        }
    });
    
    updateCharts();
}

function handleChartMouseMove(e) {
    const canvas = e.target;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    
    // Find which chart this is
    let chartType = null;
    if (canvas === elements.tempHumidityChart) chartType = 'tempHumidity';
    else if (canvas === elements.soilChart) chartType = 'soil';
    else if (canvas === elements.lightChart) chartType = 'light';
    
    if (!chartType) return;
    
    // Calculate data point index based on x position
    const history = chartType === 'tempHumidity' ? state.dataHistory.temp :
                   chartType === 'soil' ? state.dataHistory.soil :
                   state.dataHistory.light_val;
    
    if (!history || history.length === 0) return;
    
    const width = canvas.offsetWidth;
    const padding = 80;
    const chartWidth = width - padding * 2;
    const relativeX = x - padding;
    const clampedIndex = Math.max(0, Math.min(history.length - 1, Math.round((relativeX / chartWidth) * (history.length - 1))));
    const index = clampedIndex;
    
    if (index >= 0 && index < history.length && relativeX >= 0 && relativeX <= chartWidth) {
        chartState.hoveredIndex = { chart: chartType, index };
        showTooltip(e, history[index], chartType, history);
    }
}

function handleChartMouseLeave() {
    chartState.hoveredIndex = null;
    if (chartState.tooltip) {
        chartState.tooltip.style.display = 'none';
    }
}

function showTooltip(e, dataPoint, chartType, history) {
    if (!chartState.tooltip || !dataPoint) return;
    
    const time = new Date(dataPoint.time);
    const timeStr = `${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}:${String(time.getSeconds()).padStart(2, '0')}`;
    
    let content = `<div style="font-weight: 600; margin-bottom: 4px; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 4px;">${timeStr}</div>`;
    
    if (chartType === 'tempHumidity') {
        const index = history.findIndex(d => d.time === dataPoint.time);
        const humData = index >= 0 && state.dataHistory.hum && state.dataHistory.hum[index] ? state.dataHistory.hum[index] : null;
        content += `<div style="color: #20c997; margin-top: 4px;">🌡️ Temp: ${dataPoint.value.toFixed(1)}°C</div>`;
        if (humData) {
            content += `<div style="color: #4299e1; margin-top: 2px;">💧 Humidity: ${humData.value.toFixed(1)}%</div>`;
        }
    } else if (chartType === 'soil') {
        content += `<div style="color: #20c997; margin-top: 4px;">🌱 Soil: ${dataPoint.value}</div>`;
    } else if (chartType === 'light') {
        content += `<div style="color: #20c997; margin-top: 4px;">💡 Light: ${dataPoint.value} lux</div>`;
    }
    
    chartState.tooltip.innerHTML = content;
    chartState.tooltip.style.display = 'block';
    chartState.tooltip.style.left = (e.clientX + 10) + 'px';
    chartState.tooltip.style.top = (e.clientY - 50) + 'px';
}

function updateCharts() {
    // Only update if charts are available (analytics section visible)
    if (!elements.tempHumidityChart || !elements.soilChart || !elements.lightChart) return;
    
    // Redraw charts when theme changes
    drawEnhancedChart(elements.tempHumidityChart, 'temp', 'hum', 'Temperature & Humidity', 'Temperature (°C)', 'Humidity (%)');
    drawEnhancedChart(elements.soilChart, 'soil', null, 'Soil Moisture', 'Soil Moisture (Raw)', null);
    drawEnhancedChart(elements.lightChart, 'light_val', null, 'Light Intensity', 'Light Intensity (Lux)', null);
}

// Listen for theme changes to redraw charts
let themeObserver = null;
function initThemeObserver() {
    if (themeObserver) return;
    
    themeObserver = new MutationObserver(() => {
        if (state.currentSection === 'analytics') {
            updateCharts();
        }
    });
    
    themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme']
    });
}

function drawEnhancedChart(canvas, dataKey1, dataKey2, title, label1, label2) {
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    const width = canvas.width = canvas.offsetWidth;
    const height = canvas.height = 400;
    
    // Check theme once at the beginning
    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    
    const history1 = state.dataHistory[dataKey1] || [];
    const history2 = dataKey2 ? (state.dataHistory[dataKey2] || []) : null;
    
    if (history1.length === 0) {
        // Draw empty state (theme-aware)
        ctx.fillStyle = isLight ? '#f7fafc' : '#2d3748';
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = '#718096';
        ctx.font = '14px Inter';
        ctx.textAlign = 'center';
        ctx.fillText('No data available yet', width / 2, height / 2);
        return;
    }
    
    const padding = { top: 60, right: 80, bottom: 60, left: 80 };
    const chartWidth = width - padding.left - padding.right;
    const chartHeight = height - padding.top - padding.bottom;
    
    // Clear canvas
    ctx.clearRect(0, 0, width, height);
    
    // Draw background (theme-aware)
    const bgColor1 = isLight ? '#f7fafc' : '#2d3748';
    const bgColor2 = isLight ? '#ffffff' : '#1a1f2e';
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, bgColor1);
    gradient.addColorStop(1, bgColor2);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    
    // Calculate statistics
    const values1 = history1.map(d => d.value);
    const min1 = Math.min(...values1);
    const max1 = Math.max(...values1);
    const avg1 = values1.reduce((a, b) => a + b, 0) / values1.length;
    const range1 = max1 - min1 || 1;
    const current1 = history1[history1.length - 1].value;
    
    let min2, max2, avg2, range2, current2, values2;
    if (history2 && history2.length > 0) {
        values2 = history2.map(d => d.value);
        min2 = Math.min(...values2);
        max2 = Math.max(...values2);
        avg2 = values2.reduce((a, b) => a + b, 0) / values2.length;
        range2 = max2 - min2 || 1;
        current2 = history2[history2.length - 1].value;
    }
    
    // Draw grid lines (theme-aware)
    ctx.strokeStyle = isLight ? 'rgba(0, 0, 0, 0.08)' : 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    
    // Horizontal grid lines
    const gridLines = 6;
    for (let i = 0; i <= gridLines; i++) {
        const y = padding.top + (chartHeight / gridLines) * i;
        ctx.beginPath();
        ctx.moveTo(padding.left, y);
        ctx.lineTo(width - padding.right, y);
        ctx.stroke();
        
        // Y-axis labels (left) (theme-aware)
        const value = max1 - (range1 / gridLines) * i;
        ctx.fillStyle = isLight ? '#2d3748' : '#cbd5e0';
        ctx.font = '11px Inter';
        ctx.textAlign = 'right';
        ctx.fillText(value.toFixed(1), padding.left - 10, y + 4);
        
        // Y-axis labels (right) for dual chart
        if (history2 && dataKey2) {
            const value2 = max2 - (range2 / gridLines) * i;
            ctx.textAlign = 'left';
            ctx.fillStyle = '#4299e1';
            ctx.fillText(value2.toFixed(1), width - padding.right + 10, y + 4);
        }
    }
    
    // Vertical grid lines
    const timeSteps = Math.min(8, history1.length - 1);
    for (let i = 0; i <= timeSteps; i++) {
        const x = padding.left + (chartWidth / timeSteps) * i;
        ctx.beginPath();
        ctx.moveTo(x, padding.top);
        ctx.lineTo(x, height - padding.bottom);
        ctx.stroke();
        
        // X-axis labels (time) (theme-aware)
        if (history1[i * Math.floor(history1.length / timeSteps)]) {
            const point = history1[Math.min(i * Math.floor(history1.length / timeSteps), history1.length - 1)];
            const time = new Date(point.time);
            const timeStr = `${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}`;
            ctx.fillStyle = '#718096';
            ctx.font = '10px Inter';
            ctx.textAlign = 'center';
            ctx.fillText(timeStr, x, height - padding.bottom + 20);
        }
    }
    
    // Draw area gradient for line 1
    if (history1.length > 1) {
        ctx.beginPath();
        history1.forEach((point, i) => {
            const x = padding.left + (chartWidth / (history1.length - 1)) * i;
            const normalized = (point.value - min1) / range1;
            const y = height - padding.bottom - (normalized * chartHeight);
            if (i === 0) ctx.moveTo(x, height - padding.bottom);
            ctx.lineTo(x, y);
        });
        ctx.lineTo(padding.left + chartWidth, height - padding.bottom);
        ctx.closePath();
        
        const areaGradient = ctx.createLinearGradient(0, padding.top, 0, height - padding.bottom);
        areaGradient.addColorStop(0, 'rgba(32, 201, 151, 0.3)');
        areaGradient.addColorStop(1, 'rgba(32, 201, 151, 0.0)');
        ctx.fillStyle = areaGradient;
        ctx.fill();
    }
    
    // Draw line 2 (if dual chart)
    if (history2 && dataKey2 && history2.length > 1) {
        ctx.strokeStyle = '#4299e1';
        ctx.lineWidth = 2;
        ctx.beginPath();
        history2.forEach((point, i) => {
            const x = padding.left + (chartWidth / (history2.length - 1)) * i;
            const normalized = (point.value - min2) / range2;
            const y = height - padding.bottom - (normalized * chartHeight);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        });
        ctx.stroke();
    }
    
    // Draw line 1
    ctx.strokeStyle = '#20c997';
    ctx.lineWidth = 2.5;
    ctx.shadowBlur = 10;
    ctx.shadowColor = 'rgba(32, 201, 151, 0.5)';
    ctx.beginPath();
    history1.forEach((point, i) => {
        const x = padding.left + (chartWidth / (history1.length - 1)) * i;
        const normalized = (point.value - min1) / range1;
        const y = height - padding.bottom - (normalized * chartHeight);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.shadowBlur = 0;
    
    // Draw data points with hover highlight
    history1.forEach((point, i) => {
        const x = padding.left + (chartWidth / (history1.length - 1)) * i;
        const normalized = (point.value - min1) / range1;
        const y = height - padding.bottom - (normalized * chartHeight);
        
        const isHovered = chartState.hoveredIndex && 
                         chartState.hoveredIndex.chart === (dataKey2 ? 'tempHumidity' : (dataKey1 === 'soil' ? 'soil' : 'light')) &&
                         chartState.hoveredIndex.index === i;
        
        // Point glow
        ctx.beginPath();
        ctx.arc(x, y, isHovered ? 8 : 4, 0, Math.PI * 2);
        ctx.fillStyle = isHovered ? 'rgba(32, 201, 151, 0.5)' : 'rgba(32, 201, 151, 0.3)';
        ctx.fill();
        
        // Point
        ctx.beginPath();
        ctx.arc(x, y, isHovered ? 5 : 3, 0, Math.PI * 2);
        ctx.fillStyle = '#20c997';
        ctx.fill();
    });
    
    // Draw points for line 2
    if (history2 && dataKey2) {
        history2.forEach((point, i) => {
            const x = padding.left + (chartWidth / (history2.length - 1)) * i;
            const normalized = (point.value - min2) / range2;
            const y = height - padding.bottom - (normalized * chartHeight);
            
            const isHovered = chartState.hoveredIndex && 
                             chartState.hoveredIndex.chart === 'tempHumidity' &&
                             chartState.hoveredIndex.index === i;
            
            ctx.beginPath();
            ctx.arc(x, y, isHovered ? 8 : 4, 0, Math.PI * 2);
            ctx.fillStyle = isHovered ? 'rgba(66, 153, 225, 0.5)' : 'rgba(66, 153, 225, 0.3)';
            ctx.fill();
            
            ctx.beginPath();
            ctx.arc(x, y, isHovered ? 5 : 3, 0, Math.PI * 2);
            ctx.fillStyle = '#4299e1';
            ctx.fill();
        });
    }
    
    // Draw title (theme-aware)
    ctx.fillStyle = isLight ? '#1a202c' : '#f7fafc';
    ctx.font = 'bold 16px Inter';
    ctx.textAlign = 'left';
    ctx.fillText(title, padding.left, 30);
    
    // Draw statistics box (theme-aware)
    const statsY = padding.top + 10;
    ctx.fillStyle = isLight ? 'rgba(247, 250, 252, 0.9)' : 'rgba(26, 31, 46, 0.8)';
    ctx.fillRect(padding.left, statsY, 200, 70);
    ctx.strokeStyle = 'rgba(32, 201, 151, 0.3)';
    ctx.lineWidth = 1;
    ctx.strokeRect(padding.left, statsY, 200, 70);
    
    ctx.font = '11px Inter';
    ctx.fillStyle = isLight ? '#2d3748' : '#cbd5e0';
    ctx.textAlign = 'left';
    
    // Current value
    ctx.fillStyle = '#20c997';
    ctx.font = 'bold 12px Inter';
    ctx.fillText(`Current: ${current1.toFixed(1)}${label1.includes('°C') ? '°C' : label1.includes('%') ? '%' : ''}`, padding.left + 8, statsY + 20);
    
    // Min/Max/Avg (theme-aware)
    ctx.fillStyle = isLight ? '#4a5568' : '#cbd5e0';
    ctx.font = '10px Inter';
    ctx.fillText(`Min: ${min1.toFixed(1)}  Max: ${max1.toFixed(1)}  Avg: ${avg1.toFixed(1)}`, padding.left + 8, statsY + 35);
    
    if (history2 && dataKey2) {
        ctx.fillStyle = '#4299e1';
        ctx.font = 'bold 12px Inter';
        ctx.fillText(`Current: ${current2.toFixed(1)}%`, padding.left + 8, statsY + 50);
        ctx.fillStyle = isLight ? '#4a5568' : '#cbd5e0';
        ctx.font = '10px Inter';
        ctx.fillText(`Min: ${min2.toFixed(1)}  Max: ${max2.toFixed(1)}  Avg: ${avg2.toFixed(1)}`, padding.left + 8, statsY + 65);
    }
    
    // Draw legend
    const legendX = width - padding.right - 150;
    const legendY = padding.top + 10;
    
    // Legend for line 1 (theme-aware)
    ctx.fillStyle = '#20c997';
    ctx.fillRect(legendX, legendY, 12, 2);
    ctx.fillStyle = isLight ? '#2d3748' : '#cbd5e0';
    ctx.font = '11px Inter';
    ctx.textAlign = 'left';
    ctx.fillText(label1, legendX + 18, legendY + 8);
    
    // Legend for line 2
    if (history2 && dataKey2) {
        ctx.fillStyle = '#4299e1';
        ctx.fillRect(legendX, legendY + 20, 12, 2);
        ctx.fillStyle = isLight ? '#2d3748' : '#cbd5e0';
        ctx.fillText(label2, legendX + 18, legendY + 28);
    }
    
    // Draw Y-axis labels (theme-aware)
    ctx.fillStyle = '#718096';
    ctx.font = '11px Inter';
    ctx.textAlign = 'right';
    ctx.save();
    ctx.translate(20, height / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(label1, 0, 0);
    ctx.restore();
    
    if (history2 && dataKey2) {
        ctx.fillStyle = '#4299e1';
        ctx.textAlign = 'left';
        ctx.save();
        ctx.translate(width - 20, height / 2);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText(label2, 0, 0);
        ctx.restore();
    }
}

// ============================================
// Simulation Lab
// ============================================

function initSimulationLab() {
    // Data speed slider
    if (elements.dataSpeed && elements.speedValue) {
        elements.dataSpeed.addEventListener('input', (e) => {
            CONFIG.simulationSpeed = parseFloat(e.target.value);
            elements.speedValue.textContent = `${CONFIG.simulationSpeed}x`;
            addLog('info', `Data speed set to ${CONFIG.simulationSpeed}x`, 'Simulation');
        });
    }
    
    // Scenario buttons
    elements.scenarioButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const scenario = btn.getAttribute('data-scenario');
            applyScenario(scenario);
        });
    });
    
    // Data mode radios
    elements.dataModeRadios.forEach(radio => {
        radio.addEventListener('change', (e) => {
            if (e.target.checked) {
                const wasSimulation = CONFIG.simulationMode;
                CONFIG.simulationMode = e.target.value === 'simulation';
                updateModeIndicator(CONFIG.simulationMode ? 'simulation' : 'live');
                
                if (!wasSimulation && CONFIG.simulationMode) {
                    // Switching from live to simulation
                    // Stop MQTT and disconnect
                    disconnectMQTT();
                    stopSimulation(); // Ensure simulation is stopped before starting
                    updateConnectionStatus('connected');
                    // Start simulation
                    startSimulation();
                } else if (wasSimulation && !CONFIG.simulationMode) {
                    // Switching from simulation to live
                    // Stop simulation first
                    stopSimulation();
                    // Disconnect any existing MQTT connection
                    disconnectMQTT();
                    // Start MQTT connection
                    initMQTT();
                }
                
                addLog('info', `Switched to ${CONFIG.simulationMode ? 'Simulation' : 'Live'} mode`, 'System');
            }
        });
    });
}

function applyScenario(scenario) {
    const sim = state.simulationData;
    
    switch (scenario) {
        case 'normal':
            sim.temp.min = 18; sim.temp.max = 26; sim.temp.current = 22;
            sim.hum.min = 40; sim.hum.max = 70; sim.hum.current = 55;
            sim.soil.min = 300; sim.soil.max = 800; sim.soil.current = 500;
            sim.light_val.min = 200; sim.light_val.max = 800; sim.light_val.current = 500;
            break;
        case 'hot':
            sim.temp.min = 28; sim.temp.max = 35; sim.temp.current = 32;
            sim.hum.min = 30; sim.hum.max = 50; sim.hum.current = 40;
            sim.soil.min = 200; sim.soil.max = 400; sim.soil.current = 300;
            sim.light_val.min = 800; sim.light_val.max = 1200; sim.light_val.current = 1000;
            break;
        case 'dry':
            sim.temp.min = 20; sim.temp.max = 28; sim.temp.current = 24;
            sim.hum.min = 20; sim.hum.max = 40; sim.hum.current = 30;
            sim.soil.min = 100; sim.soil.max = 300; sim.soil.current = 200;
            sim.light_val.min = 400; sim.light_val.max = 700; sim.light_val.current = 550;
            break;
        case 'failure':
            // Simulate sensor failure (null values)
            sim.temp.current = null;
            sim.hum.current = null;
            sim.soil.current = null;
            sim.light_val.current = null;
            break;
    }
    
    addLog('info', `Applied scenario: ${scenario}`, 'Simulation');
}

// ============================================
// Time Filter (Analytics)
// ============================================

function initTimeFilters() {
    const timeFilters = document.querySelectorAll('.time-filter');
    timeFilters.forEach(filter => {
        filter.addEventListener('click', () => {
            timeFilters.forEach(f => f.classList.remove('active'));
            filter.classList.add('active');
            const timeRange = filter.getAttribute('data-time');
            // Filter history based on time range
            addLog('info', `Time filter set to ${timeRange}`, 'Analytics');
        });
    });
}

// ============================================
// Simulation Data Generator (for simulation mode)
// ============================================

let simulationInterval = null;

function startSimulation() {
    if (!CONFIG.simulationMode) return;
    
    // Safety: Disconnect MQTT if connected
    if (state.mqttClient && state.mqttClient.connected) {
        disconnectMQTT();
        addLog('warning', 'Disconnected MQTT to start simulation', 'System');
    }
    
    function simulateData() {
        // Double check we're still in simulation mode
        if (!CONFIG.simulationMode) {
            stopSimulation();
            return;
        }
        
        const data = generateSimulationData();
        state.data = data;
        state.lastUpdate = Date.now();
        updateUI(data);
        addToHistory(data);
    }
    
    // Run immediately
    simulateData();
    
    // Then run at intervals
    const interval = 2000 / CONFIG.simulationSpeed;
    if (simulationInterval) clearInterval(simulationInterval);
    simulationInterval = setInterval(simulateData, interval);
    
    addLog('info', 'Simulation started', 'System');
}

function stopSimulation() {
    if (simulationInterval) {
        clearInterval(simulationInterval);
        simulationInterval = null;
        console.log('Simulation stopped');
    }
}

// ============================================
// Authentication & Logout
// ============================================

/**
 * Logout function - clears session and redirects to login
 */
function logout() {
    // Clear session storage
    sessionStorage.removeItem('ecopulse_authenticated');
    sessionStorage.removeItem('ecopulse_session_time');
    
    // Disconnect MQTT
    disconnectMQTT();
    
    // Stop simulation
    stopSimulation();
    
    // Redirect to login page
    window.location.href = 'login.html';
}

/**
 * Initialize logout button
 */
function initLogout() {
    const logoutButton = document.getElementById('logoutButton');
    if (logoutButton) {
        logoutButton.addEventListener('click', (e) => {
            e.preventDefault();
            // Show confirmation
            if (confirm('Are you sure you want to logout?')) {
                logout();
            }
        });
    }
}

// ============================================
// Theme Management
// ============================================

/**
 * Initialize theme system
 */
function initTheme() {
    // Check for saved theme preference or default to dark
    const savedTheme = localStorage.getItem('ecopulse_theme') || 'dark';
    setTheme(savedTheme);
    
    // Theme toggle button in header
    const themeToggle = document.getElementById('themeToggle');
    if (themeToggle) {
        themeToggle.addEventListener('click', () => {
            const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
            const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
            setTheme(newTheme);
        });
    }
    
    // Theme toggle in settings
    const themeToggleLarge = document.getElementById('themeToggleLarge');
    if (themeToggleLarge) {
        themeToggleLarge.addEventListener('click', () => {
            const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
            const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
            setTheme(newTheme);
        });
    }
    
    // Update theme toggle label
    updateThemeToggleLabel();
}

/**
 * Set theme
 */
function setTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('ecopulse_theme', theme);
    updateThemeToggleLabel();
    addLog('info', `Theme switched to ${theme} mode`, 'System');
}

/**
 * Update theme toggle label
 */
function updateThemeToggleLabel() {
    const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
    const themeToggleLarge = document.getElementById('themeToggleLarge');
    if (themeToggleLarge) {
        const label = themeToggleLarge.querySelector('.theme-toggle-label');
        if (label) {
            label.textContent = currentTheme === 'dark' ? 'Dark Mode' : 'Light Mode';
        }
    }
}

/**
 * Update settings page with current status
 */
function updateSettingsPage() {
    const settingsConnectionStatus = document.getElementById('settingsConnectionStatus');
    const settingsModeStatus = document.getElementById('settingsModeStatus');
    
    if (settingsConnectionStatus) {
        settingsConnectionStatus.textContent = state.connectionStatus === 'connected' ? 'Connected' : 
                                                state.connectionStatus === 'disconnected' ? 'Disconnected' : 
                                                'Connecting...';
    }
    
    if (settingsModeStatus) {
        settingsModeStatus.textContent = CONFIG.simulationMode ? 'Simulation' : 'Live';
    }
}

// ============================================
// Initialization
// ============================================

function init() {
    console.log('EcoPulse Dashboard initialized');
    console.log('MQTT Broker:', CONFIG.mqttBroker);
    console.log('Simulation Mode:', CONFIG.simulationMode);
    
    // Initialize theme system
    initTheme();
    initThemeObserver();
    
    // Initialize logout
    initLogout();
    
    // Initialize mobile menu toggle
    initMobileMenu();
    
    // Initialize navigation
    initNavigation();
    
    // Initialize simulation lab
    initSimulationLab();
    
    // Initialize time filters
    initTimeFilters();
    
    // Set initial modes
    updateModeDisplay(state.pumpMode, 'pump');
    updateModeDisplay(state.lightMode, 'light');
    updateActiveButton(state.pumpMode, 'pump');
    updateActiveButton(state.lightMode, 'light');
    
    // Initial log
    addLog('info', 'EcoPulse dashboard initialized', 'System');
    
    // Initialize MQTT or start simulation
    if (CONFIG.simulationMode) {
        startSimulation();
    } else {
        initMQTT();
    }
    
    // Update settings page periodically
    setInterval(updateSettingsPage, 1000);
    updateSettingsPage();
    
    // Make setMode available globally
    window.setMode = setMode;
    
    // Cleanup on page unload
    window.addEventListener('beforeunload', () => {
        stopSimulation();
        disconnectMQTT();
    });
}

// ============================================
// Start Dashboard
// ============================================

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}

// Add CSS animations for feedback
const style = document.createElement('style');
style.textContent = `
    @keyframes slideIn {
        from {
            transform: translateX(100%);
            opacity: 0;
        }
        to {
            transform: translateX(0);
            opacity: 1;
        }
    }
    @keyframes slideOut {
        from {
            transform: translateX(0);
            opacity: 1;
        }
        to {
            transform: translateX(100%);
            opacity: 0;
        }
    }
`;
document.head.appendChild(style);
