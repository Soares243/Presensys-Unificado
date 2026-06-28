export type UserRole = "ti" | "gerente" | "administrativo" | "professor" | "colaborador" | "aluno";
export type PersonType = "aluno" | "colaborador";
export type BiometricMode = "facial" | "digital" | "facial_digital";
export type AttendanceMethod = "facial" | "digital" | "manual";

export type PermissionKey =
  | "monitorar_painel"
  | "monitorar_turmas"
  | "registrar_presenca"
  | "cadastrar_biometria"
  | "gerenciar_pessoas"
  | "gerenciar_turmas"
  | "gerenciar_permissoes";

export type Company = {
  id: string;
  name: string;
  document?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type AppUser = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  companyId: string;
  companyName?: string;
  rolePermissionId?: string;
  rolePermissionName?: string;
  sourcePersonId?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type RolePermission = {
  id: string;
  companyId: string;
  name: string;
  description?: string;
  permissions: PermissionKey[];
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type Person = {
  id: string;
  companyId: string;
  type: PersonType;
  name: string;
  registration: string;
  email?: string;
  cpf?: string;
  department?: string;
  className?: string;
  position?: string;
  rolePermissionId?: string;
  rolePermissionName?: string;
  canAccessSystem?: boolean;
  canRegisterAttendance?: boolean;
  groupIds?: string[];
  biometricMode: BiometricMode;

  // Facial em Base64 salva direto no Firestore
  facialPhotoBase64?: string;

  // Mantive esses dois para compatibilidade com cadastros antigos
  facialPhotoUrl?: string;
  facialStoragePath?: string;

  digitalSensorId?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type SchoolClass = {
  id: string;
  companyId: string;
  name: string;
  room?: string;
  course?: string;
  graduation?: string;
  shift?: string;
  professorIds: string[];
  professorNames: string[];
  personIds: string[];
  personNames: string[];
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type AttendanceRecord = {
  id: string;
  companyId: string;
  personId: string;
  personName: string;
  personType: PersonType;
  method: AttendanceMethod;
  status: "presente" | "pendente" | "falha";
  deviceId?: string;

  // Comprovante em Base64 salvo direto no Firestore
  evidenceBase64?: string;

  // Mantido para compatibilidade com registros antigos
  evidenceUrl?: string;

  recordedAt: string;
  createdBy: string;
  notes?: string;
};

export type Device = {
  id: string;
  companyId: string;
  name: string;
  type: "digital" | "facial" | "misto";
  location?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type BiometricCommand = {
  id: string;
  companyId: string;
  deviceId: string;
  action: "register_mode" | "enroll" | "attendance" | "stop";
  status: "waiting" | "sent" | "active" | "reading" | "done" | "recognized" | "not_found" | "stopped" | "error";
  requestedSensorId?: string;
  sensorId?: string;
  personId?: string;
  personName?: string;
  sensorOnline?: boolean;
  sensorReady?: boolean;
  sensorMode?: "boot" | "ready" | "register" | "attendance" | "stop" | "error";
  sensorTemplateCount?: number;
  enrollmentStep?: "idle" | "ready" | "place_first" | "remove_finger" | "place_second" | "processing" | "done" | "error";
  lastSensorLine?: string;
  lastSensorMessage?: string;
  lastSeenAt?: string;
  message?: string;
  requestedAt: string;
  updatedAt: string;
};