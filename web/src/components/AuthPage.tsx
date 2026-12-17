import { useState } from "react";
import type { FormEvent } from "react";
import { ArrowRight, BookOpen } from "lucide-react";
import type { User } from "@estante/shared";
import { api } from "../api";
import { assets } from "../assets";

interface AuthPageProps {
  onSuccess: (payload: { token: string; user: User }) => void;
}

export function AuthPage({ onSuccess }: AuthPageProps) {
  const [mode, setMode] = useState<"login" | "register">("register");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result =
        mode === "register"
          ? await api.register(name.trim(), email.trim(), password)
          : await api.login(email.trim(), password);
      onSuccess(result);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-shell">
      <header className="editorial-panel auth-topbar">
        <span className="eyebrow-slogan">LEITURAS QUE VIRAM MEMÓRIAS</span>

        <div className="auth-topbar-brand">
          <BookOpen size={22} className="editorial-brand-icon" aria-hidden="true" />
          <h1>Estante Literária</h1>
          <BookOpen size={22} className="editorial-brand-icon" aria-hidden="true" />
        </div>

        <span className="auth-topbar-tagline">Uma página por vez. No seu ritmo.</span>
      </header>

      <main className="auth-grid">
        <section className="editorial-panel auth-showcase-card" aria-label="Boas-vindas">
          <img
            src={assets.ui.floralCantoSuperiorEsquerdo}
            alt=""
            className="panel-corner-floral is-top-left"
          />
          <img
            src={assets.ui.floralCantoSuperiorDireito}
            alt=""
            className="panel-corner-floral is-top-right"
          />

          <div className="auth-showcase-copy">
            <h2>Um mundo em cada página.</h2>
            <p className="auth-showcase-accent">Um lugar só seu.</p>
          </div>

          <img
            src={assets.ui.livroAbertoFolha}
            alt="Livro aberto com folhas e marcador rosa"
            className="auth-showcase-art"
          />

          <p className="auth-showcase-caption">
            Guarde histórias, acompanhe suas leituras e transforme cada página em
            um cantinho com a sua cara.
          </p>
        </section>

        <section className="editorial-panel auth-form-card">
          <img
            src={assets.ui.ramoFloralDivisor}
            alt=""
            className="editorial-floral-divider"
          />

          <span className="editorial-modal-eyebrow">SEU PRÓXIMO CAPÍTULO</span>
          <h2 className="auth-form-title">
            {mode === "register"
              ? "Toda história tem um começo."
              : "Que bom ter você por aqui."}
          </h2>
          <p className="auth-form-subtitle">
            {mode === "register"
              ? "Crie sua conta e prepare seu lugar de leitura."
              : "Entre para continuar de onde parou."}
          </p>

          {error && (
            <p className="editorial-alert is-error" role="alert">
              {error}
            </p>
          )}

          <form onSubmit={handleSubmit} className="auth-form">
            {mode === "register" && (
              <label className="editorial-field">
                <span className="editorial-field-label">Seu nome</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Como podemos chamar você?"
                  required
                  minLength={2}
                  maxLength={120}
                  autoComplete="name"
                />
              </label>
            )}

            <label className="editorial-field">
              <span className="editorial-field-label">E-mail</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="voce@exemplo.com"
                required
                autoComplete="email"
              />
            </label>

            <label className="editorial-field">
              <span className="editorial-field-label">Senha</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Pelo menos 8 caracteres"
                required
                minLength={8}
                autoComplete={mode === "register" ? "new-password" : "current-password"}
              />
            </label>

            <button
              type="submit"
              className="editorial-primary-btn is-full is-large"
              disabled={busy}
            >
              <span>
                {busy
                  ? "Preparando…"
                  : mode === "register"
                    ? "Criar minha estante"
                    : "Entrar na estante"}
              </span>
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </form>

          <div className="auth-switch">
            <span>
              {mode === "register" ? "Já tem uma conta?" : "Ainda não tem uma conta?"}
            </span>
            <button
              type="button"
              className="editorial-link-btn"
              onClick={() => {
                setMode((prev) => (prev === "register" ? "login" : "register"));
                setError("");
              }}
            >
              {mode === "register" ? "Entrar" : "Começar minha história"}
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
