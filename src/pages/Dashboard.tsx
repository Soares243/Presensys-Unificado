import { collection, onSnapshot, query, where } from "firebase/firestore";
import { useEffect, useMemo, useState } from "react";
import PageHeader from "../components/PageHeader";
import StatCard from "../components/StatCard";
import { useAuth } from "../contexts/AuthContext";
import { db } from "../services/firebase";
import type { AttendanceRecord, Person } from "../types/domain";
import { endOfDay, formatDateTime, startOfDay, todayInput } from "../utils/date";

export default function Dashboard() {
  const { appUser, isTi } = useAuth();
  const [people, setPeople] = useState<Person[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const today = todayInput();

  useEffect(() => {
    if (!appUser) return undefined;
    const peopleQuery = isTi ? query(collection(db, "people")) : query(collection(db, "people"), where("companyId", "==", appUser.companyId));
    return onSnapshot(peopleQuery, (snapshot) => setPeople(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as Person))));
  }, [appUser, isTi]);

  useEffect(() => {
    if (!appUser) return undefined;
    const base = [where("recordedAt", ">=", startOfDay(today)), where("recordedAt", "<=", endOfDay(today))];
    const attendanceQuery = isTi
      ? query(collection(db, "attendance"), ...base)
      : query(collection(db, "attendance"), where("companyId", "==", appUser.companyId), ...base);
    return onSnapshot(attendanceQuery, (snapshot) => setAttendance(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as AttendanceRecord))));
  }, [appUser, isTi, today]);

  const lastRecords = useMemo(() => attendance.slice().sort((a, b) => b.recordedAt.localeCompare(a.recordedAt)).slice(0, 8), [attendance]);
  const facial = attendance.filter((item) => item.method === "facial").length;
  const digital = attendance.filter((item) => item.method === "digital").length;

  return (
    <>
      <PageHeader title="Painel geral" subtitle="Acompanhe presenças automáticas por empresa, aluno ou colaborador." />
      <section className="stats-grid">
        <StatCard label="Pessoas ativas" value={people.filter((person) => person.active).length} hint="Alunos e colaboradores" />
        <StatCard label="Presenças hoje" value={attendance.length} hint="Registros salvos no Firebase" />
        <StatCard label="Facial" value={facial} hint="Registros por câmera" />
        <StatCard label="Digital" value={digital} hint="Registros por sensor" />
      </section>

      <section className="panel">
        <div className="panel-header compact">
          <div>
            <h2>Últimos registros</h2>
            <p>Registros do dia atual.</p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Nome</th><th>Tipo</th><th>Método</th><th>Status</th><th>Data/hora</th></tr></thead>
            <tbody>
              {lastRecords.map((item) => (
                <tr key={item.id}><td>{item.personName}</td><td>{item.personType}</td><td>{item.method}</td><td><span className={`badge ${item.status}`}>{item.status}</span></td><td>{formatDateTime(item.recordedAt)}</td></tr>
              ))}
              {!lastRecords.length ? <tr><td colSpan={5}>Nenhum registro de presença hoje.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
