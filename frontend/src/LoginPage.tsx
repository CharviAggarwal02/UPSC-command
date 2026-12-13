import { useState, type FormEvent } from "react";
import { ArrowRight, BookOpen, ChartNoAxesColumn, Eye, EyeOff, GraduationCap, LockKeyhole, Mail, ShieldCheck, Target, TrendingUp } from "lucide-react";

export type User = { id: string; email: string; firstName: string | null; examPreparation: string | null; examName: string };

export default function LoginPage({ api, onLogin }: { api: string; onLogin: (user: User) => void }) {
  const [profile, setProfile] = useState({ firstName: "", lastName: "", contactNumber: "", examPreparation: "" });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const examName = mode === "signup" ? profile.examPreparation.trim().toUpperCase() : "";
  const brand = examName ? `${examName} Command` : "Preparation Command";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mode === "signup" && password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`${api}/auth/${mode === "signup" ? "register" : "login"}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, ...(mode === "signup" && { profile }) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to sign in.");
      onLogin(result.user);
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : "Unable to sign in. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-screen">
      <section className="login-brand">
        <div className="login-brand-top">
          <div className="login-logo"><GraduationCap size={24} /></div>
          <div><b>{brand.toUpperCase()}</b><small>PREPARATION OS</small></div>
        </div>
        <div className="login-brand-copy">
          <span>YOUR NEXT CHAPTER STARTS HERE</span>
          <h1>Consistency turns preparation into <em>progress.</em></h1>
          <p>One focused day at a time. Your revision plan, topics and progress—ready when you are.</p>
          <ul className="login-pillars">
            <li><Target aria-hidden="true" /> Plan</li>
            <li><BookOpen aria-hidden="true" /> Revise</li>
            <li><ChartNoAxesColumn aria-hidden="true" /> Track</li>
            <li><TrendingUp aria-hidden="true" /> Improve</li>
          </ul>
        </div>
        <div className="login-brand-footer"><ShieldCheck size={16} /> Private workspace · secure sign-in</div>
      </section>

      <section className="login-side">
        <form className="login-card" onSubmit={submit} aria-labelledby="login-title" aria-busy={busy}>
          <div className="login-mobile-logo"><div className="login-logo"><GraduationCap size={22} /></div><b>{brand.toUpperCase()}</b></div>
          <div className="login-kicker">{mode === "signup" ? "START YOUR PREPARATION" : "WELCOME BACK"}</div>
          <h2 id="login-title">{mode === "signup" ? "Create your account" : "Sign in to your workspace"}</h2>
          <p className="login-description">
            {mode === "signup"
              ? "Create a private workspace with your own revision tracker."
              : "Enter your account details to continue your preparation."}
          </p>

          {mode === "signup" && (
            <div className="signup-name-fields">
              <label className="login-field">
                First name
                <input type="text" autoComplete="given-name" required maxLength={80} value={profile.firstName}
                  onChange={(event) => setProfile({ ...profile, firstName: event.target.value })} />
              </label>
              <label className="login-field">
                Last name
                <input type="text" autoComplete="family-name" required maxLength={80} value={profile.lastName}
                  onChange={(event) => setProfile({ ...profile, lastName: event.target.value })} />
              </label>
            </div>
          )}

          <label className="login-field">
            <span className="login-field-label"><Mail size={16} aria-hidden="true" /> {mode === "signup" ? "Email ID" : "Email address"}</span>
            <input
              type="email"
              autoComplete="username"
              autoCapitalize="none"
              required
              maxLength={254}
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>

          {mode === "signup" && (
            <label className="login-field">
              Contact number
              <input type="tel" autoComplete="tel" required maxLength={30} placeholder="+91 98765 43210"
                value={profile.contactNumber} onChange={(event) => setProfile({ ...profile, contactNumber: event.target.value })} />
            </label>
          )}

          <label className="login-field">
            <span className="login-field-label"><LockKeyhole size={16} aria-hidden="true" /> Password</span>
            <span className="login-password-input">
              <input
                type={showPassword ? "text" : "password"}
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                required
                minLength={mode === "signup" ? 12 : undefined}
                maxLength={1024}
                placeholder={mode === "signup" ? "At least 12 characters" : "Enter your password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
              <button
                type="button"
                className="login-password-toggle"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </span>
          </label>

          {mode === "signup" && (
            <label className="login-field">
              <span className="login-field-label"><LockKeyhole size={16} aria-hidden="true" /> Confirm password</span>
              <input
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                maxLength={1024}
                placeholder="Re-enter your password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
              />
            </label>
          )}

          {mode === "signup" && (
            <label className="login-field">
              Which exam are you preparing for?
              <textarea required maxLength={500} rows={2} placeholder="e.g. NEET, UPSC, or JEE"
                value={profile.examPreparation} onChange={(event) => setProfile({ ...profile, examPreparation: event.target.value })} />
            </label>
          )}

          {error && <div className="login-error" role="alert">{error}</div>}
          <button type="submit" className="login-submit" disabled={busy}>
            {busy ? (mode === "signup" ? "Creating account…" : "Signing in…") : (mode === "signup" ? "Create account" : "Sign in")}
            {!busy && <ArrowRight size={17} />}
          </button>
          <p className="login-help">
            {mode === "signup" ? "Already have an account?" : "New here?"}
            {" "}
            <button type="button" className="login-mode-button" disabled={busy} onClick={() => {
              setMode((current) => current === "login" ? "signup" : "login");
              setShowPassword(false);
              setConfirmPassword("");
              setError("");
            }}>
              {mode === "signup" ? "Sign in" : "Create an account"}
            </button>
          </p>
          {mode === "signup" && <p className="login-terms">Each account gets a private copy of the revision tracker.</p>}
        </form>
        <div className="login-copyright">{brand.toUpperCase()} · PREPARATION OS</div>
      </section>
    </main>
  );
}
