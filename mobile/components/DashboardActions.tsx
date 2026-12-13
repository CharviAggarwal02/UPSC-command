import { useEffect, useState } from "react";
import { Linking, Platform, Pressable, StyleSheet, Text, TextInput, useColorScheme, View } from "react-native";
import * as SecureStore from "expo-secure-store";
import Ionicons from "@expo/vector-icons/Ionicons";
import { usePalette } from "../theme";

export function MyExams({ email, primary }: { email: string; primary: string }) {
  const c = usePalette();
  const key = "upsc.exams." + Array.from(email, x => x.codePointAt(0)!.toString(16)).join("-");
  const [extra, setExtra] = useState<string[]>([]);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const names = [primary, ...extra].filter((item, index, all) => item && all.findIndex(other => other.toLowerCase() === item.toLowerCase()) === index);
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const raw = Platform.OS === "web" ? localStorage.getItem(key) : await SecureStore.getItemAsync(key);
        const saved: unknown = raw ? JSON.parse(raw) : [];
        if (!Array.isArray(saved) || !saved.every(item => typeof item === "string")) throw new Error();
        if (active) { setExtra(saved); setBusy(false); }
      } catch { if (active) setError("Could not load your saved exams."); }
    }
    void load();
    return () => { active = false; };
  }, [key]);
  async function add() {
    const value = name.trim();
    if (!value || busy) return;
    if (names.some(item => item.toLowerCase() === value.toLowerCase())) { setError("This exam is already in your list."); return; }
    setBusy(true);
    try {
      const next = [...extra, value];
      if (Platform.OS === "web") localStorage.setItem(key, JSON.stringify(next));
      else await SecureStore.setItemAsync(key, JSON.stringify(next));
      setExtra(next); setName(""); setEditing(false); setError("");
    } catch { setError("Could not save your exam."); }
    finally { setBusy(false); }
  }
  return <View style={[s.card, { backgroundColor: c.surface }]}>
    <View style={s.row}><Text style={[s.heading, { color: c.text }]}>My Exams</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Add exam" accessibilityState={{ expanded: editing }} disabled={busy} onPress={() => { setEditing(!editing); setError(""); }} style={s.iconButton}>
        <Ionicons name={editing ? "close" : "add"} color={c.accent} size={24} />
      </Pressable></View>
    {names.map(item => <Text key={item} style={[s.exam, { backgroundColor: c.subtle, color: c.text }]}>{item}</Text>)}
    {editing && <View style={s.row}><TextInput autoFocus accessibilityLabel="Exam name" placeholder="Exam name" placeholderTextColor={c.placeholder} value={name} maxLength={100} editable={!busy} onChangeText={setName} onSubmitEditing={add} style={[s.input, { color: c.text, borderColor: c.border }]} />
      <Pressable disabled={busy || !name.trim()} accessibilityRole="button" onPress={add}><Text style={[s.label, { color: c.accent }]}>Save</Text></Pressable></View>}
    {!!error && <Text style={{ color: c.danger }}>{error}</Text>}
  </View>;
}

const actions = [
  ["Add Task", "add-circle-outline"], ["Sync Sheet", "grid-outline"], ["Notes", "reader-outline"],
  ["Resources", "folder-open-outline"], ["PYQs", "documents-outline"],
] as const;

export function QuickActions({ api, token, navigate }: { api: string; token: string; navigate: (page: "Tasks" | "Notes") => void }) {
  const dark = useColorScheme() === "dark";
  const ink = dark ? "#281c37" : "#fff";
  const line = dark ? "#ddd5e6" : "#5a4b69";
  const [showSync, setShowSync] = useState(false);
  const [url, setUrl] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [sync, setSync] = useState<{ configured: boolean; sheetCount: number } | null>(null);
  useEffect(() => {
    if (!showSync) return;
    const controller = new AbortController();
    fetch(api + "/sync/status", { headers: { Authorization: "Bearer " + token }, signal: controller.signal })
      .then(async response => { if (!response.ok) throw new Error(); return response.json(); })
      .then(result => { if (!controller.signal.aborted) setSync(result); })
      .catch(() => { if (!controller.signal.aborted) setNotice("Could not read sync status."); });
    return () => controller.abort();
  }, [api, token, showSync]);
  async function connect() {
    setBusy(true);
    try {
      const response = await fetch(api + "/sheets", { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify({ url: url.trim() }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not connect sheet.");
      setUrl(""); setNotice("Sheet connected."); setSync(current => current && ({ ...current, sheetCount: current.sheetCount + 1 }));
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not connect sheet."); }
    finally { setBusy(false); }
  }
  async function choose(label: typeof actions[number][0]) {
    setNotice("");
    if (label === "Add Task" || label === "Notes") return navigate(label === "Add Task" ? "Tasks" : "Notes");
    if (label === "Sync Sheet") { setShowSync(!showSync); return; }
    try { await Linking.openURL(label === "Resources" ? api + "/resources/textbooks" : "https://www.upsc.gov.in/exam-documents/question-papers/"); }
    catch { setNotice("Could not open the resource on this device."); }
  }
  return <View style={[s.card, { backgroundColor: dark ? "#fff" : "#241b31" }]}>
    <Text style={[s.heading, { color: ink }]}>Quick Actions</Text>
    {actions.map(([label, icon]) => <Pressable accessibilityRole="button" key={label} onPress={() => choose(label)} style={[s.action, { borderBottomColor: line }]}>
      <Ionicons size={21} name={icon} color={ink} /><Text style={[s.label, { flex: 1, color: ink }]}>{label}</Text><Ionicons name="chevron-forward" size={16} color={ink} />
    </Pressable>)}
    {showSync && <View style={s.form}>
      {sync && <Text style={{ color: ink }}>{sync.sheetCount} connected · {sync.configured ? "Sync enabled" : "Webhook setup required"}</Text>}
      <TextInput accessibilityLabel="Google Sheets URL" placeholder="Google Sheets URL" placeholderTextColor={dark ? "#665877" : "#c7b9d2"} autoCapitalize="none" keyboardType="url" value={url} onChangeText={setUrl} style={[s.input, { color: ink, borderColor: line }]} />
      <Pressable disabled={busy || !url.trim()} accessibilityRole="button" onPress={connect}><Text style={[s.label, { color: ink }]}>{busy ? "Connecting…" : "Connect sheet"}</Text></Pressable></View>}
    {!!notice && <Text accessibilityLiveRegion="polite" style={{ color: ink }}>{notice}</Text>}
  </View>;
}
const s = StyleSheet.create({
  card: { padding: 16, gap: 8, borderRadius: 18 }, row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  heading: { fontSize: 18, fontWeight: "800" }, iconButton: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  exam: { padding: 10, borderRadius: 8, fontWeight: "600" }, input: { flexGrow: 1, flexShrink: 1, minHeight: 44, paddingHorizontal: 9, borderWidth: 1, borderRadius: 8 },
  action: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, borderBottomWidth: StyleSheet.hairlineWidth },
  label: { fontSize: 14, fontWeight: "700", paddingVertical: 6 }, form: { gap: 8 },
});
