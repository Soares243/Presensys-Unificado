import { collection, doc, onSnapshot, orderBy, query, setDoc, updateDoc, where } from "firebase/firestore";
import { useEffect, useMemo, useRef, useState } from "react";
import { Activity, Camera, CheckCircle2, Fingerprint, RefreshCw } from "lucide-react";
import CameraCapture from "../components/CameraCapture";
import PageHeader from "../components/PageHeader";
import { useAuth } from "../contexts/AuthContext";
import { db } from "../services/firebase";
import type { BiometricCommand, BiometricMode, Company, Person } from "../types/domain";
const DEFAULT_DEVICE_ID = "arduino-digital-01";

const digitalSteps = [
  { key: "ready", label: "Pronto" },
  { key: "place_first", label: "1a leitura" },
  { key: "remove_finger", label: "Retirar dedo" },
  { key: "place_second", label: "2a leitura" },
  { key: "done", label: "Registrada" },
] as const;

function usesDigital(person?: Person) {
  return person?.biometricMode === "digital" || person?.biometricMode === "facial_digital";
}

function usesFacial(person?: Person) {
  return person?.biometricMode === "facial" || person?.biometricMode === "facial_digital";
}

function biometricModeText(mode?: BiometricMode) {
  if (mode === "facial_digital") return "Facial + digital";
  if (mode === "facial") return "Somente facial";
  if (mode === "digital") return "Somente digital";
  return "Nao definido";
}

function sensorModeText(mode?: BiometricCommand["sensorMode"]) {
  if (mode === "register") return "Cadastro";
  if (mode === "attendance") return "Presenca";
  if (mode === "ready") return "Pronto";
  if (mode === "boot") return "Inicializando";
  if (mode === "stop") return "Parado";
  if (mode === "error") return "Erro";
  return "Aguardando";
}

function formatSensorTime(value?: string) {
  if (!value) return "-";
  return new Date(value).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function stepIndex(step?: BiometricCommand["enrollmentStep"]) {
  if (step === "processing") return 0;
  const index = digitalSteps.findIndex((item) => item.key === step);
  return index >= 0 ? index : 0;
}

function stepClass(itemIndex: number, currentIndex: number, status?: BiometricCommand["status"]) {
  if (status === "error") return "error";
  if (itemIndex < currentIndex) return "done";
  if (itemIndex === currentIndex) return "active";
  return "";
}

export default function BiometricRegister() {
  const { appUser, isTi, isManager } = useAuth();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [companyId, setCompanyId] = useState(appUser?.companyId || "");
  const [selectedPersonId, setSelectedPersonId] = useState("");
  const [command, setCommand] = useState<BiometricCommand | null>(null);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error" | "info">("info");
  const [facialPhoto, setFacialPhoto] = useState("");
  const [facialMessage, setFacialMessage] = useState("");
  const [facialMessageType, setFacialMessageType] = useState<"success" | "error" | "info">("info");
  const [savingFacial, setSavingFacial] = useState(false);
  const linkedCommandRef = useRef("");
  const autoStartedPersonRef = useRef("");

  const activeCompanyId = isTi ? companyId : appUser?.companyId || "";

  useEffect(() => {
    if (!appUser || isTi) return;
    setCompanyId(appUser.companyId);
  }, [appUser, isTi]);

  useEffect(() => onSnapshot(query(collection(db, "companies"), orderBy("name")), (snapshot) => setCompanies(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as Company)))), []);

  useEffect(() => {
    if (!appUser) return undefined;
    if (isTi && !activeCompanyId) {
      setPeople([]);
      return undefined;
    }

    const peopleQuery = isTi
      ? query(collection(db, "people"), where("companyId", "==", activeCompanyId), orderBy("name"))
      : query(collection(db, "people"), where("companyId", "==", appUser.companyId), orderBy("name"));

    return onSnapshot(peopleQuery, (snapshot) => {
      setPeople(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as Person)));
    });
  }, [activeCompanyId, appUser, isTi]);

  useEffect(() => {
    if (!selectedPersonId) return;
    if (people.some((person) => person.id === selectedPersonId)) return;
    setSelectedPersonId("");
  }, [people, selectedPersonId]);

  useEffect(() => {
    if (!appUser || !activeCompanyId || !isManager) return undefined;

    const commandRef = doc(db, "biometricCommands", DEFAULT_DEVICE_ID);
    const now = new Date().toISOString();
    let unsubscribe: (() => void) | undefined;

    void setDoc(commandRef, {
      companyId: activeCompanyId,
      deviceId: DEFAULT_DEVICE_ID,
      action: "register_mode",
      status: "waiting",
      requestedSensorId: "",
      personId: "",
      personName: "",
      enrollmentStep: "ready",
      message: "Tela de cadastro biometrico aberta",
      requestedAt: now,
      updatedAt: now,
    }, { merge: true }).then(() => {
      unsubscribe = onSnapshot(commandRef, (snapshot) => {
        if (!snapshot.exists()) return;
        setCommand({ id: snapshot.id, ...snapshot.data() } as BiometricCommand);
      });
    }).catch(() => {
      setMessageType("error");
      setMessage("Nao foi possivel acionar o sensor digital.");
    });

    return () => {
      if (unsubscribe) unsubscribe();
      void setDoc(commandRef, {
        companyId: activeCompanyId,
        deviceId: DEFAULT_DEVICE_ID,
        action: "stop",
        status: "waiting",
        message: "Tela de cadastro biometrico fechada",
        updatedAt: new Date().toISOString(),
      }, { merge: true });
    };
  }, [activeCompanyId, appUser, isManager]);

  const activePeople = useMemo(() => people.filter((person) => person.active !== false), [people]);
  const selectedPerson = useMemo(() => activePeople.find((person) => person.id === selectedPersonId), [activePeople, selectedPersonId]);
  const selectedUsesDigital = usesDigital(selectedPerson);
  const selectedUsesFacial = usesFacial(selectedPerson);
  const commandBelongsToSelectedPerson = selectedPerson && command?.personId === selectedPerson.id;

  async function startDigitalEnrollment(person = selectedPerson) {
    if (!person || !isManager || !usesDigital(person)) return;

    const commandRef = doc(db, "biometricCommands", DEFAULT_DEVICE_ID);
    const now = new Date().toISOString();
    linkedCommandRef.current = "";
    setMessageType("info");
    setMessage("Cadastro digital iniciado. Posicione o dedo no sensor quando ele pedir.");

    await setDoc(commandRef, {
      companyId: person.companyId,
      deviceId: DEFAULT_DEVICE_ID,
      action: "enroll",
      status: "waiting",
      enrollmentStep: "processing",
      requestedSensorId: person.digitalSensorId || "",
      personId: person.id,
      personName: person.name,
      message: "Cadastro digital solicitado",
      requestedAt: now,
      updatedAt: now,
    }, { merge: true });
  }

  useEffect(() => {
    linkedCommandRef.current = "";
    setFacialPhoto("");
    setFacialMessage("");

    if (!selectedPerson) {
      autoStartedPersonRef.current = "";
      setMessageType("info");
      setMessage(activeCompanyId ? "Selecione uma pessoa para ver os tipos de biometria e iniciar o cadastro." : "Selecione uma empresa antes de escolher a pessoa.");
      return;
    }

    if (!isManager) {
      setMessageType("error");
      setMessage("Seu perfil nao tem permissao para cadastrar biometrias.");
      return;
    }

    if (!usesDigital(selectedPerson)) {
      autoStartedPersonRef.current = selectedPerson.id;
      setMessageType("info");
      setMessage("Esta pessoa usa somente biometria facial. O sensor digital fica pronto, mas o cadastro digital nao sera iniciado.");
      return;
    }

    if (autoStartedPersonRef.current === selectedPerson.id) return;
    autoStartedPersonRef.current = selectedPerson.id;
    void startDigitalEnrollment(selectedPerson).catch(() => {
      setMessageType("error");
      setMessage("Nao foi possivel enviar o comando de cadastro ao Arduino.");
    });
  }, [activeCompanyId, isManager, selectedPerson]);

  useEffect(() => {
    if (!command || !selectedPerson || command.status !== "done" || !command.sensorId) return;
    if (command.personId !== selectedPerson.id) return;
    const linkKey = `${selectedPerson.id}:${command.sensorId}:${command.updatedAt}`;
    if (linkedCommandRef.current === linkKey) return;
    linkedCommandRef.current = linkKey;

    void updateDoc(doc(db, "people", selectedPerson.id), {
      digitalSensorId: command.sensorId,
      updatedAt: new Date().toISOString(),
    }).then(() => {
      setMessageType("success");
      setMessage(`Digital cadastrada para ${selectedPerson.name} com ID ${command.sensorId}.`);
    }).catch(() => {
      setMessageType("error");
      setMessage("A digital foi gravada no sensor, mas nao foi possivel salvar o vinculo na pessoa.");
    });
  }, [command, selectedPerson]);

 
  async function saveFacialReference() {
  if (!selectedPerson || !facialPhoto || !isManager) return;

  setSavingFacial(true);
  setFacialMessage("");

  try {
    await updateDoc(doc(db, "people", selectedPerson.id), {
      facialPhotoBase64: facialPhoto,
      facialPhotoUrl: facialPhoto,
      facialStoragePath: "base64-firestore",
      updatedAt: new Date().toISOString(),
    });

    setFacialMessageType("success");
    setFacialMessage(`Facial cadastrada para ${selectedPerson.name}.`);
    setFacialPhoto("");
  } catch {
    setFacialMessageType("error");
    setFacialMessage("Nao foi possivel salvar a facial da pessoa.");
  } finally {
    setSavingFacial(false);
  }
}

  const sensorStatusText = useMemo(() => {
    if (!command) return "Aguardando bridge local.";
    if (command.sensorOnline === false) return command.lastSensorMessage || command.message || "Sensor digital desconectado.";
    if (commandBelongsToSelectedPerson && command.status === "done") return `Digital recebida: ID ${command.sensorId || selectedPerson?.digitalSensorId || "-"}.`;
    if (commandBelongsToSelectedPerson && command.status === "error") return command.lastSensorMessage || command.message || "Erro informado pelo sensor digital.";
    if (command.lastSensorMessage) return command.lastSensorMessage;
    if (command.status === "sent") return "Comando enviado. Aguardando resposta do Arduino.";
    if (command.status === "active") return "Sensor ativo e pronto para configuracao.";
    return message || "Aguardando sensor local.";
  }, [command, commandBelongsToSelectedPerson, message, selectedPerson]);

  const sensorStatusClass = command?.sensorOnline === false || command?.status === "error" || messageType === "error"
    ? "error-text"
    : (commandBelongsToSelectedPerson && command?.status === "done") || messageType === "success"
      ? "success-text"
      : "muted";

  const currentStep = commandBelongsToSelectedPerson ? command?.enrollmentStep : selectedUsesDigital ? "ready" : "idle";
  const currentStepIndex = stepIndex(currentStep);
  const animationStep = currentStep || "idle";

  return (
    <>
      <PageHeader title="Cadastro biometrico" subtitle="Selecione a pessoa, confira o tipo de biometria e acompanhe o cadastro em tempo real." />
      <section className="panel biometric-panel">
        <div className="form-grid biometric-person-grid">
          {isTi ? (
            <label>Empresa<select value={companyId} onChange={(event) => setCompanyId(event.target.value)} required><option value="">Selecione</option>{companies.map((company) => <option value={company.id} key={company.id}>{company.name}</option>)}</select></label>
          ) : null}
          <label className="is-wide">Pessoa<select value={selectedPersonId} onChange={(event) => setSelectedPersonId(event.target.value)} disabled={!activeCompanyId || !activePeople.length || !isManager} required><option value="">Selecione</option>{activePeople.map((person) => <option value={person.id} key={person.id}>{person.name} - {person.registration} - {biometricModeText(person.biometricMode)}</option>)}</select></label>
        </div>

        {!activePeople.length && activeCompanyId ? <p className="info-box">Nenhuma pessoa ativa cadastrada. Cadastre alunos ou colaboradores antes de vincular biometria.</p> : null}

        {selectedPerson ? (
          <div className="selected-biometry-card">
            <div>
              <span className="eyebrow">Pessoa selecionada</span>
              <h2>{selectedPerson.name}</h2>
              <p>{selectedPerson.registration} {selectedPerson.department ? `- ${selectedPerson.department}` : ""}</p>
            </div>
            <div className="biometry-chip-row">
              <span className={`biometry-chip ${selectedUsesFacial ? "enabled" : ""}`}><Camera size={16} /> Facial {selectedPerson.facialPhotoBase64 || selectedPerson.facialPhotoUrl ? "cadastrada" : "pendente"}</span>
              <span className={`biometry-chip ${selectedUsesDigital ? "enabled" : ""}`}><Fingerprint size={16} /> Digital {selectedPerson.digitalSensorId ? `ID ${selectedPerson.digitalSensorId}` : "pendente"}</span>
            </div>
            <strong>{biometricModeText(selectedPerson.biometricMode)}</strong>
          </div>
        ) : null}

        <div className="command-banner sensor-live-banner">
          <Activity size={20} />
          <div>
            <strong>Status real do sensor</strong>
            <span className={sensorStatusClass}>{sensorStatusText}</span>
            <div className="sensor-meta-row">
              <small>{command?.sensorOnline ? "Online" : "Sem sinal"}</small>
              <small>{command?.sensorReady ? "Pronto" : "Preparando"}</small>
              <small>Modo: {sensorModeText(command?.sensorMode)}</small>
              <small>Digitais: {command?.sensorTemplateCount ?? "-"}</small>
              <small>Ultimo sinal: {formatSensorTime(command?.lastSeenAt)}</small>
            </div>
          </div>
        </div>

        {selectedPerson ? (
          <div className="biometric-register-grid">
            {selectedUsesDigital ? (
              <div className="digital-card enrollment-card">
                <div className="card-title-row">
                  <div>
                    <h3>Cadastro digital</h3>
                    <p>A leitura acontece em duas etapas: coloque o dedo, retire e coloque o mesmo dedo novamente.</p>
                  </div>
                  <button className="btn btn-secondary small" disabled={!isManager} type="button" onClick={() => void startDigitalEnrollment()}><RefreshCw size={14} /> Reiniciar</button>
                </div>

                <div className={`fingerprint-enrollment ${animationStep} ${command?.status === "error" ? "error" : ""}`}>
                  <div className="sensor-pad">
                    <Fingerprint size={72} />
                    <div className="scan-line" />
                  </div>
                  <div className="finger-orb"><Fingerprint size={34} /></div>
                </div>

                <div className="enrollment-steps">
                  {digitalSteps.map((item, index) => (
                    <span className={stepClass(index, currentStepIndex, commandBelongsToSelectedPerson ? command?.status : undefined)} key={item.key}>
                      {index < currentStepIndex || (item.key === "done" && command?.status === "done") ? <CheckCircle2 size={14} /> : null}
                      {item.label}
                    </span>
                  ))}
                </div>

                <p className={sensorStatusClass}>{sensorStatusText}</p>
                <small>Dispositivo: {DEFAULT_DEVICE_ID}</small>
              </div>
            ) : null}

            {selectedUsesFacial ? (
              <div className="digital-card facial-register-card">
                <div className="card-title-row">
                  <div>
                    <h3>Cadastro facial</h3>
                    <p>Capture a foto de referencia da pessoa e salve para o reconhecimento facial.</p>
                  </div>
                  {selectedPerson.facialPhotoBase64 || selectedPerson.facialPhotoUrl ? (
                  <span className="badge presente">cadastrada</span>
                ) : (
                  <span className="badge pendente">pendente</span>
                )}
                
                </div>
                <CameraCapture onCapture={setFacialPhoto} />
                <button className="btn btn-primary full" disabled={!facialPhoto || savingFacial || !isManager} type="button" onClick={() => void saveFacialReference()}>{savingFacial ? "Salvando..." : "Salvar facial"}</button>
                {facialMessage ? <p className={facialMessageType === "success" ? "success-text" : facialMessageType === "error" ? "error-text" : "muted"}>{facialMessage}</p> : null}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="empty-biometry-state">
            <Fingerprint size={64} />
            <strong>Aguardando selecao</strong>
            <span>Escolha uma pessoa para exibir os cadastros facial e digital configurados para ela.</span>
          </div>
        )}
      </section>
    </>
  );
}
