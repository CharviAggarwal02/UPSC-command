import { createThemedStyles, usePalette } from "../theme";
import { createElement, useEffect, useState } from "react";
import { ActivityIndicator, Keyboard, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import * as SecureStore from "expo-secure-store";
import { WebView } from "react-native-webview";
import { accountPlaylist, isSpotifyPlaylist, parsePlaylistUrl, spotifyPlaylistId } from "../../shared/studyMusic";

const storageKey = "upsc.studyMusic.playlist";

export default function StudyMusic({ api, token, expanded, onToggle }: {
  api: string;
  token: string;
  expanded: boolean;
  onToggle: () => void;
}) {
  const styles = useStyles();
  const palette = usePalette();
  const [playlist, setPlaylist] = useState("");
  const [draft, setDraft] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(true);
  const [resolved, setResolved] = useState<{ link: string; id?: string; error?: string } | null>(null);
  const [resolveAttempt, setResolveAttempt] = useState(0);
  const { height } = useWindowDimensions();
  const shortLink = playlist.startsWith("https://spotify.link/");
  const resolution = resolved?.link === playlist ? resolved : null;
  const spotifyId = spotifyPlaylistId(playlist) ?? resolution?.id;
  const playerUrl = spotifyId ? `https://open.spotify.com/embed/playlist/${spotifyId}` : null;

  useEffect(() => {
    const controller = new AbortController();
    async function loadPlaylist() {
      const [account, device] = await Promise.allSettled([
        accountPlaylist(api, { token, signal: controller.signal }),
        Platform.OS === "web" ? Promise.resolve(null) : SecureStore.getItemAsync(storageKey),
      ]);
      if (controller.signal.aborted) return;
      const saved = (account.status === "fulfilled" && account.value)
        || (device.status === "fulfilled" && parsePlaylistUrl(device.value ?? ""));
      if (saved) {
        setPlaylist(saved);
        setDraft(saved);
      }
      if (account.status === "rejected") setMessage("Could not load your account playlist.");
      setBusy(false);
    }
    void loadPlaylist();
    return () => controller.abort();
  }, [api, token]);

  useEffect(() => {
    if (!shortLink) return;
    const controller = new AbortController();
    async function resolvePlaylist() {
      try {
        const response = await fetch(`${api}/study-music/spotify`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ url: playlist }),
          signal: controller.signal,
        });
        const result = await response.json();
        const id = response.ok && typeof result.url === "string" && spotifyPlaylistId(result.url);
        if (!id) throw new Error(typeof result.error === "string" ? result.error : "Could not load the Spotify playlist.");
        if (!controller.signal.aborted) setResolved({ link: playlist, id });
      } catch (error) {
        if (!controller.signal.aborted) {
          setResolved({ link: playlist, error: error instanceof Error ? error.message : "Could not load Spotify." });
        }
      }
    }
    void resolvePlaylist();
    return () => controller.abort();
  }, [api, token, playlist, shortLink, resolveAttempt]);

  async function savePlaylist() {
    const next = parsePlaylistUrl(draft);
    if (!next) {
      setMessage("Enter a valid HTTPS playlist link.");
      return;
    }
    setBusy(true);
    try {
      const saved = await accountPlaylist(api, { token, url: next });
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
      setBusy(false);
    }
  }

  async function openPlaylist() {
    try {
      await Linking.openURL(spotifyId ? `https://open.spotify.com/playlist/${spotifyId}` : playlist);
    } catch {
      setMessage("Could not open the playlist link.");
    }
  }

  return (
    <View
      style={[styles.card, { maxHeight: Math.min(570, Math.max(150, height - 160)) }, !expanded && styles.minimized]}
      pointerEvents={expanded ? "auto" : "none"}
      accessibilityElementsHidden={!expanded}
      importantForAccessibility={expanded ? "auto" : "no-hide-descendants"}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Study music"
        accessibilityState={{ expanded }}
        onPress={() => {
          if (expanded) Keyboard.dismiss();
          onToggle();
        }}
        style={styles.toggle}
      >
        <View style={styles.mark} accessible={false}><Text style={styles.markText}>♪</Text></View>
        <View style={styles.heading}>
          <Text style={styles.title}>Study music</Text>
          <Text style={styles.caption}>{spotifyId ? "Spotify playlist saved" : playlist ? "Playlist saved" : "Add a Spotify playlist"}</Text>
        </View>
        <View style={styles.expand} accessible={false}><Text style={styles.buttonText}>{expanded ? "▴" : "▾"}</Text></View>
      </Pressable>
      <ScrollView contentContainerStyle={styles.panel} keyboardShouldPersistTaps="handled" nestedScrollEnabled removeClippedSubviews={false}>
        <TextInput
          accessibilityLabel="Playlist link"
          style={styles.input}
          placeholder="Paste a Spotify or other playlist link"
          placeholderTextColor={palette.placeholder}
          value={draft}
          onChangeText={setDraft}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          maxLength={1500}
          editable={!busy}
        />
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy || !draft.trim() }} disabled={busy || !draft.trim()} onPress={() => void savePlaylist()} style={[styles.button, (busy || !draft.trim()) && styles.disabled]}>
            <Text style={styles.buttonText}>Save playlist</Text>
          </Pressable>
          {!!playlist && (
            <Pressable accessibilityRole="link" onPress={() => void openPlaylist()} style={[styles.button, styles.open]}>
              <Text style={styles.openText}>{isSpotifyPlaylist(playlist) ? "Open in Spotify" : "Open playlist"}</Text>
            </Pressable>
          )}
        </View>
        {shortLink && !resolution && <Text accessibilityLiveRegion="polite" style={styles.message}>Loading your Spotify player…</Text>}
        {(resolution?.error || message) ? <Text accessibilityLiveRegion="polite" style={styles.message}>{resolution?.error || message}</Text> : null}
        {playerUrl && (
          <View style={styles.player}>
            {Platform.OS === "web" ? createElement("iframe", {
              src: playerUrl,
              title: "Spotify playlist player",
              width: "100%",
              height: 352,
              allow: "autoplay; encrypted-media; fullscreen; picture-in-picture",
              allowFullScreen: true,
              style: { border: 0 },
            }) : <WebView
              key={playerUrl}
              accessibilityLabel="Spotify playlist player"
              source={{ uri: playerUrl }}
              originWhitelist={["https://*"]}
              onShouldStartLoadWithRequest={({ url, isTopFrame }) =>
                url.startsWith("https://") && (isTopFrame === false || url.split(/[?#]/, 1)[0] === playerUrl)
              }
              allowsInlineMediaPlayback
              mediaPlaybackRequiresUserAction
              nestedScrollEnabled
              startInLoadingState
              renderLoading={() => <ActivityIndicator style={StyleSheet.absoluteFill} color="#a281d6" />}
              renderError={() => <Text style={styles.playerError}>Could not load the Spotify player. Use Open in Spotify to listen.</Text>}
            />}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const useStyles = createThemedStyles(c => StyleSheet.create({
  card: { position: "absolute", right: 16, bottom: 72, width: "90%", maxWidth: 405, borderWidth: 1, borderColor: "#59436d", borderRadius: 20, backgroundColor: c.surface, overflow: "hidden", elevation: 6 },
  panel: { padding: 14, gap: 10, borderTopWidth: 1, borderTopColor: "#4c395d" },
  minimized: { opacity: 0 },
  toggle: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 82, padding: 14, backgroundColor: "#33234c" },
  mark: { width: 46, height: 46, alignItems: "center", justifyContent: "center", borderRadius: 15, backgroundColor: "#d9f4e6" },
  markText: { color: "#1d5745", fontSize: 28, fontWeight: "800" },
  heading: { flex: 1, gap: 3 },
  title: { color: "#fff", fontSize: 19, fontWeight: "800" },
  caption: { color: "#ded1ed", fontSize: 12 },
  expand: { width: 32, height: 32, alignItems: "center", justifyContent: "center", borderRadius: 16, backgroundColor: "#fff2" },
  input: { minHeight: 44, paddingHorizontal: 11, borderWidth: 1, borderColor: "#665076", borderRadius: 10, color: c.text, backgroundColor: c.input },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  button: { minHeight: 42, justifyContent: "center", paddingHorizontal: 12, borderRadius: 9, backgroundColor: "#6741a4" },
  buttonText: { color: "#fff", fontWeight: "700" },
  open: { backgroundColor: "#d9f4e6" },
  openText: { color: "#184f3d", fontWeight: "700" },
  disabled: { opacity: 0.55 },
  message: { fontSize: 12, color: c.muted },
  player: { height: 352, borderRadius: 12, overflow: "hidden", backgroundColor: "#191414" },
  playerError: { padding: 12, color: "#fff" },
}));
