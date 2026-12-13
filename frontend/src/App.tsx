import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  BookOpen,
  Bold,
  ClipboardPenLine,
  Filter,
  Italic,
  Layers,
  List,
  ListOrdered,
  Quote,
  CalendarDays,
  Circle,
  CirclePause,
  ChartNoAxesCombined,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock3,
  FileSpreadsheet,
  FileText,
  Flame,
  GraduationCap,
  House,
  RefreshCw,
  LayoutDashboard,
  LogOut,
  Menu,
  Mountain,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Save,
  Search,
  Target,
  Timer,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import GoogleSheetsPanel from "./GoogleSheetsPanel";
import { useDeleteConfirmation } from "./DeleteConfirmation";
import LoginPage, { type User } from "./LoginPage";
import ProfileDialog from "./ProfileDialog";
import Dashboard from "./Dashboard";
import "./focus-studio.css";
import "./subjects.css";
import type { StudyActivity } from "./Dashboard";

const API = import.meta.env.VITE_API_URL || "http://localhost:4002/api";
const MIN_PLANNER_DATE = "1998-01-01";
const MAX_PLANNER_DATE = "3000-12-31";
const DEFAULT_FROM_DATE = "2026-12-07";
const DEFAULT_TO_DATE = "2027-01-31";
type Topic = {
  id: string;
  subject: string;
  sourceNo: number;
  topic: string;
  coverage: string;
  status: string;
  confidence: number | null;
};
type Plan = {
  id: string;
  day: number;
  date: string;
  weekday: string;
  polityTopic: string;
  polityCoverage: string;
  historyTopic: string;
  historyCoverage: string;
  practiceTarget: string;
  status: string;
  notes: string | null;
};
type SubjectItem = { id: string; key: string; name: string; isSystem: boolean };
type StudySession = { id: string; subject: string | null; topic: string | null; durationSeconds: number; completedAt: string };
type FocusSummary = { sessions: StudySession[]; today: { sessions: number; focusSeconds: number; breaks: number }; goalSeconds: number };
type Note = { id: string; subject: string | null; title: string; content: string; createdAt: string; updatedAt: string; _count: { revisions: number } };
type NoteRevision = { id: string; subject: string | null; title: string; content: string; savedAt: string };

const label = (value: string) =>
  value.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (character: string) => character.toUpperCase());

function formatPlannerDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime())
    ? date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).toUpperCase()
    : value;
}

function isPlannerDateValid(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < MIN_PLANNER_DATE || value > MAX_PLANNER_DATE) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export default function App() {
  const confirmDelete = useDeleteConfirmation();
  const [profileOpen, setProfileOpen] = useState(false);
  const [page, setPage] = useState("Overview");
  const [studyVersion, setStudyVersion] = useState(0);
  const [studyActivity, setStudyActivity] = useState<StudyActivity>({ streak: 0, week: [] });
  const [stats, setStats] = useState<any>(null);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [fromDate, setFromDate] = useState(DEFAULT_FROM_DATE);
  const [toDate, setToDate] = useState(DEFAULT_TO_DATE);
  const [appliedFromDate, setAppliedFromDate] = useState(DEFAULT_FROM_DATE);
  const [appliedToDate, setAppliedToDate] = useState(DEFAULT_TO_DATE);
  const [rangeMessage, setRangeMessage] = useState("");
  const [pendingPlanIds, setPendingPlanIds] = useState<string[]>([]);
  const [planFeedback, setPlanFeedback] = useState("");
  const [plansLoading, setPlansLoading] = useState(false);
  const [rangePickerOpen, setRangePickerOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [subjectsOpen, setSubjectsOpen] = useState(true);
  const [subjectName, setSubjectName] = useState("");
  const [editingSubjectKey, setEditingSubjectKey] = useState<string | null>(null);
  const [subjectNameDraft, setSubjectNameDraft] = useState("");
  const [subjectMessage, setSubjectMessage] = useState("");
  const [newTopicTitle, setNewTopicTitle] = useState("");
  const [newTopicCoverage, setNewTopicCoverage] = useState("");
  const [editingTopicId, setEditingTopicId] = useState<string | null>(null);
  const [topicTitleDraft, setTopicTitleDraft] = useState("");
  const [topicCoverageDraft, setTopicCoverageDraft] = useState("");
  const [topicMessage, setTopicMessage] = useState("");
  const [topicBusy, setTopicBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authLoading, setAuthLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`${API}/auth/me`, { credentials: "include" })
      .then(async (response) => {
        if (response.ok) {
          const result = await response.json();
          setUser(result.user);
        }
      })
      .catch(() => undefined)
      .finally(() => setAuthLoading(false));
  }, []);

  async function load() {
    setLoading(true);
    try {
      const [statsResponse, topicsResponse, plansResponse, subjectsResponse] = await Promise.all([
        fetch(`${API}/dashboard`, { credentials: "include" }),
        fetch(`${API}/topics`, { credentials: "include" }),
        fetch(`${API}/plans?${new URLSearchParams({ from: appliedFromDate, to: appliedToDate })}`, { credentials: "include" }),
        fetch(`${API}/subjects`, { credentials: "include" }),
      ]);
      if (!statsResponse.ok || !topicsResponse.ok || !plansResponse.ok || !subjectsResponse.ok) {
        throw new Error("API unavailable. Start the backend and import the tracker first.");
      }
      setStats(await statsResponse.json());
      setTopics(await topicsResponse.json());
      setPlans(await plansResponse.json());
      setSubjects(await subjectsResponse.json());
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to connect to API");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (user) load();
  }, [user]);

  const filtered = useMemo(
    () =>
      topics.filter(
        (topic) =>
          (subjects.some((subject) => subject.key === page) ? topic.subject === page : true) &&
          `${topic.topic} ${topic.coverage}`.toLowerCase().includes(query.toLowerCase()),
      ),
    [topics, subjects, page, query],
  );

  const selectedSubject = subjects.find((subject) => subject.key === page);
  const subjectTopics = selectedSubject ? topics.filter((topic) => topic.subject === selectedSubject.key) : [];
  const completedTopics = subjectTopics.filter((topic) => topic.status === "COMPLETED").length;
  const subjectProgress = subjectTopics.length ? Math.round(100 * completedTopics / subjectTopics.length) : 0;
  const polityName = subjects.find((subject) => subject.key === "POLITY")?.name ?? "Polity";
  const historyName = subjects.find((subject) => subject.key === "HISTORY")?.name ?? "History";
  const completedPlans = plans.filter((plan) => plan.status === "COMPLETED").length;

  async function addSubject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubjectMessage("");
    try {
      const response = await fetch(`${API}/subjects`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: subjectName }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not add subject.");
      setSubjects((current) => [...current, result].sort((a, b) => a.name.localeCompare(b.name)));
      setSubjectName("");
      setPage(result.key);
      setSubjectsOpen(true);
      setSubjectMessage(`Added ${result.name}.`);
    } catch (subjectError) {
      setSubjectMessage(subjectError instanceof Error ? subjectError.message : "Could not add subject.");
    }
  }

  async function renameSubject(event: FormEvent<HTMLFormElement>, key: string) {
    event.preventDefault();
    setSubjectMessage("");
    try {
      const response = await fetch(`${API}/subjects/${encodeURIComponent(key)}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: subjectNameDraft }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update subject.");
      setSubjects((current) => current.map((subject) => subject.key === key ? result : subject)
        .sort((a, b) => a.name.localeCompare(b.name)));
      setEditingSubjectKey(null);
      setSubjectMessage(`Updated subject to ${result.name}.`);
    } catch (subjectError) {
      setSubjectMessage(subjectError instanceof Error ? subjectError.message : "Could not update subject.");
    }
  }

  async function updateTopic(topic: Topic, status: string) {
    setTopicMessage("");
    try {
      const response = await fetch(`${API}/topics/${topic.id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update topic status.");
      await load();
    } catch (topicError) {
      setTopicMessage(topicError instanceof Error ? topicError.message : "Could not update topic status.");
    }
  }

  async function addTopic(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedSubject) return;
    setTopicBusy(true);
    setTopicMessage("");
    try {
      const response = await fetch(`${API}/topics`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject: selectedSubject.key, topic: newTopicTitle, coverage: newTopicCoverage }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not add topic.");
      setNewTopicTitle("");
      setNewTopicCoverage("");
      setTopicMessage(`Added "${result.item.topic}".`);
      await load();
    } catch (topicError) {
      setTopicMessage(topicError instanceof Error ? topicError.message : "Could not add topic.");
    } finally {
      setTopicBusy(false);
    }
  }

  async function saveTopic(event: FormEvent<HTMLFormElement>, topic: Topic) {
    event.preventDefault();
    setTopicBusy(true);
    setTopicMessage("");
    try {
      const response = await fetch(`${API}/topics/${topic.id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: topicTitleDraft, coverage: topicCoverageDraft }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not edit topic.");
      setEditingTopicId(null);
      setTopicMessage(`Updated "${result.item.topic}".`);
      await load();
    } catch (topicError) {
      setTopicMessage(topicError instanceof Error ? topicError.message : "Could not edit topic.");
    } finally {
      setTopicBusy(false);
    }
  }

  async function removeTopic(topic: Topic) {
    setTopicBusy(true);
    setTopicMessage("");
    try {
      const response = await fetch(`${API}/topics/${topic.id}`, {
        method: "DELETE",
        credentials: "include",
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not remove topic.");
      setEditingTopicId(null);
      setTopicMessage(result.sync?.synced
        ? `Removed "${topic.topic}" and synced the change to Google Sheets.`
        : `Removed "${topic.topic}" from your workspace; Sheets sync: ${result.sync?.message || "not configured"}.`);
      await load();
    } catch (topicError) {
      setTopicMessage(topicError instanceof Error ? topicError.message : "Could not remove topic.");
    } finally {
      setTopicBusy(false);
    }
  }

  async function updatePlan(plan: Plan, status: string) {
    setPendingPlanIds((ids) => [...ids, plan.id]);
    setPlanFeedback("");
    try {
      const response = await fetch(`${API}/plans/${plan.id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update this plan.");
      setPlans((current) => current.map((item) => item.id === plan.id ? { ...item, status: result.item.status } : item));
    } catch (error) {
      setPlanFeedback(error instanceof Error ? error.message : "Could not update this plan.");
    } finally {
      setPendingPlanIds((ids) => ids.filter((id) => id !== plan.id));
    }
  }

  async function applyDateRange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRangeMessage("");
    if (!isPlannerDateValid(fromDate) || !isPlannerDateValid(toDate)) {
      setRangeMessage("Choose dates between 1998-01-01 and 3000-12-31.");
      return;
    }
    if (fromDate > toDate) {
      setRangeMessage("Start date must be on or before end date.");
      return;
    }

    setPlansLoading(true);
    try {
      const query = new URLSearchParams({ from: fromDate, to: toDate });
      const response = await fetch(`${API}/plans?${query}`, { credentials: "include" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load plans for this date range.");
      setPlans(result);
      setAppliedFromDate(fromDate);
      setAppliedToDate(toDate);
      setRangeMessage(`Loaded ${result.length} plan${result.length === 1 ? "" : "s"}.`);
      setRangePickerOpen(false);
    } catch (rangeError) {
      setRangeMessage(rangeError instanceof Error ? rangeError.message : "Could not load plans for this date range.");
    } finally {
      setPlansLoading(false);
    }
  }

  const nav = [
    { name: "Overview", icon: LayoutDashboard },
    { name: "Study Timer", icon: Timer },
    { name: "Resources", icon: BookOpen },
    { name: "Notes", icon: FileText },
    { name: "Daily Planner", icon: CalendarDays },
    { name: "Performance", icon: ChartNoAxesCombined },
    { name: "Google Sheets", icon: FileSpreadsheet },
  ];

  async function logout() {
    try {
      const response = await fetch(`${API}/auth/logout`, { method: "POST", credentials: "include" });
      if (!response.ok) throw new Error("Could not sign out. Please try again.");
      setProfileOpen(false);
      setUser(null);
    } catch (logoutError) {
      setError(logoutError instanceof Error ? logoutError.message : "Could not sign out.");
    }
  }

  useEffect(() => {
    document.title = user ? `${user.examName} Command` : "Preparation Command";
  }, [user]);

  if (authLoading) return <div className="login-loading">Loading your secure workspace…</div>;
  if (!user) return <LoginPage api={API} onLogin={setUser} />;

  const { examName } = user;
  const profileInitial = Array.from(user.firstName || user.email)[0]?.toUpperCase();
  const isDailyPlanner = page === "Daily Planner";
  const isSheets = page === "Google Sheets";
  const showLightLandscape = isDailyPlanner || isSheets;
  const dateRangeControl = (
    <div className="date-range-control">
      <button
        type="button"
        className="date-pill date-range-trigger"
        aria-label="Edit date range"
        aria-expanded={rangePickerOpen}
        onClick={() => setRangePickerOpen((open) => !open)}
      >
        <CalendarDays size={16} />
        <span>{formatPlannerDate(appliedFromDate)} — {formatPlannerDate(appliedToDate)}</span>
        {page === "Study Timer" || page === "Daily Planner" ? <ChevronDown size={16} /> : <Pencil size={13} />}
      </button>
      {rangePickerOpen && (
        <form className="top-range-popover" onSubmit={applyDateRange}>
          <div className="top-range-fields">
            <label htmlFor="top-planner-from">From
              <input id="top-planner-from" type="date" min={MIN_PLANNER_DATE} max={MAX_PLANNER_DATE} value={fromDate} onChange={(event) => { setFromDate(event.target.value); setRangeMessage(""); }} required />
            </label>
            <label htmlFor="top-planner-to">To
              <input id="top-planner-to" type="date" min={MIN_PLANNER_DATE} max={MAX_PLANNER_DATE} value={toDate} onChange={(event) => { setToDate(event.target.value); setRangeMessage(""); }} required />
            </label>
          </div>
          <button className="subject-add-button" type="submit" disabled={plansLoading || pendingPlanIds.length > 0}>{plansLoading ? "Loading…" : "Apply date range"}</button>
          {rangeMessage && <small className={`top-range-message ${rangeMessage.startsWith("Loaded ") ? "success" : "failure"}`}>{rangeMessage}</small>}
        </form>
      )}
    </div>
  );

  return (
    <div className="shell command-shell">
      {profileOpen && <ProfileDialog api={API} onClose={() => setProfileOpen(false)} onSaved={({ firstName, email, examPreparation, examName }) => setUser((current) => current && { ...current, firstName, email, examPreparation, examName })} />}
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon"><Mountain size={24} aria-hidden="true" /></div>
          <div><b>{examName} COMMAND</b><small>PREPARATION OS</small></div>
        </div>
        <div className="side-label">WORKSPACE</div>
        {nav.map((item) => item.name === "Resources" ? (
          <a key={item.name} className="nav" href={API + "/resources/textbooks"} target="_blank" rel="noopener noreferrer"><BookOpen size={18} />Resources<ChevronRight size={15} className="nav-arrow" /></a>
        ) : (
          <button
            key={item.name}
            className={`nav ${page === item.name ? "active" : ""}`}
            aria-current={page === item.name ? "page" : undefined}
            onClick={() => setPage(item.name)}
          >
            <item.icon size={18} />{item.name === "Overview" ? "Dashboard" : item.name}<ChevronRight size={15} className="nav-arrow" />
          </button>
        ))}
        <button className={`nav ${selectedSubject || page === "Manage Subjects" ? "active" : ""}`} aria-expanded={subjectsOpen} onClick={() => setSubjectsOpen((open) => !open)}>
          <BookOpen size={18} />Subjects
          <ChevronDown size={15} className={`nav-arrow subject-chevron ${subjectsOpen ? "open" : ""}`} />
        </button>
        {subjectsOpen && (
          <div className="subject-nav-list">
            {subjects.map((subject) => (
              <button
                key={subject.key}
                className={`nav subject-nav ${page === subject.key ? "active" : ""}`}
                aria-current={page === subject.key ? "page" : undefined}
                onClick={() => setPage(subject.key)}
              >
                <span className="subject-nav-dot" />{subject.name}<ChevronRight size={14} className="nav-arrow" />
              </button>
            ))}
            <button
              className={`nav subject-nav ${page === "Manage Subjects" ? "active" : ""}`}
              aria-current={page === "Manage Subjects" ? "page" : undefined}
              onClick={() => { setPage("Manage Subjects"); setSubjectMessage(""); }}
            >
              <Plus size={16} />Add Subject
            </button>
          </div>
        )}
        <div className="side-bottom">
          <div className="goal-card command-streak">
            <b>Study Streak <Flame size={17} /></b>
            <p><strong>{studyActivity.streak}</strong> Days</p>
            <div>{studyActivity.week.map(({ date, active }, index) => <span className={active ? "active" : ""} key={date} title={date} aria-label={date + (active ? ", studied" : ", no study sessions")}>{active ? "✓" : "MTWTFSS"[index]}</span>)}</div>
          </div>
          <small>{examName} COMMAND · v0.1 MVP</small>
          <div className="profile-card">
            <button type="button" className="profile-trigger" aria-label="View your profile" aria-haspopup="dialog" onClick={() => setProfileOpen(true)}>
              <span className="profile-avatar" aria-hidden="true">{profileInitial}</span>
              <span className="profile-details" title={user.firstName ? `${user.firstName} (${user.email})` : user.email}>
                <span className="profile-display-name">{user.firstName || "Profile"}</span>
                <span className="profile-email">{user.email}</span>
              </span>
            </button>
            <button type="button" className="logout-button" onClick={logout} aria-label="Sign out" title="Sign out">
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      <main className="main">
        <div className="dashboard-route" data-inactive={page !== "Overview" ? "" : undefined}>
          <Dashboard
            key={user.email}
            api={API}
            email={user.email}
            examName={examName}
            topics={loading ? [] : topics}
            subjects={loading ? [] : subjects}
            navigate={setPage}
            studyVersion={studyVersion}
            active={page === "Overview"}
            onActivity={setStudyActivity}
            workspaceError={error}
            timer={<StudyTimer api={API} subjects={subjects} compact onSaved={() => setStudyVersion((version) => version + 1)} />}
          />
        </div>
        {page !== "Overview" && <>
        {page !== "Study Timer" && page !== "Notes" && (
        <header className={isSheets ? "planner-topbar sheets-topbar" : isDailyPlanner ? "planner-topbar" : undefined}>
          {!showLightLandscape && <button className="mobile-menu"><Menu /></button>}
          {showLightLandscape && <nav className="planner-breadcrumb" aria-label="Breadcrumb"><button type="button" onClick={() => setPage("Overview")}><House size={16} /> Workspace</button><ChevronRight size={14} /><span aria-current="page">{page}</span></nav>}
          <div className="crumb" hidden={showLightLandscape}>Workspace <span>/</span> {selectedSubject?.name ?? page}</div>
          <div className="header-right">
            {isSheets ? <>
              {dateRangeControl}
              <button type="button" className="sheets-profile" title="View your profile" aria-label="View your profile" aria-haspopup="dialog" onClick={() => setProfileOpen(true)}>{profileInitial}</button>
            </> : <span className="today">DATE RANGE {"\u00b7"} {formatPlannerDate(appliedFromDate)} {"\u2014"} {formatPlannerDate(appliedToDate)}</span>}
          </div>
        </header>
        )}

        <section className={isSheets ? "content planner-page sheets-page" : isDailyPlanner ? "content planner-page" : page === "Notes" ? "content notes-page" : page === "Study Timer" ? "content study-timer-content" : "content"}>
          {(page === "Performance" || showLightLandscape) && (
            <div className={showLightLandscape ? "dashboard-atmosphere planner-landscape" : "dashboard-atmosphere"} aria-hidden="true">
              <svg className="landscape-art" viewBox="0 0 1440 340" preserveAspectRatio="xMidYMax slice" focusable="false">
                <defs>
                  <linearGradient id="evening-sky" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor={showLightLandscape ? "#e2d5f6" : "#21183f"} />
                    <stop offset=".62" stopColor={showLightLandscape ? "#eacdf0" : "#58427b"} />
                    <stop offset="1" stopColor={showLightLandscape ? "#fbcfbd" : "#d78a9c"} />
                  </linearGradient>
                  <radialGradient id="sunset-glow">
                    <stop offset="0" stopColor="#ffd8b1" stopOpacity=".78" />
                    <stop offset="1" stopColor="#f0a2b7" stopOpacity="0" />
                  </radialGradient>
                  <linearGradient id="mountain-back" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor={showLightLandscape ? "#b5a1df" : "#645783"} />
                    <stop offset="1" stopColor={showLightLandscape ? "#9581c4" : "#30274e"} />
                  </linearGradient>
                  <linearGradient id="mountain-front" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor={showLightLandscape ? "#9b85cc" : "#392d5d"} />
                    <stop offset="1" stopColor={showLightLandscape ? "#67549d" : "#211c3e"} />
                  </linearGradient>
                </defs>
                <rect width="1440" height="340" fill="url(#evening-sky)" />
                <circle className="sunset-halo" cx="1105" cy="147" r="152" fill="url(#sunset-glow)" />
                <circle className="sunset-disc" cx="1105" cy="147" r="45" fill="#ffd7bc" />
                <g className="cloud-layer cloud-layer-slow" fill="#fff1f4">
                  {[0, 1440].map((offset) => (
                    <g key={`slow-${offset}`} transform={`translate(${offset} 0)`}>
                      <g className="cloud-shape" transform="translate(85 74)"><ellipse cx="70" cy="25" rx="72" ry="15" /><ellipse cx="53" cy="16" rx="30" ry="20" /><ellipse cx="87" cy="12" rx="37" ry="26" /></g>
                      <g className="cloud-shape" transform="translate(745 105)"><ellipse cx="60" cy="21" rx="61" ry="13" /><ellipse cx="42" cy="14" rx="27" ry="19" /><ellipse cx="76" cy="11" rx="31" ry="22" /></g>
                    </g>
                  ))}
                </g>
                <g className="cloud-layer cloud-layer-fast" fill="#f3eaff">
                  {[0, 1440].map((offset) => (
                    <g key={`fast-${offset}`} transform={`translate(${offset} 0)`}>
                      <g className="cloud-shape" transform="translate(410 48)"><ellipse cx="46" cy="18" rx="49" ry="10" /><ellipse cx="35" cy="12" rx="22" ry="15" /><ellipse cx="59" cy="10" rx="24" ry="17" /></g>
                      <g className="cloud-shape" transform="translate(1110 82)"><ellipse cx="42" cy="16" rx="44" ry="9" /><ellipse cx="31" cy="10" rx="20" ry="14" /><ellipse cx="55" cy="9" rx="22" ry="16" /></g>
                    </g>
                  ))}
                </g>
                <path d="M0 266 155 177l97 66 138-125 133 144 162-102 116 107 128-121 143 119 110-79 158 97v57H0z" fill="url(#mountain-back)" opacity=".86" />
                <path d="m0 294 175-92 119 75 157-103 119 129 136-89 127 89 148-105 136 89 143-75 180 95v52H0z" fill="url(#mountain-front)" />
                <g className="wind-grass" fill="none" stroke="#d3b3df" strokeLinecap="round" strokeWidth="2" opacity=".53">
                  <path d="M114 340q-8-28-26-37m27 37q2-36 19-51m-19 51q12-25 34-32" />
                  <path d="M1320 340q-8-30-28-43m29 43q3-37 18-56m-18 56q13-25 34-34" />
                  <path d="M1380 340q-5-23-20-32m20 32q3-31 16-43" />
                </g>
                <g className="student-silhouette" transform="translate(1240 214)" fill="#211c3e" opacity=".75">
                  <path d="M12 32q2-20 18-20t19 20l-4 30H15z" />
                  <circle cx="30" cy="5" r="10" />
                  <path d="M15 57 9 95h13l9-29 8 29h14L44 57z" />
                  <path className="backpack-strap" d="M12 28Q2 33 8 52l9-3M48 30q12 4 7 20l-9-2" fill="none" stroke="#bd9bce" strokeWidth="3" />
                </g>
                <g className="air-particles" fill="#fff0de">
                  <circle cx="248" cy="152" r="2" /><circle cx="628" cy="196" r="1.5" />
                  <circle cx="925" cy="92" r="1.5" /><circle cx="1326" cy="175" r="2" />
                  <circle cx="760" cy="63" r="1.2" /><circle cx="1020" cy="231" r="1.4" />
                </g>
              </svg>
            </div>
          )}
          <div className={isSheets ? "welcome planner-welcome sheets-welcome" : isDailyPlanner ? "welcome planner-welcome" : page === "Notes" ? "study-timer-hero notes-hero" : page === "Study Timer" ? "study-timer-hero" : `welcome ${page === "Performance" ? "welcome-scenic" : ""}`}>
            {(page === "Study Timer" || page === "Notes") ? (
              <>
                <nav className="study-timer-crumb" aria-label="Breadcrumb">
                  <button type="button" onClick={() => setPage("Overview")}><House size={17} /> Workspace</button>
                  <span aria-hidden="true">/</span>
                  <span aria-current="page">{page}</span>
                </nav>
                <div className="study-timer-intro">
                  <div className="eyebrow">Your personal preparation dashboard</div>
                  <div className="study-timer-heading">
                    <span className="study-timer-icon">{page === "Notes" ? <ClipboardPenLine aria-hidden="true" /> : <Timer aria-hidden="true" />}</span>
                    <h1>{page === "Notes" ? "Notes" : <>Study <span>Timer</span></>}</h1>
                  </div>
                  <p>Make every revision session count. Track, revise, measure and improve.</p>
                  {page === "Study Timer" && <div className="study-timer-links">
                    <a href="#focus-studio-title"><Target size={17} /> Focus</a>
                    <a href="#focus-session-history"><ChartNoAxesCombined size={17} /> Track</a>
                    <button type="button" onClick={() => setPage("Daily Planner")}><RefreshCw size={17} /> Revise</button>
                    <button type="button" onClick={() => setPage("Performance")}><TrendingUp size={17} /> Improve</button>
                  </div>}
                </div>
              </>
            ) : (
              <div>
                {!(selectedSubject || page === "Manage Subjects") && <div className="eyebrow">YOUR PERSONAL PREPARATION DASHBOARD</div>}
                <h1>{isSheets ? <><span className="sheets-brand-icon"><FileSpreadsheet aria-hidden="true" /></span>Google <span>Sheets</span></> : isDailyPlanner ? <>Daily <span>Planner</span></> : selectedSubject?.name ?? page}</h1>
                <p>{selectedSubject ? "Track your syllabus and revision progress." : page === "Manage Subjects" ? "Organize the subjects in your study plan." : "Make every revision session count. Track, revise, measure and improve."}</p>
              </div>
            )}
            {!showLightLandscape && dateRangeControl}
          </div>

          {error && <div className="error"><b>Backend connection</b><span>{error}</span></div>}
          {page === "Google Sheets" ? (
            <GoogleSheetsPanel api={API} examName={examName} />
          ) : page === "Study Timer" ? (
            <StudyTimer api={API} subjects={subjects} topics={topics} from={appliedFromDate} to={appliedToDate} onSaved={() => setStudyVersion((version) => version + 1)} />
          ) : page === "Notes" ? (
            <NotesManager api={API} subjects={subjects} />
          ) : page === "Manage Subjects" ? (
            <section className="subjects-library" aria-label="Subject library">
              {subjectMessage && <div role="status" className={`subject-message ${subjectMessage.startsWith("Added ") || subjectMessage.startsWith("Updated ") ? "success" : "failure"}`}>{subjectMessage}</div>}
              <form className="subject-form" onSubmit={addSubject}>
                <label htmlFor="new-subject">New subject</label>
                <div><input id="new-subject" value={subjectName} onChange={(event) => setSubjectName(event.target.value)} maxLength={80} placeholder="e.g. Geography" required />
                  <button type="submit" className="subject-add-button"><Plus size={15} />Add subject</button></div>
              </form>
              <div className="subject-manage-list">
                {subjects.map((subject) => (
                  <div className="subject-manage-row" key={subject.key}>
                    {editingSubjectKey === subject.key ? (
                      <form className="subject-rename-form" onSubmit={(event) => renameSubject(event, subject.key)}>
                        <input aria-label={`Rename ${subject.name}`} value={subjectNameDraft} onChange={(event) => setSubjectNameDraft(event.target.value)} maxLength={80} required autoFocus />
                        <button type="submit" className="subject-save-button">Save</button>
                        <button type="button" className="subject-cancel-button" onClick={() => setEditingSubjectKey(null)}>Cancel</button>
                      </form>
                    ) : (
                      <>
                        <button type="button" className="subject-card-link" onClick={() => { setPage(subject.key); setQuery(""); setTopicMessage(""); }}>
                          <span className="subject-card-icon"><BookOpen size={20} aria-hidden="true" /></span>
                          <span><b>{subject.name}</b>{subject.isSystem && <small>Built-in</small>}</span>
                          <ChevronRight size={16} aria-hidden="true" />
                        </button>
                        <button className="subject-edit-button" aria-label={`Rename ${subject.name}`} onClick={() => { setEditingSubjectKey(subject.key); setSubjectNameDraft(subject.name); setSubjectMessage(""); }}><Pencil size={14} />Rename</button>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </section>
          ) : loading ? (
            <div className="loading">Loading your preparation workspace…</div>
          ) : page === "Performance" ? (
            <>
              <div className="stats">
                <Stat icon={<Target />} title="Overall completion" value={`${stats?.completion ?? 0}%`} sub={`${stats?.completed ?? 0} of ${stats?.total ?? 0} topics completed`} />
                <Stat icon={<BookOpen />} title={`${polityName} topics`} value={stats?.polityTotal ?? 0} sub="Imported study units" />
                <Stat icon={<GraduationCap />} title={`${historyName} topics`} value={stats?.historyTotal ?? 0} sub="Imported study units" />
                <Stat icon={<CheckCircle2 />} title="Daily plans done" value={`${completedPlans}/${plans.length}`} sub="Within selected date range" />
              </div>
              <div className="grid-two">
                <div className="panel">
                  <div className="panel-head"><div><h3>Subject progress</h3><p>Completion across your core subjects</p></div><TrendingUp /></div>
                  {subjects.map((subject) => {
                    const subjectTopics = topics.filter((topic) => topic.subject === subject.key);
                    return <Progress key={subject.key} label={subject.name} done={subjectTopics.filter((topic) => topic.status === "COMPLETED").length} total={subjectTopics.length} />;
                  })}
                  <div className="legend"><span /> Completed <span className="muted-dot" /> Remaining</div>
                </div>
                <div className="panel">
                  <div className="panel-head"><div><h3>Plan focus in range</h3><p>First scheduled plan in the selected date range</p></div><Clock3 /></div>
                  {plans[0] ? (
                    <>
                      <div className="focus-item"><small>{polityName.toUpperCase()}</small><b>{plans[0].polityTopic}</b><p>{plans[0].polityCoverage}</p></div>
                      <div className="focus-item"><small>{historyName.toUpperCase()}</small><b>{plans[0].historyTopic}</b><p>{plans[0].historyCoverage}</p></div>
                    </>
                  ) : <p>No daily plan in the selected date range.</p>}
                  <button className="text-button" onClick={() => setPage("Daily Planner")}>Open daily planner <ChevronRight size={15} /></button>
                </div>
              </div>
              <div className="panel table-panel">
                <div className="panel-head">
                  <div><h3>Topics needing attention</h3><p>Prioritise topics marked for revision</p></div>
                  <button className="text-button" onClick={() => setPage("POLITY")}>View topics <ChevronRight size={15} /></button>
                </div>
                {topics.filter((topic) => topic.status === "NEEDS_REVISION").slice(0, 5).map((topic) => (
                  <div className="list-row" key={topic.id}><span className="status-dot warning" /><b>{topic.topic}</b><small>{subjects.find((subject) => subject.key === topic.subject)?.name ?? label(topic.subject)}</small></div>
                ))}
                {!topics.some((topic) => topic.status === "NEEDS_REVISION") && (
                  <div className="empty">No topics flagged for revision yet. Keep updating your confidence and status.</div>
                )}
              </div>
            </>
          ) : isDailyPlanner ? (
            <>
              <div className="planner-summary">
                {[
                  { title: "Total sessions", value: plans.length, Icon: Clock3, tone: "total" },
                  { title: "Completed", value: completedPlans, Icon: CheckCircle2, tone: "completed" },
                  { title: "In progress", value: plans.filter((plan) => plan.status === "IN_PROGRESS").length, Icon: CirclePause, tone: "in-progress" },
                  { title: "Pending", value: plans.filter((plan) => plan.status === "NOT_STARTED" || plan.status === "NEEDS_REVISION").length, Icon: CalendarDays, tone: "pending" },
                ].map(({ title, value, Icon, tone }) => (
                  <div className={`planner-metric ${tone}`} key={title}>
                    <span className="planner-metric-icon"><Icon size={20} /></span>
                    <div><strong>{value}</strong><span>{title}</span></div>
                  </div>
                ))}
                <div className="planner-range-tile">{dateRangeControl}</div>
              </div>
              <section className="planner-calendar" aria-labelledby="planner-calendar-title" aria-busy={plansLoading}>
                <div className="planner-calendar-heading">
                  <span className="planner-metric-icon"><CalendarDays size={21} /></span>
                  <div><h2 id="planner-calendar-title">Revision Calendar</h2><p>Plans within the selected date range</p></div>
                </div>
                {planFeedback && <p className="planner-feedback" role="alert">{planFeedback}</p>}
                {plansLoading ? <p className="planner-empty" role="status">Loading plans for the selected dates...</p> : plans.length ? (
                  <ol className="planner-timeline">
                    {plans.map((plan) => {
                      const StatusIcon = plan.status === "COMPLETED" ? CheckCircle2 : plan.status === "IN_PROGRESS" ? CirclePause : plan.status === "NEEDS_REVISION" ? RefreshCw : Circle;
                      const updating = pendingPlanIds.includes(plan.id);
                      return <li className="planner-day" key={plan.id}>
                        <div className="planner-day-date">
                          <strong>Day {plan.day}</strong>
                          <time dateTime={plan.date.slice(0, 10)}>{new Date(plan.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", timeZone: "UTC" })}</time>
                        </div>
                        <article className="planner-session">
                          <div className={`planner-status ${plan.status.toLowerCase()}`}>
                            <StatusIcon size={15} aria-hidden="true" />
                            <select aria-label={`Status for day ${plan.day}`} value={plan.status} disabled={updating} onChange={(event) => void updatePlan(plan, event.target.value)}>
                              <option value="NOT_STARTED">Not started</option>
                              <option value="IN_PROGRESS">In progress</option>
                              <option value="COMPLETED">Completed</option>
                              <option value="NEEDS_REVISION">Needs revision</option>
                            </select>
                            <ChevronDown size={13} aria-hidden="true" />
                          </div>
                          <div className="planner-session-topics">
                            <div><span>{polityName}</span><h3>{plan.polityTopic}</h3><p>{plan.polityCoverage}</p></div>
                            <div><span>{historyName}</span><h3>{plan.historyTopic}</h3><p>{plan.historyCoverage}</p></div>
                          </div>
                          {plan.practiceTarget && <ul className="planner-practice" aria-label="Practice targets">
                            {plan.practiceTarget.split(/\s+\+\s+/).map((target, index) => (
                              <li key={index}>{index === 0 ? <Clock3 size={13} /> : index === 1 ? <Layers size={13} /> : <Target size={13} />}{target}</li>
                            ))}
                          </ul>}
                        </article>
                      </li>;
                    })}
                  </ol>
                ) : <p className="planner-empty">No plans are scheduled within this date range.</p>}
              </section>
            </>
          ) : (
            <div className="panel table-panel subjects-tracker">
              {selectedSubject && (
                <section className="subject-progress" aria-label="Subject progress">
                  <BookOpen size={24} aria-hidden="true" />
                  <div>
                    <h2>Revision progress</h2>
                    <p>{completedTopics} of {subjectTopics.length} topics completed</p>
                    <progress aria-label="Topics completed" value={completedTopics} max={subjectTopics.length || 1} />
                  </div>
                  <strong>{subjectProgress}%</strong>
                </section>
              )}
              <div className="panel-head">
                <div><h3>Topic tracker</h3><p>{filtered.length} {filtered.length === 1 ? "topic" : "topics"}{query ? " found" : ""}</p></div>
                <div className="search"><Search size={16} /><input aria-label="Search topics" placeholder="Search topics…" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
              </div>
              {topicMessage && <div className={`subject-message ${topicMessage.startsWith("Added ") || topicMessage.startsWith("Updated ") || topicMessage.startsWith("Removed ") ? "success" : "failure"}`}>{topicMessage}</div>}
              <form className="topic-add-form" onSubmit={addTopic}>
                <input aria-label="Topic name" value={newTopicTitle} onChange={(event) => setNewTopicTitle(event.target.value)} maxLength={200} placeholder="New topic name" required />
                <textarea aria-label="Topic coverage" value={newTopicCoverage} onChange={(event) => setNewTopicCoverage(event.target.value)} maxLength={10000} placeholder="Coverage or notes (optional)" rows={2} />
                <button type="submit" className="subject-add-button" disabled={topicBusy || !newTopicTitle.trim()}><Plus size={15} />{topicBusy ? "Saving…" : "Add topic"}</button>
              </form>
              {filtered.map((topic) => (
                <div className="topic-row" key={topic.id}>
                  <div className="topic-no">{String(topic.sourceNo).padStart(2, "0")}</div>
                  {editingTopicId === topic.id ? (
                    <form className="topic-edit-form" onSubmit={(event) => saveTopic(event, topic)}>
                      <input aria-label="Edit topic name" value={topicTitleDraft} onChange={(event) => setTopicTitleDraft(event.target.value)} maxLength={200} required />
                      <textarea aria-label="Edit topic coverage" value={topicCoverageDraft} onChange={(event) => setTopicCoverageDraft(event.target.value)} maxLength={10000} rows={2} />
                      <div className="topic-edit-actions">
                        <button type="submit" className="topic-icon-button save" disabled={topicBusy} aria-label="Save topic"><Save size={15} /></button>
                        <button type="button" className="topic-icon-button" onClick={() => setEditingTopicId(null)} aria-label="Cancel topic edit"><X size={15} /></button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <div className="topic-info"><b>{topic.topic}</b><p>{topic.coverage}</p></div>
                      <select data-status={topic.status} aria-label={`Status for ${topic.topic}`} value={topic.status} onChange={(event) => updateTopic(topic, event.target.value)}>
                        <option value="NOT_STARTED">Not started</option><option value="IN_PROGRESS">In progress</option>
                        <option value="COMPLETED">Completed</option><option value="NEEDS_REVISION">Needs revision</option>
                      </select>
                      <button className="topic-icon-button" onClick={() => { setEditingTopicId(topic.id); setTopicTitleDraft(topic.topic); setTopicCoverageDraft(topic.coverage); setTopicMessage(""); }} aria-label={`Edit ${topic.topic}`}><Pencil size={15} /></button>
                      <button className="topic-icon-button remove" onClick={() => confirmDelete({
                        title: "Delete topic?",
                        description: `"${topic.topic}" will be permanently removed from this subject and any matching rows in connected sheets.`,
                        onConfirm: () => void removeTopic(topic),
                      })} disabled={topicBusy} aria-label={`Remove ${topic.topic}`} title="Remove topic"><Trash2 size={15} /></button>
                    </>
                  )}
                </div>
              ))}
              {!filtered.length && <div className="empty">{selectedSubject && !topics.some((topic) => topic.subject === selectedSubject.key) ? "No topics yet. Add the first topic above." : "No matching topics found."}</div>}
            </div>
          )}
        </section>
        </>}
      </main>
    </div>
  );
}

function NoteContent({ content }: { content: string }) {
  const inline = (text: string) => text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) return <em key={index}>{part.slice(1, -1)}</em>;
    return part;
  });
  const lines = (content || "No note content.").split(/\r?\n/);
  return <div className="saved-note-content">{lines.map((line, index) => {
    if (line.startsWith("> ")) return <blockquote key={index}>{inline(line.slice(2))}</blockquote>;
    return <div key={index}>{line ? inline(line) : <br />}</div>;
  })}</div>;
}

function NotesManager({ api, subjects }: { api: string; subjects: SubjectItem[] }) {
  const confirmDelete = useDeleteConfirmation();
  const [notes, setNotes] = useState<Note[]>([]);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [subject, setSubject] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [subjectFilter, setSubjectFilter] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [history, setHistory] = useState<Record<string, NoteRevision[]>>({});
  const [historyLoadingId, setHistoryLoadingId] = useState<string | null>(null);

  async function loadNotes() {
    const response = await fetch(`${api}/notes`, { credentials: "include" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not load notes.");
    setNotes(result);
    setLoadError("");
  }

  useEffect(() => {
    loadNotes().catch((error) => {
      setLoadError(error instanceof Error ? error.message : "Could not load notes.");
    }).finally(() => setLoading(false));
  }, [api]);

  async function saveNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`${api}/notes${editingId ? `/${editingId}` : ""}`, {
        method: editingId ? "PATCH" : "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, content, subject: subject || null }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save note.");
      if (editingId) {
        setHistory((current) => {
          const next = { ...current };
          delete next[editingId];
          return next;
        });
        setExpandedId((current) => current === editingId ? null : current);
      }
      clearEditor();
      setMessage(editingId ? "Note updated and saved to history." : "Note saved.");
      await loadNotes();
    } catch (saveError) {
      setMessage(saveError instanceof Error ? saveError.message : "Could not save note.");
    } finally {
      setBusy(false);
    }
  }

  async function removeNote(note: Note) {
    setDeletingId(note.id);
    setMessage("");
    try {
      const response = await fetch(`${api}/notes/${note.id}`, { method: "DELETE", credentials: "include" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not remove note.");
      setNotes((current) => current.filter((item) => item.id !== note.id));
      setHistory((current) => {
        const next = { ...current };
        delete next[note.id];
        return next;
      });
      if (editingId === note.id) {
        setEditingId(null);
        setTitle("");
        setContent("");
        setSubject("");
      }
      setMessage("Note and its history removed.");
    } catch (removeError) {
      setMessage(removeError instanceof Error ? removeError.message : "Could not remove note.");
    } finally {
      setDeletingId(null);
    }
  }

  async function toggleHistory(note: Note) {
    if (expandedId === note.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(note.id);
    if (history[note.id]) return;
    setHistoryLoadingId(note.id);
    try {
      const response = await fetch(`${api}/notes/${note.id}/history`, { credentials: "include" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load note history.");
      setHistory((current) => ({ ...current, [note.id]: result }));
    } catch (historyError) {
      setMessage(historyError instanceof Error ? historyError.message : "Could not load note history.");
      setExpandedId(null);
    } finally {
      setHistoryLoadingId(null);
    }
  }

  function clearEditor() {
    setEditingId(null);
    setTitle("");
    setContent("");
    setSubject("");
    setMessage("");
  }

  function insertFormatting(prefix: string, suffix: string, placeholder: string) {
    const editor = editorRef.current;
    if (!editor) return;
    const { selectionStart, selectionEnd } = editor;
    const selected = content.slice(selectionStart, selectionEnd) || placeholder;
    const next = content.slice(0, selectionStart) + prefix + selected + suffix + content.slice(selectionEnd);
    if (next.length > editor.maxLength) return;
    setContent(next);
    requestAnimationFrame(() => {
      editor.focus();
      editor.setSelectionRange(selectionStart + prefix.length, selectionStart + prefix.length + selected.length);
    });
  }

  const filteredNotes = useMemo(
    () => notes.filter((note) =>
      (!subjectFilter || (note.subject ?? ":general") === subjectFilter) &&
      `${note.title} ${note.content} ${note.subject ?? ""}`.toLowerCase().includes(query.trim().toLowerCase())
    ),
    [notes, query, subjectFilter],
  );

  return (
    <div className="notes-manager">
      <section className="panel notes-editor" aria-labelledby="notes-editor-title">
        <div className="notes-panel-heading">
          <span className="notes-panel-icon notes-create-icon">{editingId ? <Pencil /> : <Plus />}</span>
          <div><h2 id="notes-editor-title">{editingId ? "Edit note" : "Create a note"}</h2><p>Keep revision notes and key reminders together.</p></div>
        </div>
        {message && <div className={`subject-message ${message.includes("saved") || message.includes("removed") ? "success" : "failure"}`} role="status">{message}</div>}
        <form className="notes-form" onSubmit={saveNote}>
          <label>Title
            <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} placeholder={"e.g. Fundamental Rights \u2014 quick revision"} required />
          </label>
          <label>Subject
            <span className="notes-subject-picker">
              <BookOpen size={17} aria-hidden="true" />
              <select value={subject} onChange={(event) => setSubject(event.target.value)}>
                <option value="">General notes</option>
                {subjects.map((item) => <option key={item.key} value={item.key}>{item.name}</option>)}
              </select>
            </span>
          </label>
          <div className="notes-content-field">
            <label htmlFor="notes-content">Notes</label>
            <div className="notes-writing-area">
              <div className="notes-format" role="group" aria-label="Markdown shortcuts">
                <button type="button" aria-label="Bold" title="Bold" onClick={() => insertFormatting("**", "**", "bold text")}><Bold /></button>
                <button type="button" aria-label="Italic" title="Italic" onClick={() => insertFormatting("*", "*", "italic text")}><Italic /></button>
                <button type="button" aria-label="Bulleted list" title="Bulleted list" onClick={() => insertFormatting("- ", "", "List item")}><List /></button>
                <button type="button" aria-label="Numbered list" title="Numbered list" onClick={() => insertFormatting("1. ", "", "List item")}><ListOrdered /></button>
                <button type="button" aria-label="Quote" title="Quote" onClick={() => insertFormatting("> ", "", "Quote")}><Quote /></button>
              </div>
              <textarea id="notes-content" ref={editorRef} value={content} onChange={(event) => setContent(event.target.value)} maxLength={20000} rows={6} placeholder="Write your notes..." />
            </div>
          </div>
          <div className="notes-form-actions">
            <button type="submit" className="subject-add-button" disabled={busy || !title.trim()}><Save size={16} />{busy ? "Saving..." : editingId ? "Save changes" : "Save note"}</button>
            <button type="button" className="subject-cancel-button" onClick={clearEditor} disabled={busy}><RotateCcw size={16} />{editingId ? "Cancel edit" : "Clear"}</button>
          </div>
        </form>
      </section>
      <section className="panel notes-list-panel" aria-labelledby="notes-list-title">
        <div className="notes-library-header">
          <div className="notes-panel-heading">
            <span className="notes-panel-icon"><Layers /></span>
            <div><h2 id="notes-list-title">Saved notes</h2><p>{notes.length} {notes.length === 1 ? "note" : "notes"} - Edit history is saved</p></div>
          </div>
          <div className="notes-search-tools">
            <label className="notes-search"><Search size={17} aria-hidden="true" /><input type="search" aria-label="Search notes" placeholder="Search notes..." value={query} onChange={(event) => setQuery(event.target.value)} /></label>
            <button type="button" className="notes-filter" aria-label="Filter by subject" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}><Filter size={17} /></button>
          </div>
        </div>
        {showFilters && <label className="notes-filter-field">Filter by subject
          <select value={subjectFilter} onChange={(event) => setSubjectFilter(event.target.value)}>
            <option value="">All subjects</option>
            <option value=":general">General notes</option>
            {subjects.map((item) => <option key={item.key} value={item.key}>{item.name}</option>)}
          </select>
        </label>}
        {loading ? <p className="notes-list-status" role="status">Loading notes...</p> : loadError ? <p className="notes-list-status" role="alert">{loadError}</p> : filteredNotes.length ? filteredNotes.map((note) => (
          <article className="saved-note" key={note.id}>
            <div className="saved-note-top">
              <div><h4>{note.title}</h4><small>{subjects.find((item) => item.key === note.subject)?.name ?? (note.subject ? label(note.subject) : "General notes")} · Updated {new Date(note.updatedAt).toLocaleString()}</small></div>
              <div className="saved-note-actions">
                <button type="button" className="note-action" disabled={busy} onClick={() => { setEditingId(note.id); setTitle(note.title); setContent(note.content); setSubject(note.subject ?? ""); setMessage(""); }} aria-label={`Edit ${note.title}`}><Pencil size={14} /> Edit</button>
                <button type="button" className="note-action" onClick={() => void toggleHistory(note)} aria-expanded={expandedId === note.id}><Clock3 size={14} /> History ({note._count.revisions})</button>
                <button type="button" className="note-action remove" onClick={() => confirmDelete({
                  title: "Delete note?",
                  description: `"${note.title}" and its saved history will be permanently deleted.`,
                  onConfirm: () => void removeNote(note),
                })} disabled={deletingId !== null} aria-label={`Remove ${note.title}`}><Trash2 size={14} /> Remove</button>
              </div>
            </div>
            <NoteContent content={note.content} />
            {expandedId === note.id && (
              <div className="note-history">
                <b>Saved versions</b>
                {historyLoadingId === note.id ? <div className="loading">Loading history…</div> : (history[note.id] ?? []).map((revision) => (
                  <div className="note-revision" key={revision.id}>
                    <small>{new Date(revision.savedAt).toLocaleString()}</small>
                    <strong>{revision.title}</strong>
                    <p>{revision.content || "No note content."}</p>
                  </div>
                ))}
              </div>
            )}
          </article>
        )) : <div className="notes-empty">
          <div className="notes-empty-art" aria-hidden="true"><BookOpen /></div>
          <h3>{notes.length ? "No matching notes" : "No saved notes yet"}</h3>
          <p>{notes.length ? "Try a different search or subject." : "Create your first note in the editor."}</p>
        </div>}
      </section>
    </div>
  );
}

function StudyTimer({ api, subjects, topics = [], from, to, compact = false, onSaved }: { api: string; subjects: SubjectItem[]; topics?: Topic[]; from?: string; to?: string; compact?: boolean; onSaved?: () => void }) {
  const confirmDelete = useDeleteConfirmation();
  const [minutes, setMinutes] = useState(25);
  const [preset, setPreset] = useState("Pomodoro");
  const [remainingSeconds, setRemainingSeconds] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [selectedSubject, setSelectedSubject] = useState("");
  const [selectedTopic, setSelectedTopic] = useState("");
  const [isBreak, setIsBreak] = useState(false);
  const [stats, setStats] = useState<FocusSummary | null>(null);
  const [loadMessage, setLoadMessage] = useState("");
  const summaryRequest = useRef(0);
  const summaryQuery = useRef("");
  summaryQuery.current = from && to ? `?${new URLSearchParams({ from, to })}` : "";
  const [pendingSeconds, setPendingSeconds] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingSessionId, setDeletingSessionId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const deadline = useRef(0);
  const completionHandled = useRef(false);

  async function loadSessions() {
    const requestId = ++summaryRequest.current;
    try {
      const response = await fetch(`${api}/study-sessions/summary${summaryQuery.current}`, { credentials: "include" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load study sessions.");
      if (requestId === summaryRequest.current) {
        setStats(result);
        setLoadMessage("");
      }
    } catch (error) {
      if (requestId === summaryRequest.current) {
        setLoadMessage(error instanceof Error ? error.message : "Could not load study sessions.");
      }
    }
  }

  useEffect(() => {
    if (compact) return;
    setStats(null);
    setLoadMessage("");
    void loadSessions();
    const refresh = () => {
      if (document.visibilityState === "visible") void loadSessions();
    };
    document.addEventListener("visibilitychange", refresh);
    const interval = window.setInterval(refresh, 60_000);
    return () => {
      summaryRequest.current++;
      document.removeEventListener("visibilitychange", refresh);
      window.clearInterval(interval);
    };
  }, [api, compact, from, to]);

  async function saveSession(durationSeconds: number) {
    if (durationSeconds < 1) return;
    setPendingSeconds(durationSeconds);
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch(`${api}/study-sessions`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ durationSeconds, subject: isBreak ? null : selectedSubject || null, topicId: isBreak ? null : selectedTopic || null, isBreak }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save this study session.");
      setPendingSeconds(null);
      setRemainingSeconds(minutes * 60);
      setMessage(isBreak ? "Break saved." : "Study session saved.");
      if (!compact) void loadSessions();
      onSaved?.();
    } catch (saveError) {
      setMessage(saveError instanceof Error ? saveError.message : "Could not save this study session.");
    } finally {
      setSaving(false);
    }
  }

  async function removeSession(session: StudySession) {
    setDeletingSessionId(session.id);
    setMessage("");
    try {
      const response = await fetch(`${api}/study-sessions/${session.id}`, {
        method: "DELETE",
        credentials: "include",
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not remove this study session.");
      void loadSessions();
      onSaved?.();
      setMessage("Study session removed.");
    } catch (removeError) {
      setMessage(removeError instanceof Error ? removeError.message : "Could not remove this study session.");
    } finally {
      setDeletingSessionId(null);
    }
  }

  useEffect(() => {
    if (!running) return;
    const tick = () => {
      const next = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
      setRemainingSeconds(next);
      if (next === 0 && !completionHandled.current) {
        completionHandled.current = true;
        setRunning(false);
        setHasStarted(false);
        void saveSession(minutes * 60);
      }
    };
    const interval = window.setInterval(tick, 250);
    tick();
    return () => window.clearInterval(interval);
  }, [running, minutes, selectedSubject, selectedTopic, isBreak]);

  const displayTime = `${String(Math.floor(remainingSeconds / 60)).padStart(2, "0")}:${String(remainingSeconds % 60).padStart(2, "0")}`;

  function startOrPause() {
    setMessage("");
    if (running) {
      const next = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
      setRemainingSeconds(next);
      setRunning(false);
      return;
    }
    const next = remainingSeconds || minutes * 60;
    completionHandled.current = false;
    deadline.current = Date.now() + next * 1000;
    setRemainingSeconds(next);
    setHasStarted(true);
    setRunning(true);
  }

  function finishEarly() {
    if (!hasStarted) return;
    completionHandled.current = true;
    const remaining = running ? Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000)) : remainingSeconds;
    const elapsed = minutes * 60 - remaining;
    setRemainingSeconds(minutes * 60);
    setRunning(false);
    setHasStarted(false);
    if (elapsed > 0) void saveSession(elapsed);
    else setMessage("No time recorded. Start the timer when you’re ready.");
  }

  function reset() {
    setRunning(false);
    setHasStarted(false);
    completionHandled.current = false;
    setRemainingSeconds(minutes * 60);
    setMessage("");
  }

  function changeMinutes(value: number) {
    const next = Math.min(180, Math.max(1, Math.trunc(value) || 1));
    setMinutes(next);
    setRemainingSeconds(next * 60);
  }

  if (compact) {
    const locked = running || hasStarted || pendingSeconds !== null;
    return (
      <section className="command-focus">
        <h2><Timer size={19} /> Focus Mode</h2>
        <div className="command-focus-presets">
          {["Pomodoro", "Deep Work", "Custom"].map((name) => (
            <button key={name} className={preset === name ? "selected" : ""} disabled={locked} onClick={() => {
              setPreset(name);
              if (name !== "Custom") changeMinutes(name === "Pomodoro" ? 25 : 50);
            }}>{name}</button>
          ))}
        </div>
        {preset === "Custom" && <label className="command-focus-custom">Minutes <input type="number" min={1} max={180} value={minutes} disabled={locked} onChange={(event) => changeMinutes(Number(event.target.value))} /></label>}
        <div className="command-clock"><strong>{displayTime}</strong><span>Focus</span>
          <button onClick={startOrPause} disabled={saving || pendingSeconds !== null} aria-label={running ? "Pause timer" : "Start timer"}>{running ? <Pause /> : <Play />}</button>
        </div>
        {hasStarted && <button className="command-finish" onClick={finishEarly}>Finish &amp; save</button>}
        {pendingSeconds !== null && !saving && <button className="command-finish" onClick={() => void saveSession(pendingSeconds)}>Retry save</button>}
        {message && <p className="command-focus-message" role="status">{message}</p>}
      </section>
    );
  }

  const goalPercent = stats ? Math.floor(stats.today.focusSeconds / stats.goalSeconds * 100) : 0;
  const focusedMinutes = Math.floor((stats?.today.focusSeconds ?? 0) / 60);
  const locked = hasStarted || pendingSeconds !== null || saving;
  const subjectName = (key: string | null) =>
    subjects.find((subject) => subject.key === key)?.name ?? (key ? label(key) : "General study");

  function selectPreset(name: string) {
    setPreset(name);
    if (name !== "Custom") changeMinutes(name === "Pomodoro" ? 25 : 50);
  }

  return (
    <section className="focus-studio" aria-labelledby="focus-studio-title">
      <div className="studio-header">
        <div>
          <h2 id="focus-studio-title">Focus Studio</h2>
          <p className="studio-tagline">Lock in. Tune out. 📚</p>
          <p className="studio-subtitle">Your space to focus, one session at a time.</p>
        </div>
        <span className="studio-status">{saving ? "Saving" : pendingSeconds !== null ? "Save pending" : running ? (isBreak ? "On a break" : "Focusing") : hasStarted ? "Paused" : isBreak ? "Ready for a break" : "Ready to focus"}</span>
      </div>
      <div className="studio-cards">
        <section className="studio-countdown">
          <h3>{isBreak ? "Break timer" : "Focus session"}</h3>
          <strong role="timer">{displayTime}</strong>
          <progress aria-label="Time remaining" max={minutes * 60} value={remainingSeconds} />
          <p>{isBreak ? "Take a moment to reset" : "Deep work mode"}</p>
          <div className="studio-actions">
            <button type="button" className="studio-start" onClick={startOrPause} disabled={saving || pendingSeconds !== null}>
              {running ? <Pause size={14} /> : <Play size={14} />}
              {running ? "Pause" : hasStarted ? "Resume" : isBreak ? "Start break" : "Start focusing"}
            </button>
            {hasStarted && <>
              <button type="button" onClick={finishEarly}>Finish &amp; save</button>
              <button type="button" onClick={reset} aria-label="Reset timer"><RotateCcw size={14} /></button>
            </>}
          </div>
        </section>
        <section className="studio-goal">
          <h3>Today’s focus</h3>
          <strong>{stats ? `${Math.floor(focusedMinutes / 60)}h ${focusedMinutes % 60}m` : "—"}</strong>
          <p>Your daily goal: {stats ? stats.goalSeconds / 3600 : 5} hours</p>
          <progress aria-label="Daily focus goal" max={100} value={stats ? Math.min(100, goalPercent) : undefined} />
          {stats && <p>{goalPercent}% completed</p>}
        </section>
      </div>
      <div className="studio-settings">
        <label htmlFor="studio-topic">What are you focusing on?</label>
        <div className="studio-picker">
          <BookOpen size={15} aria-hidden="true" />
          <select id="studio-topic" value={selectedTopic ? `topic:${selectedTopic}` : selectedSubject} disabled={locked || isBreak} onChange={(event) => {
            const value = event.target.value;
            setSelectedTopic(value.startsWith("topic:") ? value.slice(6) : "");
            setSelectedSubject(value.startsWith("topic:") ? "" : value);
          }}>
            <option value="">General study</option>
            {subjects.map((subject) => <optgroup key={subject.key} label={subject.name}>
              <option value={subject.key}>{subject.name}</option>
              {topics.filter((topic) => topic.subject === subject.key).map((topic) =>
                <option key={topic.id} value={`topic:${topic.id}`}>{subject.name} — {topic.topic}</option>
              )}
            </optgroup>)}
          </select>
        </div>
        <div className="studio-presets" aria-label="Timer duration presets">
          <button type="button" aria-pressed={preset === "Pomodoro"} disabled={locked} onClick={() => selectPreset("Pomodoro")}>25 min</button>
          <button type="button" aria-pressed={preset === "Deep Work"} disabled={locked} onClick={() => selectPreset("Deep Work")}>50 min</button>
          <button type="button" aria-pressed={preset === "Custom"} disabled={locked} onClick={() => selectPreset("Custom")}>Custom</button>
          {preset === "Custom" && <label className="studio-custom"><input aria-label="Custom timer minutes" type="number" min={1} max={180} value={minutes} disabled={locked} onChange={(event) => changeMinutes(Number(event.target.value))} /> min</label>}
          <button type="button" className="studio-break" aria-pressed={isBreak} disabled={locked} onClick={() => {
            setIsBreak(!isBreak);
            setPreset(isBreak ? "Pomodoro" : "Custom");
            changeMinutes(isBreak ? 25 : 5);
          }}>Break mode</button>
        </div>
        {message && <p className="studio-message" role="status">{message}</p>}
        {pendingSeconds !== null && !saving && <button type="button" className="studio-retry" onClick={() => void saveSession(pendingSeconds)}>Retry saving session</button>}
        {loadMessage && <p className="studio-message" role="status">{loadMessage} <button type="button" className="studio-retry" onClick={() => void loadSessions()}>Refresh</button></p>}
      </div>
      <dl className="studio-stats" aria-label="Today’s session totals">
        <div><dt>Sessions</dt><dd>{stats ? String(stats.today.sessions).padStart(2, "0") : "—"}</dd></div>
        <div><dt>Focused</dt><dd>{stats ? `${focusedMinutes}m` : "—"}</dd></div>
        <div><dt>Breaks</dt><dd>{stats ? String(stats.today.breaks).padStart(2, "0") : "—"}</dd></div>
      </dl>
      <section className="studio-history">
        <h3 id="focus-session-history">Recent focus sessions</h3>
        {stats?.sessions.length ? <ul>{stats.sessions.map((session) => (
          <li key={session.id}>
            <span>{session.topic ? <>{session.topic}<small>{subjectName(session.subject)}</small></> : subjectName(session.subject)}</span>
            <time dateTime={session.completedAt} title={new Date(session.completedAt).toLocaleString()}>
              {session.durationSeconds < 60 ? `${session.durationSeconds} sec` : `${Math.floor(session.durationSeconds / 60)} min`}
            </time>
            <button type="button" onClick={() => confirmDelete({
              title: "Delete study session?",
              description: "This saved study session will be permanently removed from your study history.",
              onConfirm: () => void removeSession(session),
            })} disabled={deletingSessionId !== null} aria-label={`Remove session: ${session.topic ?? subjectName(session.subject)}`}>
              <Trash2 size={14} />
            </button>
          </li>
        ))}</ul> : stats && <p>No completed focus sessions in this date range.</p>}
      </section>
    </section>
  );
}

function Stat({ icon, title, value, sub }: any) {
  return <div className="stat"><div className="stat-top"><span>{icon}</span><small>{title}</small></div><strong>{value}</strong><p>{sub}</p></div>;
}

function Progress({ label: progressLabel, done, total }: any) {
  const percentage = total ? Math.round((done / total) * 100) : 0;
  return (
    <div className="progress-block">
      <div><b>{progressLabel}</b><span>{done}/{total} · {percentage}%</span></div>
      <div className="bar"><i style={{ width: `${percentage}%` }} /></div>
    </div>
  );
}
