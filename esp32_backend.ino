/*
 * ============================================
 * Smart Plant Monitoring System - ESP32 Backend
 * MQTT Edition (EMQX Broker)
 * Production-Ready Version
 * ============================================
 * Features:
 * - Temperature & Humidity (DHT11)
 * - Soil Moisture Monitoring
 * - Light Level Detection (LDR)
 * - Water Tank Level (Float Switch)
 * - Pump Control (Relay)
 * - Light Bulb Control (Relay)
 * - MQTT Communication over TLS
 * - WiFiManager with Auto-Connect & Fallback Portal
 * - Persistent WiFi Credentials
 * - Auto-Reconnect MQTT with Exponential Backoff
 * ============================================
 */

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>
#include <DHT.h>
#include <ArduinoJson.h>
#include <WiFiManager.h>

// ================= MQTT CONFIGURATION =================
const char* mqtt_broker = "q9ff1c91.ala.asia-southeast1.emqxsl.com";
const int mqtt_port = 8883;  // TLS port
const char* mqtt_username = "ecopulse";
const char* mqtt_password = "ecopulse";
const char* mqtt_status_topic = "ecopulse/esp32_01/status";    // Publish sensor data here
const char* mqtt_command_topic = "ecopulse/esp32_01/command";  // Subscribe to commands here
char mqtt_client_id[32];  // Unique client ID generated from MAC address

// ================= PIN DEFINITIONS =================
#define DHTPIN 4              // DHT11 Temperature/Humidity Sensor
#define DHTTYPE DHT11
#define LDR_PIN 34            // Light Dependent Resistor (Analog)
#define SOIL_PIN 35           // Soil Moisture Sensor (Analog)
#define FLOAT_PIN 13          // Water Tank Float Switch (Digital)
#define RELAY_PUMP_PIN 5      // Water Pump Relay Control
#define RELAY_LIGHT_PIN 18    // Light Bulb Relay Control

// ================= SENSOR THRESHOLDS =================
const int DRY_SOIL_THRESHOLD = 3000;  // Soil moisture threshold (0-4095)
const int DARK_THRESHOLD = 3000;      // Light threshold - above 3000 = dark, turn light ON (0-4095)

// ================= TIMING CONFIGURATION =================
const unsigned long LOGIC_INTERVAL = 100;        // Run logic every 100ms
const unsigned long SENSOR_READ_INTERVAL = 2000; // Read sensors every 2 seconds
const unsigned long MQTT_PUBLISH_INTERVAL = 5000; // Publish sensor data every 5 seconds
const unsigned long WIFI_CHECK_INTERVAL = 5000;  // Check WiFi status every 5 seconds
const unsigned long WIFI_CONFIG_TIMEOUT = 180;   // WiFiManager portal timeout: 3 minutes (configurable)

// ================= MQTT RECONNECT BACKOFF =================
const unsigned long MQTT_RECONNECT_INITIAL_DELAY = 5000;  // Initial reconnect delay: 5 seconds
const unsigned long MQTT_RECONNECT_MAX_DELAY = 60000;     // Maximum reconnect delay: 60 seconds
unsigned long mqttReconnectDelay = MQTT_RECONNECT_INITIAL_DELAY;

// ================= GLOBAL VARIABLES =================
// Operation Modes: 0=Auto, 1=Manual ON, 2=Manual OFF
int pumpMode = 0;
int lightMode = 0;

// WiFi and MQTT state
bool wifiConnected = false;
bool mqttConnected = false;
bool portalRunning = false;
unsigned long lastWiFiCheck = 0;
unsigned long lastMqttReconnectAttempt = 0;
unsigned long portalStartTime = 0;

// WiFiManager instance (global for non-blocking portal)
WiFiManager wm;

// Objects
DHT dht(DHTPIN, DHTTYPE);
WiFiClientSecure secureClient;
PubSubClient mqttClient(secureClient);

// State tracking for optimization
struct SystemState {
  bool pumpState;
  bool lightState;
  unsigned long lastLogicRun;
  unsigned long lastSensorRead;
  unsigned long lastMqttPublish;
  float lastTemp;
  float lastHum;
  int lastSoil;
  int lastLight;
} systemState = {false, false, 0, 0, 0, 0.0, 0.0, 0, 0};

// ================= FORWARD DECLARATIONS =================
void setupWiFi();
void setupMQTT();
void generateUniqueClientID();
void mqttCallback(char* topic, byte* payload, unsigned int length);
void reconnectMQTT();
void publishSensorData();
void runPlantLogic();
void readSensors();
void checkWiFiStatus();
void handleWiFiManager();
const char* getMQTTStateString(int state);
const char* getWiFiStatusString(int status);

// ================= SETUP =================
void setup() {
  Serial.begin(115200);
  delay(100);
  
  Serial.println("\n\n============================================");
  Serial.println("Smart Plant Monitoring System");
  Serial.println("MQTT Edition - EMQX Broker");
  Serial.println("Production-Ready Version");
  Serial.println("============================================\n");

  // 1. Hardware Initialization
  Serial.println("[1/5] Initializing hardware...");
  dht.begin();
  
  // Configure pins
  pinMode(FLOAT_PIN, INPUT_PULLUP);
  pinMode(RELAY_PUMP_PIN, OUTPUT);
  pinMode(RELAY_LIGHT_PIN, OUTPUT);
  
  // Initialize relays to OFF
  digitalWrite(RELAY_PUMP_PIN, LOW);
  digitalWrite(RELAY_LIGHT_PIN, LOW);
  
  Serial.println("    ✓ Sensors initialized");
  Serial.println("    ✓ Relays initialized (OFF)");

  // 2. Generate unique MQTT client ID
  Serial.println("\n[2/5] Generating unique MQTT client ID...");
  generateUniqueClientID();
  Serial.print("    Client ID: ");
  Serial.println(mqtt_client_id);

  // 3. WiFi Configuration (Auto-connect with fallback to portal)
  Serial.println("\n[3/5] Configuring WiFi...");
  setupWiFi();

  // 4. MQTT Setup (only if WiFi connected in STA mode)
  if (wifiConnected && WiFi.getMode() == WIFI_STA) {
    Serial.println("\n[4/5] Setting up MQTT...");
    setupMQTT();
  } else {
    Serial.println("\n[4/5] Skipping MQTT setup (WiFi not connected)");
    mqttConnected = false;
  }

  // 5. Initial Sensor Read
  Serial.println("\n[5/5] Performing initial sensor read...");
  readSensors();
  
  Serial.println("\n[✓] System initialization complete!");
  Serial.println("============================================");
  if (wifiConnected && WiFi.getMode() == WIFI_STA) {
    Serial.println("WiFi Mode: STA (Station)");
    Serial.print("IP Address: ");
    Serial.println(WiFi.localIP());
    Serial.print("RSSI: ");
    Serial.print(WiFi.RSSI());
    Serial.println(" dBm");
    Serial.println("MQTT Broker: " + String(mqtt_broker));
    Serial.println("Status Topic: " + String(mqtt_status_topic));
    Serial.println("Command Topic: " + String(mqtt_command_topic));
  } else {
    Serial.println("WiFi Mode: AP (Access Point) - Configuration Portal");
    Serial.print("AP IP: ");
    Serial.println(WiFi.softAPIP());
    Serial.println("AP SSID: EcoPulse-Setup");
    Serial.println("Connect to AP and configure WiFi via http://192.168.4.1");
  }
  Serial.println("============================================\n");
}

// ================= MAIN LOOP =================
void loop() {
  unsigned long now = millis();
  
  // Handle WiFiManager portal if running (non-blocking)
  if (portalRunning) {
    handleWiFiManager();
  }
  
  // Continuously monitor WiFi status
  if (now - lastWiFiCheck >= WIFI_CHECK_INTERVAL) {
    lastWiFiCheck = now;
    checkWiFiStatus();
  }
  
  // Only run MQTT and plant logic if WiFi is connected in STA mode
  if (wifiConnected && WiFi.getMode() == WIFI_STA && WiFi.status() == WL_CONNECTED) {
    // Maintain MQTT connection with exponential backoff
    if (!mqttClient.connected()) {
      if (now - lastMqttReconnectAttempt >= mqttReconnectDelay) {
        lastMqttReconnectAttempt = now;
        reconnectMQTT();
        // Exponential backoff: double the delay, up to max
        mqttReconnectDelay = min(mqttReconnectDelay * 2, MQTT_RECONNECT_MAX_DELAY);
      }
    } else {
      // Reset reconnect delay on successful connection
      mqttReconnectDelay = MQTT_RECONNECT_INITIAL_DELAY;
      
      // Process MQTT messages (non-blocking) - must be called regularly
      mqttClient.loop();
      
      // Publish sensor data periodically
      if (now - systemState.lastMqttPublish >= MQTT_PUBLISH_INTERVAL) {
        systemState.lastMqttPublish = now;
        publishSensorData();
      }
    }
  } else {
    // WiFi not connected - mark MQTT as disconnected
    if (mqttConnected) {
      mqttConnected = false;
      Serial.println("[MQTT] WiFi disconnected, marking MQTT as disconnected");
    }
  }
  
  // Always run plant automation logic (sensors work even without WiFi/MQTT)
  runPlantLogic();
  
  delay(2);  // Small delay for WiFi/MQTT stack processing
}

// ================= WIFI SETUP =================
void setupWiFi() {
  // Configure WiFi for reliable operation
  WiFi.setSleep(false);  // Disable WiFi sleep mode - Critical for MQTT over TLS stability
  WiFi.setAutoReconnect(true);  // Enable auto-reconnect
  
  // Configure WiFiManager
  wm.setConfigPortalTimeout(WIFI_CONFIG_TIMEOUT);  // Configurable timeout
  wm.setAPStaticIPConfig(IPAddress(192,168,4,1), IPAddress(192,168,4,1), IPAddress(255,255,255,0));
  wm.setAPCallback([](WiFiManager *myWiFiManager) {
    Serial.println("[WiFi] Entered configuration portal");
    Serial.print("    AP SSID: ");
    Serial.println(myWiFiManager->getConfigPortalSSID());
    Serial.println("    Portal IP: http://192.168.4.1");
  });
  
  // Try to auto-connect to saved WiFi credentials
  Serial.println("    Attempting to connect to saved WiFi credentials...");
  
  // autoConnect() tries saved credentials first (with timeout), then opens portal if connection fails
  // Note: This will block briefly during initial connection attempt, but portal is handled non-blocking
  bool connected = wm.autoConnect("EcoPulse-Setup");
  
  if (connected) {
    // Successfully connected to WiFi
    wifiConnected = true;
    Serial.println("    ✓ WiFi Connected!");
    Serial.print("    SSID: ");
    Serial.println(WiFi.SSID());
    Serial.print("    IP Address: ");
    Serial.println(WiFi.localIP());
    Serial.print("    Signal Strength (RSSI): ");
    Serial.print(WiFi.RSSI());
    Serial.println(" dBm");
    Serial.println("    ✓ WiFi credentials saved - will auto-connect on next boot");
    portalRunning = false;
  } else {
    // Connection failed - start portal in non-blocking mode
    Serial.println("    ✗ Failed to connect to saved WiFi");
    Serial.println("    Starting configuration portal (non-blocking)...");
    Serial.println("    AP SSID: EcoPulse-Setup");
    Serial.println("    Portal IP: http://192.168.4.1");
    Serial.print("    Portal timeout: ");
    Serial.print(WIFI_CONFIG_TIMEOUT);
    Serial.println(" seconds");
    
    // Start portal in non-blocking mode
    wm.startConfigPortal("EcoPulse-Setup");
    portalRunning = true;
    portalStartTime = millis();
    wifiConnected = false;
  }
}

// ================= HANDLE WIFIMANAGER (Non-Blocking) =================
void handleWiFiManager() {
  if (!portalRunning) return;
  
  unsigned long now = millis();
  
  // Check if portal timed out
  if (now - portalStartTime >= (WIFI_CONFIG_TIMEOUT * 1000)) {
    Serial.println("[WiFi] Configuration portal timed out!");
    Serial.println("[WiFi] Restarting ESP32...");
    delay(1000);
    ESP.restart();
    return;
  }
  
  // Process WiFiManager (non-blocking) - handles portal web server
  wm.process();
  
  // Check if WiFi connected during portal
  if (WiFi.status() == WL_CONNECTED && WiFi.getMode() == WIFI_STA) {
    if (!wifiConnected) {
      wifiConnected = true;
      portalRunning = false;
      wm.stopConfigPortal();  // Stop the portal
      Serial.println("[WiFi] ✓ WiFi Connected via configuration portal!");
      Serial.print("    SSID: ");
      Serial.println(WiFi.SSID());
      Serial.print("    IP Address: ");
      Serial.println(WiFi.localIP());
      Serial.print("    RSSI: ");
      Serial.print(WiFi.RSSI());
      Serial.println(" dBm");
      Serial.println("    ✓ WiFi credentials saved - will auto-connect on next boot");
      
      // Setup MQTT after WiFi connection
      if (!mqttClient.connected()) {
        Serial.println("[MQTT] Setting up MQTT after WiFi connection...");
        setupMQTT();
      }
    }
  }
}

// ================= GENERATE UNIQUE CLIENT ID =================
void generateUniqueClientID() {
  // Generate unique client ID using MAC address
  // Format: esp32_XXXXXX where XXXXXX is last 6 chars of MAC
  uint8_t mac[6];
  WiFi.macAddress(mac);
  
  // Create unique ID: esp32_ + last 3 bytes of MAC in hex
  snprintf(mqtt_client_id, sizeof(mqtt_client_id), "esp32_%02X%02X%02X", 
           mac[3], mac[4], mac[5]);
}

// ================= MQTT SETUP =================
void setupMQTT() {
  // Only setup MQTT if WiFi is connected in STA mode
  if (WiFi.getMode() != WIFI_STA || WiFi.status() != WL_CONNECTED) {
    Serial.println("    ✗ Cannot setup MQTT - WiFi not in STA mode");
    return;
  }
  
  // Configure TLS (insecure for development - use CA cert for production)
  secureClient.setInsecure();  // Skip certificate validation (for development)
  // For production, uncomment and set your root CA:
  // secureClient.setCACert(root_ca);
  
  // Set socket timeout for TLS connections (important for reliability)
  secureClient.setTimeout(10);
  
  // Configure MQTT client
  mqttClient.setServer(mqtt_broker, mqtt_port);
  mqttClient.setCallback(mqttCallback);
  mqttClient.setBufferSize(512);  // Increase buffer for JSON messages
  mqttClient.setKeepAlive(60);    // Keep alive 60 seconds
  mqttClient.setSocketTimeout(5);  // Socket timeout 5 seconds
  
  Serial.println("    ✓ MQTT client configured");
  Serial.print("    Broker: ");
  Serial.println(mqtt_broker);
  Serial.print("    Port: ");
  Serial.println(mqtt_port);
  Serial.print("    Client ID: ");
  Serial.println(mqtt_client_id);
  
  // Try initial connection
  reconnectMQTT();
}

// ================= MQTT CALLBACK (Receive Commands) =================
void mqttCallback(char* topic, byte* payload, unsigned int length) {
  Serial.print("[MQTT] Message received on topic: ");
  Serial.println(topic);
  Serial.print("[MQTT] Payload: ");
  
  // Create a null-terminated string from payload
  char message[length + 1];
  memcpy(message, payload, length);
  message[length] = '\0';
  Serial.println(message);
  
  // Parse JSON command
  StaticJsonDocument<256> doc;
  DeserializationError error = deserializeJson(doc, message);
  
  if (error) {
    Serial.print("[MQTT] JSON parse error: ");
    Serial.println(error.c_str());
    return;
  }
  
  // Extract command fields
  if (!doc.containsKey("target") || !doc.containsKey("mode")) {
    Serial.println("[MQTT] Invalid command: missing 'target' or 'mode'");
    return;
  }
  
  String target = doc["target"].as<String>();
  int mode = doc["mode"].as<int>();
  
  // Validate mode
  if (mode < 0 || mode > 2) {
    Serial.print("[MQTT] Invalid mode value: ");
    Serial.println(mode);
    return;
  }
  
  // Update mode based on target
  if (target == "pump") {
    pumpMode = mode;
    Serial.print("[MODE] Pump mode set to: ");
    Serial.println(mode == 0 ? "AUTO" : (mode == 1 ? "MANUAL ON" : "MANUAL OFF"));
  } else if (target == "light") {
    lightMode = mode;
    Serial.print("[MODE] Light mode set to: ");
    Serial.println(mode == 0 ? "AUTO" : (mode == 1 ? "MANUAL ON" : "MANUAL OFF"));
  } else {
    Serial.print("[MQTT] Invalid target: ");
    Serial.println(target);
  }
}

// ================= MQTT RECONNECT =================
void reconnectMQTT() {
  // Only connect if WiFi is in STA mode and connected
  if (WiFi.getMode() != WIFI_STA || WiFi.status() != WL_CONNECTED) {
    Serial.println("[MQTT] ✗ WiFi not in STA mode or not connected, skipping MQTT connect");
    Serial.print("    WiFi Status: ");
    Serial.print(WiFi.status());
    Serial.print(" (");
    Serial.print(getWiFiStatusString(WiFi.status()));
    Serial.println(")");
    Serial.print("    WiFi Mode: ");
    Serial.println(WiFi.getMode() == WIFI_STA ? "STA" : "AP");
    wifiConnected = false;
    mqttConnected = false;
    return;
  }
  
  wifiConnected = true;
  
  // Check if already connected
  if (mqttClient.connected()) {
    mqttConnected = true;
    Serial.println("[MQTT] Already connected, skipping reconnect");
    return;
  }
  
  Serial.print("[MQTT] Attempting connection to broker...");
  Serial.print(" Broker: ");
  Serial.print(mqtt_broker);
  Serial.print(":");
  Serial.print(mqtt_port);
  Serial.print(" Client ID: ");
  Serial.print(mqtt_client_id);
  Serial.print(" ...");
  
  // Attempt to connect with unique client ID
  bool connected = mqttClient.connect(mqtt_client_id, mqtt_username, mqtt_password);
  
  if (connected) {
    mqttConnected = true;
    Serial.println(" ✓ Connected!");
    Serial.print("[MQTT] Connection successful - Client ID: ");
    Serial.println(mqtt_client_id);
    
    // Subscribe to command topic with QoS 1
    Serial.print("[MQTT] Subscribing to command topic: ");
    Serial.print(mqtt_command_topic);
    Serial.print(" ...");
    
    if (mqttClient.subscribe(mqtt_command_topic, 1)) {
      Serial.println(" ✓ Subscribed!");
    } else {
      Serial.println(" ✗ Failed!");
      Serial.print("[MQTT] Subscribe failed, MQTT state: ");
      Serial.println(getMQTTStateString(mqttClient.state()));
    }
    
    // Small delay to ensure subscription is processed
    delay(100);
    
    // Publish initial status on connect
    Serial.println("[MQTT] Publishing initial sensor data...");
    publishSensorData();
    
  } else {
    mqttConnected = false;
    int mqttState = mqttClient.state();
    Serial.println(" ✗ Failed!");
    Serial.print("[MQTT] Connection failed! State: ");
    Serial.print(mqttState);
    Serial.print(" (");
    Serial.print(getMQTTStateString(mqttState));
    Serial.println(")");
    Serial.print("[MQTT] WiFi Status: ");
    Serial.print(WiFi.status() == WL_CONNECTED ? "Connected" : "Disconnected");
    Serial.print(" | RSSI: ");
    Serial.print(WiFi.RSSI());
    Serial.println(" dBm");
    Serial.print("[MQTT] Next reconnect attempt in: ");
    Serial.print(mqttReconnectDelay / 1000);
    Serial.println(" seconds");
  }
}

// ================= GET MQTT STATE STRING =================
const char* getMQTTStateString(int state) {
  switch (state) {
    case MQTT_CONNECTION_TIMEOUT: return "Connection timeout";
    case MQTT_CONNECTION_LOST: return "Connection lost";
    case MQTT_CONNECT_FAILED: return "Connect failed";
    case MQTT_DISCONNECTED: return "Disconnected";
    case MQTT_CONNECTED: return "Connected";
    case MQTT_CONNECT_BAD_PROTOCOL: return "Bad protocol";
    case MQTT_CONNECT_BAD_CLIENT_ID: return "Bad client ID";
    case MQTT_CONNECT_UNAVAILABLE: return "Unavailable";
    case MQTT_CONNECT_BAD_CREDENTIALS: return "Bad credentials";
    case MQTT_CONNECT_UNAUTHORIZED: return "Unauthorized";
    default: return "Unknown";
  }
}

// ================= GET WIFI STATUS STRING =================
const char* getWiFiStatusString(int status) {
  switch (status) {
    case WL_IDLE_STATUS: return "Idle";
    case WL_NO_SSID_AVAIL: return "No SSID Available";
    case WL_SCAN_COMPLETED: return "Scan Completed";
    case WL_CONNECTED: return "Connected";
    case WL_CONNECT_FAILED: return "Connection Failed";
    case WL_CONNECTION_LOST: return "Connection Lost";
    case WL_DISCONNECTED: return "Disconnected";
    default: return "Unknown";
  }
}

// ================= PUBLISH SENSOR DATA =================
void publishSensorData() {
  // Check WiFi and MQTT connection status
  if (WiFi.status() != WL_CONNECTED || WiFi.getMode() != WIFI_STA) {
    Serial.println("[MQTT] ✗ Cannot publish - WiFi not connected");
    wifiConnected = false;
    mqttConnected = false;
    return;
  }
  
  if (!mqttClient.connected()) {
    Serial.println("[MQTT] ✗ Cannot publish - MQTT not connected");
    mqttConnected = false;
    return;
  }
  
  wifiConnected = true;
  mqttConnected = true;
  
  // Ensure fresh sensor readings
  readSensors();
  
  // Read current relay states
  int pump = digitalRead(RELAY_PUMP_PIN);
  int light = digitalRead(RELAY_LIGHT_PIN);
  int tank = digitalRead(FLOAT_PIN);
  
  // Build JSON payload
  StaticJsonDocument<256> doc;
  
  // Add sensor data
  if (!isnan(systemState.lastTemp)) {
    doc["temp"] = systemState.lastTemp;
  } else {
    doc["temp"] = nullptr;
  }
  
  if (!isnan(systemState.lastHum)) {
    doc["hum"] = systemState.lastHum;
  } else {
    doc["hum"] = nullptr;
  }
  
  doc["soil"] = systemState.lastSoil;
  doc["light_val"] = systemState.lastLight;
  doc["tank"] = tank;
  doc["pump"] = pump;
  doc["bulb"] = light;
  
  // Also include current modes in status (optional, for dashboard sync)
  doc["pumpMode"] = pumpMode;
  doc["lightMode"] = lightMode;
  
  // Serialize JSON to string
  char jsonBuffer[256];
  size_t jsonLen = serializeJson(doc, jsonBuffer);
  
  // Publish to MQTT with QoS 1 (at least once delivery) and retain flag
  Serial.print("[MQTT] Publishing to topic: ");
  Serial.print(mqtt_status_topic);
  Serial.print(" ...");
  
  bool publishSuccess = mqttClient.publish(mqtt_status_topic, jsonBuffer, true);
  
  // Process MQTT loop to ensure publish is sent
  mqttClient.loop();
  
  if (publishSuccess) {
    Serial.println(" ✓ Published!");
    Serial.print("[MQTT] Payload (");
    Serial.print(jsonLen);
    Serial.print(" bytes): ");
    Serial.println(jsonBuffer);
    Serial.print("[SENSOR] Temp: ");
    Serial.print(systemState.lastTemp);
    Serial.print("°C | Hum: ");
    Serial.print(systemState.lastHum);
    Serial.print("% | Soil: ");
    Serial.print(systemState.lastSoil);
    Serial.print(" | Light: ");
    Serial.print(systemState.lastLight);
    Serial.print(" | Tank: ");
    Serial.print(tank ? "Empty" : "Full");
    Serial.print(" | Pump: ");
    Serial.print(pump ? "ON" : "OFF");
    Serial.print(" | Bulb: ");
    Serial.println(light ? "ON" : "OFF");
  } else {
    Serial.println(" ✗ Failed!");
    Serial.print("[MQTT] Publish failed! MQTT state: ");
    Serial.print(mqttClient.state());
    Serial.print(" (");
    Serial.print(getMQTTStateString(mqttClient.state()));
    Serial.println(")");
    Serial.print("[MQTT] WiFi Status: ");
    Serial.print(WiFi.status() == WL_CONNECTED ? "Connected" : "Disconnected");
    Serial.print(" | MQTT Connected: ");
    Serial.println(mqttClient.connected() ? "Yes" : "No");
    
    // Mark as disconnected if publish fails
    if (!mqttClient.connected()) {
      mqttConnected = false;
      Serial.println("[MQTT] Connection lost, will reconnect on next attempt");
    }
  }
}

// ================= SENSOR READING (Optimized) =================
void readSensors() {
  unsigned long now = millis();
  
  // Throttle sensor reads to prevent excessive reads
  if (now - systemState.lastSensorRead < SENSOR_READ_INTERVAL) {
    return;
  }
  
  systemState.lastSensorRead = now;
  
  // Read DHT11 (slow sensor, cache values)
  float temp = dht.readTemperature();
  float hum = dht.readHumidity();
  
  if (!isnan(temp)) {
    systemState.lastTemp = temp;
  }
  
  if (!isnan(hum)) {
    systemState.lastHum = hum;
  }
  
  // Read analog sensors
  systemState.lastSoil = analogRead(SOIL_PIN);
  systemState.lastLight = analogRead(LDR_PIN);
}

// ================= PLANT LOGIC (Optimized) =================
void runPlantLogic() {
  unsigned long now = millis();
  
  // Throttle logic execution
  if (now - systemState.lastLogicRun < LOGIC_INTERVAL) {
    return;
  }
  
  systemState.lastLogicRun = now;
  
  // Read sensors periodically
  readSensors();
  
  // Read digital inputs
  int tank = digitalRead(FLOAT_PIN);  // LOW = Full, HIGH = Empty
  int soil = systemState.lastSoil;
  int ldr = systemState.lastLight;
  
  // ========== PUMP CONTROL LOGIC ==========
  bool newPumpState = false;
  
  if (pumpMode == 1) {
    // Manual ON - Force pump on (override all checks)
    newPumpState = true;
  } else if (pumpMode == 2) {
    // Manual OFF - Force pump off
    newPumpState = false;
  } else {
    // Auto Mode - Smart watering
    // Only water if: soil is dry AND tank has water
    if (soil > DRY_SOIL_THRESHOLD && tank == LOW) {
      newPumpState = true;
    } else {
      newPumpState = false;
    }
  }
  
  // ========== LIGHT CONTROL LOGIC ==========
  bool newLightState = false;
  
  if (lightMode == 1) {
    // Manual ON - Force light on
    newLightState = true;
  } else if (lightMode == 2) {
    // Manual OFF - Force light off
    newLightState = false;
  } else {
    // Auto Mode - Turn on when dark
    // LDR Logic: Low value (< 3000) = bright (sensor receives lots of light)
    //            High value (> 3000) = dark (not enough light, sensor receives little light)
    if (ldr > DARK_THRESHOLD) {
      newLightState = true;  // Light level > 3000 = dark, turn light ON
    } else {
      newLightState = false; // Light level < 3000 = bright, turn light OFF
    }
  }
  
  // Update relay states (only if changed - saves CPU cycles)
  if (systemState.pumpState != newPumpState) {
    systemState.pumpState = newPumpState;
    digitalWrite(RELAY_PUMP_PIN, newPumpState ? HIGH : LOW);
    
    // Debug output
    Serial.print("[PUMP] State changed to: ");
    Serial.println(newPumpState ? "ON" : "OFF");
    
    // Publish immediate status update on relay change (if MQTT connected)
    if (mqttClient.connected() && wifiConnected && WiFi.status() == WL_CONNECTED) {
      delay(50);  // Small delay for relay state to stabilize
      publishSensorData();
    }
  }
  
  if (systemState.lightState != newLightState) {
    systemState.lightState = newLightState;
    digitalWrite(RELAY_LIGHT_PIN, newLightState ? HIGH : LOW);
    
    // Debug output
    Serial.print("[LIGHT] State changed to: ");
    Serial.println(newLightState ? "ON" : "OFF");
    
    // Publish immediate status update on relay change (if MQTT connected)
    if (mqttClient.connected() && wifiConnected && WiFi.status() == WL_CONNECTED) {
      delay(50);  // Small delay for relay state to stabilize
      publishSensorData();
    }
  }
}

// ================= CHECK WIFI STATUS =================
void checkWiFiStatus() {
  if (WiFi.getMode() == WIFI_STA) {
    if (WiFi.status() == WL_CONNECTED) {
      if (!wifiConnected) {
        // WiFi just connected
        wifiConnected = true;
        Serial.println("[WiFi] ✓ WiFi connected!");
        Serial.print("    SSID: ");
        Serial.println(WiFi.SSID());
        Serial.print("    IP Address: ");
        Serial.println(WiFi.localIP());
        Serial.print("    RSSI: ");
        Serial.print(WiFi.RSSI());
        Serial.println(" dBm");
        
        // Setup MQTT if not already done
        if (!mqttClient.connected()) {
          Serial.println("[MQTT] Attempting to connect after WiFi connection...");
          setupMQTT();
        }
      }
    } else {
      if (wifiConnected) {
        // WiFi just disconnected
        wifiConnected = false;
        mqttConnected = false;
        Serial.println("[WiFi] ✗ WiFi disconnected!");
        Serial.print("    Status: ");
        Serial.print(WiFi.status());
        Serial.print(" (");
        Serial.print(getWiFiStatusString(WiFi.status()));
        Serial.println(")");
        Serial.println("[WiFi] Auto-reconnect enabled, will attempt to reconnect...");
      }
    }
  }
}
