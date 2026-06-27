import { FormEvent, useState } from "react";
import { Navigate } from "react-router-dom";
import { Fingerprint, Moon, Sun } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { useTheme } from "../contexts/ThemeContext";

export default function Login() {
  const { firebaseUser, login } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [email, setEmail] = useState("ti@presensys.com");
  const [password, setPassword] = useState("123456");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (firebaseUser) return <Navigate to="/" replace />;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      await login(email, password);
    } catch {
      setError("Login não encontrado. Crie o usuário inicial de TI pelo script seed:ti ou confira o e-mail e senha.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-card">
        <div className="login-brand">
          <div className="brand-mark"><Fingerprint size={32} /></div>
          <div>
            <h1>PresenSys</h1>
            <p>Sistema empresarial de presença por biometria facial e digital.</p>
          </div>
        </div>

        <form onSubmit={submit} className="login-form">
          <label>
            E-mail
            <input value={email} onChange={(event) => setEmail(event.target.value)} type="email" placeholder="ti@presensys.com" required />
          </label>
          <label>
            Senha
            <input value={password} onChange={(event) => setPassword(event.target.value)} type="password" placeholder="123456" required />
          </label>
          {error ? <p className="error-text">{error}</p> : null}
          <button className="btn btn-primary full" disabled={loading} type="submit">{loading ? "Entrando..." : "Entrar"}</button>
        </form>

        <button className="theme-button login-theme" type="button" onClick={toggleTheme}>
          {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />} Usar tema {theme === "dark" ? "claro" : "escuro"}
        </button>
      </section>
      <aside className="login-side">
        <h2>Uma base, várias empresas.</h2>
        <p>Cadastre empresas, gerentes, administrativos, professores, alunos e colaboradores. A presença fica salva automaticamente no Firebase.</p>
      </aside>
    </main>
  );
}
