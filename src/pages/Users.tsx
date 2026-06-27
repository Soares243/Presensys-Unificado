import { addDoc, collection, onSnapshot, orderBy, query, updateDoc, doc } from "firebase/firestore";
import { FormEvent, useEffect, useState } from "react";
import PageHeader from "../components/PageHeader";
import { useAuth } from "../contexts/AuthContext";
import { db } from "../services/firebase";
import type { AppUser, Company, UserRole } from "../types/domain";

export default function Users() {
  const { isTi } = useAuth();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [form, setForm] = useState({ name: "", email: "", companyId: "", role: "gerente" as UserRole });

  useEffect(() => onSnapshot(query(collection(db, "companies"), orderBy("name")), (snapshot) => setCompanies(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as Company)))), []);
  useEffect(() => onSnapshot(query(collection(db, "users"), orderBy("name")), (snapshot) => setUsers(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as AppUser)))), []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const company = companies.find((item) => item.id === form.companyId);
    const now = new Date().toISOString();
    // Observação: este cadastro cria o perfil no Firestore. A conta Auth deve ser criada no Firebase Console ou por script/admin.
    await addDoc(collection(db, "users"), { ...form, companyName: company?.name || "", active: true, createdAt: now, updatedAt: now });
    setForm({ name: "", email: "", companyId: "", role: "gerente" });
  }

  if (!isTi) return <section className="panel"><h2>Acesso restrito ao TI.</h2></section>;

  return (
    <>
      <PageHeader title="Usuários" subtitle="Gerentes, administrativos, professores, alunos e colaboradores com acesso ao sistema." />
      <section className="panel form-panel">
        <form className="form-grid" onSubmit={submit}>
          <label>Nome<input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required /></label>
          <label>E-mail<input value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required type="email" /></label>
          <label>Empresa<select value={form.companyId} onChange={(event) => setForm({ ...form, companyId: event.target.value })} required><option value="">Selecione</option>{companies.map((company) => <option value={company.id} key={company.id}>{company.name}</option>)}</select></label>
          <label>Perfil<select value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value as UserRole })}><option value="gerente">Gerente</option><option value="administrativo">Administrativo</option><option value="professor">Professor</option><option value="colaborador">Colaborador</option><option value="aluno">Aluno</option><option value="ti">TI</option></select></label>
          <button className="btn btn-primary" type="submit">Salvar perfil</button>
        </form>
      </section>
      <section className="panel"><div className="table-wrap"><table className="data-table"><thead><tr><th>Nome</th><th>E-mail</th><th>Empresa</th><th>Perfil</th><th>Status</th><th>Ações</th></tr></thead><tbody>{users.map((user) => <tr key={user.id}><td>{user.name}</td><td>{user.email}</td><td>{user.companyName || user.companyId}</td><td>{user.role}</td><td>{user.active ? "ativo" : "inativo"}</td><td><button className="btn btn-ghost small" onClick={() => updateDoc(doc(db, "users", user.id), { active: !user.active, updatedAt: new Date().toISOString() })}>{user.active ? "Inativar" : "Ativar"}</button></td></tr>)}</tbody></table></div></section>
    </>
  );
}
