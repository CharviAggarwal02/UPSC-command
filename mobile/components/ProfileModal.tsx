import { createThemedStyles } from "../theme";
import { useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

type Profile = {
  firstName: string | null;
  lastName: string | null;
  email: string;
  contactNumber: string | null;
  examPreparation: string | null;
  examName: string;
};

const fields = [
  { key: "firstName", label: "First name", maxLength: 80, autoComplete: "given-name" },
  { key: "lastName", label: "Last name", maxLength: 80, autoComplete: "family-name" },
  { key: "email", label: "Email ID", maxLength: 254, autoComplete: "email", keyboardType: "email-address" },
  { key: "contactNumber", label: "Contact number", maxLength: 30, autoComplete: "tel", keyboardType: "phone-pad" },
  { key: "examPreparation", label: "Exam preparation", maxLength: 500, multiline: true },
] as const;

export default function ProfileModal({ api, token, onClose, onSaved }: { api: string; token: string; onClose: () => void; onSaved: (profile: Profile) => void }) {
  const styles = useStyles();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [originalEmail, setOriginalEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const requiresPassword = Boolean(profile && profile.email.trim().toLowerCase() !== originalEmail);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`${api}/auth/profile`, {
          headers: { Authorization: `Bearer ${token}` },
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
    void load();
    return () => controller.abort();
  }, [api, token]);

  async function save() {
    if (!profile || saving) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`${api}/auth/profile`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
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

  function close() {
    if (!saving) onClose();
  }

  return (
    <Modal animationType="slide" onRequestClose={close}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.heading}>
          <Text style={styles.title} accessibilityRole="header">Your profile</Text>
          <Pressable disabled={saving} onPress={close} accessibilityRole="button" style={styles.close}>
            <Text style={styles.closeText}>Close</Text>
          </Pressable>
        </View>
        {profile ? <>
          {fields.map(({ key, label, maxLength, ...inputProps }) => (
            <View key={key} style={styles.field}>
              <Text style={styles.label}>{label}</Text>
              <TextInput
                accessibilityLabel={label}
                editable={!saving}
                maxLength={maxLength}
                value={profile[key] ?? ""}
                autoCapitalize={key === "email" ? "none" : "sentences"}
                onChangeText={(value) => {
                  setProfile((current) => current && { ...current, [key]: value });
                  setNotice("");
                }}
                style={[styles.input, key === "examPreparation" && styles.multiline]}
                {...inputProps}
              />
            </View>
          ))}
          {requiresPassword && <View style={styles.field}>
            <Text style={styles.label}>Current password</Text>
            <TextInput
              accessibilityLabel="Current password"
              secureTextEntry
              autoComplete="current-password"
              maxLength={1024}
              editable={!saving}
              value={currentPassword}
              onChangeText={setCurrentPassword}
              style={styles.input}
            />
            <Text style={styles.hint}>Confirm your password to change your sign-in email.</Text>
          </View>}
          <Pressable accessibilityRole="button" disabled={saving} onPress={() => void save()} style={[styles.save, saving && styles.disabled]}>
            <Text style={styles.saveText}>{saving ? "Saving..." : "Save"}</Text>
          </Pressable>
        </> : !error && <ActivityIndicator accessibilityLabel="Loading profile" color="#6931a8" />}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {notice ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text> : null}
      </ScrollView>
    </Modal>
  );
}

const useStyles = createThemedStyles(c => StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.page },
  content: { padding: 20, paddingTop: 28, paddingBottom: 40 },
  heading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14 },
  title: { color: c.text, fontSize: 24, fontWeight: "800" },
  close: { padding: 10, borderRadius: 8, backgroundColor: c.selected },
  closeText: { color: c.accent, fontWeight: "700" },
  field: { marginBottom: 12 },
  label: { color: c.text, fontSize: 13, fontWeight: "700", marginBottom: 5 },
  input: { minHeight: 42, padding: 9, borderRadius: 8, borderWidth: 1, borderColor: c.border, backgroundColor: c.input, color: c.text },
  multiline: { minHeight: 76, textAlignVertical: "top" },
  hint: { color: c.muted, marginTop: 4, fontSize: 12 },
  save: { alignItems: "center", padding: 12, borderRadius: 8, backgroundColor: "#6931a8" },
  saveText: { color: "#fff", fontWeight: "800" },
  disabled: { opacity: .65 },
  error: { color: c.danger, marginTop: 9 },
  notice: { color: c.success, marginTop: 9 },
}));
