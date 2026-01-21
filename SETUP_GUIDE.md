# 🚀 Quick Setup Guide

## 5-Minute Setup

### Step 1: Hardware Setup (5 minutes)

1. **Connect Sensors to ESP32:**
   ```
   DHT11      → Pin 4
   Relay      → Pin 5
   Float      → Pin 13
   LDR        → Pin 34
   Soil       → Pin 35
   ```

2. **Power Connections:**
   - Connect all sensors to 3.3V and GND
   - Connect relay to 5V (if using 5V relay module)
   - Connect pump to relay output

### Step 2: Software Setup (5 minutes)

1. **Install Arduino IDE** (if not installed)
   - Download from: https://www.arduino.cc/en/software

2. **Install ESP32 Board Support:**
   - Open Arduino IDE
   - `File` → `Preferences`
   - Add URL: `https://raw.githubusercontent.com/espressif/arduino-esp32/gh-pages/package_esp32_index.json`
   - `Tools` → `Board` → `Boards Manager`
   - Search "ESP32" → Install

3. **Install DHT Library:**
   - `Sketch` → `Include Library` → `Manage Libraries`
   - Search "DHT sensor library" → Install
   - Also install "Adafruit Unified Sensor"

### Step 3: Configure & Upload (3 minutes)

1. **Edit WiFi in `esp32_backend.ino`:**
   ```cpp
   const char* ssid = "YourWiFiName";
   const char* password = "YourPassword";
   ```

2. **Upload to ESP32:**
   - Connect ESP32 via USB
   - Select: `Tools` → `Board` → `ESP32 Dev Module`
   - Select: `Tools` → `Port` → Your COM port
   - Click `Upload`

3. **Get IP Address:**
   - Open Serial Monitor (`Tools` → `Serial Monitor`)
   - Set baud rate to 115200
   - Wait for: `BACKEND IP ADDRESS: 192.168.0.123`
   - **Copy this IP address!**

### Step 4: Configure Dashboard (2 minutes)

1. **Edit `script.js`:**
   - Open `script.js` in any text editor
   - Find line 9: `espIP: 'http://192.168.0.123',`
   - Replace with your ESP32 IP from Step 3
   - Save file

2. **Open Dashboard:**
   - Double-click `index.html`
   - Or open in web browser
   - Dashboard should connect automatically!

## ✅ Verification Checklist

- [ ] ESP32 connects to WiFi (check Serial Monitor)
- [ ] IP address is displayed in Serial Monitor
- [ ] `script.js` has correct IP address
- [ ] Dashboard opens in browser
- [ ] Connection status shows "Connected" (green dot)
- [ ] Sensor values are updating (not showing "--")

## 🎯 First Test

1. Click **"FORCE ON"** button
2. Check if pump activates
3. Click **"FORCE OFF"** button
4. Pump should stop
5. Click **"AUTO MODE"** to return to automatic control

## ⚠️ Common First-Time Issues

### "Connecting..." Never Changes
- **Fix**: Check IP address in `script.js` matches Serial Monitor

### All Values Show "--"
- **Fix**: Ensure ESP32 and computer are on same WiFi network

### CORS Error in Browser Console
- **Fix**: Make sure you uploaded the latest `esp32_backend.ino` code

### Pump Doesn't Turn On
- **Fix**: Check relay connections and pump power supply

## 📞 Need Help?

See the full [README.md](README.md) for detailed troubleshooting and advanced configuration.

---

**Total Setup Time: ~15 minutes**

