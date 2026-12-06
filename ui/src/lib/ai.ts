// The optional AI: a language model the editor may ask for advice. (The
// digitizer's own helpers run on this device and are not this.)
//
// Two kinds of provider answer, and the key lives in one of two places:
//
// - The server's environment, when the page is served by Yes's own server
//   (server/main.mjs, /api/ai). AI_API_KEY with AI_BASE_URL and AI_MODEL for
//   any OpenAI-compatible endpoint, GEMINI_API_KEY with GEMINI_MODEL, or
//   NVIDIA_API_KEY with NVIDIA_MODEL for NVIDIA Nemotron. The key stays on the
//   server; the page never sees it.
// - This build's environment otherwise: VITE_OPENAI_KEY, VITE_OPENAI_URL,
//   VITE_OPENAI_MODEL, VITE_GEMINI_KEY, VITE_GEMINI_MODEL, VITE_NVIDIA_KEY,
//   VITE_NVIDIA_URL, VITE_NVIDIA_MODEL and VITE_AI_PROVIDER. Vite bakes those
//   into the page, so use them for a local or trusted endpoint only.
//
// Nothing runs until someone asks for it (Optimise ▸ AI optimise, which sends
// the design's settings — no pictures, no stitches).

import { clearCloudAuth, signedIn } from "./cloud";
import { storedCloudToken } from "./cloudAuth";
import { serverAvailable } from "./serverFiles";

export type AiProvider = "openai" | "gemini" | "nvidia";

export interface AiSetup {
  provider: AiProvider;
  model: string;
  /** The server's env (nothing secret here) or this build's env (the page calls the provider itself). */
  via: "server" | "env";
  /** An OpenAI-compatible base URL, when the page calls the provider. */
  baseUrl?: string;
  /** The key, when the page calls the provider. */
  key?: string;
}

export interface AiPrompt {
  system: string;
  user: string;
}

/** What to tell someone with no provider set up. */
export const AI_NOT_SET_UP =
  "No AI is set up. Put AI_API_KEY (with AI_BASE_URL and AI_MODEL), GEMINI_API_KEY or NVIDIA_API_KEY in the server's environment — Preferences ▸ Digitizer ▸ AI optimise shows how — and ask again.";

/** The server has a key, but it wants the account's session before it spends it. */
export const AI_SIGN_IN = "Sign in to Your Embroidery Software to use the AI: the key stays on the server, so the server asks for your account's session.";

const api = (path: string) => new URL(`api/${path}`, document.baseURI);

/** The server's AI is behind the same sign-in as the server folder. */
const authHeaders = (): Record<string, string> => {
  const token = storedCloudToken();
  return token ? { Authorization: `JWT ${token}` } : {};
};

/** A provider from this build's env, or null when it has no key. */
function envSetup(): AiSetup | null {
  const env = import.meta.env;
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : "");
  const openai: AiSetup | null = str(env.VITE_OPENAI_KEY)
    ? {
        provider: "openai",
        model: str(env.VITE_OPENAI_MODEL) || "gpt-4o-mini",
        via: "env",
        baseUrl: str(env.VITE_OPENAI_URL) || "https://api.openai.com/v1",
        key: str(env.VITE_OPENAI_KEY),
      }
    : null;
  const gemini: AiSetup | null = str(env.VITE_GEMINI_KEY)
    ? { provider: "gemini", model: str(env.VITE_GEMINI_MODEL) || "gemini-2.0-flash", via: "env", key: str(env.VITE_GEMINI_KEY) }
    : null;
  const nvidia: AiSetup | null = str(env.VITE_NVIDIA_KEY)
    ? {
        provider: "nvidia",
        model: str(env.VITE_NVIDIA_MODEL) || "nvidia/nemotron-3.5-lightning-30b-a3b",
        via: "env",
        baseUrl: str(env.VITE_NVIDIA_URL) || "https://integrate.api.nvidia.com/v1",
        key: str(env.VITE_NVIDIA_KEY),
      }
    : null;
  const want = str(env.VITE_AI_PROVIDER).toLowerCase();
  if (want === "gemini") return gemini ?? openai ?? nvidia;
  if (want === "nvidia") return nvidia ?? openai ?? gemini;
  if (want === "openai") return openai ?? gemini ?? nvidia;
  return openai ?? gemini ?? nvidia;
}

let found: Promise<AiSetup | null> | null = null;
/** The server answered 401/403: it has a key, but wants the account's session. */
let denied = false;

/** The provider this page may use, or null. Asked once (the server first, then the build's env). */
export function aiSetup(refresh = false): Promise<AiSetup | null> {
  if (refresh) {
    found = null;
    denied = false;
  }
  const asked = (found ??= (async () => {
    if (await serverAvailable()) {
      try {
        const r = await fetch(api("ai"), { headers: { Accept: "application/json", ...authHeaders() } });
        if (r.status === 401 || r.status === 403) {
          denied = true;
          // The session the server wants has ended: go back to the sign-in
          // screen (the gate reloads on this), rather than leaving a panel
          // that cannot use the server's key.
          if (signedIn()) clearCloudAuth();
        }
        const body = (await r.json().catch(() => null)) as { provider?: unknown; model?: unknown } | null;
        if (body?.provider === "openai" || body?.provider === "gemini" || body?.provider === "nvidia")
          return { provider: body.provider, model: typeof body.model === "string" ? body.model : "", via: "server" };
      } catch {
        // the API could not answer: a key from this build's own env is all there is
      }
    }
    return envSetup();
  })());
  return asked.then((setup) => {
    // A miss (signed out, or no key yet) is asked again next time: signing in
    // or adding a key should not need a reload.
    if (!setup) found = null;
    return setup;
  });
}

/**
 * What the provider is called in the interface: "OpenAI-compatible gpt-4o-mini",
 * "Gemini gemini-2.0-flash", "NVIDIA Nemotron nvidia/nemotron-3.5-lightning-30b-a3b".
 */
export const aiLabel = (s: AiSetup) =>
  [s.provider === "gemini" ? "Gemini" : s.provider === "nvidia" ? "NVIDIA Nemotron" : "OpenAI-compatible", s.model].filter(Boolean).join(" ");

/** The text in a provider's error answer, or "". */
function providerError(body: unknown): string {
  if (!body || typeof body !== "object") return "";
  const e = (body as { error?: unknown }).error;
  if (typeof e === "string") return e;
  if (e && typeof e === "object") {
    const m = (e as { message?: unknown }).message;
    if (typeof m === "string") return m;
  }
  return "";
}

/** A message's content: a plain string, or the parts some providers answer with. */
function textOf(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content.map((p) => (p && typeof p === "object" && typeof (p as { text?: unknown }).text === "string" ? (p as { text: string }).text : "")).join("");
}

async function askServer(p: AiPrompt, signal: AbortSignal): Promise<string> {
  const r = await fetch(api("ai"), {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify(p),
    signal,
  });
  const body = (await r.json().catch(() => null)) as { text?: unknown; error?: unknown } | null;
  if (!r.ok) {
    // The session ended mid-chat: go back to the sign-in screen rather than
    // leaving a panel the server will keep refusing.
    if (r.status === 401 || r.status === 403) {
      denied = true;
      if (signedIn()) clearCloudAuth();
      throw new Error(AI_SIGN_IN);
    }
    throw new Error(typeof body?.error === "string" && body.error ? body.error : `${r.status} ${r.statusText}`);
  }
  return typeof body?.text === "string" ? body.text : "";
}

async function askGemini(s: AiSetup, p: AiPrompt, signal: AbortSignal): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(s.model)}:generateContent?key=${encodeURIComponent(s.key ?? "")}`;
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal,
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: p.system }] },
      contents: [{ role: "user", parts: [{ text: p.user }] }],
      generationConfig: { temperature: 0.2 },
    }),
  });
  const body = (await r.json().catch(() => null)) as { candidates?: { content?: { parts?: unknown } }[] } | null;
  if (!r.ok) throw new Error(providerError(body) || `${r.status} ${r.statusText}`);
  const parts = body?.candidates?.[0]?.content?.parts;
  return Array.isArray(parts)
    ? parts.map((x) => (x && typeof x === "object" && typeof (x as { text?: unknown }).text === "string" ? (x as { text: string }).text : "")).join("")
    : "";
}

async function askOpenAi(s: AiSetup, p: AiPrompt, signal: AbortSignal): Promise<string> {
  const base = (s.baseUrl ?? "https://api.openai.com/v1").replace(/\/+$/, "");
  const url = /\/chat\/completions$/.test(base) ? base : `${base}/chat/completions`;
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${s.key ?? ""}` },
    signal,
    body: JSON.stringify({
      model: s.model,
      temperature: 0.2,
      // NVIDIA's Nemotron models think before they answer; the thinking can use
      // the whole reply and leave `content` null. Ask for the answer only —
      // NVIDIA accepts the flag on its other chat models too.
      ...(s.provider === "nvidia" ? { max_tokens: 2048, chat_template_kwargs: { enable_thinking: false } } : {}),
      messages: [
        { role: "system", content: p.system },
        { role: "user", content: p.user },
      ],
    }),
  });
  const body = (await r.json().catch(() => null)) as {
    choices?: { message?: { content?: unknown; reasoning_content?: unknown } }[];
  } | null;
  if (!r.ok) throw new Error(providerError(body) || `${r.status} ${r.statusText}`);
  const message = body?.choices?.[0]?.message;
  const text = textOf(message?.content);
  if (!text && typeof message?.reasoning_content === "string" && message.reasoning_content)
    throw new Error(
      s.provider === "nvidia"
        ? `the model (${s.model}) answered with its reasoning only — set NVIDIA_MODEL to an instruction model, for example nvidia/nemotron-3.5-bolt-e4b`
        : `the model (${s.model}) answered with its reasoning only — set AI_MODEL to an instruction model`,
    );
  return text;
}

/** Ask the configured provider a question and return its answer. */
export async function aiAsk(p: AiPrompt): Promise<string> {
  const setup = await aiSetup();
  if (!setup) throw new Error(denied ? AI_SIGN_IN : AI_NOT_SET_UP);
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 90_000);
  try {
    const text =
      setup.via === "server"
        ? await askServer(p, stop.signal)
        : setup.provider === "gemini"
          ? await askGemini(setup, p, stop.signal)
          : await askOpenAi(setup, p, stop.signal);
    const out = text.trim();
    if (!out) throw new Error("the provider answered nothing");
    return out;
  } catch (e) {
    const err = e as Error;
    throw new Error(err.name === "AbortError" ? "the provider took too long to answer" : err.message);
  } finally {
    clearTimeout(timer);
  }
}
