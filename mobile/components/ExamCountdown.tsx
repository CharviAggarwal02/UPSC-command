import { createThemedStyles, usePalette } from "../theme";
import { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import * as SecureStore from "expo-secure-store";

function formatInput(value: string, deleting: boolean) {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  const parts = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)];
  const formatted = parts.filter(Boolean).join("/");
  return !deleting && (digits.length === 2 || digits.length === 4) ? formatted + "/" : formatted;
}

export default function ExamCountdown({ email, today }: { email: string; today: string }) {
  const styles = useStyles();
  const palette = usePalette();
  const key = "upsc.exam." + Array.from(email.toLowerCase(), char => char.codePointAt(0)!.toString(16)).join("-");
  const [date, setDate] = useState("");
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const saved = Platform.OS === "web" ? localStorage.getItem(key) : await SecureStore.getItemAsync(key);
        if (active && saved) setDate(saved);
      } catch { if (active) setMessage("Could not load your exam date."); }
    }
    void load();
    return () => { active = false; };
  }, [key]);
  async function save() {
    const isoDate = draft.split("/").reverse().join("-");
    const time = Date.parse(isoDate);
    if (!/^\d{2}\/\d{2}\/\d{4}$/.test(draft) || !Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== isoDate) {
      setMessage("Enter a valid date in DD/MM/YYYY format.");
      return;
    }
    try {
      if (Platform.OS === "web") localStorage.setItem(key, isoDate);
      else await SecureStore.setItemAsync(key, isoDate);
      setDate(isoDate);
      setEditing(false);
      setMessage("");
    } catch { setMessage("Could not save your exam date."); }
  }
  const days = (Date.parse(date) - Date.parse(today)) / 86400000;
  return <View style={styles.card}>
    <View style={styles.row}><Text style={styles.title}>Exam countdown</Text>
      <Pressable accessibilityRole="button" onPress={() => { setDraft(date.split("-").reverse().join("/")); setMessage(""); setEditing(!editing); }}>
        <Text style={styles.action}>{editing ? "Cancel" : date ? "Edit date" : "Set date"}</Text>
      </Pressable>
    </View>
    {!!date && <Text style={styles.days}>{days === 0 ? "Exam day" : days > 0 ? days + " days left" : "Exam completed"}</Text>}
    {editing && <View style={styles.row}><TextInput accessibilityLabel="Exam date in DD/MM/YYYY format" placeholder="DD/MM/YYYY" placeholderTextColor={palette.placeholder} keyboardType="number-pad" maxLength={10} value={draft} onChangeText={value => {
      setDraft(formatInput(value, value.length < draft.length));
      setMessage("");
    }} style={styles.input} />
      <Pressable accessibilityRole="button" onPress={save}><Text style={styles.action}>Save</Text></Pressable></View>}
    {!!message && <Text style={styles.action}>{message}</Text>}
  </View>;
}
const useStyles = createThemedStyles(c => StyleSheet.create({
  card: { padding: 14, gap: 5, borderWidth: 1, borderColor: "#876797", borderRadius: 18, backgroundColor: "#402f55" },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  title: { color: "#fff", fontSize: 17, fontWeight: "700" },
  days: { color: "#fff", fontSize: 27, fontWeight: "800" },
  action: { color: "#f0d8ff", padding: 7, fontWeight: "700" },
  input: { flex: 1, backgroundColor: c.input, color: c.text, borderRadius: 8, padding: 9 },
}));
