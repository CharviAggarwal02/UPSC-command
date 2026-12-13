export function parsePlaylistUrl(value: string) {
  try {
    const url = new URL(value.trim());
    if (url.protocol === "https:" && url.hostname && !url.username && !url.password) return url.href;
  } catch {
    return null;
  }
  return null;
}

export function spotifyPlaylistId(playlist: string) {
  const parsed = parsePlaylistUrl(playlist);
  if (!parsed) return null;
  const url = new URL(parsed);
  if (url.origin !== "https://open.spotify.com") return null;
  return /^\/(?:intl-[a-z-]+\/)?(?:embed\/)?playlist\/([a-z0-9]{22})\/?$/i.exec(url.pathname)?.[1] ?? null;
}

export function isSpotifyPlaylist(playlist: string) {
  return Boolean(spotifyPlaylistId(playlist)) || playlist.startsWith("https://spotify.link/");
}

export async function accountPlaylist(api: string, { token, url, signal }: {
  token?: string;
  url?: string;
  signal?: AbortSignal;
}) {
  const headers = new Headers();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (url !== undefined) headers.set("Content-Type", "application/json");
  const response = await fetch(`${api}/study-music/playlist`, {
    credentials: "include",
    headers,
    signal,
    ...(url === undefined ? {} : { method: "PUT", body: JSON.stringify({ url }) }),
  });
  if (!response.ok) throw new Error(url === undefined ? "Could not load your account playlist." : "Could not save the playlist to your account.");
  const result = await response.json();
  return typeof result.url === "string" ? parsePlaylistUrl(result.url) : null;
}
