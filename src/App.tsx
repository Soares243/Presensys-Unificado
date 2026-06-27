import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./contexts/AuthContext";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import People from "./pages/People";
import BiometricRegister from "./pages/BiometricRegister";
import Attendance from "./pages/Attendance";
import Monitoring from "./pages/Monitoring";
import Companies from "./pages/Companies";
import Users from "./pages/Users";
import Shell from "./components/Shell";

function PrivateRoutes() {
  const { firebaseUser, loading } = useAuth();
  if (loading) return <div className="loading-screen">Carregando PresenSys...</div>;
  if (!firebaseUser) return <Navigate to="/login" replace />;

  return (
    <Shell>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/empresas" element={<Companies />} />
        <Route path="/usuarios" element={<Users />} />
        <Route path="/pessoas" element={<People />} />
        <Route path="/biometria" element={<BiometricRegister />} />
        <Route path="/monitoramento" element={<Monitoring />} />
        <Route path="/presencas" element={<Attendance />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Shell>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/*" element={<PrivateRoutes />} />
    </Routes>
  );
}
