"""
Integracao local do Arduino/sensor digital com Firebase.

O script le a porta serial do Arduino, registra presenca no Firestore e observa
o documento biometricCommands/{DEVICE_ID}. As telas do app escrevem nesse
documento para colocar o Arduino em modo de cadastro, presenca ou parada.

Requisitos:
  pip install pyserial firebase-admin

Antes de rodar:
  1. Baixe serviceAccountKey.json no Firebase Console > Configuracoes do projeto > Contas de servico.
  2. Coloque o arquivo na raiz do projeto ou defina GOOGLE_APPLICATION_CREDENTIALS.
  3. Ajuste PORTA_ARDUINO, COMPANY_ID e DEVICE_ID abaixo.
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


def set_command_state(db, payload: dict):
    command_ref(db).set({**payload, "updatedAt": iso_now()}, merge=True)


def update_sensor_state(db, payload: dict):
    now = iso_now()
    command_ref(db).set({
        **payload,
        "lastSeenAt": now,
        "updatedAt": now,
    }, merge=True)


def parse_template_count(line: str):
    for part in line.split(";"):
        if part.startswith("DIGITAIS="):
            try:
                return int(part.split("=", 1)[1])
            except ValueError:
                return None
    return None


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
        mark_digital_not_found(db, sensor_id)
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
        "notes": f"Registro automatico do sensor digital ID {sensor_id}",
    }
    db.collection("attendance").add(payload)
    set_command_state(db, {
        "action": "attendance",
        "status": "recognized",
        "sensorId": sensor_id,
        "personId": person_id,
        "personName": payload["personName"],
        "message": "Presenca registrada por digital",
    })
    print(f"Presenca registrada: {payload['personName']} | digital {sensor_id} | {payload['recordedAt']}")


def write_serial(ser, command: str):
    ser.write(f"{command}\n".encode("utf-8"))
    print(f"Comando enviado ao Arduino: {command}")


def send_register_mode(ser):
    write_serial(ser, "MODE_REGISTER")


def send_enrollment_to_arduino(ser, sensor_id: str = ""):
    send_register_mode(ser)
    time.sleep(0.2)
    command = f"ENROLL;{sensor_id}" if sensor_id else "ENROLL"
    write_serial(ser, command)


def send_attendance_mode(ser):
    write_serial(ser, "MODE_ATTENDANCE")


def send_stop(ser):
    write_serial(ser, "STOP")


def watch_biometric_commands(db, ser):
    ref = command_ref(db)

    def on_snapshot(doc_snapshot, _changes, _read_time):
        for snapshot in doc_snapshot:
            if not snapshot.exists:
                continue
            data = snapshot.to_dict()
            action = data.get("action")
            status = data.get("status")

            if status != "waiting":
                continue
            if COMPANY_ID and data.get("companyId") not in ("", COMPANY_ID):
                continue

            if action == "register_mode":
                send_register_mode(ser)
                ref.set({
                    "status": "active",
                    "sensorMode": "register",
                    "enrollmentStep": "ready",
                    "message": "Modo de cadastro digital ativo",
                    "updatedAt": iso_now(),
                }, merge=True)
                continue

            if action == "enroll":
                requested_sensor_id = str(data.get("requestedSensorId") or "").strip()
                send_enrollment_to_arduino(ser, requested_sensor_id)
                ref.set({
                    "status": "sent",
                    "sensorMode": "register",
                    "enrollmentStep": "processing",
                    "message": "Comando de cadastro enviado ao Arduino",
                    "updatedAt": iso_now(),
                }, merge=True)
                continue

            if action == "attendance":
                send_attendance_mode(ser)
                ref.set({
                    "status": "active",
                    "sensorMode": "attendance",
                    "message": "Modo de presenca digital ativo",
                    "updatedAt": iso_now(),
                }, merge=True)
                continue

            if action == "stop":
                send_stop(ser)
                ref.set({
                    "status": "stopped",
                    "sensorMode": "stop",
                    "enrollmentStep": "idle",
                    "message": "Sensor digital parado",
                    "updatedAt": iso_now(),
                }, merge=True)

    return ref.on_snapshot(on_snapshot)


def mark_enrollment_done(db, sensor_id: str):
    set_command_state(db, {
        "status": "done",
        "sensorId": sensor_id,
        "sensorMode": "register",
        "enrollmentStep": "done",
        "message": "Digital cadastrada no sensor",
    })
    suffix = f" ID {sensor_id}" if sensor_id else ""
    print(f"Cadastro digital recebido do sensor{suffix}.")


def mark_enrollment_error(db, message: str):
    set_command_state(db, {
        "status": "error",
        "sensorMode": "error",
        "enrollmentStep": "error",
        "message": message,
    })
    print(f"Falha no cadastro digital: {message}")


def mark_digital_not_found(db, sensor_id: str = ""):
    set_command_state(db, {
        "action": "attendance",
        "status": "not_found",
        "sensorId": sensor_id,
        "message": "Digital nao cadastrada",
    })
    print("Digital nao cadastrada.")


def mark_digital_error(db, message: str):
    set_command_state(db, {
        "action": "attendance",
        "status": "error",
        "message": message,
    })
    print(f"Falha na leitura digital: {message}")


def update_from_arduino_line(db, line: str):
    payload = {
        "sensorOnline": True,
        "lastSensorLine": line,
        "lastSensorMessage": line,
    }

    if line.startswith("BOOT;"):
        update_sensor_state(db, {
            **payload,
            "sensorMode": "boot",
            "sensorReady": False,
            "lastSensorMessage": "Arduino inicializado",
        })
        return

    if line.startswith("READY;"):
        count = parse_template_count(line)
        ready_payload = {
            **payload,
            "sensorMode": "ready",
            "sensorReady": True,
            "lastSensorMessage": "Sensor pronto para configuracao",
        }
        if count is not None:
            ready_payload["sensorTemplateCount"] = count
        update_sensor_state(db, ready_payload)
        return

    if line.startswith("SENSOR_ERRO"):
        parts = line.split(";", 1)
        update_sensor_state(db, {
            **payload,
            "status": "error",
            "sensorOnline": False,
            "sensorReady": False,
            "sensorMode": "error",
            "lastSensorMessage": parts[1].strip() if len(parts) == 2 else "Sensor digital nao encontrado",
            "message": parts[1].strip() if len(parts) == 2 else "Sensor digital nao encontrado",
        })
        return

    if line == "MODE;REGISTER":
        update_sensor_state(db, {
            **payload,
            "status": "active",
            "sensorMode": "register",
            "sensorReady": True,
            "enrollmentStep": "ready",
            "lastSensorMessage": "Sensor em modo de cadastro",
        })
        return

    if line == "MODE;ATTENDANCE":
        update_sensor_state(db, {
            **payload,
            "status": "active",
            "sensorMode": "attendance",
            "sensorReady": True,
            "lastSensorMessage": "Sensor em modo de presenca",
        })
        return

    if line == "MODE;STOP":
        update_sensor_state(db, {
            **payload,
            "status": "stopped",
            "sensorMode": "stop",
            "enrollmentStep": "idle",
            "lastSensorMessage": "Sensor parado",
        })
        return

    if line.startswith("CADASTRO_DIGITAL_ATIVO"):
        update_sensor_state(db, {
            **payload,
            "status": "active",
            "sensorMode": "register",
            "enrollmentStep": "ready",
            "lastSensorMessage": "Pronto para iniciar o cadastro digital",
        })
        return

    if line.startswith("CADASTRO_INICIADO"):
        update_sensor_state(db, {
            **payload,
            "status": "reading",
            "sensorMode": "register",
            "enrollmentStep": "place_first",
            "lastSensorMessage": "Cadastro iniciado. Aguardando primeira leitura",
        })
        return

    if line.startswith("COLOQUE_DEDO"):
        update_sensor_state(db, {
            **payload,
            "status": "reading",
            "sensorMode": "register",
            "enrollmentStep": "place_first",
            "lastSensorMessage": "Coloque o dedo no sensor pela primeira vez",
        })
        return

    if line.startswith("RETIRE_DEDO"):
        update_sensor_state(db, {
            **payload,
            "status": "reading",
            "sensorMode": "register",
            "enrollmentStep": "remove_finger",
            "lastSensorMessage": "Retire o dedo e aguarde a segunda leitura",
        })
        return

    if line.startswith("COLOQUE_MESMO_DEDO"):
        update_sensor_state(db, {
            **payload,
            "status": "reading",
            "sensorMode": "register",
            "enrollmentStep": "place_second",
            "lastSensorMessage": "Coloque o mesmo dedo novamente",
        })
        return

    if line.startswith("COUNT;"):
        parts = line.split(";")
        try:
            count = int(parts[1])
        except (IndexError, ValueError):
            count = None
        if count is not None:
            update_sensor_state(db, {
                **payload,
                "sensorTemplateCount": count,
                "lastSensorMessage": f"{count} digitais salvas no sensor",
            })
        return


def main():
    db = init_firebase()
    print("Conectando ao Arduino...")
    ser = serial.Serial(PORTA_ARDUINO, BAUD_RATE, timeout=1)
    time.sleep(2)
    watch = watch_biometric_commands(db, ser)
    print("Ponte Firebase iniciada. Nao abra o Monitor Serial da IDE ao mesmo tempo.")

    try:
        while True:
            line = ser.readline().decode("utf-8", errors="ignore").strip()
            if not line:
                continue
            print("[ARDUINO]", line)
            update_from_arduino_line(db, line)

            if line.startswith("PRESENCA;"):
                parts = line.split(";")
                if len(parts) >= 2:
                    register_presence(db, parts[1].strip())
            elif line.startswith("PRESENCA_NEGADA"):
                mark_digital_not_found(db)
            elif line.startswith("PRESENCA_ERRO"):
                parts = line.split(";", 1)
                mark_digital_error(db, parts[1].strip() if len(parts) == 2 else "Digital ilegivel")
            elif line.startswith("CADASTRO_OK"):
                parts = line.split(";")
                sensor_id = parts[1].strip() if len(parts) >= 2 else ""
                mark_enrollment_done(db, sensor_id)
            elif line.startswith("CADASTRO_ERRO"):
                parts = line.split(";", 1)
                mark_enrollment_error(db, parts[1].strip() if len(parts) == 2 else "Erro informado pelo sensor")
            elif line == "LIMPEZA_OK":
                print("Digitais apagadas do sensor. Os registros no Firebase foram mantidos por seguranca.")
    finally:
        watch.unsubscribe()
        ser.close()


if __name__ == "__main__":
    main()
