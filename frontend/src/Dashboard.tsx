import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { BookOpen, CalendarDays, ChartNoAxesCombined, Check, ChevronRight, ClipboardCheck, Clock3, FileSpreadsheet, FileText, Flame, Layers, Plus, RotateCcw, Search, Target, Zap } from "lucide-react";
import "./dashboard.css";
import StudyMusic from "./StudyMusic";

type Topic = { id: string; subject: string; topic: string; coverage: string; status: string };
type Subject = { key: string; name: string };
type Plan = { id: string; polityTopic: string; historyTopic: string; status: string };
type Task = { id: string; title: string; subject: string | null; dueDate: string | null; status: string };
type Note = { id: string; title: string; content: string };
type StudyDay = { date: string; seconds: number };
export type StudyActivity = { streak: number; week: { date: string; active: boolean }[] };
type DashboardProps = {
  api: string;
  email: string;
  examName: string;
  topics: Topic[];
  subjects: Subject[];
  navigate: (page: string) => void;
  timer: ReactNode;
  studyVersion: number;
  active: boolean;
  onActivity: (activity: StudyActivity) => void;
  workspaceError: string;
};

const weekGoal = 42;
const dayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });
function dayKey(date: Date) {
  const parts = dayFormat.formatToParts(date);
  return ["year", "month", "day"].map((type) => parts.find((part) => part.type === type)?.value).join("-");
}
const shiftDay = (date: Date, days: number) => new Date(date.getTime() + days * 86_400_000);
const percent = (done: number, total: number) => total ? Math.round(done / total * 100) : 0;
const hours = (seconds: number) => (seconds / 3600).toLocaleString(undefined, { maximumFractionDigits: 1 });
const completed = (item: { status: string }) => item.status === "COMPLETED";

async function request<T>(api: string, path: string, method = "GET", body?: object): Promise<T> {
  const response = await fetch(api + path, {
    credentials: "include",
    method,
    ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Could not reach the dashboard API.");
  return result;
}

export default function Dashboard({ api, email, examName, topics, subjects, navigate, timer, studyVersion, active, onActivity, workspaceError }: DashboardProps) {
  const now = new Date();
  const today = dayKey(now);
  const weekday = new Date(today + "T00:00:00Z").getUTCDay();
  const weekStart = shiftDay(now, -((weekday + 6) % 7));
  const [days, setDays] = useState<StudyDay[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [panel, setPanel] = useState<"task" | "revision" | null>(null);
  const [taskTitle, setTaskTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [examDate, setExamDate] = useState(() => localStorage.getItem("upsc-exam:" + email) || "");
  const focus = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!active) return;
    function focusSearch(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        search.current?.focus();
      }
    }
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, [active]);

  useEffect(() => {
    if (!active) return;
    let current = true;
    setLoading(true);
    setError("");
    Promise.all([
      request<Task[]>(api, "/tasks"),
      request<Plan[]>(api, "/plans?from=" + today + "&to=" + today),
      request<Note[]>(api, "/notes"),
    ]).then(([nextTasks, nextPlans, nextNotes]) => {
      if (!current) return;
      setTasks(nextTasks);
      setPlans(nextPlans);
      setNotes(nextNotes);
    }).catch((failure: Error) => { if (current) setError(failure.message); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [active, api, today]);

  useEffect(() => {
    let active = true;
    request<StudyDay[]>(api, "/dashboard/study-days").then((result) => {
      if (active) setDays(result);
    }).catch((failure: Error) => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [api, studyVersion]);

  const secondsByDay = new Map(days.map(({ date, seconds }) => [date, seconds]));
  const todaySeconds = secondsByDay.get(today) ?? 0;
  const weekSeconds = days.filter(({ date }) => date >= dayKey(weekStart) && date <= today).reduce((sum, day) => sum + day.seconds, 0);
  let streak = 0;
  const streakStart = todaySeconds ? 0 : 1;
  const todayUtc = Date.parse(today + "T00:00:00Z");
  while (secondsByDay.has(new Date(todayUtc - (streakStart + streak) * 86_400_000).toISOString().slice(0, 10))) streak++;
  useEffect(() => {
    const activeDates = new Set(days.map((day) => day.date));
    const monday = todayUtc - ((weekday + 6) % 7) * 86_400_000;
    const week = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(monday + index * 86_400_000).toISOString().slice(0, 10);
      return { date, active: activeDates.has(date) };
    });
    onActivity({ streak, week });
  }, [days, onActivity, streak, todayUtc, weekday]);
  const taskDone = tasks.filter(completed).length;
  const topicDone = topics.filter(completed).length;
  const revision = topics.filter(({ status }) => status === "NEEDS_REVISION");
  const todayTasks = tasks.filter(({ dueDate }) => !dueDate || dueDate.slice(0, 10) === today);
  const searchTerm = query.trim().toLowerCase();
  const matchingTopics = searchTerm ? topics.filter((topic) => (topic.topic + " " + topic.coverage).toLowerCase().includes(searchTerm)).slice(0, 5) : [];
  const matchingNotes = searchTerm ? notes.filter((note) => (note.title + " " + note.content).toLowerCase().includes(searchTerm)).slice(0, 5) : [];
  const firstName = email.split("@")[0].split(/[._+-]/)[0];
  const formattedName = firstName.charAt(0).toUpperCase() + firstName.slice(1);
  const daysLeft = examDate ? Math.max(0, (Date.parse(examDate) - Date.parse(today)) / 86_400_000) : null;

  async function addTask(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { item } = await request<{ item: Task }>(api, "/tasks", "POST", { title: taskTitle, dueDate: today + "T00:00:00.000Z" });
      setTasks((current) => [item, ...current]);
      setTaskTitle("");
      setPanel(null);
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleItem(item: Task | Plan, kind: "tasks" | "plans") {
    setBusy(true);
    setError("");
    try {
      const { item: updated } = await request<{ item: Task | Plan }>(api, "/" + kind + "/" + item.id, "PATCH", {
        status: completed(item) ? "NOT_STARTED" : "COMPLETED",
      });
      if (kind === "tasks") setTasks((current) => current.map((row) => row.id === updated.id ? updated as Task : row));
      else setPlans((current) => current.map((row) => row.id === updated.id ? updated as Plan : row));
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="command-dashboard">
      <div className="command-hero">
        <div className="command-toolbar">
          <div className="command-search">
            <Search size={19} />
            <input ref={search} aria-label="Search topics and notes" placeholder="Search topics and notes…" value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Escape") setQuery(""); }} />
            <kbd className="command-shortcut">Ctrl K</kbd>
            {searchTerm && <div className="command-results">
              {matchingTopics.map((topic) => <button key={topic.id} onClick={() => { setQuery(""); navigate(topic.subject); }}><BookOpen size={15} />{topic.topic}</button>)}
              {matchingNotes.map((note) => <button key={note.id} onClick={() => { setQuery(""); navigate("Notes"); }}><FileText size={15} />{note.title}</button>)}
              {!matchingTopics.length && !matchingNotes.length && <p>No matching topics or notes.</p>}
            </div>}
          </div>
          <div className="command-account"><span><Flame size={18} /> {streak} Day Streak</span><b title={email}>{formattedName.charAt(0)}</b></div>
        </div>
        <div className="command-hero-body">
          <div>
            <p className="command-greeting">Hello, <strong>{formattedName}</strong> 👋</p>
            <h1>Let’s build a<br />stronger <mark>{examName}</mark> prep today.</h1>
            <p className="command-subtitle">Plan • Study • Revise • Test • Improve</p>
          </div>
          <div className="command-countdown">
            <h2><Target size={20} /> {examName === "UPSC" ? "UPSC Prelims" : examName}</h2>
            {daysLeft !== null && <p><strong>{daysLeft}</strong> Days Left</p>}
            <label>Target exam date <input type="date" value={examDate} onChange={(event) => {
              setExamDate(event.target.value);
              localStorage.setItem("upsc-exam:" + email, event.target.value);
            }} /></label>
          </div>
        </div>
      </div>

      <div className="command-content">
        {(error || workspaceError) && <p className="command-error" role="alert">{error || workspaceError}</p>}
        <div className="command-metrics">
          <Metric icon={<Clock3 />} title="Study Hours Today" value={<>{hours(todaySeconds)} <small>h</small></>} tone="violet" />
          <Metric icon={<ClipboardCheck />} title="Tasks Done" value={<>{taskDone}<small> / {tasks.length}</small></>} badge={percent(taskDone, tasks.length)} tone="mint" />
          <Metric icon={<BookOpen />} title="Topics Completed" value={<>{topicDone}<small> / {topics.length}</small></>} badge={percent(topicDone, topics.length)} tone="lilac" />
          <Metric icon={<Target />} title="Revision Due" value={<>{revision.length} <small>Topics</small></>} tone="pink" />
        </div>
        <div className="command-summary-pair">
          <section className="command-card command-plan">
            <div className="command-heading"><div><h2><CalendarDays /> Today’s Targets</h2><p>{new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", dateStyle: "full" }).format(now)}</p></div><button className="command-add" aria-label="Add task" onClick={() => setPanel(panel === "task" ? null : "task")}><Plus size={22} /></button></div>
            <CompletionChart done={todayTasks.filter(completed).length + plans.filter(completed).length} total={todayTasks.length + plans.length} label="targets" color="#18835e" />
            {panel === "task" && <form className="command-task-form" onSubmit={addTask}><input autoFocus aria-label="Task title" placeholder="What will you study?" required maxLength={200} value={taskTitle} onChange={(event) => setTaskTitle(event.target.value)} /><button disabled={busy}>Save</button></form>}
            <div className="command-plan-list">
              {plans.map((plan) => <PlanRow key={plan.id} done={completed(plan)} disabled={busy} toggle={() => void toggleItem(plan, "plans")} title={plan.polityTopic + " · " + plan.historyTopic} label="Daily planner" />)}
              {todayTasks.map((task) => <PlanRow key={task.id} done={completed(task)} disabled={busy} toggle={() => void toggleItem(task, "tasks")} title={task.title} label={subjects.find(({ key }) => key === task.subject)?.name ?? "Task"} />)}
              {!plans.length && !todayTasks.length && <p className="command-empty">{loading ? "Loading today’s plan…" : "You have no tasks planned for today."}</p>}
            </div>
          </section>
          <section className="command-card">
            <div className="command-heading"><h2><Target /> Overall Preparation</h2></div>
            <CompletionChart done={topicDone} total={topics.length} label="topics" color="#7854cd" />
          </section>
        </div>
        <div className="command-primary command-detail-pair">
          <section className="command-card">
            <div className="command-heading"><h2><Layers /> Subject Progress</h2><button className="command-arrow" aria-label="View performance" onClick={() => navigate("Performance")}><ChevronRight /></button></div>
            <div className="command-subjects">{subjects.map((subject) => {
              const items = topics.filter((topic) => topic.subject === subject.key);
              const progress = percent(items.filter(completed).length, items.length);
              return <button key={subject.key} onClick={() => navigate(subject.key)}><BookOpen size={18} /><b>{subject.name}</b><ProgressBar value={progress} /><strong>{progress}%</strong></button>;
            })}{!subjects.length && <p className="command-empty">Your subjects will appear here.</p>}</div>
          </section>
          <div className="command-focus-slot" ref={focus}>{timer}</div>
        </div>
        <StudyMusic api={api} onDashboard={active} />
        <div className="command-secondary">
          <section className="command-card command-week">
            <div className="command-heading"><h2><ChartNoAxesCombined /> This Week’s Progress</h2><span>Goal: {weekGoal} h</span></div>
            <p><strong>{hours(weekSeconds)} h</strong> <span>/ {weekGoal} h</span></p>
            <div className="command-week-bar"><ProgressBar value={percent(weekSeconds, weekGoal * 3600)} /><b>{percent(weekSeconds, weekGoal * 3600)}%</b></div>
          </section>
          <section className="command-card">
            <div className="command-heading"><h2><RotateCcw /> Revision Tracker</h2><button className="command-arrow" aria-label="Show topics due for revision" aria-expanded={panel === "revision"} onClick={() => setPanel(panel === "revision" ? null : "revision")}><ChevronRight /></button></div>
            <div className="command-revision"><div>Due <b>{revision.length}</b></div><div>In Progress <b>{topics.filter((topic) => topic.status === "IN_PROGRESS").length}</b></div><div>Completed <b>{topicDone}</b></div></div>
            {panel === "revision" && <div className="command-revision-list">{revision.length ? revision.map((topic) => <button key={topic.id} onClick={() => navigate(topic.subject)}>{topic.topic}<ChevronRight size={16} /></button>) : <p className="command-empty">No topics marked for revision.</p>}</div>}
          </section>
          <section className="command-card">
            <div className="command-heading"><h2><Zap /> Quick Actions</h2></div>
            <div className="command-actions">
              <button onClick={() => setPanel("task")}><Plus />Add Task</button>
              <button onClick={() => {
                const start = focus.current?.querySelector<HTMLButtonElement>(".command-clock button");
                focus.current?.scrollIntoView({ block: "nearest" });
                start?.focus();
                if (start?.ariaLabel === "Start timer") start.click();
              }}><Clock3 />Start Timer</button>
              <button onClick={() => navigate("Notes")}><FileText />Add Note</button>
              <button onClick={() => navigate("Google Sheets")}><FileSpreadsheet />Sync Sheet</button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function Metric({ icon, title, value, badge, tone }: { icon: ReactNode; title: string; value: ReactNode; badge?: number; tone: string }) {
  return <div className={"command-metric " + tone}><span className="command-metric-icon">{icon}</span><div><span>{title}</span><strong>{value}</strong></div>{badge !== undefined && <b>{badge}%</b>}</div>;
}

function CompletionChart({ done, total, label, color }: { done: number; total: number; label: string; color: string }) {
  const value = percent(done, total);
  return <figure className="command-completion-chart">
    <div aria-hidden="true" style={{ background: `conic-gradient(${color} ${value}%, #e2dfe6 0)` }}>
      <b>{total ? value + "%" : "\u2014"}</b>
    </div>
    <figcaption>{done} of {total} {label} completed</figcaption>
  </figure>;
}

function ProgressBar({ value }: { value: number }) {
  return <span className="command-progress" aria-hidden="true"><i style={{ width: Math.min(value, 100) + "%" }} /></span>;
}

function PlanRow({ done, disabled, toggle, title, label }: { done: boolean; disabled: boolean; toggle: () => void; title: string; label: string }) {
  return <button className={"command-plan-row" + (done ? " done" : "")} onClick={toggle} disabled={disabled} aria-pressed={done}><span className="command-checkbox">{done && <Check size={13} />}</span><b>{title}</b><small>{label}</small></button>;
}
