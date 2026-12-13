import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

const sessionKey = "upsc_command_session";

export async function readSession() {
  if (Platform.OS === "web") return globalThis.sessionStorage.getItem(sessionKey);
  return SecureStore.getItemAsync(sessionKey);
}

export async function saveSession(token: string) {
  if (Platform.OS === "web") {
    globalThis.sessionStorage.setItem(sessionKey, token);
    return;
  }
  await SecureStore.setItemAsync(sessionKey, token);
}

export async function clearSession() {
  if (Platform.OS === "web") {
    globalThis.sessionStorage.removeItem(sessionKey);
    return;
  }
  await SecureStore.deleteItemAsync(sessionKey);
}
