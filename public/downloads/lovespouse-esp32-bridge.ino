/*
 * Watch me Darling — LoveSpouse / MuSe ESP32 BLE Broadcaster Bridge
 *
 * Receives WebSocket commands from Watch me Darling (or any client)
 * and broadcasts the real 11-byte LoveSpouse manufacturer advertisement
 * frame (Company ID 0xFFF0, prefix 6D B6 43 CE 97 FE 42 7C).
 *
 * Required Arduino Libraries:
 *   - ESP32 Board Support (Arduino-ESP32)
 *   - WebSockets by Markus Sattler (Links2004)
 *
 * Connect in Watch me Darling -> Bluetooth Toys -> Local Broadcaster Bridge:
 *   ws://<ESP32-IP>:81
 */

#include <WiFi.h>
#include <WebSocketsServer.h>
#include <BLEDevice.h>
#include <BLEAdvertising.h>

const char* WIFI_SSID = "YOUR_WIFI_NAME";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";

WebSocketsServer webSocket(81);
BLEAdvertising* pAdvertising = nullptr;

// Static 8-byte LoveSpouse / MuSe manufacturer data prefix
const uint8_t LS_PREFIX[8] = { 0x6D, 0xB6, 0x43, 0xCE, 0x97, 0xFE, 0x42, 0x7C };
const uint16_t LS_COMPANY_ID = 0xFFF0;

void broadcastLoveSpouse(int speed, int channel) {
  uint8_t cmd[3];
  if (channel == 1) {
    if (speed <= 0) { cmd[0]=0xD5; cmd[1]=0x96; cmd[2]=0x4C; }
    else if (speed == 1) { cmd[0]=0xD4; cmd[1]=0x1F; cmd[2]=0x5D; }
    else if (speed == 2) { cmd[0]=0xD7; cmd[1]=0x84; cmd[2]=0x6F; }
    else { cmd[0]=0xD6; cmd[1]=0x0D; cmd[2]=0x7E; }
  } else if (channel == 2) {
    if (speed <= 0) { cmd[0]=0xA5; cmd[1]=0x11; cmd[2]=0x3F; }
    else if (speed == 1) { cmd[0]=0xA4; cmd[1]=0x98; cmd[2]=0x2E; }
    else if (speed == 2) { cmd[0]=0xA7; cmd[1]=0x03; cmd[2]=0x1C; }
    else { cmd[0]=0xA6; cmd[1]=0x8A; cmd[2]=0x0D; }
  } else {
    if (speed <= 0) { cmd[0]=0xE5; cmd[1]=0x15; cmd[2]=0x7D; }
    else if (speed == 1) { cmd[0]=0xE4; cmd[1]=0x9C; cmd[2]=0x6C; }
    else if (speed == 2) { cmd[0]=0xE7; cmd[1]=0x07; cmd[2]=0x5E; }
    else { cmd[0]=0xE6; cmd[1]=0x8E; cmd[2]=0x4F; }
  }

  // Little-endian company ID (0xFFF0) + 8-byte prefix + 3-byte command
  std::string mfg;
  mfg.push_back((char)(LS_COMPANY_ID & 0xFF));
  mfg.push_back((char)((LS_COMPANY_ID >> 8) & 0xFF));
  for (int i = 0; i < 8; i++) mfg.push_back((char)LS_PREFIX[i]);
  for (int i = 0; i < 3; i++) mfg.push_back((char)cmd[i]);

  pAdvertising->stop();
  BLEAdvertisementData advData;
  advData.setFlags(0x06);
  advData.setManufacturerData(mfg);
  pAdvertising->setAdvertisementData(advData);
  pAdvertising->setMinInterval(0x20);
  pAdvertising->setMaxInterval(0x40);
  pAdvertising->start();
}

int parseIntField(const String& json, const char* key, int fallback) {
  String needle = String("\"") + key + "\":";
  int idx = json.indexOf(needle);
  if (idx < 0) return fallback;
  int start = idx + needle.length();
  while (start < (int)json.length() && json[start] == ' ') start++;
  return json.substring(start).toInt();
}

void onWsEvent(uint8_t num, WStype_t type, uint8_t* payload, size_t length) {
  if (type == WStype_CONNECTED) {
    webSocket.sendTXT(num, "{\"ok\":true,\"bridge\":\"lovespouse-esp32\"}");
    return;
  }
  if (type == WStype_TEXT) {
    String msg = String((char*)payload);
    int speed = parseIntField(msg, "speed", 0);
    int channel = parseIntField(msg, "channel", 0);
    broadcastLoveSpouse(speed, channel);
    Serial.printf("LoveSpouse TX speed=%d channel=%d\n", speed, channel);
  } else if (type == WStype_DISCONNECTED) {
    broadcastLoveSpouse(0, 0);
  }
}

void setup() {
  Serial.begin(115200);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Connecting WiFi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(400);
    Serial.print(".");
  }
  Serial.println();
  Serial.print("Ready! Enter ws://");
  Serial.print(WiFi.localIP());
  Serial.println(":81 in Watch me Darling");

  BLEDevice::init("WMD-LS-Bridge");
  pAdvertising = BLEDevice::getAdvertising();
  broadcastLoveSpouse(0, 0);

  webSocket.begin();
  webSocket.onEvent(onWsEvent);
}

void loop() {
  webSocket.loop();
}
