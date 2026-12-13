import { createThemedStyles } from "../theme";
import { ImageBackground, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { MyExams, QuickActions } from "./DashboardActions";
import ExamCountdown from "./ExamCountdown";
import Ionicons from "@expo/vector-icons/Ionicons";

type Destination = "Tasks" | "Timer" | "Notes" | "Subjects";
type Props = {
  name: string;
  exam: string;
  accountEmail: string;
  api: string;
  token: string;
  summary: { completion: number; completed: number; total: number; plansDone: number; plans: number };
  subjects: { key: string; name: string; progress?: { completed: number; total: number } }[];
  tasks: { id: string; title: string; status: string; dueDate?: string | null }[];
  navigate: (destination: Destination) => void;
  openSubject: (key: string) => void;
  openProfile: () => void;
};

const shortcuts = [
  { page: "Tasks", icon: "calendar-outline", tint: "#cebcff" },
  { page: "Timer", icon: "timer-outline", tint: "#91e7cc" },
  { page: "Notes", icon: "reader-outline", tint: "#ffd098" },
  { page: "Subjects", icon: "layers-outline", tint: "#eab5ff" },
] as const;
const colors = ["#7952c9", "#bb741d", "#237aa9", "#318565"];

function CompletionChart({ done, total, color, label }: { done: number; total: number; color: string; label: string }) {
  const ratio = total ? done / total : 0;
  const segments = 24;
  return <View accessible accessibilityLabel={total ? label + ": " + done + " of " + total + " complete" : "No " + label.toLowerCase()} style={chartStyles.ring}>
    {Array.from({ length: segments }, (_, i) => {
      const angle = i * 2 * Math.PI / segments;
      return <View key={i} style={[chartStyles.dot, {
        left: 33 + 31 * Math.sin(angle), top: 33 - 31 * Math.cos(angle),
        backgroundColor: i < Math.round(ratio * segments) ? color : "#e2dfe6",
      }]} />;
    })}
    <Text style={chartStyles.value}>{total ? Math.round(ratio * 100) + "%" : "\u2014"}</Text>
  </View>;
}

const chartStyles = StyleSheet.create({
  ring: { width: 72, height: 72, justifyContent: "center", alignItems: "center", alignSelf: "center" },
  dot: { position: "absolute", width: 6, height: 6, borderRadius: 3 },
  value: { color: "#30233d", fontSize: 16, fontWeight: "700" },
});

function Meter({ value, color }: { value: number; color: string }) {
  const s = useStyles();
  return <View style={s.track}><View style={{ width: `${Math.min(100, Math.max(0, value))}%`, height: "100%", backgroundColor: color }} /></View>;
}

export default function MobileDashboard({ name, exam, accountEmail, api, token, summary, subjects, tasks, navigate, openSubject, openProfile }: Props) {
  const s = useStyles();
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const now = new Date();
  const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
  const targets = tasks.filter(task => task.dueDate?.slice(0, 10) === today);
  const done = targets.filter(task => task.status === "COMPLETED").length;
  const planPercent = summary.plans ? Math.round(summary.plansDone * 100 / summary.plans) : 0;

  return <View style={s.stack}>
    <ImageBackground source={require("../assets/dashboard-hero.png")} resizeMode="cover" style={s.hero}>
      <View style={s.heroShade}>
        <Text style={s.greeting}>{greeting}{name ? ",\n" + name : ""}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Manage exam in profile" onPress={openProfile} style={s.exam}>
          <Ionicons name="school-outline" size={26} color="#ffce94" />
          <View style={s.grow}><Text style={s.lightLabel}>My exam</Text><Text style={s.examName}>{exam || "Set your exam"}</Text></View>
          <Ionicons name="chevron-forward" size={20} color="#eee4ff" />
        </Pressable>
      </View>
    </ImageBackground>
    {!!accountEmail && <MyExams key={accountEmail} email={accountEmail} primary={exam} />}
    {!!accountEmail && <ExamCountdown key={accountEmail} email={accountEmail} today={today} />}
    <View style={s.actions}>{shortcuts.map(item => <Pressable key={item.page} accessibilityRole="button" onPress={() => navigate(item.page)} style={s.action}>
      <Ionicons name={item.icon} color={item.tint} size={24} /><Text style={s.actionText}>{item.page}</Text>
    </Pressable>)}</View>
    <View style={s.summaryRow}>
    <View style={s.square}><ScrollView nestedScrollEnabled contentContainerStyle={s.squareContent}>
      <View style={s.row}><Text style={[s.heading, s.ink]}>Today’s targets</Text><Pressable accessibilityRole="button" accessibilityLabel="Manage tasks" onPress={() => navigate("Tasks")} style={s.plus}><Ionicons name="add" size={22} color="white" /></Pressable></View>
      <CompletionChart done={done} total={targets.length} color="#18835e" label="Targets" />
      <Text style={[s.caption, s.ink]}>{done} of {targets.length} completed</Text>
      {targets.length ? targets.slice(0, 4).map(task => <View key={task.id} style={s.task}><Ionicons name={task.status === "COMPLETED" ? "checkmark-circle" : "ellipse-outline"} size={19} color={task.status === "COMPLETED" ? "#247152" : "#665877"} /><Text style={[s.taskText, s.ink]}>{task.title}</Text></View>) : <Text style={[s.caption, s.ink]}>No tasks due today.</Text>}
    </ScrollView></View>
    <View style={s.square}><ScrollView nestedScrollEnabled contentContainerStyle={s.squareContent}>
      <Text style={[s.heading, s.ink]}>Overall preparation</Text>
      <View style={s.overall}><CompletionChart done={summary.completed} total={summary.total} color="#7854cd" label="Topics" />
        <View style={s.grow}><Text style={[s.metric, s.ink]}>Topics · {summary.completed}/{summary.total}</Text><Meter value={summary.completion} color="#29986c" />
        <Text style={[s.metric, s.ink]}>Daily plans · {summary.plansDone}/{summary.plans}</Text><Meter value={planPercent} color="#7854cd" /></View>
      </View>
    </ScrollView></View>
    </View>
    <View style={s.card}>
      <View style={s.row}><Text style={s.heading}>Subject progress</Text><Pressable accessibilityRole="button" onPress={() => navigate("Subjects")}><Text style={s.link}>View all ›</Text></Pressable></View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.subjects}>{subjects.map((subject, i) => {
        const pct = subject.progress?.total ? Math.round(subject.progress.completed * 100 / subject.progress.total) : 0;
        return <Pressable key={subject.key} accessibilityRole="button" onPress={() => openSubject(subject.key)} style={s.subject}>
          <Ionicons name="book-outline" size={20} color={colors[i % colors.length]} /><Text style={s.metric} numberOfLines={2}>{subject.name}</Text><Text style={s.caption}>{pct}%</Text><Meter value={pct} color={colors[i % colors.length]} />
        </Pressable>;
      })}</ScrollView>
      {!subjects.length && <Text style={s.caption}>Add a subject to track your progress.</Text>}
    </View>
    <QuickActions api={api} token={token} navigate={navigate} />
  </View>;
}

const useStyles = createThemedStyles(c => StyleSheet.create({
  summaryRow: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  square: { flex: 1, minWidth: 0, aspectRatio: 1, alignSelf: "center", backgroundColor: "#fff", borderRadius: 14, borderWidth: 1, borderColor: "#e0d8e8", overflow: "hidden" },
  squareContent: { padding: 10, gap: 6 }, ink: { color: "#30233d" },
  stack: { gap: 13 }, hero: { overflow: "hidden", borderRadius: 22, backgroundColor: "#39294d" },
  heroShade: { minHeight: 216, justifyContent: "space-between", padding: 18, gap: 28, backgroundColor: "#21142d59" },
  greeting: { color: "white", fontSize: 28, fontWeight: "800", textShadowColor: "#281931", textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } },
  exam: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderWidth: 1, borderColor: "#c1a3da", borderRadius: 14, backgroundColor: "#2e203de8" },
  lightLabel: { color: "#ddcfee", fontSize: 12 }, examName: { color: "#fff", fontWeight: "700", fontSize: 17 }, grow: { flex: 1 },
  actions: { flexDirection: "row", gap: 6 }, action: { flex: 1, alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 13, borderRadius: 13, backgroundColor: "#322544", borderWidth: 1, borderColor: "#695280" },
  actionText: { fontSize: 12, fontWeight: "600", color: "#fff" }, card: { padding: 16, borderRadius: 19, gap: 9, backgroundColor: c.surface },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }, heading: { flexShrink: 1, color: c.text, fontSize: 18, fontWeight: "800" },
  caption: { fontSize: 12, color: c.muted }, plus: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: "#7945ba" },
  track: { height: 7, overflow: "hidden", borderRadius: 5, backgroundColor: c.subtle }, task: { flexDirection: "row", gap: 8, alignItems: "center", paddingVertical: 4 }, taskText: { flex: 1, color: c.text },
  overall: { gap: 4 },
  metric: { color: c.text, fontSize: 13, fontWeight: "700", marginVertical: 5 }, link: { color: c.accent, paddingVertical: 6, fontWeight: "700" },
  subjects: { gap: 8 }, subject: { width: 97, padding: 10, borderRadius: 12, gap: 3, backgroundColor: c.subtle },
}));
