import { useEffect, useRef, useState, type FormEvent } from "react";
import { UserRound, X } from "lucide-react";
import "./profile.css";

type Profile = {
  firstName: string | null;
  lastName: string | null;
  email: string;
  contactNumber: string | null;
  examPreparation: string | null;
  examName: string;
};

export default function ProfileDialog({ api, onClose, onSaved }: { api: string; onClose: () => void; onSaved: (profile: Pick<Profile, "firstName" | "email" | "examPreparation" | "examName">) => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [originalEmail, setOriginalEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [saving, setSaving] = useState(false);

  const requiresPassword = Boolean(profile && profile.email.trim().toLowerCase() !== originalEmail);

  const updateField = (field: keyof Profile, value: string) => {
    setProfile((current) => current && { ...current, [field]: value });
    setNotice("");
  };

  function close() {
    if (!saving) onClose();
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile || saving) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`${api}/auth/profile`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: profile.firstName ?? "",
          lastName: profile.lastName ?? "",
          email: profile.email,
          contactNumber: profile.contactNumber ?? "",
          examPreparation: profile.examPreparation ?? "",
          currentPassword: requiresPassword ? currentPassword : undefined,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save your profile.");
      setProfile(result);
      setOriginalEmail(result.email);
      setCurrentPassword("");
      setNotice("Profile saved.");
      onSaved(result);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save your profile.");
    } finally {
      setSaving(false);
    }
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    const trigger = document.activeElement;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (trigger instanceof HTMLElement) trigger.focus();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function loadProfile() {
      try {
        const response = await fetch(`${api}/auth/profile`, {
          credentials: "include",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Could not load your profile.");
        const result: Profile = await response.json();
        if (!controller.signal.aborted) {
          setProfile(result);
          setOriginalEmail(result.email);
        }
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Could not load your profile.");
      }
    }
    void loadProfile();
    return () => controller.abort();
  }, [api]);

  return (
    <dialog
      className="account-dialog"
      ref={dialogRef}
      aria-labelledby="account-dialog-title"
      onCancel={(event) => { event.preventDefault(); close(); }}
      onClick={(event) => { if (event.target === event.currentTarget) close(); }}
    >
      <div className="account-dialog-content">
        <div className="account-dialog-heading">
          <span className="account-dialog-icon"><UserRound size={22} aria-hidden="true" /></span>
          <h2 id="account-dialog-title">Your profile</h2>
          <button type="button" className="account-dialog-close" onClick={close} disabled={saving} aria-label="Close profile" autoFocus><X size={19} /></button>
        </div>
        {profile ? <form className="account-dialog-form" onSubmit={saveProfile} aria-busy={saving}>
          <fieldset disabled={saving}>
            <label>First name<input autoComplete="given-name" maxLength={80} value={profile.firstName ?? ""} onChange={(event) => updateField("firstName", event.target.value)} /></label>
            <label>Last name<input autoComplete="family-name" maxLength={80} value={profile.lastName ?? ""} onChange={(event) => updateField("lastName", event.target.value)} /></label>
            <label>Email ID<input type="email" autoComplete="email" required maxLength={254} value={profile.email} onChange={(event) => updateField("email", event.target.value)} /></label>
            {requiresPassword && <label>Current password
              <input type="password" autoComplete="current-password" maxLength={1024} required value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
              <small>Confirm your password to change your sign-in email.</small>
            </label>}
            <label>Contact number<input type="tel" autoComplete="tel" maxLength={30} value={profile.contactNumber ?? ""} onChange={(event) => updateField("contactNumber", event.target.value)} /></label>
            <label>Exam preparation<textarea rows={2} maxLength={500} value={profile.examPreparation ?? ""} onChange={(event) => updateField("examPreparation", event.target.value)} /></label>
            <button type="submit" className="account-dialog-save">{saving ? "Saving..." : "Save"}</button>
          </fieldset>
          {error && <p className="account-dialog-error" role="alert">{error}</p>}
          {notice && <p className="account-dialog-notice" role="status">{notice}</p>}
        </form> : error ? <p role="alert">{error}</p> : <p role="status">Loading your profile...</p>}
      </div>
    </dialog>
  );
}

