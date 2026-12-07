// Send to machine, inside Export: once the design has a machine file the
// machine on the network is one click away. There is nothing to choose — the
// address is found or typed, and Send puts the same file Export writes (in the
// format chosen there) onto the machine over the controller's own protocol
// (port 222). The desktop app and the Android app open the socket themselves;
// a hosted page uses the bridge on a computer beside the machine
// (lib/machineLink).

import { CheckCircle2, Loader2, RefreshCw, Send, Terminal, WifiOff } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { stitchFileBytes } from "../lib/exportFiles";
import { listEmbDesigns, MACHINE_EMB_PORT, machineTransport, scanMachines, sendEmbDesign, uniqueDesignName, type MachineTransport } from "../lib/machineLink";
import { safeSetItem } from "../lib/storage";
import { useStore } from "../store";
import type { ExportOptions } from "../types";
import { Btn } from "./ui";

/** The bridge a web page needs, on a computer beside the machine. */
const BRIDGE_COMMAND = "yes-link serve";

/** The last machine this browser (or the desktop app) sent to. */
function lastHost(): string {
  return (localStorage.getItem("yes.machine") ?? "").split(":")[0];
}

/** A dotted address, as a machine is typed in. */
function isAddress(text: string) {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(text) && text.split(".").every((part) => Number(part) <= 255);
}

export function SendToMachinePanel({
  name,
  opts,
  format = "dst",
  disabled = false,
  disabledReason,
}: {
  name: string;
  opts: ExportOptions;
  format?: string;
  /** The writer preflight failed: the same file would fail to send. */
  disabled?: boolean;
  disabledReason?: string;
}) {
  const stitches = useStore((s) => s.plan?.stats.stitches ?? 0);
  const toast = useStore((s) => s.toast);

  const [transport, setTransport] = useState<MachineTransport | null>(null);
  const [hosts, setHosts] = useState<string[]>([]);
  const [ip, setIp] = useState(lastHost);
  const [scanning, setScanning] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  // the name this design would go on under when the machine already has its own
  const [conflict, setConflict] = useState<string | null>(null);
  // bumped after a send, so the machine's list is read again
  const [reload, setReload] = useState(0);

  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const scan = useCallback(async () => {
    setScanning(true);
    try {
      const found = await scanMachines({ ports: String(MACHINE_EMB_PORT) });
      if (!mounted.current) return;
      const list = [...new Set(found.map((d) => d.ip))];
      setHosts(list);
      // the machine sent to last, else the only one that answered
      const pick = list.includes(lastHost()) ? lastHost() : list.length === 1 ? list[0] : "";
      setIp((current) => current || pick);
    } catch {
      if (mounted.current) setHosts([]);
    } finally {
      if (mounted.current) setScanning(false);
    }
  }, []);

  // What this page can do (its own sockets, or the bridge), then look around.
  useEffect(() => {
    void (async () => {
      const t = await machineTransport();
      if (!mounted.current) return;
      setTransport(t);
      if (t !== "none") await scan();
    })();
  }, [scan]);

  const host = ip.trim();
  const canSend = !disabled && !!stitches && transport !== null && transport !== "none" && !sending;

  // Read what the machine holds as soon as it has an address: a file with this
  // name is found before sending, not after.
  useEffect(() => {
    setConflict(null);
    const at = ip.trim();
    if (!isAddress(at) || !transport || transport === "none") return;
    let live = true;
    listEmbDesigns({ ip: at })
      .then((list) => {
        if (!live) return;
        const unique = uniqueDesignName(list, name);
        setConflict(unique === name ? null : unique);
      })
      .catch(() => live && setConflict(null));
    return () => {
      live = false;
    };
  }, [ip, name, transport, reload]);

  const send = async () => {
    if (disabled) return;
    if (!isAddress(host)) {
      setError("Type the machine's address, like 192.168.2.43.");
      return;
    }
    setSending(true);
    setError(null);
    setResult(null);
    try {
      // the bytes Export would write, so what goes out is what was chosen
      const bytes = await stitchFileBytes(useStore.getState().doc, opts, format);
      // read the machine's list once more, so a name it holds is never reused
      let chosen = conflict ?? name;
      try {
        chosen = uniqueDesignName(await listEmbDesigns({ ip: host }), name);
      } catch {
        // the list may fail; the upload then renames the design on the machine
      }
      const sent = await sendEmbDesign({ ip: host, name: chosen, bytes });
      if (!mounted.current) return;
      const stored = sent.name || chosen;
      const text =
        sent.renamed || stored !== name ? `A design named ${name} is already on the machine, so this one went on as ${stored}` : `Sent ${name} to ${host}`;
      setResult(text);
      toast(text, "success");
      safeSetItem("yes.machine", host);
      setReload((n) => n + 1);
    } catch (e) {
      if (mounted.current) setError((e as Error).message);
    } finally {
      if (mounted.current) setSending(false);
    }
  };

  const copyCommand = async () => {
    try {
      await navigator.clipboard.writeText(BRIDGE_COMMAND);
      setCopied(true);
      setTimeout(() => mounted.current && setCopied(false), 1500);
    } catch {
      toast("Could not copy the command — select it and copy it by hand", "error");
    }
  };

  return (
    <div className="ml">
      <div className="ml-row">
        <input
          className="input mono"
          placeholder="192.168.2.43"
          value={ip}
          onChange={(e) => setIp(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && void send()}
          aria-label="The machine's address"
        />
        <Btn
          variant="primary"
          disabled={!canSend}
          onClick={() => void send()}
          title={
            disabled
              ? (disabledReason ?? "The chosen format cannot hold this design")
              : stitches
                ? `Send ${name} to the machine`
                : "This design has no stitches yet"
          }
        >
          {sending ? (
            <>
              <Loader2 size={14} className="ml-spin" /> Sending…
            </>
          ) : (
            <>
              <Send size={14} /> Send
            </>
          )}
        </Btn>
      </div>

      {transport === null ? (
        <div className="ml-scan">
          <Loader2 size={14} className="ml-spin" /> Looking for a machine…
        </div>
      ) : transport === "none" ? (
        <div className="ml-note">
          <WifiOff size={16} />
          <div>
            <b>A web page cannot open a network socket</b>
            <p className="hint">
              Run the small bridge on a computer beside the machine: it finds the machine and sends the file, while this page stays where it is. Nothing to
              install on the machine itself.
            </p>
            <code className="ml-cmd">{BRIDGE_COMMAND}</code>
            <div className="ml-actions">
              <Btn size="small" icon={<Terminal size={13} />} onClick={() => void copyCommand()}>
                {copied ? "Copied" : "Copy command"}
              </Btn>
            </div>
          </div>
        </div>
      ) : (
        <>
          {scanning ? (
            <div className="ml-scan">
              <Loader2 size={14} className="ml-spin" /> Searching your network…
            </div>
          ) : hosts.length > 0 ? (
            <div className="ml-hosts">
              {hosts.map((h) => (
                <Btn key={h} size="small" variant={h === host ? "primary" : "secondary"} onClick={() => setIp(h)} title={`Send to ${h}`}>
                  {h}
                </Btn>
              ))}
            </div>
          ) : (
            <p className="hint">No machine answered — check it is switched on and on this network, or type its address.</p>
          )}
          <div className="ml-actions">
            <Btn size="small" variant="subtle" icon={<RefreshCw size={13} />} disabled={scanning} onClick={() => void scan()} title="Search the network again">
              Find machines
            </Btn>
          </div>
        </>
      )}

      {conflict && (
        <p className="hint ml-taken">
          A design named <b>{name}</b> is already on {host}, so this one goes on as <b>{conflict}</b>.
        </p>
      )}
      <p className="hint">
        Sent as {name} over the machine's own protocol, port {MACHINE_EMB_PORT} — the same file Export writes. A name the machine already holds goes on as{" "}
        <code>_2</code>, so nothing there is overwritten.
      </p>
      {!stitches && <p className="hint ml-error">This design has no stitches yet — draw or add something first.</p>}
      {result && (
        <div className="ml-note ml-ok">
          <CheckCircle2 size={16} />
          <span>{result}</span>
        </div>
      )}
      {error && (
        <div className="ml-note ml-error">
          <b>Could not send</b>
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
