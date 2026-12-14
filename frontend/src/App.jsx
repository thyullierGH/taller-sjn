import { useEffect, useState } from "react";
import GestionTurnos from "./components/GestionTurnos";
import Login from "./components/Login";
import { cerrarSesion as salir, iniciarSesion, obtenerSesion } from "./services/auth";
import "./components/styles/main.scss";

export default function App() {
  const [usuario, setUsuario] = useState(null);
  const [verificando, setVerificando] = useState(true);

  useEffect(() => {
    let activo = true;
    const volverAlLogin = () => setUsuario(null);
    window.addEventListener("taller:sesion-vencida", volverAlLogin);
    obtenerSesion()
      .then((sesion) => { if (activo) setUsuario(sesion); })
      .catch(() => { if (activo) setUsuario(null); })
      .finally(() => { if (activo) setVerificando(false); });
    return () => {
      activo = false;
      window.removeEventListener("taller:sesion-vencida", volverAlLogin);
    };
  }, []);

  const entrar = async (username, password) => {
    const sesion = await iniciarSesion(username, password);
    setUsuario(sesion);
  };

  const cerrarSesion = async () => {
    await salir();
    setUsuario(null);
  };

  if (verificando) {
    return <div className="login-loading"><span className="login-spinner" />Verificando sesión…</div>;
  }

  return usuario
    ? <GestionTurnos usuario={usuario} onLogout={cerrarSesion} />
    : <Login onLogin={entrar} />;
}
