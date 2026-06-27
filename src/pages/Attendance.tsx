import { addDoc, collection, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { FormEvent, useEffect, useMemo, useState } from "react";
import CameraCapture from "../components/CameraCapture";
import PageHeader from "../components/PageHeader";
import { useAuth } from "../contexts/AuthContext";
import { db, storage } from "../services/firebase";
import type { AttendanceMethod, AttendanceRecord, Person } from "../types/domain";
import { endOfDay, formatDateTime, startOfDay, todayInput } from "../utils/date";
import { dataUrlToBlob } from "../utils/file";

export default function Attendance() {
  const { appUser, firebaseUser, isTi } = useAuth();
  const [people, setPeople] = useState<Person[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [personId, setPersonId] = useState("");
  const [method, setMethod] = useState<AttendanceMethod>("facial");
  const [notes, setNotes] = useState("");
  const [photo, setPhoto] = useState("");
  const [date, setDate] = useState(todayInput());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!appUser) return undefined;
    const peopleQuery = isTi ? query(collection(db, "people"), orderBy("name")) : query(collection(db, "people"), where("companyId", "==", appUser.companyId), orderBy("name"));
    return onSnapshot(peopleQuery, (snapshot) => setPeople(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as Person)).filter((person) => person.canRegisterAttendance !== false)));
  }, [appUser, isTi]);

  useEffect(() => {
    if (!appUser) return undefined;
    const base = [where("recordedAt", ">=", startOfDay(date)), where("recordedAt", "<=", endOfDay(date)), orderBy("recordedAt", "desc")];
    const recordQuery = isTi
      ? query(collection(db, "attendance"), ...base)
      : query(collection(db, "attendance"), where("companyId", "==", appUser.companyId), ...base);
    return onSnapshot(recordQuery, (snapshot) => setRecords(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as AttendanceRecord))));
  }, [appUser, date, isTi]);

  const selected = useMemo(() => people.find((person) => person.id === personId), [people, personId]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!selected || !firebaseUser) return;
    setSaving(true);
    try {
      let evidenceUrl = "";
      if (method === "facial" && photo) {
        const id = crypto.randomUUID();
        const storagePath = `companies/${selected.companyId}/attendance/${selected.id}/${id}.jpg`;
        await uploadBytes(ref(storage, storagePath), dataUrlToBlob(photo), { contentType: "image/jpeg" });
        evidenceUrl = await getDownloadURL(ref(storage, storagePath));
      }

      await addDoc(collection(db, "attendance"), {
        companyId: selected.companyId,
        personId: selected.id,
        personName: selected.name,
        personType: selected.type,
        method,
        status: "presente",
        evidenceUrl,
        recordedAt: new Date().toISOString(),
        createdBy: firebaseUser.uid,
        notes,
      });
      setNotes("");
      setPhoto("");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader title="Registros de presença" subtitle="Registre presença por facial, digital ou lançamento manual. Os registros ficam no Firestore." />
      <section className="panel attendance-grid">
        <form className="attendance-form" onSubmit={submit}>
          <h2>Novo registro</h2>
          <label>Pessoa<select value={personId} onChange={(event) => setPersonId(event.target.value)} required><option value="">Selecione</option>{people.map((person) => <option value={person.id} key={person.id}>{person.name} · {person.registration}</option>)}</select></label>
          <label>Método<select value={method} onChange={(event) => setMethod(event.target.value as AttendanceMethod)}><option value="facial">Facial</option><option value="digital">Digital</option><option value="manual">Manual</option></select></label>
          <label>Observação<input value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Opcional" /></label>
          {method === "facial" ? <CameraCapture onCapture={setPhoto} /> : null}
          {method === "digital" ? <p className="info-box">Para registro digital automático, deixe o script local do Arduino rodando. Este formulário é para lançamento manual de conferência.</p> : null}
          <button className="btn btn-primary full" disabled={saving || !selected} type="submit">{saving ? "Registrando..." : "Registrar presença"}</button>
        </form>

        <div className="records-panel">
          <div className="panel-header compact"><div><h2>Registros do dia</h2><p>{records.length} presença(s)</p></div><input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></div>
          <div className="table-wrap"><table className="data-table"><thead><tr><th>Nome</th><th>Tipo</th><th>Método</th><th>Horário</th><th>Comprovante</th></tr></thead><tbody>{records.map((record) => <tr key={record.id}><td>{record.personName}</td><td>{record.personType}</td><td>{record.method}</td><td>{formatDateTime(record.recordedAt)}</td><td>{record.evidenceUrl ? <a href={record.evidenceUrl} target="_blank" rel="noreferrer">Abrir foto</a> : "-"}</td></tr>)}{!records.length ? <tr><td colSpan={5}>Nenhum registro nesta data.</td></tr> : null}</tbody></table></div>
        </div>
      </section>
    </>
  );
}
