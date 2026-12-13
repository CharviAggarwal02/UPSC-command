import { useEffect, useRef, useState, type FormEvent } from "react";
import { ChevronDown, ExternalLink, Music2 } from "lucide-react";
import { accountPlaylist, isSpotifyPlaylist, parsePlaylistUrl, spotifyPlaylistId } from "../../shared/studyMusic";
import "./study-music.css";

const storageKey = "upsc.studyMusic.playlist";

function savedPlaylist() {
  try {
    return parsePlaylistUrl(localStorage.getItem(storageKey) ?? "") ?? "";
  } catch {
    return "";
  }
}

export default function StudyMusic({ api, onDashboard }: { api: string; onDashboard: boolean }) {
  const [playlist, setPlaylist] = useState(savedPlaylist);
  const [draft, setDraft] = useState(playlist);
  const [message, setMessage] = useState("");
  const [savingPlaylist, setSavingPlaylist] = useState(true);
  const [tracks, setTracks] = useState<{ name: string; url: string }[]>([]);
  const [active, setActive] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
  const [audioError, setAudioError] = useState("");
  const [resolved, setResolved] = useState<{ link: string; id?: string; error?: string } | null>(null);
  const [resolveAttempt, setResolveAttempt] = useState(0);
  const [dashboardExpanded, setDashboardExpanded] = useState(false);
  const [cornerExpanded, setCornerExpanded] = useState(false);
  const card = useRef<HTMLElement>(null);
  const trackUrls = useRef<string[]>([]);
  const track = tracks[active];
  const shortLink = playlist.startsWith("https://spotify.link/");
  const resolution = resolved?.link === playlist ? resolved : null;
  const spotifyId = spotifyPlaylistId(playlist) ?? resolution?.id;
  const expanded = onDashboard ? dashboardExpanded : cornerExpanded;

  function toggleMusic() {
    if (onDashboard) setDashboardExpanded((open) => !open);
    else setCornerExpanded((open) => !open);
  }

  useEffect(() => () => trackUrls.current.forEach((url) => URL.revokeObjectURL(url)), []);

  useEffect(() => {
    const controller = new AbortController();
    accountPlaylist(api, { signal: controller.signal }).then((saved) => {
      if (!controller.signal.aborted && saved) {
        setPlaylist(saved);
        setDraft(saved);
      }
    }).catch(() => {
      if (!controller.signal.aborted) setMessage("Could not load your account playlist.");
    }).finally(() => {
      if (!controller.signal.aborted) setSavingPlaylist(false);
    });
    return () => controller.abort();
  }, [api]);

  useEffect(() => {
    if (!shortLink) return;
    const controller = new AbortController();
    async function resolvePlaylist() {
      try {
        const response = await fetch(`${api}/study-music/spotify`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: playlist }),
          signal: controller.signal,
        });
        const result = await response.json();
        const id = response.ok && typeof result.url === "string" && spotifyPlaylistId(result.url);
        if (!id) throw new Error(result.error || "Could not load the Spotify playlist.");
        if (!controller.signal.aborted) setResolved({ link: playlist, id });
      } catch (error) {
        if (!controller.signal.aborted) {
          setResolved({ link: playlist, error: error instanceof Error ? error.message : "Could not load Spotify." });
        }
      }
    }
    void resolvePlaylist();
    return () => controller.abort();
  }, [api, playlist, shortLink, resolveAttempt]);

  async function savePlaylist(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingPlaylist) return;
    const next = parsePlaylistUrl(draft);
    if (!next) {
      setMessage("Enter a valid HTTPS playlist link.");
      return;
    }
    setSavingPlaylist(true);
    try {
      const saved = await accountPlaylist(api, { url: next });
      if (!saved) throw new Error("Missing playlist URL");
      setPlaylist(saved);
      setDraft(saved);
      setMessage("Playlist saved to your account.");
      if (next.startsWith("https://spotify.link/") && (next !== playlist || resolution?.error)) {
        setResolved(null);
        setResolveAttempt((attempt) => attempt + 1);
      }
    } catch {
      setMessage("Could not save the playlist to your account.");
    } finally {
      setSavingPlaylist(false);
    }
  }

  function loadTracks(files: FileList) {
    const next = Array.from(files, (file) => ({ name: file.name, url: URL.createObjectURL(file) }));
    trackUrls.current.forEach((url) => URL.revokeObjectURL(url));
    trackUrls.current = next.map(({ url }) => url);
    setTracks(next);
    setActive(0);
    setAutoPlay(false);
    setAudioError("");
  }

  function selectTrack(index: number) {
    setAudioError("");
    setAutoPlay(true);
    setActive(index);
  }

  return (
    <>
    <section ref={card} className="study-music" data-expanded={expanded} aria-label="Study music">
      <button
        type="button"
        className="study-music-toggle"
        aria-expanded={expanded}
        aria-controls="study-music-controls"
        onClick={toggleMusic}
      >
        <span className="study-music-mark"><Music2 size={24} aria-hidden="true" /></span>
        <span className="study-music-heading">
          <strong>Study music</strong>
          <span>{spotifyId ? "Spotify playlist saved" : track ? "Audio queue ready" : playlist ? "Playlist saved" : "Add a Spotify playlist or audio files"}</span>
        </span>
        <span className="study-music-expand"><ChevronDown size={18} aria-hidden="true" /></span>
      </button>
      <div id="study-music-controls" className="study-music-controls" inert={!expanded}>
      <form onSubmit={savePlaylist}>
        <label htmlFor="study-playlist">Playlist link</label>
        <div className="study-music-actions">
          <input id="study-playlist" type="url" value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={1500} placeholder="Paste a Spotify or other playlist link" required disabled={savingPlaylist} />
          <button type="submit" disabled={savingPlaylist}>Save playlist</button>
          {playlist && <a href={spotifyId ? `https://open.spotify.com/playlist/${spotifyId}` : playlist} target="_blank" rel="noopener noreferrer">{isSpotifyPlaylist(playlist) ? "Open in Spotify" : "Open playlist"} <ExternalLink size={14} aria-hidden="true" /></a>}
        </div>
        {shortLink && !resolution ? <p role="status">Loading your Spotify player…</p> : null}
        {(resolution?.error || message) && <p role="status">{resolution?.error || message}</p>}
      </form>
      {spotifyId && (
        <iframe
          className="study-music-spotify"
          src={`https://open.spotify.com/embed/playlist/${spotifyId}`}
          title="Spotify playlist player"
          width="100%"
          height={352}
          loading="lazy"
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          allowFullScreen
        />
      )}
      <label className="study-music-files">Play audio files
        <input type="file" accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac" multiple onChange={(event) => {
          if (event.target.files?.length) loadTracks(event.target.files);
          event.target.value = "";
        }} />
      </label>
      {track && (
        <div className="study-music-player">
          <label htmlFor="study-track">Track</label>
          <select id="study-track" value={active} onChange={(event) => selectTrack(Number(event.target.value))}>
            {tracks.map(({ name, url }, index) => <option key={url} value={index}>{name}</option>)}
          </select>
          <audio key={track.url} aria-label={track.name} controls autoPlay={autoPlay} src={track.url}
            onEnded={() => { if (active + 1 < tracks.length) selectTrack(active + 1); }}
            onError={() => setAudioError("This browser could not play the selected file.")}
          />
          {audioError && <p role="status">{audioError}</p>}
        </div>
      )}
      </div>
    </section>
    <button
      type="button"
      className="study-music-corner"
      aria-label={expanded ? "Collapse study music" : "Open study music"}
      title={expanded ? "Collapse study music" : "Open study music"}
      aria-expanded={expanded}
      aria-controls="study-music-controls"
      onClick={() => {
        toggleMusic();
        if (onDashboard && !expanded) card.current?.scrollIntoView({ block: "nearest" });
      }}
    >
      {expanded ? <ChevronDown size={20} aria-hidden="true" /> : <Music2 size={20} aria-hidden="true" />}
    </button>
    </>
  );
}
