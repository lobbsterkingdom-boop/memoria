import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

const STORAGE_KEY = "memoria.mistral.api-key.v1";

export async function getMistralApiKey(): Promise<string | null> {
  if (Platform.OS === "web") {
    if (typeof window === "undefined") return null;
    try {
      return window.localStorage.getItem(STORAGE_KEY);
    } catch {
      throw new Error("Der lokale Browserspeicher ist nicht verfügbar.");
    }
  }
  if (!(await SecureStore.isAvailableAsync())) {
    throw new Error("Der geschützte Gerätespeicher ist nicht verfügbar.");
  }
  return SecureStore.getItemAsync(STORAGE_KEY);
}

export async function saveMistralApiKey(value: string): Promise<void> {
  const key = value.trim();
  if (key.length < 8 || key.length > 512 || /\s/.test(key)) {
    throw new Error("Bitte füge einen gültigen Mistral API-Key ein.");
  }
  if (Platform.OS === "web") {
    if (typeof window === "undefined") throw new Error("Der lokale Browserspeicher ist nicht verfügbar.");
    try {
      window.localStorage.setItem(STORAGE_KEY, key);
      return;
    } catch {
      throw new Error("Der Schlüssel konnte nicht lokal im Browser gespeichert werden.");
    }
  }
  if (!(await SecureStore.isAvailableAsync())) {
    throw new Error("Der geschützte Gerätespeicher ist nicht verfügbar.");
  }
  await SecureStore.setItemAsync(STORAGE_KEY, key, {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  });
}

export async function deleteMistralApiKey(): Promise<void> {
  if (Platform.OS === "web") {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      return;
    } catch {
      throw new Error("Der Schlüssel konnte nicht aus dem Browser entfernt werden.");
    }
  }
  await SecureStore.deleteItemAsync(STORAGE_KEY);
}
