// API client for the StudentHub backend. Auth token lives in secure storage
// (Keychain/EncryptedSharedPreferences on native, localStorage shim on web).
import { Platform } from "react-native";

import { storage } from "@/src/utils/storage";

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL ?? "";
export const API_URL = `${BASE}/api`;
export const TOKEN_KEY = "auth_token";

/** Full URL for a path the server sent back, e.g. an avatar "/api/avatars/av_1a2b". */
export function absoluteUrl(path: string): string {
  return /^https?:\/\//.test(path) ? path : `${BASE}${path}`;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function getToken(): Promise<string> {
  return (await storage.secureGet(TOKEN_KEY, "")) ?? "";
}

export async function setToken(token: string): Promise<void> {
  await storage.secureSet(TOKEN_KEY, token);
}

export async function clearToken(): Promise<void> {
  await storage.secureRemove(TOKEN_KEY);
}

type ApiOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  auth?: boolean;
};

export async function api<T = any>(path: string, opts: ApiOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  if (opts.auth !== false) {
    const token = await getToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: opts.method ?? "GET",
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "Cannot reach the server. Check your connection");
  }
  if (res.status === 401) {
    await clearToken();
    throw new ApiError(401, "Please sign in again");
  }
  if (!res.ok) {
    let message = "Something went wrong. Please try again";
    try {
      const data = await res.json();
      if (typeof data?.detail === "string") message = data.detail;
    } catch {
      // keep default message
    }
    throw new ApiError(res.status, message);
  }
  return res.json();
}

// ---------------------------------------------------- AI tutor SSE streaming
// The global fetch on a phone IS expo/fetch (SDK 54+), which supports streaming
// response bodies; the web preview streams natively.

export type TutorStreamHandlers = {
  onDelta: (text: string) => void;
  onDone?: (fullText: string) => void;
  onError?: (message: string) => void;
};

export async function streamTutorMessage(
  chatId: string,
  text: string,
  lang: string,
  handlers: TutorStreamHandlers,
  context = "",
): Promise<void> {
  const token = await getToken();
  let res: Response;
  try {
    res = await fetch(`${API_URL}/tutor/chats/${chatId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ text, lang, context }),
    });
  } catch {
    handlers.onError?.("Cannot reach the tutor. Check your connection");
    return;
  }
  if (!res.ok || !res.body) {
    handlers.onError?.(res.status === 404 ? "This chat no longer exists" : "The tutor is unavailable right now");
    return;
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let failed = false;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n\n");
    buffer = parts.pop() ?? "";
    for (const part of parts) {
      const line = part.trim();
      if (!line.startsWith("data:")) continue;
      try {
        const payload = JSON.parse(line.slice(5).trim());
        if (payload.type === "delta") handlers.onDelta(payload.text);
        else if (payload.type === "done") handlers.onDone?.(payload.text ?? "");
        else if (payload.type === "error") {
          failed = true;
          handlers.onError?.(payload.message ?? "Something went wrong");
        }
      } catch {
        // skip malformed chunk
      }
    }
  }
  if (failed) handlers.onError?.("The tutor could not reply. Try resending your message");
}

// Google sign-in helper (Emergent managed OAuth)
export function googleAuthUrl(): string {
  const redirect =
    Platform.OS === "web" ? `${window.location.origin}/` : /* native: Linking.createURL('') */ "";
  return `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirect)}`;
}
