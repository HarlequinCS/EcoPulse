# 📡 API Reference

Complete API documentation for the Smart Plant Monitoring System.

## Base URL

```
http://192.168.0.123
```

Replace `192.168.0.123` with your ESP32's IP address.

## Endpoints

### GET `/status`

Retrieves current sensor readings and system status.

**Request:**
```http
GET /status HTTP/1.1
Host: 192.168.0.123
```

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

**Response Fields:**

| Field | Type | Description | Range/Values |
|-------|------|-------------|--------------|
| `temp` | float \| null | Temperature in Celsius | -40 to 80°C, or `null` if sensor error |
| `hum` | float \| null | Humidity percentage | 0-100%, or `null` if sensor error |
| `soil` | integer | Soil moisture raw value | 0-4095 (higher = drier) |
| `light` | integer | Light level raw value | 0-4095 (higher = brighter) |
| `tank` | integer | Water tank level | `0` = Full, `1` = Empty |
| `pump` | integer | Pump state | `0` = Off, `1` = On |

**Example JavaScript:**
```javascript
fetch('http://192.168.0.123/status')
  .then(response => response.json())
  .then(data => {
    console.log('Temperature:', data.temp);
    console.log('Humidity:', data.hum);
    console.log('Soil Moisture:', data.soil);
  });
```

**Example cURL:**
```bash
curl http://192.168.0.123/status
```

**Status Codes:**
- `200 OK` - Success
- `500 Internal Server Error` - Sensor read failure

---

### GET `/setmode?val={mode}`

Sets the system operation mode.

**Request:**
```http
GET /setmode?val=1 HTTP/1.1
Host: 192.168.0.123
```

**Query Parameters:**

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `val` | integer | Yes | Mode value (0, 1, or 2) |

**Mode Values:**

| Value | Mode | Description |
|-------|------|-------------|
| `0` | Auto | Automatic watering based on soil moisture and tank level |
| `1` | Manual ON | Force pump ON (overrides all checks) |
| `2` | Manual OFF | Force pump OFF |

**Response:**
```
OK
```

**Status Codes:**
- `200 OK` - Mode set successfully
- `400 Bad Request` - Missing or invalid `val` parameter

**Example JavaScript:**
```javascript
// Set to Auto Mode
fetch('http://192.168.0.123/setmode?val=0')
  .then(response => response.text())
  .then(data => console.log(data)); // "OK"

// Set to Manual ON
fetch('http://192.168.0.123/setmode?val=1')
  .then(response => response.text())
  .then(data => console.log(data)); // "OK"

// Set to Manual OFF
fetch('http://192.168.0.123/setmode?val=2')
  .then(response => response.text())
  .then(data => console.log(data)); // "OK"
```

**Example cURL:**
```bash
# Auto Mode
curl "http://192.168.0.123/setmode?val=0"

# Manual ON
curl "http://192.168.0.123/setmode?val=1"

# Manual OFF
curl "http://192.168.0.123/setmode?val=2"
```

---

## CORS Headers

All endpoints include the following CORS headers:

```
Access-Control-Allow-Origin: *
Access-Control-Allow-Methods: GET, POST, OPTIONS
Access-Control-Allow-Headers: Content-Type
```

This allows cross-origin requests from web browsers.

---

## Error Handling

### Invalid Mode Value

**Request:**
```http
GET /setmode?val=99 HTTP/1.1
```

**Response:**
```
HTTP/1.1 200 OK
Content-Type: text/plain

OK
```

*Note: Invalid values are accepted but may cause unexpected behavior. Use only 0, 1, or 2.*

### Missing Parameter

**Request:**
```http
GET /setmode HTTP/1.1
```

**Response:**
```http
HTTP/1.1 400 Bad Request
Content-Type: text/plain

Missing val
```

### Sensor Error

If DHT11 sensor fails to read:

**Response:**
```json
{
  "temp": null,
  "hum": null,
  "soil": 2500,
  "light": 1800,
  "tank": 0,
  "pump": 1
}
```

Temperature and humidity will be `null` instead of numeric values.

---

## Rate Limiting

- No rate limiting is implemented
- Recommended: Poll `/status` no more than once per second
- Default dashboard update interval: 2 seconds

---

## Network Requirements

- ESP32 and client device must be on the same WiFi network
- ESP32 must have stable WiFi connection
- Port 80 must be accessible (default HTTP port)

---

## Testing with Postman

1. **Get Status:**
   - Method: `GET`
   - URL: `http://192.168.0.123/status`
   - Headers: None required

2. **Set Mode:**
   - Method: `GET`
   - URL: `http://192.168.0.123/setmode?val=1`
   - Headers: None required

---

## Example Integration

### Python Example

```python
import requests

ESP32_IP = "http://192.168.0.123"

# Get status
response = requests.get(f"{ESP32_IP}/status")
data = response.json()
print(f"Temperature: {data['temp']}°C")
print(f"Humidity: {data['hum']}%")

# Set to Auto Mode
response = requests.get(f"{ESP32_IP}/setmode?val=0")
print(response.text)  # "OK"
```

### Node.js Example

```javascript
const fetch = require('node-fetch');

const ESP32_IP = 'http://192.168.0.123';

// Get status
async function getStatus() {
  const response = await fetch(`${ESP32_IP}/status`);
  const data = await response.json();
  console.log('Temperature:', data.temp);
  return data;
}

// Set mode
async function setMode(mode) {
  const response = await fetch(`${ESP32_IP}/setmode?val=${mode}`);
  const text = await response.text();
  console.log('Response:', text);
}

// Usage
getStatus();
setMode(1); // Manual ON
```

---

**Last Updated: January 2026**

