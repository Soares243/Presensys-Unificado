import { addDoc, collection, onSnapshot, orderBy, query, updateDoc, doc } from "firebase/firestore";
import { FormEvent, useEffect, useState } from "react";
import PageHeader from "../components/PageHeader";
import { useAuth } from "../contexts/AuthContext";
import { db } from "../services/firebase";
import type { Company } from "../types/domain";
import { formatDateTime } from "../utils/date";

export default function Companies() {
  const { isTi } = useAuth();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [form, setForm] = useState({ name: "", document: "" });

  useEffect(() => onSnapshot(query(collection(db, "companies"), orderBy("name")), (snapshot) => {
    setCompanies(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as Company)));
  }), []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const now = new Date().toISOString();
    await addDoc(collection(db, "companies"), { name: form.name.trim(), document: form.document.trim(), active: true, createdAt: now, updatedAt: now });
    setForm({ name: "", document: "" });
  }

  if (!isTi) return <section className="panel"><h2>Acesso restrito ao TI.</h2></section>;

  return (
    <>
      <PageHeader title="Empresas" subtitle="Cadastre as empresas que usarão o PresenSys." />
      <section className="panel form-panel">
        <form className="form-grid" onSubmit={submit}>
          <label>Nome da empresa<input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required /></label>
          <label>CNPJ / documento<input value={form.document} onChange={(event) => setForm({ ...form, document: event.target.value })} /></label>
          <button className="btn btn-primary" type="submit">Cadastrar empresa</button>
        </form>
      </section>
      <section className="panel">
        <div className="table-wrap"><table className="data-table"><thead><tr><th>Empresa</th><th>Documento</th><th>Status</th><th>Criada em</th><th>Ações</th></tr></thead><tbody>
          {companies.map((company) => <tr key={company.id}><td>{company.name}</td><td>{company.document || "-"}</td><td><span className={`badge ${company.active ? "presente" : "falha"}`}>{company.active ? "ativa" : "inativa"}</span></td><td>{formatDateTime(company.createdAt)}</td><td><button className="btn btn-ghost small" onClick={() => updateDoc(doc(db, "companies", company.id), { active: !company.active, updatedAt: new Date().toISOString() })}>{company.active ? "Inativar" : "Ativar"}</button></td></tr>)}
        </tbody></table></div>
      </section>
    </>
  );
}
