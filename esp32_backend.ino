/*
 * ============================================
 * Smart Plant Monitoring System - ESP32 Backend
 * MQTT Edition (EMQX Broker)
 * ============================================
 * Features:
 * - Temperature & Humidity (DHT11)
 * - Soil Moisture Monitoring
 * - Light Level Detection (LDR)
 * - Water Tank Level (Float Switch)
 * - Pump Control (Relay)
 * - Light Bulb Control (Relay)
 * - MQTT Communication over TLS
 * ============================================
 */

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>
#include <DHT.h>
#include <ArduinoJson.h>

// ================= CONFIGURATION =================
// IMPORTANT: Use 2.4GHz WiFi only! ESP32 doesn't support 5GHz
const char* ssid = "seTara_2.4GHz";      // <--- CHANGE THIS
const char* password = "seTara@uitm04";  // <--- CHANGE THIS

// MQTT Broker Configuration
const char* mqtt_broker = "q9ff1c91.ala.asia-southeast1.emqxsl.com";
const int mqtt_port = 8883;  // TLS port
const char* mqtt_username = "ecopulse";
const char* mqtt_password = "ecopulse";
const char* mqtt_status_topic = "ecopulse/esp32_01/status";    // Publish sensor data here
const char* mqtt_command_topic = "ecopulse/esp32_01/command";  // Subscribe to commands here

// Generate unique client ID
const char* mqtt_client_id = "esp32_01";

// ================= PIN DEFINITIONS =================
#define DHTPIN 4              // DHT11 Temperature/Humidity Sensor
#define DHTTYPE DHT11
#define LDR_PIN 34            // Light Dependent Resistor (Analog)
#define SOIL_PIN 35           // Soil Moisture Sensor (Analog)
#define FLOAT_PIN 13          // Water Tank Float Switch (Digital)
#define RELAY_PUMP_PIN 5      // Water Pump Relay Control
#define RELAY_LIGHT_PIN 18    // Light Bulb Relay Control

// ================= GLOBAL VARIABLES =================
// Operation Modes: 0=Auto, 1=Manual ON, 2=Manual OFF
int pumpMode = 0;
int lightMode = 0;

// Sensor Thresholds
const int DRY_SOIL_THRESHOLD = 3000;  // Soil moisture threshold (0-4095)
// Light Sensor: Low value = bright (lots of light), High value = dark (not enough light)
const int DARK_THRESHOLD = 3000;      // Light threshold - above 3000 = dark, turn light ON (0-4095)

// Timing Optimization
const unsigned long LOGIC_INTERVAL = 100;        // Run logic every 100ms
const unsigned long SENSOR_READ_INTERVAL = 2000; // Read sensors every 2 seconds
const unsigned long MQTT_PUBLISH_INTERVAL = 5000; // Publish sensor data every 5 seconds
const unsigned long MQTT_RECONNECT_INTERVAL = 5000; // Reconnect every 5 seconds if disconnected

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
  unsigned long lastMqttReconnectAttempt;
  float lastTemp;
  float lastHum;
  int lastSoil;
  int lastLight;
} systemState = {false, false, 0, 0, 0, 0, 0, 0, 0, 0};

// ================= FORWARD DECLARATIONS =================
void setupWiFi();
void setupMQTT();
void mqttCallback(char* topic, byte* payload, unsigned int length);
void reconnectMQTT();
void publishSensorData();
void runPlantLogic();
void readSensors();

// ================= SETUP =================
void setup() {
  Serial.begin(115200);
  delay(100);
  
  Serial.println("\n\n============================================");
  Serial.println("Smart Plant Monitoring System");
  Serial.println("MQTT Edition - EMQX Broker");
  Serial.println("============================================\n");

  // 1. Hardware Initialization
  Serial.println("[1/4] Initializing hardware...");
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

  // 2. WiFi Connection
  Serial.println("\n[2/4] Connecting to WiFi...");
  setupWiFi();

  // 3. MQTT Setup
  Serial.println("\n[3/4] Setting up MQTT...");
  setupMQTT();

  // 4. Initial Sensor Read
  Serial.println("\n[4/4] Performing initial sensor read...");
  readSensors();
  
  Serial.println("    ✓ System ready!\n");
  Serial.println("============================================");
  Serial.println("MQTT Broker: " + String(mqtt_broker));
  Serial.println("Status Topic: " + String(mqtt_status_topic));
  Serial.println("Command Topic: " + String(mqtt_command_topic));
  Serial.println("============================================\n");
}

// ================= MAIN LOOP =================
void loop() {
  // Maintain MQTT connection
  if (!mqttClient.connected()) {
    unsigned long now = millis();
    if (now - systemState.lastMqttReconnectAttempt >= MQTT_RECONNECT_INTERVAL) {
      systemState.lastMqttReconnectAttempt = now;
      reconnectMQTT();
    }
  }
  
  // Process MQTT messages (non-blocking)
  mqttClient.loop();
  
  // Run plant automation logic
  runPlantLogic();
  
  // Publish sensor data periodically
  unsigned long now = millis();
  if (now - systemState.lastMqttPublish >= MQTT_PUBLISH_INTERVAL) {
    systemState.lastMqttPublish = now;
    publishSensorData();
  }
  
  delay(2);  // Small delay for WiFi/MQTT stack processing
}

// ================= WIFI SETUP =================
void setupWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);  // Critical: Prevents WiFi sleep causing timeouts
  
  WiFi.begin(ssid, password);
  Serial.print("    Connecting");
  
  int timeout = 0;
  const int MAX_TIMEOUT = 30;  // 15 seconds timeout
  
  while (WiFi.status() != WL_CONNECTED && timeout < MAX_TIMEOUT) {
    delay(500);
    Serial.print(".");
    timeout++;
  }
  Serial.println();

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("    ✓ WiFi Connected!");
    Serial.print("    IP Address: ");
    Serial.println(WiFi.localIP());
    Serial.print("    Signal Strength (RSSI): ");
    Serial.print(WiFi.RSSI());
    Serial.println(" dBm");
  } else {
    Serial.println("    ✗ WiFi Connection Failed!");
    Serial.println("    Check SSID and password");
    // Will retry in loop
  }
}

// ================= MQTT SETUP =================
void setupMQTT() {
  // For EMQX with TLS, we need to set root CA certificate
  // Since EMQX uses valid SSL certificates, we can skip certificate validation
  // OR set the root CA if you have it
  secureClient.setInsecure();  // Skip certificate validation (for development)
  // For production, uncomment and set your root CA:
  // secureClient.setCACert(root_ca);
  
  mqttClient.setServer(mqtt_broker, mqtt_port);
  mqttClient.setCallback(mqttCallback);
  mqttClient.setBufferSize(512);  // Increase buffer for JSON messages
  mqttClient.setKeepAlive(60);    // Keep alive 60 seconds
  
  Serial.println("    ✓ MQTT client configured");
  Serial.print("    Broker: ");
  Serial.println(mqtt_broker);
  Serial.print("    Port: ");
  Serial.println(mqtt_port);
  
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
  // Check WiFi first
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println("[MQTT] WiFi not connected, attempting WiFi reconnect...");
    setupWiFi();
    if (WiFi.status() != WL_CONNECTED) {
      Serial.println("[MQTT] WiFi still not connected, skipping MQTT connect");
      return;
    }
  }
  
  // Don't reconnect if already connected
  if (mqttClient.connected()) {
    return;
  }
  
  Serial.print("[MQTT] Attempting connection to broker...");
  
  // Attempt to connect
  if (mqttClient.connect(mqtt_client_id, mqtt_username, mqtt_password)) {
    Serial.println("    ✓ Connected!");
    
    // Subscribe to command topic
    if (mqttClient.subscribe(mqtt_command_topic, 1)) {
      Serial.print("[MQTT] Subscribed to: ");
      Serial.println(mqtt_command_topic);
    } else {
      Serial.println("[MQTT] Failed to subscribe to command topic");
    }
    
    // Publish initial status on connect
    publishSensorData();
    
  } else {
    Serial.print("    ✗ Failed! State: ");
    Serial.println(mqttClient.state());
    Serial.println("[MQTT] Will retry in 5 seconds...");
  }
}

// ================= PUBLISH SENSOR DATA =================
void publishSensorData() {
  // Only publish if connected
  if (!mqttClient.connected()) {
    return;
  }
  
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
  serializeJson(doc, jsonBuffer);
  
  // Publish to MQTT
  if (mqttClient.publish(mqtt_status_topic, jsonBuffer, true)) {
    Serial.print("[MQTT] Published sensor data: ");
    Serial.println(jsonBuffer);
  } else {
    Serial.println("[MQTT] Failed to publish sensor data");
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
    Serial.print("[SENSOR] Temperature: ");
    Serial.print(temp);
    Serial.println(" °C");
  }
  
  if (!isnan(hum)) {
    systemState.lastHum = hum;
    Serial.print("[SENSOR] Humidity: ");
    Serial.print(hum);
    Serial.println(" %");
  }
  
  // Read analog sensors
  systemState.lastSoil = analogRead(SOIL_PIN);
  systemState.lastLight = analogRead(LDR_PIN);
  
  Serial.print("[SENSOR] Soil Moisture: ");
  Serial.println(systemState.lastSoil);
  Serial.print("[SENSOR] Light Level: ");
  Serial.println(systemState.lastLight);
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
    Serial.print("[PUMP] ");
    Serial.println(newPumpState ? "ON" : "OFF");
    
    // Publish immediate status update on relay change
    if (mqttClient.connected()) {
      delay(50);  // Small delay for relay state to stabilize
      publishSensorData();
    }
  }
  
  if (systemState.lightState != newLightState) {
    systemState.lightState = newLightState;
    digitalWrite(RELAY_LIGHT_PIN, newLightState ? HIGH : LOW);
    
    // Debug output
    Serial.print("[LIGHT] ");
    Serial.println(newLightState ? "ON" : "OFF");
    
    // Publish immediate status update on relay change
    if (mqttClient.connected()) {
      delay(50);  // Small delay for relay state to stabilize
      publishSensorData();
    }
  }
}
