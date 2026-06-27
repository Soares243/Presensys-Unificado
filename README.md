# PresenSys Firebase Unificado

---

## 1. Tecnologias

- React + Vite + TypeScript
- Firebase Auth
- Firebase Firestore
- Firebase Storage
- Firebase Hosting
- Integração opcional com Arduino/sensor digital por script Python local

---

## 2. Login inicial de TI

Login padrão sugerido para o primeiro acesso:

```txt
E-mail: ti@presensys.com
Senha: 123456
Perfil: ti
```

Esse usuário precisa ser criado no Firebase usando o script de seed explicado abaixo.

---

## 3. Configuração do Firebase

### 3.1 Criar/usar projeto Firebase

Projeto configurado no código:

```txt
Project ID: presensys-e57b3
Auth Domain: presensys-e57b3.firebaseapp.com
Storage Bucket: presensys-e57b3.firebasestorage.app
```

A configuração está no arquivo `.env.example` e no serviço `src/services/firebase.ts`.

Crie um arquivo `.env` na raiz do projeto:

```bash
cp .env.example .env
```

Ou preencha manualmente:

```env
VITE_FIREBASE_API_KEY=AIzaSyAbSW8vu-REV_tcXKrffi-5AfJtXC9xTxg
VITE_FIREBASE_AUTH_DOMAIN=presensys-e57b3.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=presensys-e57b3
VITE_FIREBASE_STORAGE_BUCKET=presensys-e57b3.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=232823575101
VITE_FIREBASE_APP_ID=1:232823575101:web:7046258450c283369a5054
VITE_FIREBASE_MEASUREMENT_ID=G-1YV5EMLH5Q
```

### 3.2 Ativar Authentication

No Firebase Console:

1. Acesse **Authentication**.
2. Clique em **Get started**.
3. Vá em **Sign-in method**.
4. Ative **Email/Password**.

### 3.3 Criar Firestore

No Firebase Console:

1. Acesse **Firestore Database**.
2. Clique em **Create database**.
3. Escolha modo produção.
4. Selecione a região desejada.

Depois publique as regras:

```bash
firebase deploy --only firestore:rules
```

### 3.4 Criar Storage

No Firebase Console:

1. Acesse **Storage**.
2. Clique em **Get started**.
3. Crie o bucket.

Depois publique as regras:

```bash
firebase deploy --only storage
```

### 3.5 Configurar Hosting

Instale o Firebase CLI se ainda não tiver:

```bash
npm install -g firebase-tools
```

Faça login:

```bash
firebase login
```

Selecione o projeto:

```bash
firebase use presensys-e57b3
```

---

## 4. Como rodar localmente

Instale as dependências:

```bash
npm install
```

Rode o frontend:

```bash
npm run dev
```

Acesse:

```txt
http://localhost:5173
```

---

## 5. Criar o usuário inicial de TI

Para criar o login inicial `ti@presensys.com / 123456`, baixe a chave de serviço:

1. Firebase Console.
2. Configurações do projeto.
3. Contas de serviço.
4. Gerar nova chave privada.
5. Salve o arquivo como `serviceAccountKey.json` na raiz do projeto.

Depois rode:

```bash
npm run seed:ti
```

Também é possível personalizar por variável de ambiente:

```bash
TI_EMAIL=ti@presensys.com TI_PASSWORD=123456 TI_NAME="TI PresenSys" npm run seed:ti
```

O script cria:

- Uma empresa inicial chamada **Empresa Matriz**.
- Um usuário no Firebase Authentication.
- Um documento em `users/{uid}` com perfil `ti`.

---

## 6. Como publicar

Gere o build:

```bash
npm run build
```

Publique no Firebase Hosting:

```bash
firebase deploy
```

---

## 7. Estrutura do Firestore

### companies

Cadastro das empresas que usarão o sistema.

```ts
{
  name: string;
  document?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}
```

### users

Usuários do sistema.

```ts
{
  name: string;
  email: string;
  role: "ti" | "gerente" | "administrativo" | "professor" | "colaborador" | "aluno";
  companyId: string;
  companyName?: string;
  active: boolean;
}
```

### people

Alunos ou colaboradores que terão presença registrada.

```ts
{
  companyId: string;
  type: "aluno" | "colaborador";
  name: string;
  registration: string;
  cpf?: string;
  department?: string;
  className?: string;
  position?: string;
  biometricMode: "facial" | "digital" | "facial_digital";
  facialPhotoUrl?: string;
  facialStoragePath?: string;
  digitalSensorId?: string;
  active: boolean;
}
```

### attendance

Registros de presença.

```ts
{
  companyId: string;
  personId: string;
  personName: string;
  personType: "aluno" | "colaborador";
  method: "facial" | "digital" | "manual";
  status: "presente" | "pendente" | "falha";
  deviceId?: string;
  evidenceUrl?: string;
  recordedAt: string;
  createdBy: string;
  notes?: string;
}
```

### devices

Dispositivos de presença, como Arduino/sensor digital ou totem facial.

```ts
{
  companyId: string;
  name: string;
  type: "digital" | "facial" | "misto";
  location?: string;
  active: boolean;
}
```

---

## 8. Perfis de acesso

### TI

- Cadastra empresas.
- Gerencia todos os usuários.
- Visualiza todas as empresas.
- Pode excluir e administrar tudo.

### Gerente / Administrativo / Professor

- Visualiza dados da própria empresa.
- Cadastra alunos/colaboradores.
- Cadastra facial e digital.
- Registra e acompanha presenças.

### Colaborador / Aluno

- Acesso limitado para consulta, se liberado futuramente.

---

## 9. Cadastro facial e digital juntos

A tela **Cadastro biométrico** possui uma única tela para as duas biometrias:

- `Facial e digital`
- `Somente facial`
- `Somente digital`

### Facial

O navegador abre a câmera, captura a foto e salva no Firebase Storage.

### Digital

O sistema salva o ID da digital gravado no sensor. O navegador não grava a digital diretamente no Arduino. O Arduino/sensor grava a digital e o PresenSys guarda o vínculo no Firestore.

---

## 10. Integração do Arduino/sensor digital com Firebase

O arquivo está em:

```txt
scripts/firebase_biometria_bridge.py
```

Ele substitui o antigo PostgreSQL. Agora o script lê a serial do Arduino e salva a presença direto no Firestore.

### Instalar dependências Python

```bash
pip install pyserial firebase-admin
```

### Configurar

Coloque `serviceAccountKey.json` na raiz do projeto.

Ajuste as variáveis no terminal:

```bash
set PORTA_ARDUINO=COM7
set COMPANY_ID=ID_DA_EMPRESA_NO_FIRESTORE
set DEVICE_ID=arduino-digital-01
python scripts/firebase_biometria_bridge.py
```

No Linux/Mac:

```bash
export PORTA_ARDUINO=/dev/ttyUSB0
export COMPANY_ID=ID_DA_EMPRESA_NO_FIRESTORE
export DEVICE_ID=arduino-digital-01
python scripts/firebase_biometria_bridge.py
```

Quando o Arduino enviar:

```txt
PRESENCA;1
```

O script procura em `people` quem possui:

```txt
digitalSensorId = "1"
```

E cria um registro em `attendance`.

---

## 11. Observações importantes sobre biometria facial

Este projeto salva a foto de referência e a evidência capturada na presença. Para reconhecimento facial automático avançado, você pode adicionar posteriormente um modelo local no navegador ou uma Cloud Function com validação facial.

A base já está pronta para isso porque cada pessoa possui:

- `facialPhotoUrl`
- `facialStoragePath`

E cada presença facial pode salvar:

- `evidenceUrl`

---

## 12. Arquivos principais

```txt
src/pages/Login.tsx                  Tela de login
src/pages/Dashboard.tsx              Painel geral
src/pages/Companies.tsx              Cadastro de empresas
src/pages/Users.tsx                  Cadastro de usuários/perfis
src/pages/People.tsx                 Cadastro de alunos/colaboradores
src/pages/BiometricRegister.tsx      Cadastro facial e digital unificado
src/pages/Attendance.tsx             Registro de presença
src/services/firebase.ts             Configuração Firebase
firestore.rules                      Regras do Firestore
storage.rules                        Regras do Storage
scripts/seed-ti.mjs                  Criação do usuário inicial de TI
scripts/firebase_biometria_bridge.py Ponte Arduino -> Firebase
```

---

## 13. Fluxo recomendado de uso

1. Rodar `npm install`.
2. Configurar `.env`.
3. Ativar Authentication, Firestore e Storage no Firebase.
4. Baixar `serviceAccountKey.json`.
5. Rodar `npm run seed:ti`.
6. Rodar `npm run dev`.
7. Entrar com `ti@presensys.com / 123456`.
8. Cadastrar empresas.
9. Cadastrar usuários.
10. Cadastrar alunos/colaboradores.
11. Abrir **Cadastro biométrico** e escolher facial, digital ou ambas.
12. Registrar presenças em **Presenças** ou pelo script do Arduino.
---

## 14. Monitoramento, turmas e cadastro digital remoto

A tela **Monitoramento** usa as coleções `rolePermissions` e `schoolClasses` para cargos, permissões, turmas, salas, graduação, professores e pessoas vinculadas.

A tela **Cadastro biométrico** grava `canAccessSystem`, `canRegisterAttendance`, `rolePermissionId` e `groupIds` em `people` para separar quem acessa o sistema, quem coleta presença ou quem usa as duas opções.

Ao abrir o cadastro biométrico, o app grava `biometricCommands/arduino-digital-01`. O script `scripts/firebase_biometria_bridge.py` observa esse documento e envia `CADASTRAR` ou `CADASTRAR;ID` pela serial. Depois do cadastro, o Arduino deve responder `CADASTRO_OK;ID` para a tela preencher o ID da digital.
