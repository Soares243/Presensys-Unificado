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
  action: "enroll";
  status: "waiting" | "sent" | "done" | "error";
  requestedSensorId?: string;
  sensorId?: string;
  message?: string;
  requestedAt: string;
  updatedAt: string;
};
