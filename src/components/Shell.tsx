import { Building2, Camera, Fingerprint, Gauge, GraduationCap, LogOut, Moon, Sun, Users, UserCog } from "lucide-react";
import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { useTheme } from "../contexts/ThemeContext";

export default function Shell({ children }: { children: ReactNode }) {
  const { appUser, logout, isTi } = useAuth();
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">P</div>
          <div>
            <strong>PresenSys</strong>
            <span>Biometria unificada</span>
          </div>
        </div>

        <nav className="sidebar-nav">
          <NavLink to="/"><Gauge size={18} /> Painel</NavLink>
          {isTi ? <NavLink to="/empresas"><Building2 size={18} /> Empresas</NavLink> : null}
          {isTi ? <NavLink to="/usuarios"><UserCog size={18} /> Usuários</NavLink> : null}
          <NavLink to="/pessoas"><Users size={18} /> Alunos/Colaboradores</NavLink>
          <NavLink to="/biometria"><Fingerprint size={18} /> Cadastro biométrico</NavLink>
          <NavLink to="/monitoramento"><GraduationCap size={18} /> Monitoramento</NavLink>
          <NavLink to="/presencas"><Camera size={18} /> Presenças</NavLink>
        </nav>

        <div className="sidebar-footer">
          <button className="theme-button" onClick={toggleTheme} type="button">
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
            Tema {theme === "dark" ? "claro" : "escuro"}
          </button>
          <div className="user-card">
            <strong>{appUser?.name || "Usuário"}</strong>
            <span>{appUser?.role || "sem perfil"}</span>
          </div>
          <button className="logout-button" onClick={() => void logout()} type="button"><LogOut size={17} /> Sair</button>
        </div>
      </aside>
      <main className="content">{children}</main>
    </div>
  );
}
