import admin from "firebase-admin";
import { readFileSync, existsSync } from "node:fs";

const serviceAccountPath = process.env.GOOGLE_APPLICATION_CREDENTIALS || "./serviceAccountKey.json";
if (!existsSync(serviceAccountPath)) {
  console.error("Arquivo serviceAccountKey.json não encontrado.");
  console.error("Baixe a chave em Firebase Console > Configurações do projeto > Contas de serviço.");
  process.exit(1);
}

const serviceAccount = JSON.parse(readFileSync(serviceAccountPath, "utf8"));

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  storageBucket: process.env.FIREBASE_STORAGE_BUCKET || "presensys-e57b3.firebasestorage.app",
});

const auth = admin.auth();
const db = admin.firestore();

const email = process.env.TI_EMAIL || "ti@presensys.com";
const password = process.env.TI_PASSWORD || "123456";
const name = process.env.TI_NAME || "TI PresenSys";
const companyName = process.env.TI_COMPANY || "Empresa Matriz";

async function getOrCreateCompany() {
  const existing = await db.collection("companies").where("name", "==", companyName).limit(1).get();
  if (!existing.empty) return existing.docs[0];

  const now = new Date().toISOString();
  const ref = await db.collection("companies").add({
    name: companyName,
    document: "",
    active: true,
    createdAt: now,
    updatedAt: now,
  });
  return ref.get();
}

async function getOrCreateUser() {
  try {
    return await auth.getUserByEmail(email);
  } catch {
    return auth.createUser({ email, password, displayName: name, emailVerified: true });
  }
}

const companyDoc = await getOrCreateCompany();
const user = await getOrCreateUser();
const now = new Date().toISOString();

await db.collection("users").doc(user.uid).set({
  name,
  email,
  role: "ti",
  companyId: companyDoc.id,
  companyName: companyDoc.data().name,
  active: true,
  createdAt: now,
  updatedAt: now,
}, { merge: true });

console.log("Usuário inicial de TI criado/atualizado com sucesso.");
console.log(`Login: ${email}`);
console.log(`Senha: ${password}`);
