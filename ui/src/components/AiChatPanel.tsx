// Inspector ▸ AI: conversational assistant for building and editing embroidery
// designs directly from the right-hand panel.

import { Send, Sparkles, Trash2, Wand2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { optimizeOrder } from "../lib/actions";
import { aiAsk, aiLabel, aiSetup, type AiSetup } from "../lib/ai";
import { appKnowledge, currentShell } from "../lib/appKnowledge";
import { defaultFill, defaultRunning, defaultSatin, ellipsePath, rectPath, uid } from "../lib/geometry";
import { localAppAnswer } from "../lib/localAppHelp";
import { createTextAt } from "../lib/textOps";
import { useScrollHint } from "../lib/useScrollHint";
import { useStore } from "../store";
import type { DesignObject, Fabric, StitchParams, Thread } from "../types";
import { Btn, TextArea } from "./ui";

type AgentAction =
  | { type: "add_ellipse"; name?: string; cx: number; cy: number; rx: number; ry: number; stitch?: "fill" | "satin" | "running"; color?: string }
  | { type: "add_rect"; name?: string; x: number; y: number; w: number; h: number; stitch?: "fill" | "satin" | "running"; color?: string }
  | { type: "add_text"; text: string; x?: number; y?: number; size?: number; color?: string }
  | { type: "set_fabric"; fabric: Fabric }
  | { type: "optimize" };

interface ChatMsg {
  id: string;
  role: "user" | "assistant";
  text: string;
  error?: boolean;
  actions?: AgentAction[];
  applied?: boolean;
}

const QUICK_PROMPTS: { label: string; prompt: string; offline?: boolean }[] = [
  { label: "Build a circular badge", prompt: "Build a circular badge in the centre of the hoop with a satin border", offline: true },
  { label: "Add 'Welcome' lettering", prompt: "Add 'Welcome' lettering in the centre of the hoop", offline: true },
  { label: "Optimise stitch order", prompt: "Optimise the stitch order of this design", offline: true },
  { label: "Check density & fabric", prompt: "Review this design's stitch count, fabric preset, and suggest improvements" },
  { label: "Find a setting", prompt: "Where do I change the hoop and the fabric on this device? Where are they on the other shell?", offline: true },
];

const SYSTEM_PROMPT = `You are the built-in Embroidery Agent inside Your Embroidery Software.
You help with two kinds of request:
1. Designing, editing and troubleshooting machine embroidery. Keep replies concise and practical.
2. Explaining the app itself: where a tool, command, setting, panel or dialog is, what it does, and its exact label on this device and on the other shell. The APP KNOWLEDGE section below is authoritative for these answers. Use it before your general knowledge, keep its labels exact, and never invent a control that is not there.

The chat shows your reply as plain text: use short paragraphs and simple "-" lists, not Markdown tables, headings or bold.

When the user asks you to build or modify the design, you may include a single JSON code block at the end of your reply with an array of actions:
\`\`\`json
[
  { "type": "add_ellipse", "name": "Badge fill", "cx": 50, "cy": 50, "rx": 35, "ry": 35, "stitch": "fill", "color": "#1f4e8c" },
  { "type": "add_rect", "name": "Frame", "x": 15, "y": 25, "w": 70, "h": 50, "stitch": "satin", "color": "#d4af37" },
  { "type": "add_text", "text": "Welcome", "x": 50, "y": 50, "size": 12, "color": "#ffffff" },
  { "type": "set_fabric", "fabric": "cotton" },
  { "type": "optimize" }
]
\`\`\`
Coordinates are in millimetres relative to the hoop centre or top-left (default hoop is usually 100x100 mm with centre at 50,50).`;

function ensureThread(threads: Thread[], color?: string): { threads: Thread[]; threadId: string } {
  const hex = (color || "#0067c0").toLowerCase();
  const hit = threads.find((t) => t.color.toLowerCase() === hex);
  if (hit) return { threads, threadId: hit.id };
  const id = uid();
  return { threads: [...threads, { id, name: hex, color: hex, brand: "", code: "" }], threadId: id };
}

function stitchOf(kind: "fill" | "satin" | "running" = "fill"): StitchParams {
  if (kind === "satin") return { type: "satin", ...defaultSatin() };
  if (kind === "running") return { type: "running", ...defaultRunning() };
  return { type: "fill", ...defaultFill() };
}

async function applyActions(actions: AgentAction[]): Promise<string> {
  const s = useStore.getState();
  const newObjects: DesignObject[] = [];
  let threads = [...s.doc.threads];
  let fabric: Fabric | null = null;
  let doOpt = false;
  const textJobs: { text: string; x: number; y: number; size: number; color?: string }[] = [];

  const cx = s.doc.hoop.width / 2;
  const cy = s.doc.hoop.height / 2;

  for (const a of actions) {
    if (a.type === "add_ellipse") {
      const t = ensureThread(threads, a.color);
      threads = t.threads;
      newObjects.push({
        id: uid(),
        name: a.name || "Badge ellipse",
        thread: t.threadId,
        visible: true,
        locked: false,
        paths: [ellipsePath(a.cx ?? cx, a.cy ?? cy, Math.max(2, a.rx || 25), Math.max(2, a.ry || 25))],
        stitch: stitchOf(a.stitch),
        trimAfter: false,
        stopAfter: false,
      });
    } else if (a.type === "add_rect") {
      const t = ensureThread(threads, a.color);
      threads = t.threads;
      newObjects.push({
        id: uid(),
        name: a.name || "Rectangle",
        thread: t.threadId,
        visible: true,
        locked: false,
        paths: [rectPath(a.x ?? cx - 25, a.y ?? cy - 15, Math.max(2, a.w || 50), Math.max(2, a.h || 30))],
        stitch: stitchOf(a.stitch),
        trimAfter: false,
        stopAfter: false,
      });
    } else if (a.type === "add_text") {
      textJobs.push({ text: a.text || "Text", x: a.x ?? cx, y: a.y ?? cy, size: a.size ?? 12, color: a.color });
    } else if (a.type === "set_fabric") {
      fabric = a.fabric;
    } else if (a.type === "optimize") {
      doOpt = true;
    }
  }

  if (newObjects.length || fabric) {
    s.commit((d) => ({
      ...d,
      threads,
      fabric: fabric ?? d.fabric,
      objects: [...d.objects, ...newObjects],
    }));
  }
  for (const job of textJobs) {
    const t = ensureThread(useStore.getState().doc.threads, job.color);
    if (t.threads.length !== useStore.getState().doc.threads.length) {
      useStore.getState().commit((d) => ({ ...d, threads: t.threads }));
    }
    await createTextAt([job.x, job.y], job.text, { size: job.size, thread: t.threadId });
  }
  if (doOpt) optimizeOrder();
  const parts = [];
  if (newObjects.length) parts.push(`${newObjects.length} shape${newObjects.length === 1 ? "" : "s"}`);
  if (textJobs.length) parts.push(`${textJobs.length} lettering`);
  if (fabric) parts.push(`fabric → ${fabric}`);
  if (doOpt) parts.push("optimised stitch order");
  return parts.length ? `Applied: ${parts.join(", ")}.` : "No canvas changes.";
}

function extractActions(reply: string): { cleanText: string; actions: AgentAction[] } {
  const m = reply.match(/```json\s*([\s\S]*?)```/i);
  if (!m) return { cleanText: reply.trim(), actions: [] };
  try {
    const parsed = JSON.parse(m[1]) as unknown;
    const actions = Array.isArray(parsed) ? (parsed as AgentAction[]) : [];
    const cleanText = reply.replace(m[0], "").trim();
    return { cleanText, actions };
  } catch {
    return { cleanText: reply.trim(), actions: [] };
  }
}

/** Built-in local fallback so quick build commands work even without an external API key. */
function localCommandFallback(prompt: string): { text: string; actions: AgentAction[] } | null {
  const q = prompt.trim().toLowerCase();
  const { width, height } = useStore.getState().doc.hoop;
  const cx = Math.round(width / 2);
  const cy = Math.round(height / 2);

  if (q.includes("badge") || q.includes("circle") || q.includes("ellipse")) {
    const r = Math.max(12, Math.min(cx, cy) - 10);
    return {
      text: `Created a ${r * 2} × ${r * 2} mm circular badge with a fill base and satin border at the hoop centre.`,
      actions: [
        { type: "add_ellipse", name: "Badge base", cx, cy, rx: r, ry: r, stitch: "fill", color: "#1f4e8c" },
        { type: "add_ellipse", name: "Badge border", cx, cy, rx: r, ry: r, stitch: "satin", color: "#f2b632" },
      ],
    };
  }
  if (q.includes("optimise") || q.includes("optimize")) {
    return {
      text: "Running stitch-order optimisation on your current design.",
      actions: [{ type: "optimize" }],
    };
  }
  const textMatch = prompt.match(/(?:add|create|write)\s+['"“]([^'"”]+)['"”]/i) || prompt.match(/lettering\s+['"“]?([a-z0-9 ]+)['"”]?/i);
  if (textMatch || q.includes("welcome")) {
    const word = textMatch?.[1]?.trim() || "Welcome";
    return {
      text: `Added “${word}” lettering at the centre of the hoop.`,
      actions: [{ type: "add_text", text: word, x: cx, y: cy, size: 12, color: "#0067c0" }],
    };
  }
  if (q.includes("rect") || q.includes("frame") || q.includes("box")) {
    return {
      text: "Added a satin-stitched rectangular frame centred in the hoop.",
      actions: [{ type: "add_rect", name: "Satin frame", x: cx - 30, y: cy - 20, w: 60, h: 40, stitch: "satin", color: "#0067c0" }],
    };
  }
  return null;
}

export function AiChatPanel() {
  const [setup, setSetup] = useState<AiSetup | null | undefined>(undefined);
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const attachLog = useScrollHint<HTMLDivElement>(logRef);

  useEffect(() => {
    void aiSetup().then(setSetup);
  }, []);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [messages, busy]);

  const send = async (textOverride?: string) => {
    const prompt = (textOverride ?? input).trim();
    if (!prompt || busy) return;
    if (!textOverride) setInput("");

    const userMsg: ChatMsg = { id: uid(), role: "user", text: prompt };
    setMessages((m) => [...m, userMsg]);
    setBusy(true);

    try {
      if (!setup) {
        const local = localCommandFallback(prompt);
        if (local) {
          const summary = await applyActions(local.actions);
          setMessages((m) => [...m, { id: uid(), role: "assistant", text: `${local.text}\n${summary}`, actions: local.actions, applied: true }]);
          return;
        }
        const help = localAppAnswer(prompt, currentShell());
        if (help) {
          setMessages((m) => [...m, { id: uid(), role: "assistant", text: help }]);
          return;
        }
      }

      const s = useStore.getState();
      const platform = currentShell();
      const ctx = {
        environment: platform,
        viewport: `${window.innerWidth} × ${window.innerHeight}`,
        design: s.doc.name,
        hoopMm: [s.doc.hoop.width, s.doc.hoop.height],
        fabric: s.doc.fabric,
        objects: s.doc.objects.length,
        selected: s.selection.length,
        stitches: s.plan?.stats?.stitches ?? 0,
      };
      const history = messages
        .slice(-6)
        .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.text}`)
        .join("\n\n");
      const userPrompt = `Current design context: ${JSON.stringify(ctx)}${history ? `\n\nRecent conversation:\n${history}` : ""}\n\nUser request: ${prompt}`;
      const raw = await aiAsk({ system: `${SYSTEM_PROMPT}\n\n${appKnowledge(platform)}`, user: userPrompt });
      const { cleanText, actions } = extractActions(raw);
      setMessages((m) => [...m, { id: uid(), role: "assistant", text: cleanText || "Ready to apply.", actions: actions.length ? actions : undefined }]);
    } catch (e) {
      setMessages((m) => [...m, { id: uid(), role: "assistant", text: (e as Error).message, error: true }]);
    } finally {
      setBusy(false);
    }
  };

  const applyMsg = async (id: string, actions: AgentAction[]) => {
    const summary = await applyActions(actions);
    useStore.getState().toast(summary, "success");
    setMessages((m) => m.map((x) => (x.id === id ? { ...x, applied: true } : x)));
  };

  return (
    <div className="ai-chat">
      <div className="ai-head">
        <span
          className="ai-provider"
          title={setup ? `Connected to ${aiLabel(setup)}` : "Local agent commands active; configure an API key in Preferences for full chat"}
        >
          <Sparkles size={13} />
          {setup === undefined ? "Checking AI…" : setup ? aiLabel(setup) : "Local Agent (no API key)"}
        </span>
        {messages.length > 0 && (
          <Btn size="small" variant="subtle" icon={<Trash2 size={12} />} onClick={() => setMessages([])} title="Clear conversation">
            Clear
          </Btn>
        )}
      </div>

      <div className="ai-log" ref={attachLog} role="region" aria-label="AI conversation" tabIndex={0}>
        {messages.length === 0 ? (
          <div className="ai-welcome">
            <h4>Embroidery AI Agent</h4>
            <p>
              {setup === null
                ? "Quick build commands and app-location questions work offline. Connect an AI provider to ask about stitch density, fabric, or for a conversational answer."
                : "Ask the agent to build shapes, lettering, or badges, check density & fabric, optimise your stitch order, or explain where any tool, setting or command lives — on this device and on the other shell."}
            </p>
            <div className="ai-prompts">
              {QUICK_PROMPTS.filter((q) => q.offline || setup).map((q) => (
                <Btn key={q.label} size="small" icon={<Wand2 size={12} />} onClick={() => void send(q.prompt)}>
                  {q.label}
                </Btn>
              ))}
            </div>
            {setup === null && (
              <p className="hint">
                Tip: Quick build commands work offline right now. Connect OpenAI or Gemini in{" "}
                <button className="link" onClick={() => useStore.getState().openSettings("digitizer")}>
                  Preferences
                </button>{" "}
                for full conversational design.
              </p>
            )}
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={`ai-msg ${m.role}${m.error ? " error" : ""}`}>
              <span className="ai-msg-role">{m.role === "user" ? "You" : "Agent"}</span>
              <span>{m.text}</span>
              {m.actions && m.actions.length > 0 && (
                <div className="ai-msg-actions">
                  <Btn
                    size="small"
                    variant={m.applied ? "secondary" : "primary"}
                    disabled={m.applied}
                    icon={<Wand2 size={12} />}
                    onClick={() => void applyMsg(m.id, m.actions!)}
                  >
                    {m.applied ? "Applied to canvas" : "Apply to canvas"}
                  </Btn>
                </div>
              )}
            </div>
          ))
        )}
        {busy && (
          <div className="ai-msg assistant">
            <span className="ai-msg-role">Agent</span>
            <span className="hint">Thinking…</span>
          </div>
        )}
      </div>

      <div className="ai-composer">
        <TextArea
          placeholder="Ask about the design or the app…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send();
            }
          }}
          rows={2}
          aria-label="Message to AI agent"
        />
        <div className="ai-composer-foot">
          <span className="ai-composer-hint">Enter to send · Shift+Enter newline</span>
          <Btn size="small" variant="primary" disabled={busy || !input.trim()} icon={<Send size={12} />} onClick={() => void send()}>
            Send
          </Btn>
        </div>
      </div>
    </div>
  );
}
