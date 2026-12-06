// Send to machine: find an embroidery machine on the local network, send the
// design to it as DST the way you send a page to a printer, and list what it
// already holds. A machine that answers on its own protocol (port 222) can only
// be listed and sent to — never read back from or asked to delete — while one
// with a file service (port 21) can also be browsed. The desktop app opens the
// sockets itself; a hosted web page cannot, so it asks the small local bridge on
// a computer beside the machine (lib/machineLink).

import { CheckCircle2, FileDown, FolderOpen, Loader2, Plus, RefreshCw, Send, Terminal, Trash2, WifiOff } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MACHINE_EXT, openDocumentBytes } from "../lib/actions";
import { exportTarget, PICTURE_SETTINGS, targetBytes } from "../lib/exportFiles";
import { cleanFileName } from "../lib/machines";
import {
  deleteMachineFile,
  listEmbDesigns,
  listMachineFiles,
  machineTransport,
  MACHINE_EMB_PORT,
  MACHINE_FILE_PORT,
  MACHINE_SCAN_PORTS,
  protocolForPort,
  readMachineFile,
  scanMachines,
  sendEmbDesign,
  sendToMachine,
  type EmbDesignInfo,
  type MachineDevice,
  type MachineFileInfo,
  type MachineProtocol,
  type MachineTransport,
} from "../lib/machineLink";
import { safeSetItem } from "../lib/storage";
import { useStore } from "../store";
import { Btn, Dialog, Seg, Section } from "./ui";

/** 9100 first (a raw job), then 515 (LPR), then the file service, then the machine's own protocol. */
const rank = (port: number) => (port === 9100 ? 0 : port === 515 ? 1 : port === MACHINE_FILE_PORT ? 2 : port === MACHINE_EMB_PORT ? 3 : 4);

const byAddress = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

/** The machine to preselect: the last one sent to, else the likeliest print target. */
function preferredOf(list: MachineDevice[]): MachineDevice | undefined {
  // neither the file port nor the machine's own protocol prints a design: never preselect them
  const printable = list.filter((d) => d.port !== MACHINE_FILE_PORT && d.port !== MACHINE_EMB_PORT);
  return [...printable].sort((a, b) => rank(a.port) - rank(b.port) || byAddress(a.ip, b.ip))[0];
}

/** The last machine this browser (or desktop app) sent to. */
function lastMachine(): { ip: string; port: number } | null {
  const [ip, port] = (localStorage.getItem("yes.machine") ?? "").split(":");
  return ip && Number(port) ? { ip, port: Number(port) } : null;
}

/** The extensions a design on the machine can be opened from. */
const DESIGN_EXT = new Set([...MACHINE_EXT, "yes", "svg"]);
const extOf = (name: string) => name.split(".").pop()?.toLowerCase() ?? "";
const isDesign = (name: string) => DESIGN_EXT.has(extOf(name));

const sizeText = (size: number) => (size >= 1024 * 1024 ? `${(size / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(size / 1024))} KB`);

/** One folder down, without doubling a slash. */
const joinPath = (dir: string, name: string) => `${dir.replace(/\/+$/, "")}/${name}`;

/** A dotted address, as a machine is typed in. */
const isAddress = (text: string) => /^\d{1,3}(\.\d{1,3}){3}$/.test(text) && text.split(".").every((part) => Number(part) <= 255);

/** What a port is for, in three words. */
const portKind = (port: number) => (port === MACHINE_EMB_PORT ? "EMB" : port === MACHINE_FILE_PORT ? "files" : protocolForPort(port) === "lpr" ? "LPR" : "raw");

const portHint = (port: number) =>
  port === MACHINE_EMB_PORT
    ? "the machine's own protocol: it lists what it holds and takes new designs"
    : port === MACHINE_FILE_PORT
      ? "the machine's own files (FTP)"
      : protocolForPort(port) === "lpr"
        ? "print queue (LPR)"
        : "raw print job";

export function SendToMachineDialog({ onClose }: { onClose: () => void }) {
  const doc = useStore((s) => s.doc);
  const stats = useStore((s) => s.plan?.stats);
  const toast = useStore((s) => s.toast);
  const stitches = stats?.stitches ?? 0;

  const [transport, setTransport] = useState<MachineTransport | null>(null);
  const [devices, setDevices] = useState<MachineDevice[]>([]);
  const [scanning, setScanning] = useState(true);
  const [scanError, setScanError] = useState<string | null>(null);
  const [picked, setPicked] = useState<{ ip: string; port: number } | null>(null);
  const [protocol, setProtocol] = useState<MachineProtocol>("raw");
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // a machine discovery missed: its address and port, typed in by hand
  const [manualIp, setManualIp] = useState("");
  const [manualPort, setManualPort] = useState("9100");

  // the machine's own files: the designs stored on it, over its file service
  const [fileHost, setFileHost] = useState("");
  const [files, setFiles] = useState<MachineFileInfo[]>([]);
  const [filesPath, setFilesPath] = useState("/");
  const [filesLoading, setFilesLoading] = useState(false);
  const [filesError, setFilesError] = useState<string | null>(null);
  const [ftpUser, setFtpUser] = useState("");
  const [ftpPassword, setFtpPassword] = useState("");
  const [busyFile, setBusyFile] = useState<string | null>(null);

  // the machine's own protocol (port 222): the designs it lists, read-only
  const [embHost, setEmbHost] = useState("");
  const [designs, setDesigns] = useState<EmbDesignInfo[]>([]);

  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const choose = (d: MachineDevice) => {
    setError(null);
    setResult(null);
    // the machine's own protocol lists what it holds and takes new designs; it
    // is not a print port, so choosing it replaces a chosen raw/LPR target
    if (d.port === MACHINE_EMB_PORT) {
      setEmbHost(d.ip);
      setDesigns([]);
      setPicked(null);
      setFileHost("");
      return;
    }
    setEmbHost("");
    // whichever port is chosen, the files come from that machine
    setFileHost(d.ip);
    // the file port shows what is stored on the machine; it is not a print target
    if (d.port === MACHINE_FILE_PORT) {
      setPicked(null);
      return;
    }
    setPicked({ ip: d.ip, port: d.port });
    setProtocol(protocolForPort(d.port));
  };

  const scan = useCallback(async () => {
    setScanning(true);
    setScanError(null);
    setResult(null);
    try {
      const list = await scanMachines({ ports: MACHINE_SCAN_PORTS });
      if (!mounted.current) return;
      setDevices(list);
      const last = lastMachine();
      const found = last ? list.find((d) => d.ip === last.ip && d.port === last.port) : undefined;
      const pick = found ?? preferredOf(list) ?? list.find((d) => d.port === MACHINE_EMB_PORT);
      if (pick) choose(pick);
      else setPicked(null);
    } catch (e) {
      if (!mounted.current) return;
      setDevices([]);
      setScanError((e as Error).message);
    } finally {
      if (mounted.current) setScanning(false);
    }
  }, []);

  // Find out what this page can do, then look for a machine straight away.
  useEffect(() => {
    void (async () => {
      const t = await machineTransport();
      if (!mounted.current) return;
      setTransport(t);
      if (t === "none") {
        setScanning(false);
        return;
      }
      await scan();
    })();
  }, [scan]);

  // The DST that would go out: the engine writes it exactly as Export does.
  useEffect(() => {
    let live = true;
    if (!stitches) {
      setBytes(null);
      return;
    }
    targetBytes(doc, "dst", {}, PICTURE_SETTINGS)
      .then((b) => live && setBytes(b))
      .catch(() => live && setBytes(null));
    return () => {
      live = false;
    };
  }, [doc, stitches]);

  const groups = useMemo(() => {
    const map = new Map<string, MachineDevice[]>();
    for (const d of devices) map.set(d.ip, [...(map.get(d.ip) ?? []), d]);
    return [...map.entries()]
      .map(([ip, ports]) => ({ ip, ports: [...ports].sort((a, b) => rank(a.port) - rank(b.port)) }))
      .sort((a, b) => byAddress(a.ip, b.ip));
  }, [devices]);

  // The machine that answered on its file port: the one whose designs can be read.
  const fileService = useMemo(() => devices.find((d) => d.ip === fileHost && d.port === MACHINE_FILE_PORT), [devices, fileHost]);

  const loadFiles = useCallback(async (host: string, path: string, user: string, password: string) => {
    setFilesLoading(true);
    setFilesError(null);
    try {
      const list = await listMachineFiles({ ip: host, port: MACHINE_FILE_PORT, path, user, password });
      if (!mounted.current) return;
      setFiles(list);
    } catch (e) {
      if (!mounted.current) return;
      setFiles([]);
      setFilesError((e as Error).message);
    } finally {
      if (mounted.current) setFilesLoading(false);
    }
  }, []);

  const refreshFiles = () => {
    if (!fileHost) return;
    void loadFiles(fileHost, filesPath, ftpUser, ftpPassword);
  };

  const loadDesigns = useCallback(async (host: string) => {
    setFilesLoading(true);
    setFilesError(null);
    try {
      const list = await listEmbDesigns({ ip: host });
      if (!mounted.current) return;
      setDesigns(list);
    } catch (e) {
      if (!mounted.current) return;
      setDesigns([]);
      setFilesError((e as Error).message);
    } finally {
      if (mounted.current) setFilesLoading(false);
    }
  }, []);

  // A machine that offers its files is read as soon as it is chosen, once.
  const autoRead = useRef("");
  useEffect(() => {
    if (!fileService || !transport || transport === "none") return;
    const key = `${fileService.ip}:${MACHINE_FILE_PORT}`;
    if (autoRead.current === key) return;
    autoRead.current = key;
    void loadFiles(fileService.ip, "/", "", "");
  }, [fileService, transport, loadFiles]);

  // A machine on its own protocol is listed as soon as it is chosen, once.
  const autoEmb = useRef("");
  useEffect(() => {
    if (!embHost || !transport || transport === "none") return;
    if (autoEmb.current === embHost) return;
    autoEmb.current = embHost;
    void loadDesigns(embHost);
  }, [embHost, transport, loadDesigns]);

  /** Read one design off the machine into the editor, the way File ▸ Open does. */
  const openFromMachine = async (f: MachineFileInfo) => {
    setBusyFile(f.name);
    setFilesError(null);
    try {
      const raw = await readMachineFile({ ip: fileHost, port: MACHINE_FILE_PORT, path: filesPath, name: f.name, user: ftpUser, password: ftpPassword });
      const opened = await openDocumentBytes(f.name, raw);
      if (opened && mounted.current) onClose();
    } catch (e) {
      if (mounted.current) setFilesError((e as Error).message);
    } finally {
      if (mounted.current) setBusyFile(null);
    }
  };

  /** Delete one file from the machine, after asking: there is no undo for it. */
  const deleteFromMachine = async (f: MachineFileInfo) => {
    if (!confirm(`Delete ${f.name} from the machine? It is removed there, not only from this list.`)) return;
    setBusyFile(f.name);
    setFilesError(null);
    try {
      await deleteMachineFile({ ip: fileHost, port: MACHINE_FILE_PORT, path: filesPath, name: f.name, user: ftpUser, password: ftpPassword });
      if (!mounted.current) return;
      setFiles((list) => list.filter((x) => x.name !== f.name));
      toast(`Deleted ${f.name} from the machine`, "success");
    } catch (e) {
      if (mounted.current) setFilesError((e as Error).message);
    } finally {
      if (mounted.current) setBusyFile(null);
    }
  };

  const addManual = () => {
    const ip = manualIp.trim();
    const port = Number(manualPort.trim());
    if (!isAddress(ip) || !Number.isInteger(port) || port < 1 || port > 65535) {
      setScanError("Type the machine's address like 192.168.2.40, and a port: 9100 (raw job), 515 (LPR), 21 (its files) or 222 (its own protocol).");
      return;
    }
    setScanError(null);
    const device: MachineDevice = { ip, port, banner: "added by hand" };
    setDevices((list) => (list.some((d) => d.ip === ip && d.port === port) ? list : [...list, device]));
    choose(device);
  };

  const fileName = `${cleanFileName(doc.name || "design", "brother")}.dst`;
  const kb = bytes ? Math.max(1, Math.round(bytes.length / 1024)) : null;
  const canSend = (!!picked || !!embHost) && !!bytes && stitches > 0 && !sending;

  const send = async () => {
    if (!bytes || (!picked && !embHost)) return;
    setSending(true);
    setError(null);
    setResult(null);
    try {
      if (embHost) {
        // the machine renames a design whose name it already holds, so its
        // answer says what it was stored as
        const sent = await sendEmbDesign({ ip: embHost, name: fileName, bytes });
        const text = sent.renamed ? `The machine already had ${fileName}, so the design went on as ${sent.name}` : `Sent ${fileName} to ${embHost}`;
        if (!mounted.current) return;
        setResult(text);
        toast(text, "success");
        void loadDesigns(embHost);
      } else if (picked) {
        const sent = await sendToMachine({ ip: picked.ip, port: picked.port, protocol, name: fileName, bytes });
        const text = `Sent ${fileName} (${Math.max(1, Math.round(sent / 1024))} KB) to ${picked.ip} on port ${picked.port}`;
        if (!mounted.current) return;
        setResult(text);
        toast(text, "success");
        safeSetItem("yes.machine", `${picked.ip}:${picked.port}`);
      }
    } catch (e) {
      if (mounted.current) setError((e as Error).message);
    } finally {
      if (mounted.current) setSending(false);
    }
  };

  const exportInstead = () => {
    onClose();
    void exportTarget("dst", {}, PICTURE_SETTINGS, cleanFileName(doc.name || "design"));
  };

  const command = `yes-link serve --allow ${location.origin}`;
  const copyCommand = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      setTimeout(() => mounted.current && setCopied(false), 1500);
    } catch {
      toast("Could not copy the command — select it and copy it by hand", "error");
    }
  };

  const where =
    transport === "desktop" ? "Desktop app · direct connection" : transport === "bridge" ? "Local bridge · 127.0.0.1:47810" : "No connection to a machine";
  const sendTarget = embHost || (picked ? `${picked.ip}:${picked.port}` : "");
  const sendTitle = !stitches
    ? "This design has no stitches yet"
    : !sendTarget
      ? "Choose a machine first"
      : bytes
        ? `Send ${fileName} to ${sendTarget}`
        : "The DST is still being prepared…";

  return (
    <Dialog
      title={`Send to machine — ${doc.name || "design"}`}
      onClose={onClose}
      footer={
        <>
          <span className="stat">{where}</span>
          <div className="spacer" />
          <Btn onClick={onClose}>Close</Btn>
          <Btn variant="primary" disabled={!canSend} onClick={() => void send()} title={sendTitle}>
            {sending ? (
              <>
                <Loader2 size={14} className="ml-spin" /> Sending…
              </>
            ) : (
              <>
                <Send size={14} /> Send to machine
              </>
            )}
          </Btn>
        </>
      }
    >
      <div className="ml">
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
                A hosted page never sees the computers on your network either. Run the small bridge on a computer beside the machine: it finds the machine and
                sends the file, while this page stays where it is. Nothing to install on the machine itself.
              </p>
              <code className="ml-cmd">{command}</code>
              <div className="ml-actions">
                <Btn size="small" icon={<Terminal size={13} />} onClick={() => void copyCommand()}>
                  {copied ? "Copied" : "Copy command"}
                </Btn>
                <Btn size="small" variant="primary" onClick={exportInstead}>
                  Export the DST instead…
                </Btn>
              </div>
            </div>
          </div>
        ) : (
          <>
            <Section
              title="Machine"
              extra={
                <Btn
                  size="small"
                  variant="subtle"
                  icon={<RefreshCw size={13} />}
                  disabled={scanning}
                  onClick={() => void scan()}
                  title="Search every network this computer is on again"
                >
                  Find machines
                </Btn>
              }
            >
              {scanning ? (
                <div className="ml-scan">
                  <Loader2 size={14} className="ml-spin" /> Searching every address on your networks…
                </div>
              ) : groups.length === 0 ? (
                <p className="hint">Nothing answered — check the machine is on and on the same network, or add its address below.</p>
              ) : (
                <div className="ml-devices">
                  {groups.map((g) => (
                    <div key={g.ip} className="ml-group">
                      <div className="ml-ip">
                        <b>{g.ip}</b>
                        <span className="stat">
                          {g.ports.length === 1 && g.ports[0].port === MACHINE_FILE_PORT
                            ? "files only"
                            : g.ports.length === 1 && g.ports[0].port === MACHINE_EMB_PORT
                              ? "machine"
                              : g.ports.length === 1
                                ? "1 port"
                                : `${g.ports.length} ports`}
                        </span>
                      </div>
                      <div className="ml-ports">
                        {g.ports.map((d) => {
                          const files = d.port === MACHINE_FILE_PORT;
                          const emb = d.port === MACHINE_EMB_PORT;
                          const on = files ? fileHost === d.ip : emb ? !picked && embHost === d.ip : picked?.ip === d.ip && picked?.port === d.port;
                          return (
                            <Btn
                              key={d.port}
                              size="small"
                              variant={on ? "primary" : "secondary"}
                              className={`ml-device${files || emb ? " ml-files-port" : ""}`}
                              onClick={() => choose(d)}
                              title={`${d.ip}:${d.port} — ${portHint(d.port)}`}
                            >
                              port {d.port}
                              <span className="ml-proto">{portKind(d.port)}</span>
                            </Btn>
                          );
                        })}
                      </div>
                      {g.ports[0]?.banner ? <span className="stat ml-banner">{g.ports[0].banner}</span> : null}
                    </div>
                  ))}
                </div>
              )}
              {scanError && <p className="hint ml-error">{scanError}</p>}
              <div className="ml-manual">
                <label className="field">
                  <span>Address</span>
                  <input
                    className="input mono"
                    placeholder="192.168.2.40"
                    value={manualIp}
                    onChange={(e) => setManualIp(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && addManual()}
                    aria-label="The machine's address"
                  />
                </label>
                <label className="field">
                  <span>Port</span>
                  <input
                    className="input mono"
                    value={manualPort}
                    onChange={(e) => setManualPort(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && addManual()}
                    aria-label="The machine's port"
                  />
                </label>
                <Btn size="small" variant="secondary" icon={<Plus size={13} />} onClick={addManual} title="Use this address, found or not">
                  Add
                </Btn>
              </div>
              <p className="hint">
                Yes looks on every network this computer is on, for a machine answering on 9100 (a raw job), 515 (LPR), 21 (the designs stored on it) or 222
                (the machine's own protocol, which lists its designs and takes new ones).
              </p>
            </Section>

            <Section
              title={embHost ? "Designs on the machine" : "Files on the machine"}
              defaultOpen={false}
              extra={
                <Btn
                  size="small"
                  variant="subtle"
                  icon={<RefreshCw size={13} />}
                  disabled={embHost ? filesLoading : !fileHost || filesLoading}
                  onClick={() => (embHost ? void loadDesigns(embHost) : refreshFiles())}
                  title={embHost ? "Read the machine's list again" : "Read the folder again"}
                >
                  Refresh
                </Btn>
              }
            >
              {embHost ? (
                <>
                  {filesLoading ? (
                    <div className="ml-scan">
                      <Loader2 size={14} className="ml-spin" /> Reading the machine's list…
                    </div>
                  ) : filesError ? (
                    <p className="hint ml-error">{filesError}</p>
                  ) : designs.length === 0 ? (
                    <p className="hint">Nothing is stored on {embHost}.</p>
                  ) : (
                    <div className="ml-files">
                      {designs.map((d) => (
                        <div key={`${d.index}-${d.name}`} className="ml-file">
                          <div className="ml-file-name" title={d.name}>
                            <b>{d.name}</b>
                            <span className="stat">{sizeText(d.size)}</span>
                          </div>
                          <span className="stat">slot {d.index + 1}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="hint">
                    Read over the machine's own protocol, port {MACHINE_EMB_PORT}. It lists what the machine holds and takes a new design, but it cannot send a
                    design back or delete one — so there is nothing to open or remove here. A name the machine already has is uploaded under a new one.
                  </p>
                </>
              ) : !fileHost ? (
                <p className="hint">Choose a machine above to see the designs stored on it.</p>
              ) : (
                <>
                  <div className="ml-form">
                    <label className="field">
                      <span>Folder on the machine</span>
                      <input
                        className="input mono"
                        value={filesPath}
                        onChange={(e) => setFilesPath(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && refreshFiles()}
                        aria-label="Folder on the machine"
                      />
                    </label>
                    <label className="field">
                      <span>User (blank is anonymous)</span>
                      <input className="input" value={ftpUser} onChange={(e) => setFtpUser(e.target.value)} aria-label="Login on the machine" />
                    </label>
                    <label className="field">
                      <span>Password</span>
                      <input
                        className="input"
                        type="password"
                        value={ftpPassword}
                        onChange={(e) => setFtpPassword(e.target.value)}
                        aria-label="Password on the machine"
                      />
                    </label>
                  </div>
                  {filesLoading ? (
                    <div className="ml-scan">
                      <Loader2 size={14} className="ml-spin" /> Reading the machine's files…
                    </div>
                  ) : filesError ? (
                    <p className="hint ml-error">{filesError}</p>
                  ) : files.length === 0 ? (
                    <p className="hint">
                      Nothing in {filesPath} on {fileHost}. Check the folder name, or press Refresh.
                    </p>
                  ) : (
                    <div className="ml-files">
                      {files.map((f) => {
                        const dir = !!f.isDir;
                        const design = !dir && isDesign(f.name);
                        const busy = busyFile === f.name;
                        return (
                          <div key={f.name} className={`ml-file${design || dir ? "" : " off"}`}>
                            <div className="ml-file-name" title={f.name}>
                              <b>{f.name}</b>
                              <span className="stat">{dir ? "folder" : [sizeText(f.size), f.modified].filter(Boolean).join(" · ")}</span>
                            </div>
                            <div className="ml-file-actions">
                              {dir ? (
                                <Btn
                                  size="small"
                                  variant="secondary"
                                  icon={<FolderOpen size={13} />}
                                  onClick={() => {
                                    const next = joinPath(filesPath, f.name);
                                    setFilesPath(next);
                                    void loadFiles(fileHost, next, ftpUser, ftpPassword);
                                  }}
                                >
                                  Browse
                                </Btn>
                              ) : design ? (
                                <Btn
                                  size="small"
                                  variant="secondary"
                                  icon={<FileDown size={13} />}
                                  disabled={!!busyFile}
                                  onClick={() => void openFromMachine(f)}
                                  title={`Read ${f.name} from the machine and open it`}
                                >
                                  {busy ? "Opening…" : "Open"}
                                </Btn>
                              ) : (
                                <span className="stat">not a design</span>
                              )}
                              {!dir && (
                                <Btn
                                  size="small"
                                  variant="subtle"
                                  icon={<Trash2 size={13} />}
                                  disabled={!!busyFile}
                                  onClick={() => void deleteFromMachine(f)}
                                  title={`Delete ${f.name} from the machine`}
                                >
                                  Delete
                                </Btn>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  <p className="hint">
                    Read over the machine's own file service, port {MACHINE_FILE_PORT}. Open brings a design into Yes as File ▸ Open does; Delete removes it
                    from the machine, with no undo. The machine must be able to answer there — its manual says whether it does.
                  </p>
                </>
              )}
            </Section>

            <Section title="What will be sent">
              <div className="stats-grid">
                <div className="stat-card">
                  <div className="v">{stitches.toLocaleString()}</div>
                  <div className="k">stitches</div>
                </div>
                <div className="stat-card">
                  <div className="v">{stats ? `${stats.width.toFixed(0)} × ${stats.height.toFixed(0)}` : "—"}</div>
                  <div className="k">mm</div>
                </div>
                <div className="stat-card">
                  <div className="v">{kb ?? "—"}</div>
                  <div className="k">KB · DST</div>
                </div>
              </div>
              <p className="hint">
                Sent as {fileName}. DST holds the stitches and the colour changes but no thread colours: the machine stops at every change and asks for the next
                thread.
              </p>
              {!stitches && <p className="hint ml-error">This design has no stitches yet — draw or add something first.</p>}
            </Section>

            {!embHost && (
              <Section title="Protocol" defaultOpen={false}>
                <Seg
                  value={protocol}
                  options={
                    [
                      ["raw", "Raw (9100)", "Writes the file straight to the socket — how a print server takes a job"],
                      ["lpr", "LPR (515)", "The print-queue protocol: a control file names the job, then the file follows"],
                    ] as const
                  }
                  onChange={setProtocol}
                />
                <p className="hint">A machine usually takes a raw job on 9100; port 515 speaks LPR. If it rejects one, try the other.</p>
              </Section>
            )}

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
          </>
        )}
      </div>
    </Dialog>
  );
}
