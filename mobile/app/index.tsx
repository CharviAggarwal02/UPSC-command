import { createThemedStyles, usePalette } from "../theme";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AccessibilityInfo,
  Animated,
  Keyboard,
  Linking,
  Modal,
  NativeModules,
  Platform,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { Stack } from "expo-router";
import Constants from "expo-constants";
import MobileDashboard from "../components/MobileDashboard";
import ProfileModal from "../components/ProfileModal";
import StudyMusic from "../components/StudyMusic";
import { clearSession, readSession, saveSession } from "../sessionStorage";

const localApi = "http://localhost:4002/api";
function metroApi() {
  if (!__DEV__ || Platform.OS === "web") return null;
  const sourceCode = NativeModules.SourceCode;
  const bundle = sourceCode?.getConstants?.()?.scriptURL ?? sourceCode?.scriptURL;
  const host = Constants.expoConfig?.hostUri;
  try {
    const source = bundle && /^https?:\/\//.test(bundle) ? bundle : host && `http://${host}`;
    return source ? `${new URL(source).origin}/api` : null;
  } catch {
    return null;
  }
}

const API = (Platform.OS === "web"
  ? process.env.EXPO_PUBLIC_WEB_API_URL || localApi
  : metroApi() || process.env.EXPO_PUBLIC_API_URL || localApi).replace(/\/$/, "");
const workspaceSections = ["Dashboard", "Timer", "Resources", "Notes", "Subjects", "Tasks"] as const;
type WorkspaceSection = typeof workspaceSections[number];

type Task = { id: string; title: string; status: string; subject?: string | null; dueDate?: string | null; notes?: string | null };
type SubjectItem = { id: string; key: string; name: string; isSystem: boolean; progress?: { total: number; completed: number } };
type Topic = { id: string; subject: string; sourceNo: number; topic: string; coverage: string; status: string };
const topicStatuses = [
  { value: "NOT_STARTED", label: "Not started", background: "#f3eff8", color: "#594b6c" },
  { value: "IN_PROGRESS", label: "In progress", background: "#efe6fd", color: "#59358d" },
  { value: "COMPLETED", label: "Completed", background: "#e9f6ee", color: "#235f42" },
  { value: "NEEDS_REVISION", label: "Needs revision", background: "#fff1dc", color: "#784806" },
];
type StudySession = { id: string; subject: string | null; durationSeconds: number; completedAt: string };
type Note = { id: string; subject: string | null; title: string; content: string; createdAt: string; updatedAt: string; _count: { revisions: number } };
type NoteRevision = { id: string; subject: string | null; title: string; content: string; savedAt: string };

export default function Home() {
  const styles = useStyles();
  const palette = usePalette();
  const { width: screenWidth } = useWindowDimensions();
  const workspaceScroll = useRef<ScrollView>(null);
  const [activeSection, setActiveSection] = useState<WorkspaceSection>("Dashboard");
  const [menuOpen, setMenuOpen] = useState(false);
  const switchProgress = useRef(new Animated.Value(1)).current;
  const reduceMotion = useRef(true);
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (mounted) reduceMotion.current = value;
    }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", value => {
      reduceMotion.current = value;
    });
    return () => { mounted = false; subscription.remove(); switchProgress.stopAnimation(); };
  }, [switchProgress]);
  const [examName, setExamName] = useState("");
  const [accountEmail, setAccountEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const updateHeader = useCallback((user: { firstName: string | null; email: string; examName: string }) => {
    setAccountEmail(user.email);
    setExamName(user.examName);
    setDisplayName(user.firstName?.trim() || user.email.split("@")[0]);
  }, []);
  const [registrationProfile, setRegistrationProfile] = useState({ firstName: "", lastName: "", contactNumber: "", examPreparation: "" });
  const workspaceTitle = examName ? `${examName} Command` : "Preparation Command";
  const signupExam = registrationProfile.examPreparation.trim().replace(/\s+/g, " ").toUpperCase();
  const [profileOpen, setProfileOpen] = useState(false);
  const [data, setData] = useState<any>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [studySessions, setStudySessions] = useState<StudySession[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [selectedSubject, setSelectedSubject] = useState("");
  const [timerSubject, setTimerSubject] = useState("");
  const [subjectTopics, setSubjectTopics] = useState<Topic[]>([]);
  const [loadedSubject, setLoadedSubject] = useState("");
  const [topicSearch, setTopicSearch] = useState("");
  const [statusTopicId, setStatusTopicId] = useState<string | null>(null);
  const [subjectName, setSubjectName] = useState("");
  const [subjectDraft, setSubjectDraft] = useState("");
  const [editingSubjectKey, setEditingSubjectKey] = useState<string | null>(null);
  const [subjectsExpanded, setSubjectsExpanded] = useState(true);
  const [musicExpanded, setMusicExpanded] = useState(false);
  const [subjectMessage, setSubjectMessage] = useState("");
  const [subjectBusy, setSubjectBusy] = useState(false);
  const [topicsLoading, setTopicsLoading] = useState(false);
  const [newTopicTitle, setNewTopicTitle] = useState("");
  const [newTopicCoverage, setNewTopicCoverage] = useState("");
  const [editingTopicId, setEditingTopicId] = useState<string | null>(null);
  const [topicTitleDraft, setTopicTitleDraft] = useState("");
  const [topicCoverageDraft, setTopicCoverageDraft] = useState("");
  const [topicMessage, setTopicMessage] = useState("");
  const [topicBusy, setTopicBusy] = useState(false);
  const [err, setErr] = useState("");
  const [title, setTitle] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [signingUp, setSigningUp] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [authChecking, setAuthChecking] = useState(true);
  const [loginError, setLoginError] = useState("");
  const [syncMsg, setSyncMsg] = useState("Checking sync…");
  const [timerMinutes, setTimerMinutes] = useState(25);
  const [timerRemaining, setTimerRemaining] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerStarted, setTimerStarted] = useState(false);
  const [sessionMessage, setSessionMessage] = useState("");
  const [pendingSessionSeconds, setPendingSessionSeconds] = useState<number | null>(null);
  const [savingSession, setSavingSession] = useState(false);
  const [deletingSessionId, setDeletingSessionId] = useState<string | null>(null);
  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");
  const [noteSubject, setNoteSubject] = useState("");
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteMessage, setNoteMessage] = useState("");
  const [noteBusy, setNoteBusy] = useState(false);
  const [deletingNoteId, setDeletingNoteId] = useState<string | null>(null);
  const [expandedNoteId, setExpandedNoteId] = useState<string | null>(null);
  const [noteHistory, setNoteHistory] = useState<Record<string, NoteRevision[]>>({});
  const [noteHistoryLoadingId, setNoteHistoryLoadingId] = useState<string | null>(null);
  const timerDeadline = useRef(0);
  const timerCompletionHandled = useRef(false);

  const load = useCallback(async (sessionToken: string) => {
    try {
      const headers = { Authorization: `Bearer ${sessionToken}` };
      const [dashboardResponse, tasksResponse, statusResponse, subjectsResponse, sessionsResponse, notesResponse] = await Promise.all([
        fetch(`${API}/dashboard`, { headers }),
        fetch(`${API}/tasks`, { headers }),
        fetch(`${API}/sync/status`, { headers }),
        fetch(`${API}/subjects`, { headers }),
        fetch(`${API}/study-sessions`, { headers }),
        fetch(`${API}/notes`, { headers }),
      ]);
      if ([dashboardResponse, tasksResponse, statusResponse, subjectsResponse, sessionsResponse, notesResponse].some((response) => response.status === 401)) {
        await clearSession();
        setToken(null);
        setProfileOpen(false);
      setExamName("");
      setData(null);
        setTimerRunning(false);
        setTimerStarted(false);
        setStudySessions([]);
        setNotes([]);
        setNoteHistory({});
        setExpandedNoteId(null);
        setEditingNoteId(null);
        setNoteTitle("");
        setNoteContent("");
        setNoteSubject("");
        setErr("Your session expired. Sign in again.");
        return;
      }
      if (!dashboardResponse.ok || !tasksResponse.ok || !statusResponse.ok || !subjectsResponse.ok || !sessionsResponse.ok || !notesResponse.ok) throw new Error("API unavailable");
      setData(await dashboardResponse.json());
      setTasks(await tasksResponse.json());
      const status = await statusResponse.json();
      const subjectList: SubjectItem[] = await subjectsResponse.json();
      setSubjects(subjectList);
      setStudySessions(await sessionsResponse.json());
      setNotes(await notesResponse.json());
      setSelectedSubject((current) => subjectList.some((subject) => subject.key === current) ? current : subjectList[0]?.key ?? "");
      setSyncMsg(status.configured && status.sheetCount > 0 ? "Google Sheets sync connected" : "Google Sheets sync needs setup");
      setErr("");
    } catch {
      setErr("Cannot reach API. Set EXPO_PUBLIC_API_URL to your computer's LAN IP and start the API.");
    } finally {
      setRefreshing(false);
    }
  }, []);

  const saveStudySession = useCallback(async (durationSeconds: number) => {
    if (!token || durationSeconds < 1) return;
    setPendingSessionSeconds(durationSeconds);
    setSavingSession(true);
    setSessionMessage("");
    try {
      const response = await fetch(`${API}/study-sessions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ durationSeconds, subject: timerSubject || null }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save this study session.");
      setStudySessions((current) => [result, ...current].slice(0, 50));
      setPendingSessionSeconds(null);
      setSessionMessage("Study session saved.");
    } catch (failure) {
      setSessionMessage(failure instanceof Error ? failure.message : "Could not save this study session.");
    } finally {
      setSavingSession(false);
    }
  }, [token, timerSubject]);

  const removeStudySession = (session: StudySession) => {
    if (!token) return;
    Alert.alert("Remove saved time?", "This study session will be permanently removed.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          setDeletingSessionId(session.id);
          setSessionMessage("");
          try {
            const response = await fetch(`${API}/study-sessions/${session.id}`, {
              method: "DELETE",
              headers: { Authorization: `Bearer ${token}` },
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || "Could not remove this study session.");
            setStudySessions((current) => current.filter((item) => item.id !== session.id));
            setSessionMessage("Study session removed.");
          } catch (failure) {
            setSessionMessage(failure instanceof Error ? failure.message : "Could not remove this study session.");
          } finally {
            setDeletingSessionId(null);
          }
        },
      },
    ]);
  };

  const saveNote = async () => {
    if (!token || !noteTitle.trim()) return;
    setNoteBusy(true);
    setNoteMessage("");
    try {
      const response = await fetch(`${API}/notes${editingNoteId ? `/${editingNoteId}` : ""}`, {
        method: editingNoteId ? "PATCH" : "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ title: noteTitle, content: noteContent, subject: noteSubject || null }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save note.");
      const savedNote: Note = result;
      setNotes((current) => editingNoteId
        ? current.map((note) => note.id === savedNote.id ? savedNote : note).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        : [savedNote, ...current]);
      setEditingNoteId(null);
      setNoteTitle("");
      setNoteContent("");
      setNoteSubject("");
      setNoteMessage(editingNoteId ? "Note updated and saved to history." : "Note saved.");
    } catch (failure) {
      setNoteMessage(failure instanceof Error ? failure.message : "Could not save note.");
    } finally {
      setNoteBusy(false);
    }
  };

  const editNote = (note: Note) => {
    setEditingNoteId(note.id);
    setNoteTitle(note.title);
    setNoteContent(note.content);
    setNoteSubject(note.subject ?? "");
    setNoteMessage("");
  };

  const removeNote = (note: Note) => {
    if (!token) return;
    Alert.alert("Remove note?", `Permanently remove "${note.title}" and its saved history?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          setDeletingNoteId(note.id);
          setNoteMessage("");
          try {
            const response = await fetch(`${API}/notes/${note.id}`, {
              method: "DELETE",
              headers: { Authorization: `Bearer ${token}` },
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || "Could not remove note.");
            setNotes((current) => current.filter((item) => item.id !== note.id));
            setNoteHistory((current) => {
              const next = { ...current };
              delete next[note.id];
              return next;
            });
            if (editingNoteId === note.id) {
              setEditingNoteId(null);
              setNoteTitle("");
              setNoteContent("");
              setNoteSubject("");
            }
            setNoteMessage("Note and its history removed.");
          } catch (failure) {
            setNoteMessage(failure instanceof Error ? failure.message : "Could not remove note.");
          } finally {
            setDeletingNoteId(null);
          }
        },
      },
    ]);
  };

  const toggleNoteHistory = async (note: Note) => {
    if (expandedNoteId === note.id) {
      setExpandedNoteId(null);
      return;
    }
    setExpandedNoteId(note.id);
    if (noteHistory[note.id]) return;
    if (!token) return;
    setNoteHistoryLoadingId(note.id);
    setNoteMessage("");
    try {
      const response = await fetch(`${API}/notes/${note.id}/history`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load note history.");
      setNoteHistory((current) => ({ ...current, [note.id]: result }));
    } catch (failure) {
      setExpandedNoteId(null);
      setNoteMessage(failure instanceof Error ? failure.message : "Could not load note history.");
    } finally {
      setNoteHistoryLoadingId(null);
    }
  };

  useEffect(() => {
    if (!timerRunning) return;
    const tick = () => {
      const next = Math.max(0, Math.ceil((timerDeadline.current - Date.now()) / 1000));
      setTimerRemaining(next);
      if (next === 0 && !timerCompletionHandled.current) {
        timerCompletionHandled.current = true;
        setTimerRunning(false);
        setTimerStarted(false);
        void saveStudySession(timerMinutes * 60);
      }
    };
    const interval = setInterval(tick, 250);
    tick();
    return () => clearInterval(interval);
  }, [timerRunning, timerMinutes, saveStudySession]);

  const todayStudySeconds = studySessions
    .filter((session) => new Date(session.completedAt).toDateString() === new Date().toDateString())
    .reduce((total, session) => total + session.durationSeconds, 0);

  const currentSubject = subjects.find((subject) => subject.key === selectedSubject);
  const currentTopics = loadedSubject === selectedSubject ? subjectTopics : [];
  const visibleTopics = currentTopics.filter((topic) => `${topic.topic} ${topic.coverage}`.toLowerCase().includes(topicSearch.trim().toLowerCase()));
  const progress = loadedSubject === selectedSubject
    ? { total: currentTopics.length, completed: currentTopics.filter((topic) => topic.status === "COMPLETED").length }
    : currentSubject?.progress;
  const completion = progress?.total ? Math.round(100 * progress.completed / progress.total) : 0;

  useEffect(() => {
    setTopicSearch("");
    setStatusTopicId(null);
    setEditingTopicId(null);
    setTopicMessage("");
  }, [selectedSubject]);

  useEffect(() => {
    setLoadedSubject("");
    if (!token || !selectedSubject) {
      setSubjectTopics([]);
      return;
    }
    let active = true;
    setTopicsLoading(true);
    fetch(`${API}/topics?subject=${encodeURIComponent(selectedSubject)}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (response) => {
        if (response.status === 401) {
          await clearSession();
          if (active) {
            setToken(null);
            setErr("Your session expired. Sign in again.");
          }
          return [];
        }
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not load subject topics.");
        return result as Topic[];
      })
      .then((result) => {
        if (active) {
          setSubjectTopics(result);
          setLoadedSubject(selectedSubject);
        }
      })
      .catch((failure) => {
        if (active) setSubjectMessage(failure instanceof Error ? failure.message : "Could not load subject topics.");
      })
      .finally(() => {
        if (active) setTopicsLoading(false);
      });
    return () => { active = false; };
  }, [token, selectedSubject, data]);

  const addSubject = async () => {
    if (!token || !subjectName.trim()) return;
    setSubjectBusy(true);
    setSubjectMessage("");
    try {
      const response = await fetch(`${API}/subjects`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ name: subjectName }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not add subject.");
      setSubjects((current) => [...current, result].sort((a, b) => a.name.localeCompare(b.name)));
      setSubjectName("");
      setSelectedSubject(result.key);
      setSubjectMessage(`Added ${result.name}.`);
    } catch (failure) {
      setSubjectMessage(failure instanceof Error ? failure.message : "Could not add subject.");
    } finally {
      setSubjectBusy(false);
    }
  };

  const renameSubject = async (key: string) => {
    if (!token || !subjectDraft.trim()) return;
    setSubjectBusy(true);
    setSubjectMessage("");
    try {
      const response = await fetch(`${API}/subjects/${encodeURIComponent(key)}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ name: subjectDraft }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update subject.");
      setSubjects((current) => current.map((subject) => subject.key === key ? { ...subject, ...result } : subject)
        .sort((a, b) => a.name.localeCompare(b.name)));
      setEditingSubjectKey(null);
      setSubjectMessage(`Updated subject to ${result.name}.`);
    } catch (failure) {
      setSubjectMessage(failure instanceof Error ? failure.message : "Could not update subject.");
    } finally {
      setSubjectBusy(false);
    }
  };

  const addTopic = async () => {
    if (!token || !selectedSubject || !newTopicTitle.trim()) return;
    setTopicBusy(true);
    setTopicMessage("");
    try {
      const response = await fetch(`${API}/topics`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ subject: selectedSubject, topic: newTopicTitle, coverage: newTopicCoverage }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not add topic.");
      setSubjectTopics((current) => [...current, result.item].sort((a, b) => a.sourceNo - b.sourceNo));
      setNewTopicTitle("");
      setNewTopicCoverage("");
      setSyncMsg(result.sync?.synced ? "Topic saved and synced to Google Sheets" : `Topic saved; Sheets sync: ${result.sync?.message || "pending setup"}`);
    } catch (failure) {
      setTopicMessage(failure instanceof Error ? failure.message : "Could not add topic.");
    } finally {
      setTopicBusy(false);
    }
  };

  const saveTopic = async (topic: Topic, changes: { topic: string; coverage: string } | { status: string }) => {
    if (!token) return;
    setTopicBusy(true);
    setTopicMessage("");
    try {
      const response = await fetch(`${API}/topics/${topic.id}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(changes),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not edit topic.");
      setSubjectTopics((current) => current.map((item) => item.id === topic.id ? result.item : item));
      setEditingTopicId(null);
      setStatusTopicId(null);
      setSyncMsg(result.sync?.synced ? "Topic updated in Google Sheets" : `Topic updated; Sheets sync: ${result.sync?.message || "not configured"}`);
    } catch (failure) {
      setTopicMessage(failure instanceof Error ? failure.message : "Could not edit topic.");
    } finally {
      setTopicBusy(false);
    }
  };

  const removeTopic = async (topic: Topic) => {
    if (!token) return;
    setTopicBusy(true);
    setTopicMessage("");
    try {
      const response = await fetch(`${API}/topics/${topic.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not remove topic.");
      setSubjectTopics((current) => current.filter((item) => item.id !== topic.id));
      setSyncMsg(result.sync?.synced
        ? "Topic removed and synced to Google Sheets"
        : `Topic removed; Sheets sync: ${result.sync?.message || "not configured"}`);
    } catch (failure) {
      setTopicMessage(failure instanceof Error ? failure.message : "Could not remove topic.");
    } finally {
      setTopicBusy(false);
    }
  };

  const confirmRemoveTopic = (topic: Topic) => {
    Alert.alert(
      "Remove topic?",
      `Permanently remove "${topic.topic}" from this subject?`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Remove", style: "destructive", onPress: () => { void removeTopic(topic); } },
      ],
    );
  };

  useEffect(() => {
    let active = true;
    readSession()
      .then((savedToken) => {
        if (active) setToken(savedToken);
      })
      .catch(() => {
        if (active) setErr("Could not read the saved sign-in session.");
      })
      .finally(() => {
        if (active) setAuthChecking(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (token) load(token);
    else {
      setActiveSection("Dashboard");
      setDisplayName("");
      setAccountEmail("");
      setMenuOpen(false);
      setData(null);
      setTasks([]);
      setNotes([]);
      setNoteHistory({});
      setExpandedNoteId(null);
      setEditingNoteId(null);
      setNoteTitle("");
      setNoteContent("");
      setNoteSubject("");
      setSubjects([]);
      setSelectedSubject("");
      setTimerSubject("");
    }
  }, [token, load]);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    fetch(`${API}/auth/me`, { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) return;
        const { user } = await response.json();
        if (!controller.signal.aborted) updateHeader(user);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [token, updateHeader]);

  const login = async () => {
    setBusy(true);
    setLoginError("");
    try {
      if (signingUp && password !== confirmPassword) throw new Error("Passwords do not match.");
      if (signingUp && password.length < 12) throw new Error("Password must be at least 12 characters.");
      if (signingUp && Object.values(registrationProfile).some((field) => !field.trim())) {
        throw new Error("Enter your first name, last name, contact number, and exam.");
      }
      const response = await fetch(`${API}/auth/${signingUp ? "register" : "login"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, client: "mobile", ...(signingUp && { profile: registrationProfile }) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to sign in.");
      await saveSession(result.token);
      setPassword("");
      setConfirmPassword("");
      updateHeader(result.user);
      setRegistrationProfile({ firstName: "", lastName: "", contactNumber: "", examPreparation: "" });
      setToken(result.token);
    } catch (loginFailure) {
      setLoginError(loginFailure instanceof TypeError
        ? "Could not reach the login server. Reopen this project in Expo Go and try again."
        : loginFailure instanceof Error ? loginFailure.message : "Unable to sign in.");
    } finally {
      setBusy(false);
    }
  };

  const logout = async () => {
    if (token) {
      try {
        const response = await fetch(`${API}/auth/logout`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
        if (!response.ok) setErr("Could not invalidate the server session; it will expire automatically.");
      } catch {
        setErr("Could not reach the server to sign out; the local session was cleared.");
      } finally {
        await clearSession();
        setToken(null);
        setTimerRunning(false);
        setTimerStarted(false);
        setPendingSessionSeconds(null);
        setStudySessions([]);
        setNotes([]);
        setNoteHistory({});
        setExpandedNoteId(null);
        setEditingNoteId(null);
        setNoteTitle("");
        setNoteContent("");
        setNoteSubject("");
      }
    }
  };

  const addTask = async () => {
    if (!title.trim() || !token) return;
    setBusy(true);
    try {
      const response = await fetch(`${API}/tasks`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim() }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not add task");
      setTitle("");
      setSyncMsg(result.sync?.synced ? "Saved and synced to Google Sheets" : `Saved to app; Sheets sync: ${result.sync?.message || "pending setup"}`);
      await load(token);
    } catch (failure) {
      setSyncMsg(failure instanceof Error ? failure.message : "Could not save task");
    } finally {
      setBusy(false);
    }
  };

  const updateTask = async (task: Task, status: string) => {
    if (!token) return;
    try {
      const response = await fetch(`${API}/tasks/${task.id}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Update failed");
      setSyncMsg(result.sync?.synced ? "Task updated in Google Sheets" : `Saved locally; Sheets sync: ${result.sync?.message || "not configured"}`);
      await load(token);
    } catch (failure) {
      setSyncMsg(failure instanceof Error ? failure.message : "Update failed");
    }
  };

  const toggleStudyTimer = () => {
    setSessionMessage("");
    if (timerRunning) {
      const next = Math.max(0, Math.ceil((timerDeadline.current - Date.now()) / 1000));
      setTimerRemaining(next);
      setTimerRunning(false);
      return;
    }
    const next = timerRemaining || timerMinutes * 60;
    timerCompletionHandled.current = false;
    timerDeadline.current = Date.now() + next * 1000;
    setTimerRemaining(next);
    setTimerStarted(true);
    setTimerRunning(true);
  };

  const finishStudyTimer = () => {
    if (!timerStarted) return;
    const elapsed = timerMinutes * 60 - timerRemaining;
    setTimerRunning(false);
    setTimerStarted(false);
    if (elapsed > 0) void saveStudySession(elapsed);
    else setSessionMessage("No time recorded. Start the timer when you’re ready.");
  };

  const resetStudyTimer = () => {
    setTimerRunning(false);
    setTimerStarted(false);
    timerCompletionHandled.current = false;
    setTimerRemaining(timerMinutes * 60);
    setSessionMessage("");
  };

  const changeTimerMinutes = (value: string) => {
    const parsed = Number.parseInt(value, 10);
    const next = Math.min(180, Math.max(1, Number.isNaN(parsed) ? 1 : parsed));
    setTimerMinutes(next);
    setTimerRemaining(next * 60);
  };

  if (authChecking) return <View style={styles.center}><ActivityIndicator color="#7952bb" /></View>;

  if (!token) {
    return (
      <ScrollView contentContainerStyle={styles.loginPage} keyboardShouldPersistTaps="handled">
        <View style={styles.brandMark}><Text style={styles.brandMarkText}>U</Text></View>
        <Text style={styles.kicker}>PREPARATION OS</Text>
        <Text style={styles.loginTitle}>{signingUp ? (signupExam ? `Create your ${signupExam} account` : "Create your account") : "Preparation Command"}</Text>
        <Text style={styles.sub}>{signingUp ? "Get your own private revision tracker." : "Sign in to continue your preparation."}</Text>
        <View style={styles.loginCard}>
          <Text style={styles.label}>EMAIL ADDRESS</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            placeholder="you@example.com"
            placeholderTextColor={palette.placeholder}
            style={styles.input}
          />
          <Text style={[styles.label, styles.passwordLabel]}>PASSWORD{signingUp ? " (12+ CHARACTERS)" : ""}</Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            autoComplete={signingUp ? "new-password" : "password"}
            secureTextEntry
            onSubmitEditing={login}
            placeholder="Enter your password"
            placeholderTextColor={palette.placeholder}
            style={styles.input}
          />
          {signingUp && (
            <>
              <Text style={[styles.label, styles.passwordLabel]}>CONFIRM PASSWORD</Text>
              <TextInput
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                autoComplete="new-password"
                secureTextEntry
                onSubmitEditing={login}
                placeholder="Re-enter your password"
                placeholderTextColor={palette.placeholder}
                style={styles.input}
              />
            </>
          )}
          {signingUp && ([
            ["firstName", "First name", 80],
            ["lastName", "Last name", 80],
            ["contactNumber", "Contact number", 30],
            ["examPreparation", "Which exam are you preparing for?", 500],
          ] as const).map(([key, label, maxLength]) => (
            <View key={key}>
              <Text style={[styles.label, styles.passwordLabel]}>{label}</Text>
              <TextInput
                accessibilityLabel={label}
                value={registrationProfile[key]}
                onChangeText={(value) => setRegistrationProfile((current) => ({ ...current, [key]: value }))}
                keyboardType={key === "contactNumber" ? "phone-pad" : "default"}
                maxLength={maxLength}
                placeholder={key === "examPreparation" ? "e.g. NEET, UPSC, or JEE" : label}
                placeholderTextColor={palette.placeholder}
                style={styles.input}
              />
            </View>
          ))}
          {loginError ? <Text style={styles.error}>{loginError}</Text> : null}
          <Pressable onPress={login} disabled={busy || !email || !password || (signingUp && !confirmPassword)} style={[styles.button, (busy || !email || !password || (signingUp && !confirmPassword)) && styles.disabled]}>
            <Text style={styles.buttonText}>{busy ? (signingUp ? "Creating account…" : "Signing in…") : (signingUp ? "Create account" : "Sign in")}</Text>
          </Pressable>
          <Pressable onPress={() => { setSigningUp((current) => !current); setLoginError(""); }} style={styles.modeToggle}>
            <Text style={styles.loginHelp}>{signingUp ? "Already have an account? " : "New here? "}<Text style={styles.modeToggleText}>{signingUp ? "Sign in" : "Create account"}</Text></Text>
          </Pressable>
        </View>
        {err ? <Text style={styles.error}>{err}</Text> : null}
      </ScrollView>
    );
  }

  if (err && !data) return <View style={styles.center}><Text style={styles.error}>{err}</Text><Pressable onPress={() => load(token)}><Text style={styles.retry}>Retry</Text></Pressable></View>;

  return (
    <View style={styles.page}>
    <Stack.Screen options={{
      title: activeSection,
      headerTitleAlign: "left",
      headerRight: displayName ? () => (
        <Pressable accessibilityRole="button" accessibilityLabel={`Open profile for ${displayName}`} onPress={() => setProfileOpen(true)}
          style={({ pressed }) => [styles.headerProfile, { maxWidth: Math.min(220, screenWidth * 0.42), opacity: pressed ? 0.8 : 1 }]}>
          <Text numberOfLines={1} ellipsizeMode="tail" style={styles.headerName}>{displayName}</Text>
          <View style={styles.headerAvatar}><Text style={styles.headerInitial}>{Array.from(displayName)[0]?.toLocaleUpperCase()}</Text></View>
        </Pressable>
      ) : undefined,
      headerLeft: data ? () => (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open workspace menu"
          accessibilityState={{ expanded: menuOpen }}
          onPress={() => { Keyboard.dismiss(); setMenuOpen(true); }}
          style={styles.menuTrigger}
        >
          <Text style={[styles.menuTriggerIcon, { color: palette.headerText }]} accessible={false}>☰</Text>
        </Pressable>
      ) : undefined,
    }} />
    {!!data && (
      <Modal transparent animationType="fade" visible={menuOpen} onRequestClose={() => setMenuOpen(false)}>
        <View style={styles.menuOverlay}>
          <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={() => setMenuOpen(false)} />
          <View style={styles.menuDrawer} accessibilityViewIsModal>
            <View style={styles.menuHeading}>
              <Text accessibilityRole="header" style={styles.menuTitle}>Workspace</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Close workspace menu" onPress={() => setMenuOpen(false)} style={styles.menuClose}>
                <Text style={styles.menuTriggerIcon} accessible={false}>×</Text>
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.menuItems}>
              {workspaceSections.map((section) => (
                <Pressable
                  key={section}
                  accessibilityRole="button"
                  accessibilityState={{ selected: section === activeSection }}
                  style={[styles.menuItem, section === activeSection && styles.menuItemActive]}
                  onPress={() => {
                    setMenuOpen(false);
                    if (section === "Resources") {
                      void Linking.openURL(API + "/resources/textbooks").catch(() => Alert.alert("Resources", "Could not open the textbooks."));
                      return;
                    }
                    setActiveSection(section);
                    workspaceScroll.current?.scrollTo({ y: 0, animated: false });
                    if (!reduceMotion.current && section !== activeSection) {
                      switchProgress.setValue(0);
                      Animated.timing(switchProgress, {
                        toValue: 1, duration: 320, useNativeDriver: Platform.OS !== "web",
                      }).start();
                    }
                  }}
                >
                  <Text style={[styles.menuItemText, section === activeSection && styles.menuItemTextActive]}>{section}</Text>
                </Pressable>
              ))}
              <View style={styles.menuAccountActions}>
                <Pressable accessibilityRole="button" style={styles.menuItem} onPress={() => { setMenuOpen(false); setProfileOpen(true); }}>
                  <Text style={styles.menuItemText}>Profile</Text>
                </Pressable>
                <Pressable accessibilityRole="button" style={styles.menuItem} onPress={() => { setMenuOpen(false); void logout(); }}>
                  <Text style={styles.menuItemText}>Sign out</Text>
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    )}
    <Animated.View style={{ flex: 1, opacity: switchProgress.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }), transform: [{ translateX: switchProgress.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }] }}>
    <ScrollView
      ref={workspaceScroll}
      style={styles.page}
      contentContainerStyle={[styles.content, activeSection === "Dashboard" && { paddingHorizontal: 14, paddingTop: 12 }]}
      removeClippedSubviews={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { if (topicBusy) return; setRefreshing(true); load(token); }} />}
    >
      {activeSection !== "Dashboard" && <View style={styles.header}>
        <View style={{ flex: 1 }}><Text style={styles.kicker}>YOUR PREPARATION, IN ONE PLACE</Text><Text style={styles.title}>{workspaceTitle}</Text><Text style={styles.sub}>Track. Revise. Improve.</Text></View>
      </View>}
      {profileOpen && <ProfileModal api={API} token={token} onClose={() => setProfileOpen(false)} onSaved={updateHeader} />}
      {!!err && <Text style={styles.error}>{err}</Text>}
      {!data ? (!err && <ActivityIndicator color="#7952bb" />) : (
        <>
          {activeSection === "Dashboard" && <>
            <MobileDashboard api={API} token={token} accountEmail={accountEmail} name={displayName} exam={examName} summary={data} subjects={subjects} tasks={tasks} navigate={setActiveSection} openProfile={() => setProfileOpen(true)} openSubject={(key) => { setSelectedSubject(key); setActiveSection("Subjects"); }} />
            <Pressable style={styles.musicCard} accessibilityRole="button" accessibilityState={{ expanded: musicExpanded }} onPress={() => setMusicExpanded(true)}>
              <Text style={styles.musicCardIcon} accessible={false}>♪</Text>
              <View style={styles.musicCardHeading}>
                <Text style={styles.musicCardTitle}>Study music</Text>
                <Text style={styles.musicCardCaption}>Open your playlist</Text>
              </View>
              <Text style={styles.musicShortcutIcon} accessible={false}>›</Text>
            </Pressable>
          </>}
          {activeSection === "Timer" && <>
            <View style={styles.card}>
              <Text style={styles.label}>STUDY TIMER</Text>
              <Text style={styles.timerDisplay}>{`${String(Math.floor(timerRemaining / 60)).padStart(2, "0")}:${String(timerRemaining % 60).padStart(2, "0")}`}</Text>
              <Text style={styles.muted}>Focused today: {Math.floor(todayStudySeconds / 3600)}h {Math.floor((todayStudySeconds % 3600) / 60)}m</Text>
              <View style={styles.timerPresets}>
                {[25, 50].map((preset) => (
                  <Pressable key={preset} disabled={timerRunning || timerStarted || pendingSessionSeconds !== null} onPress={() => { setTimerMinutes(preset); setTimerRemaining(preset * 60); }} style={[styles.timerPreset, timerMinutes === preset && styles.timerPresetSelected, (timerRunning || timerStarted || pendingSessionSeconds !== null) && styles.disabled]}>
                    <Text style={[styles.timerPresetText, timerMinutes === preset && styles.timerPresetTextSelected]}>{preset} min</Text>
                  </Pressable>
                ))}
                <TextInput value={String(timerMinutes)} onChangeText={changeTimerMinutes} keyboardType="number-pad" editable={!timerRunning && !timerStarted && pendingSessionSeconds === null} accessibilityLabel="Custom timer minutes" style={[styles.timerCustomInput, (timerRunning || timerStarted || pendingSessionSeconds !== null) && styles.disabled]} />
              </View>
              <Text style={[styles.muted, styles.timerSubjectLabel]}>Study subject</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.timerSubjects}>
                <Pressable disabled={timerRunning || timerStarted || pendingSessionSeconds !== null} onPress={() => setTimerSubject("")} style={[styles.timerSubject, !timerSubject && styles.timerSubjectSelected]}>
                  <Text style={[styles.timerSubjectText, !timerSubject && styles.timerSubjectTextSelected]}>General</Text>
                </Pressable>
                {subjects.map((subject) => (
                  <Pressable key={subject.key} disabled={timerRunning || timerStarted || pendingSessionSeconds !== null} onPress={() => setTimerSubject(subject.key)} style={[styles.timerSubject, timerSubject === subject.key && styles.timerSubjectSelected]}>
                    <Text style={[styles.timerSubjectText, timerSubject === subject.key && styles.timerSubjectTextSelected]}>{subject.name}</Text>
                  </Pressable>
                ))}
              </ScrollView>
              <View style={styles.timerActions}>
                <Pressable onPress={toggleStudyTimer} disabled={savingSession || pendingSessionSeconds !== null} style={[styles.timerStart, (savingSession || pendingSessionSeconds !== null) && styles.disabled]}>
                  <Text style={styles.timerStartText}>{timerRunning ? "Pause" : timerStarted ? "Resume" : "Start focus"}</Text>
                </Pressable>
                {timerStarted ? <Pressable onPress={finishStudyTimer} disabled={savingSession || pendingSessionSeconds !== null} style={styles.timerFinish}><Text style={styles.timerFinishText}>Finish & save</Text></Pressable> : null}
                <Pressable onPress={resetStudyTimer} disabled={savingSession} style={styles.timerReset}><Text style={styles.timerResetText}>Reset</Text></Pressable>
              </View>
              {sessionMessage ? <Text style={[styles.sessionMessage, pendingSessionSeconds !== null && styles.sessionError]}>{sessionMessage}</Text> : null}
              {pendingSessionSeconds !== null && !savingSession ? <Pressable onPress={() => void saveStudySession(pendingSessionSeconds)}><Text style={styles.retry}>Retry saving session</Text></Pressable> : null}
              <View style={styles.sessionList}>
                <Text style={styles.label}>RECENT SESSIONS</Text>
                {studySessions.length ? studySessions.slice(0, 5).map((session) => (
                  <View key={session.id} style={styles.sessionRow}>
                    <View style={{ flex: 1 }}><Text style={styles.taskTitle}>{subjects.find((subject) => subject.key === session.subject)?.name || (session.subject ? session.subject.replace(/_/g, " ") : "General study")}</Text><Text style={styles.muted}>{new Date(session.completedAt).toLocaleString()}</Text></View>
                    <Text style={styles.sessionDuration}>{Math.ceil(session.durationSeconds / 60)}m</Text>
                    <Pressable onPress={() => removeStudySession(session)} disabled={deletingSessionId !== null} style={[styles.sessionRemove, deletingSessionId !== null && styles.disabled]} accessibilityRole="button" accessibilityLabel="Remove saved study session">
                      <Text style={styles.sessionRemoveText}>{deletingSessionId === session.id ? "…" : "Remove"}</Text>
                    </Pressable>
                  </View>
                )) : <Text style={styles.muted}>Completed sessions will appear here.</Text>}
              </View>
            </View>
          </>}
          {activeSection === "Notes" && <>
            <View style={styles.card}>
              <Text style={styles.label}>NOTES MANAGER</Text>
              <Text style={styles.muted}>Create notes, keep saved versions, and remove notes you no longer need.</Text>
              <TextInput value={noteTitle} onChangeText={setNoteTitle} maxLength={200} placeholder="Note title" placeholderTextColor={palette.placeholder} style={styles.input} />
              <Text style={[styles.muted, styles.noteSubjectLabel]}>Subject</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.noteSubjects}>
                <Pressable onPress={() => setNoteSubject("")} style={[styles.timerSubject, !noteSubject && styles.timerSubjectSelected]}>
                  <Text style={[styles.timerSubjectText, !noteSubject && styles.timerSubjectTextSelected]}>General</Text>
                </Pressable>
                {subjects.map((subject) => (
                  <Pressable key={subject.key} onPress={() => setNoteSubject(subject.key)} style={[styles.timerSubject, noteSubject === subject.key && styles.timerSubjectSelected]}>
                    <Text style={[styles.timerSubjectText, noteSubject === subject.key && styles.timerSubjectTextSelected]}>{subject.name}</Text>
                  </Pressable>
                ))}
              </ScrollView>
              <TextInput value={noteContent} onChangeText={setNoteContent} maxLength={20000} multiline placeholder="Write your notes…" placeholderTextColor={palette.placeholder} style={[styles.input, styles.noteContentInput]} />
              <View style={styles.noteFormActions}>
                <Pressable onPress={saveNote} disabled={noteBusy || !noteTitle.trim()} style={[styles.button, styles.noteSaveButton, (noteBusy || !noteTitle.trim()) && styles.disabled]}>
                  <Text style={styles.buttonText}>{noteBusy ? "Saving…" : editingNoteId ? "Save changes" : "Save note"}</Text>
                </Pressable>
                {editingNoteId ? <Pressable onPress={() => { setEditingNoteId(null); setNoteTitle(""); setNoteContent(""); setNoteSubject(""); }} style={styles.subjectCancelButton}><Text style={styles.subjectCancelText}>Cancel edit</Text></Pressable> : null}
              </View>
              {noteMessage ? <Text style={styles.noteMessage}>{noteMessage}</Text> : null}
              <Text style={[styles.label, styles.savedNotesLabel]}>SAVED NOTES ({notes.length})</Text>
              {notes.length ? notes.map((note) => (
                <View key={note.id} style={styles.savedNote}>
                  <View style={styles.noteHeading}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.savedNoteTitle}>{note.title}</Text>
                      <Text style={styles.muted}>{subjects.find((subject) => subject.key === note.subject)?.name || (note.subject ? note.subject.replace(/_/g, " ") : "General notes")} · {new Date(note.updatedAt).toLocaleString()}</Text>
                    </View>
                    <View style={styles.noteActionRow}>
                      <Pressable onPress={() => editNote(note)} style={styles.noteAction}><Text style={styles.noteActionText}>Edit</Text></Pressable>
                      <Pressable onPress={() => void toggleNoteHistory(note)} style={styles.noteAction}><Text style={styles.noteActionText}>History ({note._count.revisions})</Text></Pressable>
                      <Pressable onPress={() => removeNote(note)} disabled={deletingNoteId !== null} style={[styles.noteRemove, deletingNoteId !== null && styles.disabled]}><Text style={styles.noteRemoveText}>{deletingNoteId === note.id ? "…" : "Remove"}</Text></Pressable>
                    </View>
                  </View>
                  <Text style={styles.savedNoteContent}>{note.content || "No note content."}</Text>
                  {expandedNoteId === note.id ? (
                    <View style={styles.noteHistory}>
                      <Text style={styles.label}>SAVED VERSIONS</Text>
                      {noteHistoryLoadingId === note.id ? <ActivityIndicator color="#7952bb" /> : (noteHistory[note.id] ?? []).map((revision) => (
                        <View key={revision.id} style={styles.noteRevision}>
                          <Text style={styles.muted}>{new Date(revision.savedAt).toLocaleString()}</Text>
                          <Text style={styles.savedNoteTitle}>{revision.title}</Text>
                          <Text style={styles.savedNoteContent}>{revision.content || "No note content."}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>
              )) : <Text style={styles.muted}>No saved notes yet. Create your first note above.</Text>}
            </View>
          </>}
          {activeSection === "Subjects" && <>
            <View style={styles.card}>
              <Text style={styles.subjectHeading}>Subjects</Text>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: subjectsExpanded, disabled: topicBusy }} disabled={topicBusy} onPress={() => setSubjectsExpanded((expanded) => !expanded)} style={styles.subjectPicker}>
                <Text style={styles.subjectPickerText}>{currentSubject?.name || "Select a subject"}</Text>
                <Text style={styles.subjectPickerArrow}>{subjectsExpanded ? "−" : "+"}</Text>
              </Pressable>
              {subjectsExpanded && (
                <>
                  {subjects.map((subject) => (
                    <View key={subject.key} style={[styles.subjectRow, selectedSubject === subject.key && styles.activeSubjectRow]}>
                      {editingSubjectKey === subject.key ? (
                        <>
                          <TextInput value={subjectDraft} onChangeText={setSubjectDraft} maxLength={80} style={[styles.input, styles.subjectEditInput]} />
                          <Pressable disabled={subjectBusy} onPress={() => renameSubject(subject.key)} style={styles.subjectEditButton}><Text style={styles.subjectEditText}>Save</Text></Pressable>
                          <Pressable onPress={() => setEditingSubjectKey(null)} style={styles.subjectCancelButton}><Text style={styles.subjectCancelText}>Cancel</Text></Pressable>
                        </>
                      ) : (
                        <>
                          <Pressable accessibilityRole="button" accessibilityState={{ selected: selectedSubject === subject.key, disabled: topicBusy }} disabled={topicBusy} onPress={() => { setSelectedSubject(subject.key); setSubjectsExpanded(false); }} style={styles.subjectSelect}>
                            <Text style={styles.subjectName}>{subject.name}</Text>
                            <Text style={styles.subjectPickerArrow} accessible={false}>›</Text>
                          </Pressable>
                          <Pressable onPress={() => { setEditingSubjectKey(subject.key); setSubjectDraft(subject.name); setSubjectMessage(""); }} style={styles.subjectEditButton}><Text style={styles.subjectEditText}>Rename</Text></Pressable>
                        </>
                      )}
                    </View>
                  ))}
                  <View style={styles.subjectAddRow}>
                    <TextInput value={subjectName} onChangeText={setSubjectName} maxLength={80} placeholder="Add a subject" placeholderTextColor={palette.placeholder} style={[styles.input, styles.subjectAddInput]} />
                    <Pressable onPress={addSubject} disabled={subjectBusy || topicBusy || !subjectName.trim()} style={[styles.subjectEditButton, (subjectBusy || topicBusy || !subjectName.trim()) && styles.disabled]}><Text style={styles.subjectEditText}>{subjectBusy ? "Saving…" : "Add"}</Text></Pressable>
                  </View>
                </>
              )}
              {subjectMessage ? <Text style={styles.subjectMessage}>{subjectMessage}</Text> : null}
            </View>
            {selectedSubject ? (
              <View style={styles.card}>
                <Text style={styles.subjectHeading}>{currentSubject?.name} topic tracker</Text>
                {progress && (
                  <View style={styles.progressCard}>
                    <View style={styles.progressHeading}>
                      <Text style={styles.progressTitle}>Revision progress</Text>
                      <Text style={styles.progressPercent}>{completion}%</Text>
                    </View>
                    <Text style={styles.progressCaption}>{progress.completed} of {progress.total} topics completed</Text>
                    <View accessibilityRole="progressbar" accessibilityLabel="Topics completed" accessibilityValue={{ min: 0, max: 100, now: completion }} style={styles.progressTrack}>
                      <View style={[styles.progressFill, { width: `${completion}%` }]} />
                    </View>
                  </View>
                )}
                <TextInput accessibilityLabel="Search topics" value={topicSearch} onChangeText={setTopicSearch} placeholder="Search topics" placeholderTextColor={palette.placeholder} style={styles.input} />
                <TextInput value={newTopicTitle} onChangeText={setNewTopicTitle} maxLength={200} placeholder="New topic name" placeholderTextColor={palette.placeholder} style={styles.input} />
                <TextInput value={newTopicCoverage} onChangeText={setNewTopicCoverage} maxLength={10000} multiline placeholder="Coverage or notes (optional)" placeholderTextColor={palette.placeholder} style={[styles.input, styles.topicCoverageInput]} />
                <Pressable onPress={addTopic} disabled={topicBusy || loadedSubject !== selectedSubject || !newTopicTitle.trim()} style={[styles.button, (topicBusy || loadedSubject !== selectedSubject || !newTopicTitle.trim()) && styles.disabled]}><Text style={styles.buttonText}>{topicBusy ? "Saving…" : "Add topic"}</Text></Pressable>
                {topicMessage ? <Text style={styles.error}>{topicMessage}</Text> : null}
                {topicsLoading ? <ActivityIndicator color="#7952bb" /> : loadedSubject === selectedSubject && (visibleTopics.length ? visibleTopics.map((topic) => {
                  const status = topicStatuses.find((option) => option.value === topic.status) ?? topicStatuses[0];
                  return (
                  <View key={topic.id} style={styles.mobileTopic}>
                    {editingTopicId === topic.id ? (
                      <>
                        <TextInput value={topicTitleDraft} onChangeText={setTopicTitleDraft} maxLength={200} style={styles.input} />
                        <TextInput value={topicCoverageDraft} onChangeText={setTopicCoverageDraft} maxLength={10000} multiline style={[styles.input, styles.topicCoverageInput]} />
                        <View style={styles.topicButtons}>
                          <Pressable onPress={() => saveTopic(topic, { topic: topicTitleDraft, coverage: topicCoverageDraft })} disabled={topicBusy || !topicTitleDraft.trim()} style={[styles.subjectEditButton, topicBusy && styles.disabled]}><Text style={styles.subjectEditText}>{topicBusy ? "Saving…" : "Save"}</Text></Pressable>
                          <Pressable onPress={() => setEditingTopicId(null)} style={styles.subjectCancelButton}><Text style={styles.subjectCancelText}>Cancel</Text></Pressable>
                        </View>
                      </>
                    ) : (
                      <>
                        <View style={styles.topicHeading}>
                          <Text style={styles.mobileTopicTitle}>{topic.topic}</Text>
                          <View style={styles.topicActionButtons}>
                            <Pressable onPress={() => { setEditingTopicId(topic.id); setTopicTitleDraft(topic.topic); setTopicCoverageDraft(topic.coverage); setTopicMessage(""); }} style={styles.subjectEditButton}><Text style={styles.subjectEditText}>Edit</Text></Pressable>
                            <Pressable onPress={() => confirmRemoveTopic(topic)} disabled={topicBusy} style={[styles.topicRemoveButton, topicBusy && styles.disabled]}><Text style={styles.topicRemoveText}>Remove</Text></Pressable>
                          </View>
                        </View>
                        <Text style={styles.muted}>{topic.coverage}</Text>
                        <Pressable accessibilityRole="button" accessibilityLabel={`Change status for ${topic.topic}, ${status.label}`} accessibilityState={{ expanded: statusTopicId === topic.id, disabled: topicBusy }} disabled={topicBusy} onPress={() => setStatusTopicId((current) => current === topic.id ? null : topic.id)} style={[styles.topicStatus, { backgroundColor: status.background }]}>
                          <Text style={[styles.subjectEditText, { color: status.color }]}>{status.label} ▾</Text>
                        </Pressable>
                        {statusTopicId === topic.id && (
                          <View style={styles.topicButtons}>
                            {topicStatuses.filter((option) => option.value !== topic.status).map((option) => (
                              <Pressable key={option.value} accessibilityRole="button" disabled={topicBusy} onPress={() => saveTopic(topic, { status: option.value })} style={[styles.subjectEditButton, { backgroundColor: option.background }]}>
                                <Text style={[styles.subjectEditText, { color: option.color }]}>{option.label}</Text>
                              </Pressable>
                            ))}
                          </View>
                        )}
                      </>
                    )}
                  </View>
                  );
                }) : <Text style={styles.muted}>{currentTopics.length ? "No matching topics found." : "No topics have been added to this subject yet."}</Text>)}
              </View>
            ) : null}
          </>}
          {activeSection === "Tasks" && <>
            <View style={styles.card}>
              <Text style={styles.label}>ADD A TASK</Text>
              <TextInput value={title} onChangeText={setTitle} placeholder="e.g. Revise Fundamental Rights" placeholderTextColor={palette.placeholder} style={styles.input} />
              <Pressable onPress={addTask} disabled={busy || !title.trim()} style={[styles.button, (busy || !title.trim()) && styles.disabled]}><Text style={styles.buttonText}>{busy ? "Saving…" : "Add task"}</Text></Pressable>
              <Text style={styles.muted}>{syncMsg}</Text>
            </View>
            <View style={styles.card}>
              <Text style={styles.label}>MY TASKS ({tasks.length})</Text>
              {tasks.length === 0 ? <Text style={styles.muted}>No tasks yet. Add your first task above.</Text> : tasks.map((task) => (
                <View key={task.id} style={styles.task}>
                  <View style={{ flex: 1 }}><Text style={styles.taskTitle}>{task.title}</Text><Text style={styles.muted}>{task.status.replace(/_/g, " ")}</Text></View>
                  {task.status !== "COMPLETED" ? <Pressable onPress={() => updateTask(task, "COMPLETED")} style={styles.done}><Text style={styles.doneText}>Done</Text></Pressable> : <Text style={styles.completed}>✓</Text>}
                </View>
              ))}
            </View>
          </>}
        </>
      )}
    </ScrollView>
    </Animated.View>
    {!!data && (
      <>
      <StudyMusic api={API} token={token} expanded={musicExpanded} onToggle={() => setMusicExpanded(false)} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={musicExpanded ? "Collapse study music" : "Open study music"}
        accessibilityState={{ expanded: musicExpanded }}
        style={styles.musicShortcut}
        onPress={() => {
          if (musicExpanded) Keyboard.dismiss();
          setMusicExpanded((open) => !open);
        }}
      >
        <Text accessible={false} style={styles.musicShortcutIcon}>{musicExpanded ? "▾" : "♪"}</Text>
      </Pressable>
      </>
    )}
    </View>
  );
}

const useStyles = createThemedStyles(c => StyleSheet.create({
  page: { flex: 1, backgroundColor: c.page },
  headerProfile: { flexDirection: "row", alignItems: "center", minHeight: 44, gap: 9, paddingLeft: 13, paddingRight: 4, borderWidth: 1, borderColor: "#584673", borderRadius: 24, backgroundColor: "#302341" },
  headerName: { flexShrink: 1, fontSize: 14, fontWeight: "700", color: "#faf6ff" },
  headerAvatar: { flexShrink: 0, width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: "#e1caff" },
  headerInitial: { fontSize: 16, fontWeight: "800", color: "#402564" },
  menuTrigger: { width: 44, minHeight: 44, marginRight: 6, alignItems: "center", justifyContent: "center" },
  menuTriggerIcon: { color: "#eadbff", fontSize: 23 },
  menuOverlay: { flex: 1, backgroundColor: "#120c22a8" },
  menuDrawer: { flex: 1, width: "78%", maxWidth: 310, padding: 16, backgroundColor: c.surface, elevation: 8 },
  menuHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 14 },
  menuTitle: { flex: 1, color: c.text, fontSize: 21, fontWeight: "800" },
  menuClose: { width: 44, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: 10, backgroundColor: "#392954" },
  menuItems: { gap: 6 },
  menuItem: { justifyContent: "center", minHeight: 48, borderRadius: 11, paddingHorizontal: 13 },
  menuItemActive: { backgroundColor: "#5d3b91" },
  menuItemText: { color: c.text, fontSize: 15, fontWeight: "600" },
  menuItemTextActive: { color: "#fff", fontWeight: "800" },
  content: { padding: 22, paddingBottom: 72, gap: 14 },
  musicCard: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 82, padding: 14, borderRadius: 20, borderWidth: 1, borderColor: "#59436d", backgroundColor: "#33234c" },
  musicCardIcon: { width: 46, paddingVertical: 5, textAlign: "center", borderRadius: 15, overflow: "hidden", backgroundColor: "#d9f4e6", color: "#1d5745", fontSize: 27, fontWeight: "800" },
  musicCardHeading: { flex: 1, gap: 3 },
  musicCardTitle: { color: "#fff", fontSize: 19, fontWeight: "800" },
  musicCardCaption: { color: "#ded1ed", fontSize: 12 },
  musicShortcut: { position: "absolute", right: 16, bottom: 16, width: 46, height: 46, alignItems: "center", justifyContent: "center", backgroundColor: "#392553", borderWidth: 1, borderColor: "#8268a3", borderRadius: 16, elevation: 5 },
  musicShortcutIcon: { color: "#e3f7ed", fontSize: 25, fontWeight: "800" },
  loginPage: { flexGrow: 1, justifyContent: "center", padding: 24, backgroundColor: c.page },
  loginCard: { backgroundColor: c.surface, padding: 20, borderRadius: 15, borderWidth: 1, borderColor: c.border, marginTop: 16 },
  brandMark: { width: 48, height: 48, borderRadius: 15, backgroundColor: "#e1caff", alignItems: "center", justifyContent: "center", marginBottom: 18 },
  brandMarkText: { color: "#563193", fontSize: 24, fontWeight: "800" },
  loginTitle: { fontSize: 30, fontWeight: "800", color: c.text, marginTop: 6 },
  loginHelp: { fontSize: 11, color: c.muted, textAlign: "center", marginTop: 14 },
  modeToggle: { alignItems: "center" },
  modeToggleText: { color: c.accent, fontWeight: "700" },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  kicker: { fontSize: 10, letterSpacing: 1.5, color: c.accent, fontWeight: "700", marginTop: 18 },
  title: { fontSize: 29, fontWeight: "800", color: c.text },
  sub: { color: c.muted, marginBottom: 10 },
  card: { backgroundColor: c.surface, padding: 20, borderRadius: 15, borderWidth: 1, borderColor: c.border },
  label: { fontSize: 10, color: c.muted, letterSpacing: 1.1, fontWeight: "700" },
  passwordLabel: { marginTop: 16 },
  big: { fontSize: 42, fontWeight: "800", color: c.text, marginTop: 10 },
  timerDisplay: { fontSize: 64, lineHeight: 76, fontWeight: "800", color: c.accent, textAlign: "center", fontVariant: ["tabular-nums"], marginTop: 14 },
  timerPresets: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 8, marginTop: 12 },
  timerPreset: { borderWidth: 1, borderColor: c.border, borderRadius: 8, backgroundColor: c.surface, paddingHorizontal: 13, paddingVertical: 9 },
  timerPresetSelected: { borderColor: c.border, backgroundColor: c.selected },
  timerPresetText: { color: c.muted, fontSize: 11, fontWeight: "700" },
  timerPresetTextSelected: { color: c.accent },
  timerCustomInput: { minWidth: 54, borderWidth: 1, borderColor: c.border, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 7, textAlign: "center", color: c.text, fontSize: 12 },
  timerSubjectLabel: { marginTop: 16 },
  timerSubjects: { flexDirection: "row", gap: 7, paddingVertical: 8 },
  timerSubject: { borderWidth: 1, borderColor: c.border, borderRadius: 16, paddingHorizontal: 11, paddingVertical: 7, backgroundColor: c.surface },
  timerSubjectSelected: { borderColor: c.border, backgroundColor: c.selected },
  timerSubjectText: { color: c.muted, fontSize: 10, fontWeight: "600" },
  timerSubjectTextSelected: { color: c.accent },
  timerActions: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 12 },
  timerStart: { backgroundColor: "#6843ad", borderRadius: 8, paddingHorizontal: 15, paddingVertical: 11 },
  timerStartText: { color: "white", fontSize: 11, fontWeight: "700" },
  timerFinish: { backgroundColor: c.selected, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 11 },
  timerFinishText: { color: c.accent, fontSize: 11, fontWeight: "700" },
  timerReset: { borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10 },
  timerResetText: { color: c.muted, fontSize: 11, fontWeight: "700" },
  sessionMessage: { backgroundColor: c.selected, borderRadius: 7, color: c.accent, fontSize: 10, marginTop: 12, padding: 10 },
  sessionError: { backgroundColor: c.warningBg, color: c.warning },
  sessionList: { marginTop: 20 },
  sessionRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: c.border },
  sessionDuration: { color: c.accent, fontSize: 12, fontWeight: "700" },
  sessionRemove: { borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, borderRadius: 7, paddingHorizontal: 9, paddingVertical: 7 },
  sessionRemoveText: { color: c.danger, fontSize: 10, fontWeight: "700" },
  noteSubjectLabel: { marginTop: 10 },
  noteSubjects: { flexDirection: "row", gap: 7, paddingVertical: 8 },
  noteContentInput: { minHeight: 110, textAlignVertical: "top" },
  noteFormActions: { flexDirection: "row", alignItems: "center", gap: 10 },
  noteSaveButton: { flex: 1 },
  noteMessage: { backgroundColor: c.selected, borderRadius: 7, color: c.accent, fontSize: 10, marginTop: 10, padding: 10 },
  savedNotesLabel: { marginTop: 22, marginBottom: 8 },
  savedNote: { borderTopWidth: 1, borderTopColor: c.border, paddingVertical: 13 },
  noteHeading: { gap: 8 },
  savedNoteTitle: { color: c.text, fontSize: 12, fontWeight: "700" },
  noteActionRow: { flexDirection: "row", gap: 6, marginTop: 8 },
  noteAction: { borderWidth: 1, borderColor: c.border, borderRadius: 7, paddingHorizontal: 9, paddingVertical: 6 },
  noteActionText: { color: c.muted, fontSize: 9, fontWeight: "700" },
  noteRemove: { borderWidth: 1, borderColor: c.border, borderRadius: 7, paddingHorizontal: 9, paddingVertical: 6 },
  noteRemoveText: { color: c.danger, fontSize: 9, fontWeight: "700" },
  savedNoteContent: { color: c.muted, fontSize: 11, lineHeight: 17, marginTop: 8 },
  noteHistory: { backgroundColor: c.subtle, borderRadius: 8, marginTop: 10, padding: 11 },
  noteRevision: { borderTopWidth: 1, borderTopColor: c.border, marginTop: 8, paddingTop: 8 },
  metric: { fontSize: 22, fontWeight: "800", color: c.text, marginTop: 8 },
  muted: { fontSize: 11, color: c.muted, marginTop: 5 },
  row: { flexDirection: "row", gap: 12 },
  subjectHeading: { color: c.text, fontSize: 19, fontWeight: "800" },
  subjectPicker: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 11, paddingHorizontal: 12, marginTop: 10, borderWidth: 1, borderColor: c.border, borderRadius: 9, backgroundColor: c.subtle },
  subjectPickerText: { flex: 1, color: c.text, fontWeight: "700" },
  subjectPickerArrow: { color: c.accent, fontSize: 18, fontWeight: "700" },
  subjectRow: { flexDirection: "row", alignItems: "center", gap: 8, padding: 10, marginTop: 8, borderWidth: 1, borderColor: c.border, borderRadius: 12, backgroundColor: c.surface },
  activeSubjectRow: { backgroundColor: c.selected, borderColor: c.border },
  subjectSelect: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8, minHeight: 36 },
  subjectName: { flex: 1, color: c.text, fontSize: 14, fontWeight: "700" },
  subjectEditInput: { flex: 1, marginTop: 5, marginBottom: 5, padding: 8 },
  subjectEditButton: { backgroundColor: c.selected, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 7 },
  subjectEditText: { color: c.accent, fontSize: 10, fontWeight: "700" },
  subjectCancelButton: { paddingHorizontal: 7, paddingVertical: 8 },
  subjectCancelText: { color: c.muted, fontSize: 10 },
  subjectAddRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  subjectAddInput: { flex: 1 },
  subjectMessage: { color: c.muted, fontSize: 11, marginTop: 9 },
  progressCard: { backgroundColor: "#49306d", padding: 16, borderRadius: 13, marginTop: 12 },
  progressHeading: { flexDirection: "row", alignItems: "center", gap: 8 },
  progressTitle: { flex: 1, color: "#fff", fontSize: 15, fontWeight: "700" },
  progressPercent: { color: "#fff", fontSize: 22, fontWeight: "800" },
  progressCaption: { color: "#f0e5ff", fontSize: 12, marginTop: 4 },
  progressTrack: { height: 8, borderRadius: 8, backgroundColor: "#745996", marginTop: 12, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 8, backgroundColor: "#d9baff" },
  mobileTopic: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: c.border },
  mobileTopicTitle: { flex: 1, color: c.text, fontSize: 14, fontWeight: "700" },
  topicRemoveButton: { backgroundColor: c.dangerBg, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 7 },
  topicRemoveText: { color: c.danger, fontSize: 10, fontWeight: "700" },
  topicCoverageInput: { minHeight: 64, textAlignVertical: "top" },
  topicHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  topicButtons: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  topicActionButtons: { flexDirection: "row", gap: 8 },
  topicStatus: { alignSelf: "flex-start", justifyContent: "center", minHeight: 36, paddingHorizontal: 12, borderRadius: 9, marginTop: 8 },
  smallCard: { flex: 1, backgroundColor: c.surface, padding: 17, borderRadius: 14, borderWidth: 1, borderColor: c.border },
  error: { backgroundColor: c.warningBg, padding: 13, color: c.warning, borderRadius: 10, marginTop: 12, fontSize: 12 },
  input: { borderWidth: 1, borderColor: c.border, borderRadius: 10, padding: 12, marginTop: 12, color: c.text, backgroundColor: c.input },
  button: { backgroundColor: "#6843ad", padding: 13, borderRadius: 10, alignItems: "center", marginTop: 12 },
  disabled: { opacity: 0.5 },
  buttonText: { color: "white", fontWeight: "700" },
  task: { flexDirection: "row", alignItems: "center", paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: c.border, gap: 10 },
  taskTitle: { fontWeight: "700", color: c.text },
  done: { backgroundColor: c.selected, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  doneText: { color: c.accent, fontWeight: "700", fontSize: 12 },
  completed: { fontSize: 20, color: c.accent, fontWeight: "800" },
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24, backgroundColor: c.page },
  retry: { color: c.accent, marginTop: 16, fontWeight: "700" },
  menuAccountActions: { marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: c.border },
  logout: { padding: 9, backgroundColor: c.selected, borderRadius: 8, marginLeft: 8 },
  logoutText: { color: c.accent, fontSize: 11, fontWeight: "700" },
}));
