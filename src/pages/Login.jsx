import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Building2, FileText } from "lucide-react";
import Button from "../components/ui/Button.jsx";
import Field from "../components/ui/Field.jsx";
import { useAuth } from "../context/AuthContext.jsx";

export default function Login() {
  const { login, signup } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: ""
  });
  const [error, setError] = useState("");

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function handleSubmit(event) {
    event.preventDefault();
    setError("");

    try {
      if (mode === "login") {
        login(form.email, form.password);
      } else {
        signup(form.name, form.email, form.password);
      }

      navigate("/", { replace: true });
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-hero">
        <div className="auth-logo">
          <FileText size={32} />
        </div>
        <h1>RentLedger</h1>
        <p>Modern rental invoice management for landlords, offices, and property teams.</p>
        <div className="auth-feature">
          <Building2 size={20} />
          Create invoices, track payments, generate PDFs, and manage monthly rent in one place.
        </div>
      </section>

      <section className="auth-card">
        <h2>{mode === "login" ? "Welcome back" : "Create account"}</h2>
        <p>{mode === "login" ? "Login to open your dashboard." : "Signup first, then start managing rent invoices."}</p>

        {error ? <div className="alert-error">{error}</div> : null}

        <form onSubmit={handleSubmit} className="auth-form">
          {mode === "signup" ? (
            <Field label="Full Name" required>
              <input value={form.name} onChange={(event) => update("name", event.target.value)} required />
            </Field>
          ) : null}

          <Field label="Email" required>
            <input type="email" value={form.email} onChange={(event) => update("email", event.target.value)} required />
          </Field>

          <Field label="Password" required>
            <input
              type="password"
              value={form.password}
              onChange={(event) => update("password", event.target.value)}
              required
            />
          </Field>

          <Button type="submit" className="full-width">
            {mode === "login" ? "Login" : "Create Account"}
          </Button>
        </form>

        <button type="button" className="auth-switch" onClick={() => setMode(mode === "login" ? "signup" : "login")}>
          {mode === "login" ? "Need an account? Sign up" : "Already have an account? Login"}
        </button>
      </section>

      <footer className="auth-credit">Developed by Tariqul Islam Tanvir</footer>
    </main>
  );
}
