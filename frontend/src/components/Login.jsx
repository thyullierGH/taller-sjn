import { useState } from "react";

export default function Login({ onLogin }) {
  const [usuario, setUsuario] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);

  const enviar = async (e) => {
    e.preventDefault();
    setError("");
    if (!usuario.trim() || !password) {
      setError("Ingresá tu nombre de usuario y contraseña para continuar.");
      return;
    }
    setCargando(true);
    try {
      await onLogin(usuario.trim(), password);
    } catch (err) {
      setError(err.message || "No se pudo iniciar sesión.");
    } finally {
      setCargando(false);
    }
  };

  return (
    <main className="login-screen">
      <section className="login-card">
        <div className="login-brand-mark" aria-hidden="true">
          <span>SJN</span>
        </div>
        <p className="login-eyebrow">SJN Refrigeración</p>
        <h1>Bienvenido</h1>

        <form className="login-form" onSubmit={enviar}>
          <label htmlFor="login-usuario">Nombre de usuario</label>
          <input
            id="login-usuario"
            type="text"
            autoComplete="username"
            placeholder="Ingresá tu usuario"
            value={usuario}
            onChange={(e) => setUsuario(e.target.value)}
            disabled={cargando}
            required
          />

          <label htmlFor="login-password">Contraseña</label>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            placeholder="Ingresá tu contraseña"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={cargando}
            required
          />

          {error && <p className="login-error" role="alert">{error}</p>}

          <button className="login-submit" type="submit" disabled={cargando}>
            {cargando ? "Ingresando…" : "Iniciar sesión"}
            {!cargando && <span aria-hidden="true">→</span>}
          </button>
        </form>

      </section>
    </main>
  );
}
