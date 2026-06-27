import { addDoc, arrayUnion, collection, doc, onSnapshot, orderBy, query, setDoc, updateDoc, where } from "firebase/firestore";
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { Fingerprint, ShieldCheck, UserCheck } from "lucide-react";
import CameraCapture from "../components/CameraCapture";
import PageHeader from "../components/PageHeader";
import { useAuth } from "../contexts/AuthContext";
import { db, storage } from "../services/firebase";
import type { AppUser, BiometricCommand, BiometricMode, Company, PersonType, RolePermission, SchoolClass, UserRole } from "../types/domain";
import { dataUrlToBlob } from "../utils/file";

const DEFAULT_DEVICE_ID = "arduino-digital-01";

function emptyForm(companyId = "") {
  return {
    companyId,
    type: "aluno" as PersonType,
    name: "",
    registration: "",
    position: "",
    email: "",
    className: "",
    rolePermissionId: "",
    groupIds: [] as string[],
    userRole: "professor" as UserRole,
    canAccessSystem: false,
    canRegisterAttendance: true,
    biometricMode: "facial_digital" as BiometricMode,
    digitalSensorId: "",
  };
}

export default function BiometricRegister() {
  const { appUser, isTi, isManager } = useAuth();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [roles, setRoles] = useState<RolePermission[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [form, setForm] = useState(() => emptyForm(appUser?.companyId || ""));
  const [photo, setPhoto] = useState("");
  const [command, setCommand] = useState<BiometricCommand | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error">("success");

  const activeCompanyId = isTi ? form.companyId : appUser?.companyId || "";

  useEffect(() => {
    if (!appUser || isTi) return;
    setForm((current) => ({ ...current, companyId: appUser.companyId }));
  }, [appUser, isTi]);

  useEffect(() => onSnapshot(query(collection(db, "companies"), orderBy("name")), (snapshot) => setCompanies(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as Company)))), []);

  useEffect(() => {
    if (!appUser) return undefined;
    if (!activeCompanyId && isTi) return undefined;
    const roleQuery = isTi && !activeCompanyId
      ? query(collection(db, "rolePermissions"), orderBy("name"))
      : query(collection(db, "rolePermissions"), where("companyId", "==", activeCompanyId), orderBy("name"));
    return onSnapshot(roleQuery, (snapshot) => setRoles(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as RolePermission))));
  }, [activeCompanyId, appUser, isTi]);

  useEffect(() => {
    if (!appUser) return undefined;
    if (!activeCompanyId && isTi) return undefined;
    const classQuery = isTi && !activeCompanyId
      ? query(collection(db, "schoolClasses"), orderBy("name"))
      : query(collection(db, "schoolClasses"), where("companyId", "==", activeCompanyId), orderBy("name"));
    return onSnapshot(classQuery, (snapshot) => setClasses(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as SchoolClass))));
  }, [activeCompanyId, appUser, isTi]);

  useEffect(() => {
    if (!appUser || !activeCompanyId) return undefined;

    const commandRef = doc(db, "biometricCommands", DEFAULT_DEVICE_ID);
    const now = new Date().toISOString();
    let unsubscribe: (() => void) | undefined;
    void setDoc(commandRef, {
      companyId: activeCompanyId,
      deviceId: DEFAULT_DEVICE_ID,
      action: "enroll",
      status: "waiting",
      requestedSensorId: "",
      message: "Tela de cadastro biométrico aberta",
      requestedAt: now,
      updatedAt: now,
    }, { merge: true }).then(() => {
      unsubscribe = onSnapshot(commandRef, (snapshot) => {
        if (!snapshot.exists()) return;
        const data = { id: snapshot.id, ...snapshot.data() } as BiometricCommand;
        setCommand(data);
        if (data.status === "done" && data.sensorId) {
          setForm((current) => current.digitalSensorId ? current : { ...current, digitalSensorId: data.sensorId || "" });
        }
      });
    }).catch(() => undefined);

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [activeCompanyId, appUser]);

  const selectedCompany = useMemo(() => companies.find((company) => company.id === activeCompanyId), [activeCompanyId, companies]);
  const selectedRole = useMemo(() => roles.find((role) => role.id === form.rolePermissionId), [form.rolePermissionId, roles]);
  const selectedClasses = useMemo(() => classes.filter((item) => form.groupIds.includes(item.id)), [classes, form.groupIds]);
  const usesFacial = form.biometricMode === "facial" || form.biometricMode === "facial_digital";
  const usesDigital = form.biometricMode === "digital" || form.biometricMode === "facial_digital";

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!appUser || !isManager) return;
    if (!activeCompanyId) {
      setMessageType("error");
      setMessage("Selecione uma empresa antes de salvar.");
      return;
    }
    if (!form.canAccessSystem && !form.canRegisterAttendance) {
      setMessageType("error");
      setMessage("Marque acesso ao sistema, coleta de presença ou as duas opções.");
      return;
    }
    if (usesFacial && !photo) {
      setMessageType("error");
      setMessage("Capture uma foto facial antes de salvar.");
      return;
    }

    setSaving(true);
    setMessage("");
    try {
      const now = new Date().toISOString();
      const personRef = await addDoc(collection(db, "people"), {
        companyId: activeCompanyId,
        type: form.type,
        name: form.name.trim(),
        registration: form.registration.trim(),
        email: form.email.trim(),
        cpf: "",
        department: selectedClasses.map((item) => item.name).join(", "),
        className: form.className.trim(),
        position: form.position.trim(),
        rolePermissionId: selectedRole?.id || "",
        rolePermissionName: selectedRole?.name || form.position.trim(),
        canAccessSystem: form.canAccessSystem,
        canRegisterAttendance: form.canRegisterAttendance,
        groupIds: selectedClasses.map((item) => item.id),
        biometricMode: form.biometricMode,
        digitalSensorId: usesDigital ? form.digitalSensorId.trim() : "",
        facialPhotoUrl: "",
        facialStoragePath: "",
        active: true,
        createdAt: now,
        updatedAt: now,
      });

      let facialPhotoUrl = "";
      let facialStoragePath = "";

      if (usesFacial && photo) {
        facialStoragePath = `companies/${activeCompanyId}/people/${personRef.id}/facial-reference.jpg`;
        await uploadBytes(ref(storage, facialStoragePath), dataUrlToBlob(photo), { contentType: "image/jpeg" });
        facialPhotoUrl = await getDownloadURL(ref(storage, facialStoragePath));
        await updateDoc(personRef, { facialPhotoUrl, facialStoragePath, updatedAt: new Date().toISOString() });
      }

      if (form.canAccessSystem) {
        await addDoc(collection(db, "users"), {
          name: form.name.trim(),
          email: form.email.trim(),
          role: form.userRole,
          companyId: activeCompanyId,
          companyName: selectedCompany?.name || "",
          rolePermissionId: selectedRole?.id || "",
          rolePermissionName: selectedRole?.name || form.position.trim(),
          sourcePersonId: personRef.id,
          active: true,
          createdAt: now,
          updatedAt: now,
        } satisfies Omit<AppUser, "id"> & { rolePermissionId: string; rolePermissionName: string; sourcePersonId: string });
      }

      await Promise.all(selectedClasses.map((item) => updateDoc(doc(db, "schoolClasses", item.id), {
        personIds: arrayUnion(personRef.id),
        personNames: arrayUnion(form.name.trim()),
        updatedAt: new Date().toISOString(),
      })));

      setMessageType("success");
      setMessage("Cadastro biométrico salvo com sucesso.");
      setPhoto("");
      setForm(emptyForm(activeCompanyId));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader title="Cadastro biométrico unificado" subtitle="Cadastre a pessoa, defina o tipo de acesso e vincule biometria facial, digital ou ambas." />
      <section className="panel biometric-panel">
        <form className="biometric-form" onSubmit={submit}>
          <div className="form-grid biometric-person-grid">
            {isTi ? (
              <label>Empresa<select value={form.companyId} onChange={(event) => setForm({ ...form, companyId: event.target.value })} required><option value="">Selecione</option>{companies.map((company) => <option value={company.id} key={company.id}>{company.name}</option>)}</select></label>
            ) : null}
            <label className="is-wide">Nome<input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required placeholder="Nome completo" /></label>
            <label>Matrícula<input value={form.registration} onChange={(event) => setForm({ ...form, registration: event.target.value })} required placeholder="RA, matrícula ou código" /></label>
            <label>Cargo<input value={form.position} onChange={(event) => setForm({ ...form, position: event.target.value })} required placeholder="Professor, aluno, coordenação..." /></label>
            <label>Tipo<select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value as PersonType })}><option value="aluno">Aluno</option><option value="colaborador">Colaborador</option></select></label>
            <label>E-mail<input value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required={form.canAccessSystem} type="email" placeholder={form.canAccessSystem ? "Obrigatório para acesso" : "Opcional"} /></label>
            <label>Perfil do sistema<select value={form.userRole} disabled={!form.canAccessSystem} onChange={(event) => setForm({ ...form, userRole: event.target.value as UserRole })}><option value="professor">Professor</option><option value="administrativo">Administrativo</option><option value="gerente">Gerente</option><option value="colaborador">Colaborador</option><option value="aluno">Aluno</option><option value="ti">TI</option></select></label>
            <label>Cargo/permissões<select value={form.rolePermissionId} onChange={(event) => setForm({ ...form, rolePermissionId: event.target.value })}><option value="">Usar cargo digitado</option>{roles.map((role) => <option value={role.id} key={role.id}>{role.name}</option>)}</select></label>
            <label>Turmas<select multiple value={form.groupIds} onChange={(event) => setForm({ ...form, groupIds: Array.from(event.target.selectedOptions, (option) => option.value) })}>{classes.map((item) => <option value={item.id} key={item.id}>{item.name} {item.room ? `· ${item.room}` : ""}</option>)}</select></label>
            <label>Tipo de cadastro<select value={form.biometricMode} onChange={(event) => setForm({ ...form, biometricMode: event.target.value as BiometricMode })}><option value="facial_digital">Facial e digital</option><option value="facial">Somente facial</option><option value="digital">Somente digital</option></select></label>
            {usesDigital ? <label>ID da digital no sensor<input value={form.digitalSensorId} onChange={(event) => setForm({ ...form, digitalSensorId: event.target.value })} required placeholder="Ex.: 1, 2, 3..." /></label> : null}
          </div>

          <div className="access-grid">
            <label className="checkbox-card">
              <input checked={form.canAccessSystem} onChange={(event) => setForm({ ...form, canAccessSystem: event.target.checked })} type="checkbox" />
              <span><ShieldCheck size={18} /> Acesso ao sistema</span>
            </label>
            <label className="checkbox-card">
              <input checked={form.canRegisterAttendance} onChange={(event) => setForm({ ...form, canRegisterAttendance: event.target.checked })} type="checkbox" />
              <span><UserCheck size={18} /> Coleta de presença</span>
            </label>
          </div>

          {usesDigital ? (
            <div className="command-banner">
              <Fingerprint size={20} />
              <div>
                <strong>Cadastro digital ativo</strong>
                <span>{command?.status === "done" ? `Digital recebida: ${command.sensorId || form.digitalSensorId || "sem ID"}` : command?.status === "sent" ? "Comando enviado ao sensor" : "Aguardando sensor local"}</span>
              </div>
            </div>
          ) : null}

          <div className="biometric-grid">
            {usesFacial ? (
              <div>
                <h3>Biometria facial</h3>
                <p className="muted">A câmera só é ativada depois de clicar em abrir câmera.</p>
                <CameraCapture onCapture={setPhoto} />
              </div>
            ) : null}
            {usesDigital ? (
              <div className="digital-card">
                <h3>Biometria digital</h3>
                <p>O bridge local fica pronto ao entrar nesta tela e vincula o ID informado ou recebido do sensor.</p>
                <div className="fingerprint-preview"><Fingerprint size={78} /></div>
                <small>Dispositivo: {DEFAULT_DEVICE_ID}</small>
              </div>
            ) : null}
          </div>

          {message ? <p className={messageType === "success" ? "success-text" : "error-text"}>{message}</p> : null}
          <div className="form-actions"><button className="btn btn-primary" disabled={saving || !isManager} type="submit">{saving ? "Salvando..." : "Salvar cadastro"}</button></div>
        </form>
      </section>
    </>
  );
}
