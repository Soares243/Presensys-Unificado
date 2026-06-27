import { addDoc, arrayUnion, collection, doc, onSnapshot, orderBy, query, updateDoc, where } from "firebase/firestore";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { GraduationCap, ShieldCheck, UsersRound } from "lucide-react";
import PageHeader from "../components/PageHeader";
import { useAuth } from "../contexts/AuthContext";
import { db } from "../services/firebase";
import type { AppUser, AttendanceRecord, Company, PermissionKey, Person, RolePermission, SchoolClass } from "../types/domain";
import { endOfDay, startOfDay, todayInput } from "../utils/date";

const permissionOptions: { key: PermissionKey; label: string }[] = [
  { key: "monitorar_painel", label: "Monitorar painel" },
  { key: "monitorar_turmas", label: "Monitorar turmas" },
  { key: "registrar_presenca", label: "Registrar presença" },
  { key: "cadastrar_biometria", label: "Cadastrar biometria" },
  { key: "gerenciar_pessoas", label: "Gerenciar pessoas" },
  { key: "gerenciar_turmas", label: "Gerenciar turmas" },
  { key: "gerenciar_permissoes", label: "Gerenciar permissões" },
];

export default function Monitoring() {
  const { appUser, isTi, isManager } = useAuth();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [companyId, setCompanyId] = useState(appUser?.companyId || "");
  const [roles, setRoles] = useState<RolePermission[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [date, setDate] = useState(todayInput());
  const [roleForm, setRoleForm] = useState({ name: "", description: "", permissions: ["monitorar_painel", "monitorar_turmas"] as PermissionKey[] });
  const [classForm, setClassForm] = useState({ name: "", room: "", course: "", graduation: "", shift: "", professorIds: [] as string[], personIds: [] as string[] });
  const [savingRole, setSavingRole] = useState(false);
  const [savingClass, setSavingClass] = useState(false);

  useEffect(() => {
    if (!appUser || isTi) return;
    setCompanyId(appUser.companyId);
  }, [appUser, isTi]);

  useEffect(() => onSnapshot(query(collection(db, "companies"), orderBy("name")), (snapshot) => setCompanies(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as Company)))), []);

  useEffect(() => {
    if (!appUser || !companyId) return undefined;
    return onSnapshot(query(collection(db, "rolePermissions"), where("companyId", "==", companyId), orderBy("name")), (snapshot) => setRoles(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as RolePermission))));
  }, [appUser, companyId]);

  useEffect(() => {
    if (!appUser || !companyId) return undefined;
    return onSnapshot(query(collection(db, "schoolClasses"), where("companyId", "==", companyId), orderBy("name")), (snapshot) => setClasses(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as SchoolClass))));
  }, [appUser, companyId]);

  useEffect(() => {
    if (!appUser || !companyId) return undefined;
    return onSnapshot(query(collection(db, "people"), where("companyId", "==", companyId), orderBy("name")), (snapshot) => setPeople(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as Person))));
  }, [appUser, companyId]);

  useEffect(() => {
    if (!appUser || !companyId) return undefined;
    return onSnapshot(query(collection(db, "users"), where("companyId", "==", companyId), orderBy("name")), (snapshot) => setUsers(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as AppUser))));
  }, [appUser, companyId]);

  useEffect(() => {
    if (!appUser || !companyId) return undefined;
    return onSnapshot(query(collection(db, "attendance"), where("companyId", "==", companyId), where("recordedAt", ">=", startOfDay(date)), where("recordedAt", "<=", endOfDay(date))), (snapshot) => setAttendance(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as AttendanceRecord))));
  }, [appUser, companyId, date]);

  const selectedCompany = useMemo(() => companies.find((company) => company.id === companyId), [companies, companyId]);
  const professors = useMemo(() => users.filter((user) => user.role === "professor" || user.rolePermissionName?.toLowerCase().includes("professor")), [users]);
  const attendancePeople = useMemo(() => people.filter((person) => person.canRegisterAttendance !== false), [people]);
  const classPresence = useMemo(() => {
    const presentIds = new Set(attendance.filter((item) => item.status === "presente").map((item) => item.personId));
    return new Map(classes.map((item) => [item.id, item.personIds.filter((personId) => presentIds.has(personId)).length]));
  }, [attendance, classes]);

  function togglePermission(permission: PermissionKey) {
    setRoleForm((current) => ({
      ...current,
      permissions: current.permissions.includes(permission)
        ? current.permissions.filter((item) => item !== permission)
        : [...current.permissions, permission],
    }));
  }

  async function submitRole(event: FormEvent) {
    event.preventDefault();
    if (!companyId || !isManager) return;
    setSavingRole(true);
    try {
      const now = new Date().toISOString();
      await addDoc(collection(db, "rolePermissions"), {
        companyId,
        name: roleForm.name.trim(),
        description: roleForm.description.trim(),
        permissions: roleForm.permissions,
        active: true,
        createdAt: now,
        updatedAt: now,
      });
      setRoleForm({ name: "", description: "", permissions: ["monitorar_painel", "monitorar_turmas"] });
    } finally {
      setSavingRole(false);
    }
  }

  async function submitClass(event: FormEvent) {
    event.preventDefault();
    if (!companyId || !isManager) return;
    setSavingClass(true);
    try {
      const now = new Date().toISOString();
      const selectedProfessors = users.filter((user) => classForm.professorIds.includes(user.id));
      const selectedPeople = people.filter((person) => classForm.personIds.includes(person.id));
      const classRef = await addDoc(collection(db, "schoolClasses"), {
        companyId,
        name: classForm.name.trim(),
        room: classForm.room.trim(),
        course: classForm.course.trim(),
        graduation: classForm.graduation.trim(),
        shift: classForm.shift.trim(),
        professorIds: selectedProfessors.map((user) => user.id),
        professorNames: selectedProfessors.map((user) => user.name),
        personIds: selectedPeople.map((person) => person.id),
        personNames: selectedPeople.map((person) => person.name),
        active: true,
        createdAt: now,
        updatedAt: now,
      });

      await Promise.all(selectedPeople.map((person) => updateDoc(doc(db, "people", person.id), {
        groupIds: arrayUnion(classRef.id),
        className: classForm.name.trim(),
        updatedAt: new Date().toISOString(),
      })));

      setClassForm({ name: "", room: "", course: "", graduation: "", shift: "", professorIds: [], personIds: [] });
    } finally {
      setSavingClass(false);
    }
  }

  if (!isManager) return <section className="panel"><h2>Acesso restrito.</h2></section>;

  return (
    <>
      <PageHeader title="Monitoramento" subtitle="Organize cargos, permissões, turmas, salas, graduação e professores.">
        {isTi ? (
          <select value={companyId} onChange={(event) => setCompanyId(event.target.value)}>
            <option value="">Selecione a empresa</option>
            {companies.map((company) => <option value={company.id} key={company.id}>{company.name}</option>)}
          </select>
        ) : null}
      </PageHeader>

      <section className="stats-grid">
        <div className="stat-card"><span>Empresa</span><strong className="stat-text">{selectedCompany?.name || "Selecione"}</strong><small>Base de monitoramento</small></div>
        <div className="stat-card"><span>Cargos</span><strong>{roles.length}</strong><small>Perfis cadastrados</small></div>
        <div className="stat-card"><span>Turmas</span><strong>{classes.length}</strong><small>Estruturas acadêmicas</small></div>
        <div className="stat-card"><span>Pessoas</span><strong>{attendancePeople.length}</strong><small>Elegíveis para presença</small></div>
      </section>

      <section className="monitoring-grid">
        <div className="panel">
          <div className="panel-header compact"><div><h2><ShieldCheck size={20} /> Cargos e permissões</h2><p>Defina o que cada cargo pode monitorar ou gerenciar.</p></div></div>
          <form className="stack-form" onSubmit={submitRole}>
            <label>Nome do cargo<input value={roleForm.name} onChange={(event) => setRoleForm({ ...roleForm, name: event.target.value })} required placeholder="Professor, coordenação, secretaria..." /></label>
            <label>Descrição<input value={roleForm.description} onChange={(event) => setRoleForm({ ...roleForm, description: event.target.value })} placeholder="Opcional" /></label>
            <div className="permission-grid">
              {permissionOptions.map((permission) => (
                <label className="checkbox-card" key={permission.key}>
                  <input checked={roleForm.permissions.includes(permission.key)} onChange={() => togglePermission(permission.key)} type="checkbox" />
                  <span>{permission.label}</span>
                </label>
              ))}
            </div>
            <button className="btn btn-primary full" disabled={!companyId || savingRole} type="submit">{savingRole ? "Salvando..." : "Salvar cargo"}</button>
          </form>

          <div className="table-wrap spaced-table">
            <table className="data-table">
              <thead><tr><th>Cargo</th><th>Permissões</th><th>Status</th></tr></thead>
              <tbody>
                {roles.map((role) => <tr key={role.id}><td>{role.name}</td><td>{role.permissions.length}</td><td><span className={`badge ${role.active ? "presente" : "falha"}`}>{role.active ? "ativo" : "inativo"}</span></td></tr>)}
                {!roles.length ? <tr><td colSpan={3}>Nenhum cargo cadastrado.</td></tr> : null}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header compact">
            <div><h2><GraduationCap size={20} /> Criar turmas</h2><p>Monte salas, cursos e vínculos com múltiplos professores.</p></div>
            <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          </div>
          <form className="stack-form" onSubmit={submitClass}>
            <div className="form-grid two-columns">
              <label>Turma<input value={classForm.name} onChange={(event) => setClassForm({ ...classForm, name: event.target.value })} required placeholder="Turma A, 3º período..." /></label>
              <label>Sala<input value={classForm.room} onChange={(event) => setClassForm({ ...classForm, room: event.target.value })} placeholder="Sala 204" /></label>
              <label>Curso<input value={classForm.course} onChange={(event) => setClassForm({ ...classForm, course: event.target.value })} placeholder="Pedagogia, Sistemas..." /></label>
              <label>Graduação<input value={classForm.graduation} onChange={(event) => setClassForm({ ...classForm, graduation: event.target.value })} placeholder="Bacharelado, licenciatura..." /></label>
              <label>Turno/período<input value={classForm.shift} onChange={(event) => setClassForm({ ...classForm, shift: event.target.value })} placeholder="Manhã, noite..." /></label>
            </div>
            <label>Professores<select multiple value={classForm.professorIds} onChange={(event) => setClassForm({ ...classForm, professorIds: Array.from(event.target.selectedOptions, (option) => option.value) })}>{professors.map((user) => <option value={user.id} key={user.id}>{user.name}</option>)}</select></label>
            <label>Biometrias da turma<select multiple value={classForm.personIds} onChange={(event) => setClassForm({ ...classForm, personIds: Array.from(event.target.selectedOptions, (option) => option.value) })}>{attendancePeople.map((person) => <option value={person.id} key={person.id}>{person.name} · {person.registration}</option>)}</select></label>
            <button className="btn btn-primary full" disabled={!companyId || savingClass} type="submit">{savingClass ? "Criando..." : "Criar turma"}</button>
          </form>
        </div>
      </section>

      <section className="panel">
        <div className="panel-header compact"><div><h2><UsersRound size={20} /> Turmas cadastradas</h2><p>Presença consolidada por estrutura acadêmica.</p></div></div>
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th>Turma</th><th>Sala</th><th>Curso/graduação</th><th>Professores</th><th>Pessoas</th><th>Presentes</th></tr></thead>
            <tbody>
              {classes.map((item) => <tr key={item.id}><td>{item.name}</td><td>{item.room || "-"}</td><td>{[item.course, item.graduation, item.shift].filter(Boolean).join(" · ") || "-"}</td><td>{item.professorNames.join(", ") || "-"}</td><td>{item.personIds.length}</td><td>{classPresence.get(item.id) || 0}/{item.personIds.length}</td></tr>)}
              {!classes.length ? <tr><td colSpan={6}>Nenhuma turma cadastrada.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
