"""
Integração local do Arduino/sensor digital com Firebase.

O script lê a porta serial do Arduino, registra presença no Firestore e também
observa o comando de cadastro digital gerado pela tela Cadastro biométrico.

Requisitos:
  pip install pyserial firebase-admin

Antes de rodar:
  1. Baixe serviceAccountKey.json no Firebase Console > Configurações do projeto > Contas de serviço.
  2. Coloque o arquivo na raiz do projeto ou defina GOOGLE_APPLICATION_CREDENTIALS.
  3. Ajuste PORTA_ARDUINO, COMPANY_ID e DEVICE_ID abaixo.
  4. O Arduino deve aceitar CADASTRAR ou CADASTRAR;ID pela serial para iniciar o cadastro digital.
"""

from __future__ import annotations

import os
import time
from datetime import datetime, timezone

import firebase_admin
import serial
from firebase_admin import credentials, firestore

PORTA_ARDUINO = os.getenv("PORTA_ARDUINO", "COM7")
BAUD_RATE = int(os.getenv("BAUD_RATE", "9600"))
COMPANY_ID = os.getenv("COMPANY_ID", "")
DEVICE_ID = os.getenv("DEVICE_ID", "arduino-digital-01")
SERVICE_ACCOUNT = os.getenv("GOOGLE_APPLICATION_CREDENTIALS", "serviceAccountKey.json")


def init_firebase():
    if not firebase_admin._apps:
        cred = credentials.Certificate(SERVICE_ACCOUNT)
        firebase_admin.initialize_app(cred)
    return firestore.client()


def iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def command_ref(db):
    return db.collection("biometricCommands").document(DEVICE_ID)


def find_person_by_sensor(db, sensor_id: str):
    query = db.collection("people").where("digitalSensorId", "==", sensor_id).limit(1)
    if COMPANY_ID:
        query = query.where("companyId", "==", COMPANY_ID)
    docs = list(query.stream())
    if not docs:
        return None, None
    doc = docs[0]
    return doc.id, doc.to_dict()


def register_presence(db, sensor_id: str):
    person_id, person = find_person_by_sensor(db, sensor_id)
    if not person:
        print(f"Digital {sensor_id} reconhecida no sensor, mas sem pessoa vinculada no Firebase.")
        return

    payload = {
        "companyId": person.get("companyId", COMPANY_ID),
        "personId": person_id,
        "personName": person.get("name", "Sem nome"),
        "personType": person.get("type", "colaborador"),
        "method": "digital",
        "status": "presente",
        "deviceId": DEVICE_ID,
        "recordedAt": iso_now(),
        "createdBy": "arduino-bridge",
        "notes": f"Registro automático do sensor digital ID {sensor_id}",
    }
    db.collection("attendance").add(payload)
    print(f"Presença registrada: {payload['personName']} | digital {sensor_id} | {payload['recordedAt']}")


def send_enrollment_to_arduino(ser, sensor_id: str = ""):
    command = f"CADASTRAR;{sensor_id}" if sensor_id else "CADASTRAR"
    ser.write(f"{command}\n".encode("utf-8"))
    print(f"Comando enviado ao Arduino: {command}")


def watch_enrollment_commands(db, ser):
    ref = command_ref(db)

    def on_snapshot(doc_snapshot, _changes, _read_time):
        for snapshot in doc_snapshot:
            if not snapshot.exists:
                continue
            data = snapshot.to_dict()
            if data.get("action") != "enroll" or data.get("status") != "waiting":
                continue
            if COMPANY_ID and data.get("companyId") not in ("", COMPANY_ID):
                continue

            requested_sensor_id = str(data.get("requestedSensorId") or "").strip()
            send_enrollment_to_arduino(ser, requested_sensor_id)
            ref.set({
                "status": "sent",
                "message": "Comando de cadastro enviado ao Arduino",
                "updatedAt": iso_now(),
            }, merge=True)

    return ref.on_snapshot(on_snapshot)


def mark_enrollment_done(db, sensor_id: str):
    payload = {
        "status": "done",
        "sensorId": sensor_id,
        "message": "Digital cadastrada no sensor",
        "updatedAt": iso_now(),
    }
    command_ref(db).set(payload, merge=True)
    suffix = f" ID {sensor_id}" if sensor_id else ""
    print(f"Cadastro digital recebido do sensor{suffix}.")


def mark_enrollment_error(db, message: str):
    command_ref(db).set({
        "status": "error",
        "message": message,
        "updatedAt": iso_now(),
    }, merge=True)
    print(f"Falha no cadastro digital: {message}")


def main():
    db = init_firebase()
    print("Conectando ao Arduino...")
    ser = serial.Serial(PORTA_ARDUINO, BAUD_RATE, timeout=1)
    time.sleep(2)
    watch = watch_enrollment_commands(db, ser)
    print("Ponte Firebase iniciada. Não abra o Monitor Serial da IDE ao mesmo tempo.")

    try:
      while True:
          line = ser.readline().decode("utf-8", errors="ignore").strip()
          if not line:
              continue
          print("[ARDUINO]", line)

          if line.startswith("PRESENCA;"):
              parts = line.split(";")
              if len(parts) >= 2:
                  register_presence(db, parts[1].strip())
          elif line.startswith("CADASTRO_OK"):
              parts = line.split(";")
              sensor_id = parts[1].strip() if len(parts) >= 2 else ""
              mark_enrollment_done(db, sensor_id)
          elif line.startswith("CADASTRO_ERRO"):
              parts = line.split(";", 1)
              mark_enrollment_error(db, parts[1].strip() if len(parts) == 2 else "Erro informado pelo sensor")
          elif line == "LIMPEZA_OK":
              print("Digitais apagadas do sensor. Os registros no Firebase foram mantidos por segurança.")
    finally:
        watch.unsubscribe()
        ser.close()


if __name__ == "__main__":
    main()
