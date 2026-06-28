import { addDoc, collection, doc, onSnapshot, orderBy, query, setDoc, where } from "firebase/firestore";
import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, Fingerprint } from "lucide-react";
import PageHeader from "../components/PageHeader";
import { useAuth } from "../contexts/AuthContext";
import { db } from "../services/firebase";
import type { AttendanceRecord, BiometricCommand, Person } from "../types/domain";
import { endOfDay, formatDateTime, startOfDay, todayInput } from "../utils/date";

const DEFAULT_DEVICE_ID = "arduino-digital-01";
const HASH_SIZE = 16;
const FACIAL_SCAN_INTERVAL_MS = 4500;
const FACIAL_DUPLICATE_INTERVAL_MS = 60_000;
const FACIAL_MATCH_DISTANCE = 76;

type FacialReference = {
  person: Person;
  hash: string;
};

type StatusKind = "info" | "success" | "error";

function usesFacial(person: Person) {
  return person.biometricMode === "facial" || person.biometricMode === "facial_digital";
}

function imageHash(source: CanvasImageSource) {
  const canvas = document.createElement("canvas");
  canvas.width = HASH_SIZE;
  canvas.height = HASH_SIZE;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Canvas indisponivel");

  context.drawImage(source, 0, 0, HASH_SIZE, HASH_SIZE);
  const pixels = context.getImageData(0, 0, HASH_SIZE, HASH_SIZE).data;
  const values: number[] = [];

  for (let index = 0; index < pixels.length; index += 4) {
    values.push((pixels[index] * 0.299) + (pixels[index + 1] * 0.587) + (pixels[index + 2] * 0.114));
  }

  const average = values.reduce((sum, value) => sum + value, 0) / values.length;
  return values.map((value) => (value >= average ? "1" : "0")).join("");
}

function hammingDistance(left: string, right: string) {
  const length = Math.min(left.length, right.length);
  let distance = Math.abs(left.length - right.length);
  for (let index = 0; index < length; index += 1) {
    if (left[index] !== right[index]) distance += 1;
  }
  return distance;
}

function loadImageHash(url: string) {
  return new Promise<string>((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      try {
        resolve(imageHash(image));
      } catch (error) {
        reject(error);
      }
    };
    image.onerror = reject;
    image.src = url;
  });
}

  function captureFrame(video: HTMLVideoElement) {
    const canvas = document.createElement("canvas");

    const maxWidth = 480;
    const maxHeight = 360;

    const videoWidth = video.videoWidth || 640;
    const videoHeight = video.videoHeight || 480;

    const scale = Math.min(maxWidth / videoWidth, maxHeight / videoHeight);

    canvas.width = Math.round(videoWidth * scale);
    canvas.height = Math.round(videoHeight * scale);

    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas indisponivel");

    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    return {
      dataUrl: canvas.toDataURL("image/jpeg", 0.7),
      hash: imageHash(canvas),
    };
  }

export default function Attendance() {
  const { appUser, firebaseUser, isTi } = useAuth();
  const [people, setPeople] = useState<Person[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [date, setDate] = useState(todayInput());
  const [command, setCommand] = useState<BiometricCommand | null>(null);
  const [facialReferences, setFacialReferences] = useState<FacialReference[]>([]);
  const [facialStatus, setFacialStatus] = useState("Abrindo câmera facial...");
  const [facialStatusKind, setFacialStatusKind] = useState<StatusKind>("info");
  const [digitalStatus, setDigitalStatus] = useState("Ativando sensor digital...");
  const [digitalStatusKind, setDigitalStatusKind] = useState<StatusKind>("info");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const facialScanBusyRef = useRef(false);
  const recordsRef = useRef<AttendanceRecord[]>([]);
  const lastFacialRecordRef = useRef<Record<string, number>>({});

  useEffect(() => {
    recordsRef.current = records;
  }, [records]);

  useEffect(() => {
    if (!appUser) return undefined;
    const peopleQuery = isTi ? query(collection(db, "people"), orderBy("name")) : query(collection(db, "people"), where("companyId", "==", appUser.companyId), orderBy("name"));
    return onSnapshot(peopleQuery, (snapshot) => {
      setPeople(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as Person)).filter((person) => person.active !== false && person.canRegisterAttendance !== false));
    });
  }, [appUser, isTi]);

  useEffect(() => {
    if (!appUser) return undefined;
    const base = [where("recordedAt", ">=", startOfDay(date)), where("recordedAt", "<=", endOfDay(date)), orderBy("recordedAt", "desc")];
    const recordQuery = isTi
      ? query(collection(db, "attendance"), ...base)
      : query(collection(db, "attendance"), where("companyId", "==", appUser.companyId), ...base);
    return onSnapshot(recordQuery, (snapshot) => setRecords(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as AttendanceRecord))));
  }, [appUser, date, isTi]);

  useEffect(() => {
    if (!appUser) return undefined;

    const commandRef = doc(db, "biometricCommands", DEFAULT_DEVICE_ID);
    const now = new Date().toISOString();
    const companyId = isTi ? "" : appUser.companyId;
    let unsubscribe: (() => void) | undefined;

    setDigitalStatus("Ativando sensor digital...");
    setDigitalStatusKind("info");

    void setDoc(commandRef, {
      companyId,
      deviceId: DEFAULT_DEVICE_ID,
      action: "attendance",
      status: "waiting",
      message: "Tela de presencas aberta",
      requestedAt: now,
      updatedAt: now,
    }, { merge: true }).then(() => {
      unsubscribe = onSnapshot(commandRef, (snapshot) => {
        if (!snapshot.exists()) return;
        setCommand({ id: snapshot.id, ...snapshot.data() } as BiometricCommand);
      });
    }).catch(() => {
      setDigitalStatus("Nao foi possivel acionar o sensor digital.");
      setDigitalStatusKind("error");
    });

    return () => {
      if (unsubscribe) unsubscribe();
      void setDoc(commandRef, {
        companyId,
        deviceId: DEFAULT_DEVICE_ID,
        action: "stop",
        status: "waiting",
        message: "Tela de presencas fechada",
        updatedAt: new Date().toISOString(),
      }, { merge: true });
    };
  }, [appUser, isTi]);

  useEffect(() => {
    if (!command) return;
    if (command.status === "recognized") {
      setDigitalStatus(`Digital reconhecida: ${command.personName || "presença registrada"}.`);
      setDigitalStatusKind("success");
      return;
    }
    if (command.status === "not_found") {
      setDigitalStatus("Digital não cadastrada");
      setDigitalStatusKind("error");
      return;
    }
    if (command.status === "error") {
      setDigitalStatus(command.message || "Erro no sensor digital.");
      setDigitalStatusKind("error");
      return;
    }
    if (command.action === "attendance" && (command.status === "active" || command.status === "sent" || command.status === "waiting")) {
      setDigitalStatus("Sensor digital ativo. Aguardando digital cadastrada.");
      setDigitalStatusKind("info");
    }
  }, [command]);

  const facialCandidates = useMemo(
    () => people.filter((person) => usesFacial(person) && Boolean(person.facialPhotoBase64 || person.facialPhotoUrl)),
    [people]
  );
  useEffect(() => {
    let cancelled = false;

    async function loadReferences() {
      if (!facialCandidates.length) {
        setFacialReferences([]);
        setFacialStatus("Facial não cadastrada");
        setFacialStatusKind("error");
        return;
      }

      setFacialStatus("Preparando reconhecimento facial...");
      setFacialStatusKind("info");
      const loaded = await Promise.all(facialCandidates.map(async (person) => {
        try {
          const photoReference = person.facialPhotoBase64 || person.facialPhotoUrl || "";
          return { person, hash: await loadImageHash(photoReference) };
        } catch {
          return null;
        }
      }));

      if (cancelled) return;
      const references = loaded.filter(Boolean) as FacialReference[];
      setFacialReferences(references);

      if (!references.length) {
        setFacialStatus("Facial não cadastrada");
        setFacialStatusKind("error");
      } else {
        setFacialStatus("Reconhecimento facial ativo.");
        setFacialStatusKind("info");
      }
    }

    void loadReferences();
    return () => {
      cancelled = true;
    };
  }, [facialCandidates]);

  useEffect(() => {
    if (!appUser) return undefined;
    let cancelled = false;

    async function startCamera() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
      } catch {
        setFacialStatus("Nao foi possivel acessar a câmera facial.");
        setFacialStatusKind("error");
      }
    }

    void startCamera();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, [appUser]);

  async function registerFacialPresence(person: Person, evidenceDataUrl: string) {
  if (!firebaseUser) return;

  const nowMs = Date.now();
  const lastRecord = lastFacialRecordRef.current[person.id] || 0;

  const alreadyRecordedToday = recordsRef.current.some(
    (record) => record.personId === person.id && record.method === "facial" && record.status === "presente"
  );

  if (alreadyRecordedToday) {
    setFacialStatus(`Facial reconhecida: ${person.name}. Presença já registrada hoje.`);
    setFacialStatusKind("success");
    return;
  }

  if (nowMs - lastRecord < FACIAL_DUPLICATE_INTERVAL_MS) return;

  lastFacialRecordRef.current[person.id] = nowMs;

  await addDoc(collection(db, "attendance"), {
    companyId: person.companyId,
    personId: person.id,
    personName: person.name,
    personType: person.type,
    method: "facial",
    status: "presente",
    evidenceUrl: evidenceDataUrl,
    evidenceBase64: evidenceDataUrl,
    recordedAt: new Date().toISOString(),
    createdBy: firebaseUser.uid,
    notes: "Registro automatico por reconhecimento facial",
  });

  setFacialStatus(`Presença registrada: ${person.name}.`);
  setFacialStatusKind("success");
}

  useEffect(() => {
    if (!appUser || !firebaseUser) return undefined;

    async function scanFace() {
      if (facialScanBusyRef.current) return;
      const video = videoRef.current;
      if (!video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;

      if (!facialReferences.length) {
        setFacialStatus("Facial não cadastrada");
        setFacialStatusKind("error");
        return;
      }

      facialScanBusyRef.current = true;
      try {
        const frame = captureFrame(video);
        const best = facialReferences
          .map((reference) => ({ reference, distance: hammingDistance(frame.hash, reference.hash) }))
          .sort((left, right) => left.distance - right.distance)[0];

        if (!best || best.distance > FACIAL_MATCH_DISTANCE) {
          setFacialStatus("Facial não cadastrada");
          setFacialStatusKind("error");
          return;
        }

        setFacialStatus(`Facial reconhecida: ${best.reference.person.name}. Registrando presença...`);
        setFacialStatusKind("success");
        await registerFacialPresence(best.reference.person, frame.dataUrl);
      } catch {
        setFacialStatus("Nao foi possivel processar o reconhecimento facial.");
        setFacialStatusKind("error");
      } finally {
        facialScanBusyRef.current = false;
      }
    }

    const warmup = window.setTimeout(() => void scanFace(), 1800);
    const interval = window.setInterval(() => void scanFace(), FACIAL_SCAN_INTERVAL_MS);
    return () => {
      window.clearTimeout(warmup);
      window.clearInterval(interval);
    };
  }, [appUser, facialReferences, firebaseUser]);

  return (
    <>
      <PageHeader title="Registros de presença" subtitle="Ao abrir esta tela, o reconhecimento facial e o sensor digital entram automaticamente em modo de presença." />

      <section className="panel live-attendance-panel">
        <div className="live-attendance-grid">
          <div className="sensor-card">
            <div className="panel-header compact"><div><h2><Camera size={20} /> Facial</h2><p>Reconhecimento automático pela câmera.</p></div></div>
            <div className="camera-box auto-camera">
              <video ref={videoRef} autoPlay playsInline muted />
            </div>
            <p className={`sensor-status ${facialStatusKind}`}>{facialStatus}</p>
          </div>

          <div className="sensor-card">
            <div className="panel-header compact"><div><h2><Fingerprint size={20} /> Digital</h2><p>Leitura automática pelo Arduino.</p></div></div>
            <div className="fingerprint-preview attendance-fingerprint"><Fingerprint size={82} /></div>
            <p className={`sensor-status ${digitalStatusKind}`}>{digitalStatus}</p>
            <small>Dispositivo: {DEFAULT_DEVICE_ID}</small>
          </div>
        </div>
      </section>

<section className="panel records-panel">
  <div className="panel-header compact">
    <div>
      <h2>Registros do dia</h2>
      <p>{records.length} presença(s)</p>
    </div>

    <input
      type="date"
      value={date}
      onChange={(event) => setDate(event.target.value)}
    />
  </div>

  <div className="table-wrap">
    <table className="data-table">
      <thead>
        <tr>
          <th>Nome</th>
          <th>Tipo</th>
          <th>Método</th>
          <th>Horário</th>
          <th>Comprovante</th>
        </tr>
      </thead>

      <tbody>
        {records.map((record) => (
          <tr key={record.id}>
            <td>{record.personName}</td>
            <td>{record.personType}</td>
            <td>{record.method}</td>
            <td>{formatDateTime(record.recordedAt)}</td>
            <td>
              {record.evidenceBase64 || record.evidenceUrl ? (
                <a
                  href={record.evidenceBase64 || record.evidenceUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Abrir foto
                </a>
              ) : (
                "-"
              )}
            </td>
          </tr>
        ))}

        {!records.length ? (
          <tr>
            <td colSpan={5}>Nenhum registro nesta data.</td>
          </tr>
        ) : null}
      </tbody>
    </table>
  </div>
</section>
    </>
  );
}
