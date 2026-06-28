# Presensys Firebase Unificado

Sistema web para cadastro de pessoas, turmas, permissões e registro de presença por biometria facial e digital.

O projeto utiliza:

* React + Vite
* TypeScript
* Firebase Authentication
* Cloud Firestore
* Arduino com sensor biométrico digital
* Python como ponte entre Firebase e Arduino

---

## 1. Requisitos para rodar o projeto

Antes de iniciar, instale:

### Node.js

Baixe e instale o Node.js:

https://nodejs.org/

Depois verifique no terminal:

```bash
node -v
npm -v
```

### Python

Baixe e instale o Python:

https://www.python.org/downloads/

Durante a instalação, marque a opção:

```txt
Add Python to PATH
```

Depois verifique:

```bash
py --version
```

### Arduino IDE

Baixe e instale a Arduino IDE:

https://www.arduino.cc/en/software

Ela será usada para gravar o código no Arduino e identificar a porta COM.

---

## 2. Baixar e abrir o projeto

Abra o terminal na pasta do projeto:

```bash
cd caminho/da/pasta/Presensys-Firebase-Unificado
```

Exemplo no Windows:

```bash
cd C:\Users\audit\Downloads\Presensys-Firebase-Unificado
```

---

## 3. Instalar dependências do frontend

Dentro da pasta do projeto, rode:

```bash
npm install
```

Depois rode o sistema:

```bash
npm run dev
```

O sistema abrirá normalmente em:

```txt
http://localhost:5173
```

---

## 4. Configurar Firebase

O sistema usa Firebase para autenticação e banco de dados.

Verifique se o arquivo de configuração existe em:

```txt
src/services/firebase.ts
```

Ele deve conter as configurações do projeto Firebase.

Exemplo:

```ts
const firebaseConfig = {
  apiKey: "...",
  authDomain: "...",
  projectId: "...",
  storageBucket: "...",
  messagingSenderId: "...",
  appId: "..."
};
```

---

## 5. Serviços usados no Firebase

No Firebase Console, o projeto precisa ter ativado:

* Authentication
* Cloud Firestore

O Storage não é obrigatório para a facial, pois as fotos estão sendo salvas em Base64 direto no Firestore.

---

## 6. Como rodar o cadastro facial

Para cadastrar a facial:

1. Rode o frontend:

```bash
npm run dev
```

2. Acesse o sistema.
3. Entre na tela de cadastro biométrico.
4. Selecione a pessoa.
5. Abra a câmera.
6. Capture a foto.
7. Clique em salvar facial.

A foto será salva no Firestore no documento da pessoa, no campo:

```txt
facialPhotoBase64
```

---

## 7. Como rodar o sensor biométrico digital

A digital precisa do Arduino conectado e de um script Python rodando junto com o sistema.

O fluxo funciona assim:

```txt
Sistema React → Firestore → Python bridge → Arduino → Sensor digital
```

Sem o Python bridge rodando, o sensor digital fica como:

```txt
Sem sinal
Preparando
Último sinal: -
```

---

## 8. Instalar dependências do Python

No terminal, dentro da pasta do projeto, rode:

```bash
py -m pip install pyserial firebase-admin
```

Essas bibliotecas são necessárias para:

* comunicar com o Arduino pela porta COM;
* acessar o Firebase pelo Python.

---

## 9. Configurar chave do Firebase Admin

Para o Python acessar o Firebase, é necessário ter o arquivo de credenciais do Firebase Admin.

O arquivo normalmente se chama:

```txt
serviceAccountKey.json
```

Coloque esse arquivo na raiz do projeto.

Exemplo:

```txt
Presensys-Firebase-Unificado/
├── serviceAccountKey.json
├── scripts/
├── src/
├── package.json
└── README.md
```

No PowerShell, configure a variável:

```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS="serviceAccountKey.json"
```

---

## 10. Descobrir a porta COM do Arduino

Conecte o Arduino no computador.

Abra a Arduino IDE e vá em:

```txt
Ferramentas → Porta
```

Veja qual porta aparece, por exemplo:

```txt
COM3
COM4
COM7
```

Depois feche o Monitor Serial da Arduino IDE.

Importante: o Monitor Serial não pode ficar aberto ao mesmo tempo que o Python, porque ele trava a porta do Arduino.

---

## 11. Rodar a ponte Python do Arduino

Abra um segundo terminal PowerShell dentro da pasta do projeto.

Configure a porta do Arduino:

```powershell
$env:PORTA_ARDUINO="COM7"
```

Troque `COM7` pela porta correta do seu computador.

Configure o ID do dispositivo:

```powershell
$env:DEVICE_ID="arduino-digital-01"
```

Configure a chave do Firebase Admin:

```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS="serviceAccountKey.json"
```

Agora rode o bridge:

```powershell
py scripts/firebase_biometria_bridge.py
```

---

## 12. Comando completo para rodar o bridge

Exemplo completo:

```powershell
$env:PORTA_ARDUINO="COM7"
$env:DEVICE_ID="arduino-digital-01"
$env:GOOGLE_APPLICATION_CREDENTIALS="serviceAccountKey.json"
py scripts/firebase_biometria_bridge.py
```

Se o projeto exigir empresa específica, também configure:

```powershell
$env:COMPANY_ID="ID_DA_EMPRESA_NO_FIRESTORE"
```

Exemplo:

```powershell
$env:PORTA_ARDUINO="COM7"
$env:DEVICE_ID="arduino-digital-01"
$env:COMPANY_ID="ID_DA_EMPRESA_NO_FIRESTORE"
$env:GOOGLE_APPLICATION_CREDENTIALS="serviceAccountKey.json"
py scripts/firebase_biometria_bridge.py
```

---

## 13. Como saber se o sensor digital está funcionando

Quando estiver funcionando, o terminal deve mostrar algo parecido com:

```txt
Conectando ao Arduino...
Ponte Firebase iniciada.
[ARDUINO] READY;arduino-digital-01;DIGITAIS=5
```

Na tela do sistema, o status deve mudar de:

```txt
Sem sinal
Preparando
Último sinal: -
```

para algo parecido com:

```txt
Online
Pronto
Modo: Cadastro
Digitais: 5
```

---

## 14. Como cadastrar uma digital

1. Conecte o Arduino no USB.
2. Feche o Monitor Serial da Arduino IDE.
3. Rode o frontend:

```bash
npm run dev
```

4. Em outro terminal, rode o bridge Python:

```powershell
py scripts/firebase_biometria_bridge.py
```

5. Acesse a tela de cadastro biométrico.
6. Selecione a pessoa.
7. Clique em reiniciar cadastro digital, se necessário.
8. Posicione o dedo no sensor.
9. Retire o dedo quando o sistema pedir.
10. Coloque o mesmo dedo novamente.
11. Aguarde a mensagem de cadastro concluído.

Quando finalizar, o ID da digital será salvo no documento da pessoa no campo:

```txt
digitalSensorId
```

---

## 15. Como registrar presença

Para registrar presença, acesse a tela de presença.

A presença facial funciona pela câmera do navegador.

A presença digital funciona pelo Arduino e pelo bridge Python.

Para a presença digital funcionar, o script precisa estar rodando:

```powershell
py scripts/firebase_biometria_bridge.py
```

---

## 16. Principais comandos do projeto

### Instalar dependências

```bash
npm install
```

### Rodar em desenvolvimento

```bash
npm run dev
```

### Gerar build

```bash
npm run build
```

### Publicar no Firebase Hosting

```bash
firebase deploy
```

### Rodar ponte Python da digital

```powershell
py scripts/firebase_biometria_bridge.py
```

---

## 17. Problemas comuns

### Câmera não abre

Verifique se o navegador tem permissão para acessar a câmera.

No navegador, clique no cadeado ao lado do endereço e libere a câmera.

---

### Facial não salva

Verifique se a pessoa foi selecionada.

Verifique se a foto foi capturada antes de clicar em salvar.

A foto é salva em Base64 no Firestore no campo:

```txt
facialPhotoBase64
```

---

### Digital aparece como “Sem sinal”

Isso significa que o bridge Python não está rodando ou não conseguiu conectar ao Arduino.

Verifique:

* Arduino conectado no USB;
* porta COM correta;
* Monitor Serial da Arduino IDE fechado;
* script Python rodando;
* variável `PORTA_ARDUINO` configurada corretamente.

---

### Erro ao abrir porta COM

Se aparecer erro como:

```txt
could not open port COM7
```

Verifique:

* se a porta COM está correta;
* se o Arduino está conectado;
* se o Monitor Serial da Arduino IDE está fechado;
* se outro programa não está usando o Arduino.

---

### Erro de permissão no Firebase

Verifique:

* se o usuário está logado;
* se as regras do Firestore permitem leitura e escrita;
* se a empresa do usuário está correta;
* se o arquivo `serviceAccountKey.json` está correto para o Python.

---

## 18. Estrutura principal do projeto

```txt
src/
├── components/
│   └── CameraCapture.tsx
├── contexts/
│   └── AuthContext.tsx
├── pages/
│   ├── Attendance.tsx
│   └── BiometricRegister.tsx
├── services/
│   └── firebase.ts
├── types/
│   └── domain.ts
└── utils/

scripts/
└── firebase_biometria_bridge.py
```

---

## 19. Observações importantes

A facial foi configurada para salvar imagem em Base64 direto no Firestore, evitando problema de CORS no Firebase Storage.

O Firestore possui limite de tamanho por documento, por isso as imagens são reduzidas e comprimidas antes de salvar.

A digital depende obrigatoriamente do Arduino conectado e do script Python rodando.

O ID padrão do dispositivo é:

```txt
arduino-digital-01
```

Esse ID precisa bater com o documento no Firestore:

```txt
biometricCommands/arduino-digital-01
```

---

## 20. Ordem recomendada para rodar tudo

1. Conectar Arduino no USB.
2. Fechar Monitor Serial da Arduino IDE.
3. Abrir o terminal na pasta do projeto.
4. Rodar:

```bash
npm install
npm run dev
```

5. Abrir outro terminal na mesma pasta.
6. Configurar:

```powershell
$env:PORTA_ARDUINO="COM7"
$env:DEVICE_ID="arduino-digital-01"
$env:GOOGLE_APPLICATION_CREDENTIALS="serviceAccountKey.json"
py scripts/firebase_biometria_bridge.py
```

7. Rodar:

```powershell
py scripts/firebase_biometria_bridge.py
```

8. Acessar:

```txt
http://localhost:5173
```

9. Fazer login.
10. Cadastrar facial e digital.
11. Testar registros de presença.
