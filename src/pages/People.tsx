import { addDoc, collection, onSnapshot, orderBy, query, updateDoc, where, doc } from "firebase/firestore";
import { FormEvent, useEffect, useMemo, useState } from "react";
import PageHeader from "../components/PageHeader";
import { useAuth } from "../contexts/AuthContext";
import { db } from "../services/firebase";
import type { BiometricMode, Company, Person, PersonType } from "../types/domain";

export default function People() {
  const { appUser, isTi, isManager } = useAuth();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState({
    companyId: appUser?.companyId || "",
    type: "aluno" as PersonType,
    name: "",
    registration: "",
    cpf: "",
    department: "",
    className: "",
    position: "",
    biometricMode: "facial_digital" as BiometricMode,
  });

  useEffect(() => onSnapshot(query(collection(db, "companies"), orderBy("name")), (snapshot) => setCompanies(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as Company)))), []);
  useEffect(() => {
    if (!appUser) return undefined;
    const peopleQuery = isTi ? query(collection(db, "people"), orderBy("name")) : query(collection(db, "people"), where("companyId", "==", appUser.companyId), orderBy("name"));
    return onSnapshot(peopleQuery, (snapshot) => setPeople(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as Person))));
  }, [appUser, isTi]);

  const visible = useMemo(() => {
    const term = search.toLowerCase().trim();
    return people.filter((person) => !term || `${person.name} ${person.registration} ${person.cpf} ${person.department} ${person.className}`.toLowerCase().includes(term));
  }, [people, search]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const now = new Date().toISOString();
    await addDoc(collection(db, "people"), { ...form, active: true, createdAt: now, updatedAt: now });
    setForm({ ...form, name: "", registration: "", cpf: "", department: "", className: "", position: "" });
  }

  return (
    <>
      <PageHeader title="Alunos e colaboradores" subtitle="Cadastre as pessoas que terão presença registrada por facial, digital ou ambas." />
      {isManager ? (
        <section className="panel form-panel">
          <form className="form-grid" onSubmit={submit}>
            <label>Empresa<select value={form.companyId} disabled={!isTi} onChange={(event) => setForm({ ...form, companyId: event.target.value })} required><option value="">Selecione</option>{companies.map((company) => <option value={company.id} key={company.id}>{company.name}</option>)}</select></label>
            <label>Tipo<select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value as PersonType })}><option value="aluno">Aluno</option><option value="colaborador">Colaborador</option></select></label>
            <label>Nome<input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required /></label>
            <label>Matrícula / RA<input value={form.registration} onChange={(event) => setForm({ ...form, registration: event.target.value })} required /></label>
            <label>CPF<input value={form.cpf} onChange={(event) => setForm({ ...form, cpf: event.target.value })} /></label>
            <label>Setor / Turma<input value={form.department} onChange={(event) => setForm({ ...form, department: event.target.value })} /></label>
            <label>Cargo / Curso<input value={form.position} onChange={(event) => setForm({ ...form, position: event.target.value })} /></label>
            <label>Biometria<select value={form.biometricMode} onChange={(event) => setForm({ ...form, biometricMode: event.target.value as BiometricMode })}><option value="facial_digital">Facial e digital</option><option value="facial">Somente facial</option><option value="digital">Somente digital</option></select></label>
            <button className="btn btn-primary" type="submit">Cadastrar pessoa</button>
          </form>
        </section>
      ) : null}

      <section className="panel">
        <div className="toolbar"><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar por nome, RA, CPF, turma ou setor" /></div>
        <div className="table-wrap"><table className="data-table"><thead><tr><th>Nome</th><th>Tipo</th><th>Matrícula/RA</th><th>Setor/Turma</th><th>Biometria</th><th>Status</th><th>Ações</th></tr></thead><tbody>{visible.map((person) => <tr key={person.id}><td>{person.name}</td><td>{person.type}</td><td>{person.registration}</td><td>{person.department || person.className || "-"}</td><td>{person.biometricMode.replace("_", " + ")}</td><td><span className={`badge ${person.active ? "presente" : "falha"}`}>{person.active ? "ativo" : "inativo"}</span></td><td>{isManager ? <button className="btn btn-ghost small" onClick={() => updateDoc(doc(db, "people", person.id), { active: !person.active, updatedAt: new Date().toISOString() })}>{person.active ? "Inativar" : "Ativar"}</button> : null}</td></tr>)}</tbody></table></div>
      </section>
    </>
  );
}
