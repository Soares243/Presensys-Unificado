/*
  PresenSys - Sensor biometrico digital
  Versao final adaptada ao fluxo do layout PresenSys

  Fluxo esperado:
  1) Tela "Cadastro Biometrico" abriu:
     Bridge/backend envia: MODE_REGISTER

  2) Usuario informou/preencheu o ID da digital e clicou em salvar/cadastrar:
     Bridge/backend envia: ENROLL;<id>
     Exemplo: ENROLL;3

  3) Tela "Presencas" abriu:
     Bridge/backend envia: MODE_ATTENDANCE
     Arduino fica lendo digitais cadastradas sozinho, sem botao na tela.

  Biblioteca Arduino IDE:
  - Adafruit Fingerprint Sensor Library

  Ligacao comum Arduino UNO/Nano:
  Sensor TX -> pino 2 do Arduino
  Sensor RX -> pino 3 do Arduino
  VCC       -> 5V ou 3.3V conforme o modulo
  GND       -> GND

  Serial USB computador/bridge: 9600
  Serial sensor digital:       57600
*/

#include <Adafruit_Fingerprint.h>
#include <SoftwareSerial.h>

#define SENSOR_RX_PIN 2
#define SENSOR_TX_PIN 3
#define LED_STATUS 13

#define DISPOSITIVO_ID "arduino-digital-01"
#define SERIAL_PC_BAUD 9600
#define SENSOR_BAUD 57600
#define MAX_DIGITAIS 127
#define COOLDOWN_PRESENCA_MS 5000

SoftwareSerial fingerSerial(SENSOR_RX_PIN, SENSOR_TX_PIN);
Adafruit_Fingerprint finger = Adafruit_Fingerprint(&fingerSerial);

enum ModoSistema {
  MODO_PARADO,
  MODO_CADASTRO,
  MODO_PRESENCA
};

ModoSistema modoAtual = MODO_PARADO;
String serialBuffer = "";
int ultimoIdPresenca = -1;
unsigned long ultimaPresencaMs = 0;

void responder(String msg) {
  Serial.println(msg);
}

String parte(String texto, int indice, char separador) {
  int inicio = 0;
  int atual = 0;

  for (unsigned int i = 0; i <= texto.length(); i++) {
    if (i == texto.length() || texto.charAt(i) == separador) {
      if (atual == indice) {
        return texto.substring(inicio, i);
      }
      atual++;
      inicio = i + 1;
    }
  }

  return "";
}

void piscarLed(int vezes, int tempoMs) {
  for (int i = 0; i < vezes; i++) {
    digitalWrite(LED_STATUS, HIGH);
    delay(tempoMs);
    digitalWrite(LED_STATUS, LOW);
    delay(tempoMs);
  }
}

bool sensorOk() {
  finger.begin(SENSOR_BAUD);
  delay(150);

  if (!finger.verifyPassword()) {
    responder("SENSOR_ERRO;Sensor digital nao encontrado");
    return false;
  }

  finger.getTemplateCount();
  responder("READY;" + String(DISPOSITIVO_ID) + ";DIGITAIS=" + String(finger.templateCount));
  return true;
}

int procurarIdLivre() {
  for (int id = 1; id <= MAX_DIGITAIS; id++) {
    uint8_t r = finger.loadModel(id);
    if (r != FINGERPRINT_OK) {
      return id;
    }
  }
  return -1;
}

void lerComandosSerial();

bool capturarDigital(uint8_t slot, const String &mensagemInicial) {
  responder(mensagemInicial);

  while (true) {
    lerComandosSerial();

    if (modoAtual != MODO_CADASTRO) {
      responder("CADASTRO_CANCELADO;Modo alterado");
      return false;
    }

    uint8_t p = finger.getImage();

    if (p == FINGERPRINT_NOFINGER) {
      delay(80);
      continue;
    }

    if (p != FINGERPRINT_OK) {
      responder("CADASTRO_ERRO;Falha ao capturar imagem da digital");
      return false;
    }

    p = finger.image2Tz(slot);

    if (p == FINGERPRINT_OK) {
      return true;
    }

    responder("CADASTRO_ERRO;Digital ilegivel, tente novamente");
    return false;
  }
}

void aguardarRetirarDedo() {
  responder("RETIRE_DEDO");
  delay(700);

  while (finger.getImage() != FINGERPRINT_NOFINGER) {
    lerComandosSerial();
    delay(80);
  }
}

void cadastrarDigital(int idInformado) {
  int id = idInformado;

  if (id <= 0) {
    id = procurarIdLivre();
  }

  if (id < 1 || id > MAX_DIGITAIS) {
    responder("CADASTRO_ERRO;ID invalido ou memoria cheia");
    return;
  }

  modoAtual = MODO_CADASTRO;
  responder("CADASTRO_INICIADO;" + String(id));

  if (!capturarDigital(1, "COLOQUE_DEDO;1")) {
    return;
  }

  aguardarRetirarDedo();

  if (!capturarDigital(2, "COLOQUE_MESMO_DEDO;2")) {
    return;
  }

  uint8_t p = finger.createModel();

  if (p == FINGERPRINT_ENROLLMISMATCH) {
    responder("CADASTRO_ERRO;As leituras nao sao do mesmo dedo");
    return;
  }

  if (p != FINGERPRINT_OK) {
    responder("CADASTRO_ERRO;Nao foi possivel criar modelo da digital");
    return;
  }

  p = finger.storeModel(id);

  if (p == FINGERPRINT_OK) {
    finger.getTemplateCount();
    piscarLed(2, 120);
    responder("CADASTRO_OK;" + String(id));
    responder("COUNT;" + String(finger.templateCount));
  } else {
    responder("CADASTRO_ERRO;Nao foi possivel salvar digital no sensor");
  }
}

void verificarPresenca() {
  uint8_t p = finger.getImage();

  if (p == FINGERPRINT_NOFINGER) {
    delay(70);
    return;
  }

  if (p != FINGERPRINT_OK) {
    return;
  }

  p = finger.image2Tz();

  if (p != FINGERPRINT_OK) {
    responder("PRESENCA_ERRO;Digital ilegivel");
    delay(300);
    return;
  }

  p = finger.fingerSearch();

  if (p == FINGERPRINT_OK) {
    int id = finger.fingerID;
    int confianca = finger.confidence;
    unsigned long agora = millis();

    if (id == ultimoIdPresenca && (agora - ultimaPresencaMs) < COOLDOWN_PRESENCA_MS) {
      return;
    }

    ultimoIdPresenca = id;
    ultimaPresencaMs = agora;

    piscarLed(1, 100);
    responder("PRESENCA;" + String(id) + ";" + String(confianca));
    delay(500);
    return;
  }

  if (p == FINGERPRINT_NOTFOUND) {
    responder("PRESENCA_NEGADA;Digital nao cadastrada");
    delay(800);
  }
}

void apagarDigitais() {
  uint8_t p = finger.emptyDatabase();

  if (p == FINGERPRINT_OK) {
    ultimoIdPresenca = -1;
    ultimaPresencaMs = 0;
    responder("LIMPEZA_OK");
  } else {
    responder("LIMPEZA_ERRO");
  }
}

void processarComando(String linha) {
  linha.trim();
  if (linha.length() == 0) return;

  String cmd = parte(linha, 0, ';');
  cmd.toUpperCase();

  if (cmd == "PING") {
    responder("PONG;" + String(DISPOSITIVO_ID));
    return;
  }

  if (cmd == "MODE_REGISTER" || cmd == "MODO_CADASTRO") {
    modoAtual = MODO_CADASTRO;
    responder("MODE;REGISTER");
    responder("CADASTRO_DIGITAL_ATIVO;Aguardando ENROLL;<id>");
    return;
  }

  if (cmd == "MODE_ATTENDANCE" || cmd == "MODO_PRESENCA") {
    modoAtual = MODO_PRESENCA;
    responder("MODE;ATTENDANCE");
    responder("PRESENCA_DIGITAL_ATIVA;Aguardando digital cadastrada");
    return;
  }

  if (cmd == "STOP" || cmd == "MODO_PARADO") {
    modoAtual = MODO_PARADO;
    responder("MODE;STOP");
    return;
  }

  if (cmd == "ENROLL" || cmd == "CADASTRAR") {
    String idTexto = parte(linha, 1, ';');
    int id = idTexto.toInt();
    cadastrarDigital(id);
    return;
  }

  if (cmd == "DELETE_ALL" || cmd == "LIMPAR") {
    apagarDigitais();
    return;
  }

  if (cmd == "COUNT") {
    finger.getTemplateCount();
    responder("COUNT;" + String(finger.templateCount));
    return;
  }

  responder("COMANDO_INVALIDO;" + linha);
}

void lerComandosSerial() {
  while (Serial.available() > 0) {
    char c = Serial.read();

    if (c == '\n' || c == '\r') {
      if (serialBuffer.length() > 0) {
        processarComando(serialBuffer);
        serialBuffer = "";
      }
    } else {
      serialBuffer += c;

      if (serialBuffer.length() > 120) {
        serialBuffer = "";
        responder("ERRO;Comando muito grande");
      }
    }
  }
}

void setup() {
  pinMode(LED_STATUS, OUTPUT);
  digitalWrite(LED_STATUS, LOW);

  Serial.begin(SERIAL_PC_BAUD);
  delay(1000);

  responder("BOOT;" + String(DISPOSITIVO_ID));

  if (sensorOk()) {
    modoAtual = MODO_PARADO;
    responder("MODE;STOP");
  }
}

void loop() {
  lerComandosSerial();

  if (modoAtual == MODO_PRESENCA) {
    verificarPresenca();
  }
}
