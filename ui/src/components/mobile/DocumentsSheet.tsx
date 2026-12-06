// The open designs, files and the cloud account: one drawer from the design's
// name in the top bar.
import { FolderOpen, Plus, Save, X } from "lucide-react";
import { saveDocument } from "../../lib/actions";
import { useScrollHint } from "../../lib/useScrollHint";
import { tabName, useStore } from "../../store";

export function DocumentsSheet({ onClose }: { onClose: () => void }) {
  const tabs = useStore((s) => s.tabs);
  const active = useStore((s) => s.activeTab);
  const saved = useStore((s) => s.saved);
  const attach = useScrollHint<HTMLDivElement>();
  const st = useStore.getState();
  const leave = (then: () => void) => {
    onClose();
    setTimeout(then, 0);
  };
  return (
    <div className="msheet" role="dialog" aria-modal="true" aria-label="Designs">
      <div className="msheet-head">
        <button className="mchrome-btn" onClick={onClose} aria-label="Close">
          <X size={19} />
        </button>
        <b className="msheet-title">Designs</b>
        <span className="mstat">{tabs.length} open</span>
      </div>
      <div className="msheet-scroll" ref={attach}>
        <div className="msheet-label">Open designs</div>
        {tabs.map((id) => (
          <button
            key={id}
            className={`mitem${id === active ? " on" : ""}`}
            onClick={() => {
              st.switchTab(id);
              onClose();
            }}
            title="Show this design"
          >
            <span className="mtick" aria-hidden>
              {id === active ? "●" : "·"}
            </span>
            <span className="mitem-label">
              {tabName(st, id)}
              {id === active && <small>Shown now</small>}
            </span>
          </button>
        ))}
        <div className="mchips wide">
          <button
            className="mchip"
            onClick={() => {
              st.newTab();
              onClose();
            }}
            title="Start a blank design in the default hoop"
          >
            <Plus size={15} /> New design
          </button>
          <button className="mchip" onClick={() => leave(() => void saveDocument())} title="Save this design to a file">
            <Save size={15} /> {saved ? "Save a copy" : "Save"}
          </button>
          <button
            className="mchip"
            disabled={tabs.length < 2}
            title={tabs.length < 2 ? "The last open design stays open" : "Close this design without saving"}
            onClick={() => {
              st.closeTab(active);
              if (tabs.length < 2) onClose();
            }}
          >
            Close this design
          </button>
        </div>
        <div className="msheet-sep" />
        <button
          className="mitem"
          onClick={() => leave(() => useStore.getState().setDialog("files"))}
          title="Open and save designs in this device's folder, or the server's"
        >
          <FolderOpen size={18} />
          <span className="mitem-label">
            Files
            <small>This device, and the server's folder when it has one</small>
          </span>
        </button>
        <button className="mitem" onClick={() => leave(() => useStore.getState().setDialog("cloud"))} title="Sign in to keep designs on your server">
          <CloudGlyph />
          <span className="mitem-label">
            Yes Cloud
            <small>Sign in to keep designs on your server</small>
          </span>
        </button>
      </div>
    </div>
  );
}

function CloudGlyph() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M7 18a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 10a4 4 0 0 1-.5 8z" />
    </svg>
  );
}
