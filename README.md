# 🌱 Smart Plant Monitoring Dashboard

A professional IoT dashboard for monitoring and controlling a smart plant watering system using ESP32, DHT11 sensor, and various environmental sensors.

![Dashboard Preview](https://img.shields.io/badge/Status-Active-success)
![ESP32](https://img.shields.io/badge/ESP32-Compatible-blue)
![License](https://img.shields.io/badge/License-MIT-green)

## 📋 Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Hardware Requirements](#hardware-requirements)
- [Software Requirements](#software-requirements)
- [Installation](#installation)
- [Configuration](#configuration)
- [Usage](#usage)
- [Project Structure](#project-structure)
- [API Documentation](#api-documentation)
- [Troubleshooting](#troubleshooting)
- [Contributing](#contributing)

## 🎯 Overview

This project consists of:
- **Backend**: ESP32 microcontroller running a web server that collects sensor data and controls a water pump
- **Frontend**: Modern, responsive web dashboard with real-time data visualization and control interface

The system monitors:
- Temperature and Humidity (DHT11)
- Soil Moisture (Analog sensor)
- Light Level (LDR)
- Water Tank Level (Float switch)
- Pump Status (Relay control)

## ✨ Features

### Dashboard Features
- 🎨 **Modern Professional Design**: Dark theme with gradient accents
- 📊 **Real-time Data Updates**: Automatic refresh every 2 seconds
- 🎭 **Smooth Animations**: Value transitions and hover effects
- 📱 **Responsive Design**: Works on desktop, tablet, and mobile devices
- 🔌 **Connection Status Indicator**: Visual feedback for ESP32 connectivity
- 🎛️ **Manual Control**: Override automatic mode with manual ON/OFF

### System Features
- 🤖 **Automatic Mode**: Smart watering based on soil moisture and tank level
- 🎮 **Manual Override**: Force pump ON or OFF regardless of conditions
- 🛡️ **Safety Checks**: Prevents pump operation when tank is empty (in auto mode)
- ⚡ **Optimized Performance**: Efficient code with minimal delays
- 🔄 **CORS Support**: Properly configured for cross-origin requests

## 🔧 Hardware Requirements

### Components List

| Component | Quantity | Description |
|-----------|----------|-------------|
| ESP32 Development Board | 1 | Main microcontroller |
| DHT11 Sensor | 1 | Temperature & Humidity |
| Soil Moisture Sensor | 1 | Analog moisture detection |
| LDR (Light Dependent Resistor) | 1 | Light level detection |
| Float Switch | 1 | Water tank level detection |
| Relay Module | 1 | Pump control (5V) |
| Water Pump | 1 | 5V DC pump |
| Resistors | As needed | For sensors |
| Jumper Wires | Multiple | Connections |
| Breadboard | 1 | Prototyping (optional) |

### Pin Connections

```
ESP32 Pin    → Component
─────────────────────────
Pin 4        → DHT11 Data
Pin 5        → Relay Module (Pump Control)
Pin 13       → Float Switch (Tank Level)
Pin 34       → LDR (Light Sensor)
Pin 35       → Soil Moisture Sensor
3.3V         → Sensor Power
GND          → Common Ground
```

## 💻 Software Requirements

- **Arduino IDE** (v1.8.19 or later)
- **ESP32 Board Support** (via Arduino Board Manager)
- **Required Libraries**:
  - `WiFi.h` (Built-in)
  - `WebServer.h` (Built-in)
  - `DHT.h` (Install via Library Manager)

### Installing ESP32 Board Support

1. Open Arduino IDE
2. Go to `File` → `Preferences`
3. Add this URL to "Additional Board Manager URLs":
   ```
   https://raw.githubusercontent.com/espressif/arduino-esp32/gh-pages/package_esp32_index.json
   ```
4. Go to `Tools` → `Board` → `Boards Manager`
5. Search for "ESP32" and install "esp32 by Espressif Systems"
6. Select your board: `Tools` → `Board` → `ESP32 Arduino` → `ESP32 Dev Module`

### Installing DHT Library

1. Go to `Sketch` → `Include Library` → `Manage Libraries`
2. Search for "DHT sensor library"
3. Install "DHT sensor library" by Adafruit
4. Also install "Adafruit Unified Sensor" (dependency)

## 📦 Installation

### Step 1: Clone or Download Project

```bash
# If using git
git clone <repository-url>
cd IoT

# Or download and extract the project files
```

### Step 2: Upload Backend Code to ESP32

1. Open `esp32_backend.ino` in Arduino IDE
2. Configure WiFi credentials (see [Configuration](#configuration))
3. Connect ESP32 to your computer via USB
4. Select the correct board and port:
   - `Tools` → `Board` → `ESP32 Dev Module`
   - `Tools` → `Port` → Select your COM port
5. Click `Upload` button
6. Open Serial Monitor (`Tools` → `Serial Monitor`) at 115200 baud
7. Note the IP address displayed (e.g., `192.168.0.123`)

### Step 3: Configure Frontend

1. Open `script.js` in a text editor
2. Update the ESP32 IP address on line 9:
   ```javascript
   espIP: 'http://192.168.0.123',  // Change to your ESP32 IP
   ```
3. Save the file

### Step 4: Deploy Dashboard

**Option A: Local Development**
- Open `index.html` directly in a web browser
- Note: You may need to use a local server for CORS to work properly

**Option B: Web Server**
- Upload all files (`index.html`, `styles.css`, `script.js`) to your web server
- Access via browser: `http://your-server-address/index.html`

**Option C: ESP32 Web Server** (Advanced)
- Modify ESP32 code to serve the HTML/CSS/JS files
- Access directly via ESP32 IP address

## ⚙️ Configuration

### WiFi Configuration

Edit `esp32_backend.ino`:

```cpp
const char* ssid = "YourWiFiName";      // Your WiFi SSID
const char* password = "YourPassword";   // Your WiFi Password
```

### ESP32 IP Configuration

After uploading, check Serial Monitor for the IP address:
```
WiFi Connected!
BACKEND IP ADDRESS: 192.168.0.123
```

Update `script.js`:
```javascript
espIP: 'http://192.168.0.123',  // Use the IP from Serial Monitor
```

### Sensor Thresholds

Adjust in `esp32_backend.ino`:

```cpp
const int DRY_SOIL_THRESHOLD = 3000;  // Lower = more sensitive (0-4095)
```

### Update Interval

Change in `script.js`:

```javascript
updateInterval: 2000,  // Milliseconds (2000 = 2 seconds)
```

## 🚀 Usage

### Accessing the Dashboard

1. Ensure ESP32 is powered and connected to WiFi
2. Open `index.html` in a web browser
3. The dashboard will automatically connect and start displaying data

### Control Modes

#### Auto Mode (Default)
- System automatically waters plants when:
  - Soil moisture is below threshold (`DRY_SOIL_THRESHOLD`)
  - Water tank is full (safety check)
- Click **"AUTO MODE"** button to enable

#### Manual ON
- Forces pump to run continuously
- Overrides all safety checks
- Use for testing or manual watering
- Click **"FORCE ON"** button

#### Manual OFF
- Completely stops the pump
- Use when maintenance is needed
- Click **"FORCE OFF"** button

### Reading Sensor Data

- **Temperature**: Current ambient temperature in °C
- **Humidity**: Air humidity percentage
- **Soil Moisture**: Raw analog reading (0-4095, higher = drier)
- **Light Level**: Raw LDR reading (0-4095, higher = brighter)
- **Water Tank**: Shows "FULL ✅" or "EMPTY ❌"
- **Pump Status**: Shows "RUNNING 🌊" or "STOPPED 🛑"

## 📁 Project Structure

```
IoT/
│
├── index.html              # Main HTML file (Dashboard UI)
├── styles.css             # Professional dashboard styling
├── script.js              # JavaScript for data fetching and UI updates
├── esp32_backend.ino      # ESP32 Arduino code
└── README.md             # This documentation file
```

### File Descriptions

- **index.html**: Contains the HTML structure of the dashboard with sensor cards and control buttons
- **styles.css**: Complete styling with dark theme, animations, and responsive design
- **script.js**: Handles API communication, data updates, animations, and user interactions
- **esp32_backend.ino**: ESP32 firmware that reads sensors, controls pump, and serves API endpoints

## 📡 API Documentation

### Endpoints

#### GET `/status`
Returns current sensor readings in JSON format.

**Response:**
```json
{
  "temp": 25.5,
  "hum": 60.2,
  "soil": 2500,
  "light": 1800,
  "tank": 0,
  "pump": 1
}
```

**Field Descriptions:**
- `temp`: Temperature in Celsius (float, or `null` if sensor error)
- `hum`: Humidity percentage (float, or `null` if sensor error)
- `soil`: Soil moisture raw value (0-4095, integer)
- `light`: Light level raw value (0-4095, integer)
- `tank`: Tank level (0 = Full, 1 = Empty)
- `pump`: Pump state (0 = Off, 1 = On)

#### GET `/setmode?val={mode}`
Sets the system operation mode.

**Parameters:**
- `val`: Mode value
  - `0` = Auto Mode
  - `1` = Manual ON
  - `2` = Manual OFF

**Response:**
```
OK
```

**Example:**
```
http://192.168.0.123/setmode?val=1
```

### CORS Headers

All endpoints include CORS headers:
- `Access-Control-Allow-Origin: *`
- `Access-Control-Allow-Methods: GET, POST, OPTIONS`
- `Access-Control-Allow-Headers: Content-Type`

## 🔍 Troubleshooting

### Dashboard Not Loading Data

**Problem**: Dashboard shows "--" for all values

**Solutions:**
1. Check ESP32 IP address in `script.js` matches Serial Monitor output
2. Verify ESP32 is connected to WiFi (check Serial Monitor)
3. Ensure ESP32 and computer are on the same network
4. Check browser console for CORS errors
5. Try accessing ESP32 directly: `http://192.168.0.123/status`

### CORS Errors

**Problem**: Browser console shows CORS policy errors

**Solutions:**
1. Ensure you're using the latest `esp32_backend.ino` code
2. The `handleCORS()` function should be called in all handlers
3. Check that `server.enableCORS(true)` is NOT in the code (causes duplicates)
4. Try accessing from the same origin (ESP32 IP) instead of localhost

### WiFi Connection Issues

**Problem**: ESP32 won't connect to WiFi

**Solutions:**
1. Verify SSID and password are correct
2. Ensure WiFi is 2.4GHz (ESP32 doesn't support 5GHz)
3. Check WiFi signal strength
4. Try resetting ESP32
5. Check Serial Monitor for connection status

### Sensor Readings Are Wrong

**Problem**: Temperature, humidity, or other sensors show incorrect values

**Solutions:**
1. **DHT11**: Check wiring, ensure 3.3V power, add 10kΩ pull-up resistor
2. **Soil Sensor**: Verify analog pin connection, check sensor is in soil
3. **LDR**: Ensure proper voltage divider circuit
4. **Float Switch**: Test with multimeter, verify pull-up resistor

### Pump Not Turning On

**Problem**: Pump doesn't activate in Auto Mode

**Solutions:**
1. Check water tank level (pump won't run if tank is empty)
2. Verify soil moisture threshold (`DRY_SOIL_THRESHOLD`)
3. Test with Manual ON mode
4. Check relay module connections
5. Verify pump power supply

### Manual ON Not Working

**Problem**: Clicking "FORCE ON" doesn't activate pump

**Solutions:**
1. Check ESP32 Serial Monitor for errors
2. Verify relay module is working (LED should light)
3. Test relay with multimeter
4. Ensure pump has proper power supply
5. Check wiring connections

## 🛠️ Advanced Configuration

### Changing Update Frequency

In `script.js`:
```javascript
updateInterval: 1000,  // Update every 1 second (faster)
updateInterval: 5000,  // Update every 5 seconds (slower, saves power)
```

### Adjusting Animation Speed

In `script.js`:
```javascript
animationDuration: 300,  // Faster animations
animationDuration: 1000, // Slower animations
```

### Customizing Dashboard Colors

Edit `styles.css` CSS variables:
```css
:root {
  --primary-gradient: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  --success-color: #10b981;
  --danger-color: #ef4444;
  /* ... more variables */
}
```

## 📝 License

This project is open source and available under the MIT License.

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## 📧 Support

For issues, questions, or suggestions:
1. Check the [Troubleshooting](#troubleshooting) section
2. Review the code comments
3. Open an issue on the repository

## 🎉 Acknowledgments

- ESP32 Community
- Adafruit for DHT sensor library
- Inter font family by Google Fonts

---

**Made with ❤️ for Smart Agriculture**

*Last Updated: January 2026*

