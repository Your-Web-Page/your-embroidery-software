// Send to machine, inside Export: once the design has a DST file the machine
// on the network is one click away. There is nothing to choose — the address
// is found or typed, and Send puts the same DST Export writes onto the machine
// over the controller's own protocol (port 222). The desktop app and the
// Android app open the socket themselves; a hosted page uses the bridge on a
// computer beside the machine (lib/machineLink).

import { ArrowRotateRight as RefreshCw, CircleCheck as CheckCircle2, CircleDashed as Loader2, CloudSlash as WifiOff, PaperPlane as Send, Terminal } from "@gravity-ui/icons";
import { useCallback, useEffect, useRef, useState } from "react";
import { stitchFileBytes } from "../lib/exportFiles";
import {
  listEmbDesigns,
  MACHINE_EMB_PORT,
  MACHINE_FILE_PORT,
  MACHINE_SCAN_PORTS,
  machineTransport,
  scanMachines,
  sendEmbDesign,
  sendToMachine,
  uniqueDesignName,
  type MachineTransport,
} from "../lib/machineLink";
import { safeSetItem, storedItem } from "../lib/storage";
import { useStore } from "../store";
import type { ExportOptions } from "../types";
import { Btn, TextInput } from "./ui";

/** The bridge a web page needs, on a computer beside the machine. */
const BRIDGE_COMMAND = "yes-link serve";

const HINT = "text-[length:var(--fs-sm)] leading-[var(--lh-relaxed)] text-[var(--muted)]";
const NOTE = "flex items-start gap-[var(--sp-2)] rounded-[var(--r-md)] border border-[var(--border)] bg-[var(--bg-2)] p-[var(--sp-2-5)] text-[length:var(--fs-sm)] [&>svg]:mt-[var(--sp-0-5)] [&>svg]:shrink-0 [&_b]:mb-[var(--sp-1)] [&_b]:block";
const SCAN = "flex items-center gap-[var(--sp-2)] py-[var(--sp-1-5)] text-[length:var(--fs-sm)] text-[var(--muted)]";
const ACTIONS = "mt-[var(--sp-1-5)] flex flex-wrap gap-[var(--sp-1-5)]";

/** The last machine this browser (or the desktop app) sent to. */
function lastHost(): string {
  return (storedItem("yes.machine") ?? "").split(":")[0];
}

/** The ports a machine takes a print job on: a raw job, or the print queue. */
const PRINT_PORTS = [9100, 515];

/** One address found on the network, and the ports it answered on. */
interface Found {
  ip: string;
  ports: number[];
}

/** A dotted address, as a machine is typed in. */
function isAddress(text: string) {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(text) && text.split(".").every((part) => Number(part) <= 255);
}

export function SendToMachinePanel({
  name,
  opts,
  disabled = false,
  disabledReason,
}: {
  name: string;
  opts: ExportOptions;
  /** The writer preflight failed: the same file would fail to send. */
  disabled?: boolean;
  disabledReason?: string;
}) {
  const stitches = useStore((s) => s.plan?.stats.stitches ?? 0);
  const toast = useStore((s) => s.toast);

  const [transport, setTransport] = useState<MachineTransport | null>(null);
  const [found, setFound] = useState<Found[]>([]);
  const [scanError, setScanError] = useState<string | null>(null);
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
    setScanError(null);
    try {
      // every port a machine or printer answers on, not only its own protocol:
      // a printer that takes print jobs on 9100 says nothing on 222
      const devices = await scanMachines({ ports: MACHINE_SCAN_PORTS });
      if (!mounted.current) return;
      const byIp = new Map<string, number[]>();
      for (const d of devices) {
        // the file service alone says there is something there, not that it prints
        if (d.port === MACHINE_FILE_PORT) continue;
        byIp.set(
          d.ip,
          [...new Set([...(byIp.get(d.ip) ?? []), d.port])].sort((a, b) => a - b),
        );
      }
      const list = [...byIp].map(([ip, ports]) => ({ ip, ports }));
      setFound(list);
      // the machine sent to last, else the only one that answered
      const hosts = list.map((f) => f.ip);
      const pick = hosts.includes(lastHost()) ? lastHost() : hosts.length === 1 ? hosts[0] : "";
      setIp((current) => current || pick);
    } catch (e) {
      if (!mounted.current) return;
      setFound([]);
      // say why: no Wi-Fi, a blocked app or an unreachable bridge is not the
      // same as a machine that is switched off
      setScanError((e as Error).message || "The network search failed.");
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
  // how this address takes a file: its own protocol when it answers on 222,
  // else a print job on the port it was found on, else its own protocol
  const ports = found.find((f) => f.ip === host)?.ports ?? [];
  // a raw job (9100) before the print queue (515): every machine takes it
  const printPort = PRINT_PORTS.find((p) => ports.includes(p));
  const ownProtocol = ports.length === 0 || ports.includes(MACHINE_EMB_PORT);
  const canSend = !disabled && !!stitches && transport !== null && transport !== "none" && !sending;

  // Read what the machine holds as soon as it has an address: a file with this
  // name is found before sending, not after.
  useEffect(() => {
    setConflict(null);
    const at = ip.trim();
    if (!ownProtocol || !isAddress(at) || !transport || transport === "none") return;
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
  }, [ip, name, transport, reload, ownProtocol]);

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
      // the DST bytes Export would write, so what goes out is what was written
      const bytes = await stitchFileBytes(useStore.getState().doc, opts);
      let text: string;
      if (!ownProtocol && printPort) {
        // found as a printer: the file goes on as a print job, the way the
        // machine's print queue expects it
        const sent = await sendToMachine({ ip: host, port: printPort, name, bytes });
        text = `Sent ${name} to ${host} as a print job on port ${printPort} (${sent.toLocaleString()} bytes)`;
      } else {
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
        text =
          sent.renamed || stored !== name ? `A design named ${name} is already on the machine, so this one went on as ${stored}` : `Sent ${name} to ${host}`;
      }
      if (!mounted.current) return;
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
    <div className="mt-[var(--sp-1)] flex flex-col gap-[var(--sp-2)]">
      <div className="flex items-center gap-[var(--sp-1-5)]">
        <TextInput
          className="min-w-0 flex-1 [font-family:var(--mono)] text-[length:var(--fs-sm)]"
          placeholder="192.168.2.43"
          value={ip}
          onChange={(e) => setIp(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && void send()}
          aria-label="The machine's address"
        />
        <Btn
          className="flex-none"
          variant="primary"
          disabled={!canSend}
          onClick={() => void send()}
          title={disabled ? (disabledReason ?? "DST cannot hold this design") : stitches ? `Send ${name} to the machine` : "This design has no stitches yet"}
        >
          {sending ? (
            <>
              <Loader2 width={14} height={14} className="animate-spin" /> Sending…
            </>
          ) : (
            <>
              <Send width={14} height={14} /> Send
            </>
          )}
        </Btn>
      </div>

      {transport === null ? (
        <div className={SCAN}>
          <Loader2 width={14} height={14} className="animate-spin" /> Looking for a machine…
        </div>
      ) : transport === "none" ? (
        <div className={NOTE}>
          <WifiOff width={16} height={16} />
          <div>
            <b>A web page cannot open a network socket</b>
            <p className={`${HINT} p-0`}>
              Run the small bridge on a computer beside the machine: it finds the machine and sends the file, while this page stays where it is. Nothing to
              install on the machine itself.
            </p>
            <code className="mt-[var(--sp-1-5)] block select-all overflow-x-auto whitespace-nowrap rounded-[var(--r-sm)] border border-[var(--border)] bg-[var(--bg)] px-[var(--sp-2)] py-[var(--sp-1-5)] font-mono text-[length:var(--fs-xs)] text-[var(--text)]">{BRIDGE_COMMAND}</code>
            <div className={ACTIONS}>
              <Btn size="small" icon={<Terminal width={13} height={13} />} onClick={() => void copyCommand()}>
                {copied ? "Copied" : "Copy command"}
              </Btn>
            </div>
          </div>
        </div>
      ) : (
        <>
          {scanning ? (
            <div className={SCAN}>
              <Loader2 width={14} height={14} className="animate-spin" /> Searching your network…
            </div>
          ) : found.length > 0 ? (
            <div className="flex flex-wrap gap-[var(--sp-1)] [&_button]:tabular-nums">
              {found.map((f) => (
                <Btn
                  className="tabular-nums"
                  key={f.ip}
                  size="small"
                  variant={f.ip === host ? "primary" : "secondary"}
                  onClick={() => setIp(f.ip)}
                  title={`Send to ${f.ip} — it answered on port ${f.ports.join(", ")}`}
                >
                  {f.ip}
                </Btn>
              ))}
            </div>
          ) : (
            <p className={HINT}>
              {scanError ??
                `No machine answered on port ${MACHINE_SCAN_PORTS.replaceAll(",", ", ")} — check it is switched on and on this Wi-Fi, or type its address.`}
            </p>
          )}
          <div className={ACTIONS}>
            <Btn size="small" variant="subtle" icon={<RefreshCw width={13} height={13} />} disabled={scanning} onClick={() => void scan()} title="Search the network again">
              Find machines
            </Btn>
          </div>
        </>
      )}

      {conflict && (
        <p className={`${HINT} text-[var(--muted)]`}>
          A design named <b>{name}</b> is already on {host}, so this one goes on as <b>{conflict}</b>.
        </p>
      )}
      <p className={HINT}>
        {ownProtocol ? (
          <>
            Sent as {name} over the machine's own protocol, port {MACHINE_EMB_PORT} — the same file Export writes. A name the machine already holds goes on as{" "}
            <code>_2</code>, so nothing there is overwritten.
          </>
        ) : (
          <>
            Found as a printer: sent as {name} on port {printPort}, the same file Export writes.
          </>
        )}
      </p>
      {!stitches && <p className={`${HINT} text-[var(--danger-text)]`}>This design has no stitches yet — draw or add something first.</p>}
      {result && (
        <div className={`${NOTE} items-center border-[var(--success)] text-[var(--success-text)]`}>
          <CheckCircle2 width={16} height={16} />
          <span>{result}</span>
        </div>
      )}
      {error && (
        <div className={`${NOTE} text-[var(--danger-text)]`}>
          <b>Could not send</b>
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
