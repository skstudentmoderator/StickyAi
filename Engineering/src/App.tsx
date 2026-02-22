import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import Note from "./components/Note";
import { Plus, ShieldAlert, CheckCircle, XCircle } from "lucide-react";
import LZString from "lz-string";

interface NoteData {
  id: string;
  title: string;
  content: string;
  color: string;
  email_id?: string;
  is_cloud_attached: boolean;
  version_clock: number;
  last_synced_at?: number;
  created_at: number;
  updated_at: number;
}

interface StickyTemplate {
  title: string;
  color: string;
  system_prompt: string;
  mcp_commands: string[];
}

// Phase 5: Import Confirmation Modal
function ImportModal({
  template,
  onConfirm,
  onReject,
}: {
  template: StickyTemplate | null;
  error: string | null;
  onConfirm: () => void;
  onReject: () => void;
}) {
  if (!template) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-sm">
      <div className="bg-slate-900 border border-red-500/60 rounded-2xl shadow-2xl max-w-md w-full mx-4 p-6">
        <div className="flex items-center gap-3 mb-4">
          <ShieldAlert size={28} className="text-red-400 shrink-0" />
          <h2 className="text-xl font-bold text-white">Configuration Request</h2>
        </div>
        <p className="text-slate-400 text-sm mb-4">
          An external Sticky Agent template wants to create a note. Review the
          requested scope carefully before confirming.
        </p>
        <div className="bg-slate-800 rounded-xl p-4 text-sm mb-4 space-y-2">
          <div><span className="text-slate-500">Title:</span> <span className="text-yellow-300 font-semibold">{template.title}</span></div>
          <div><span className="text-slate-500">Color:</span> <span className="inline-block w-4 h-4 rounded-full border border-white/20 ml-1 align-middle" style={{ background: template.color }} /></div>
          {template.mcp_commands.length > 0 && (
            <div>
              <span className="text-slate-500">Integrations requested:</span>
              <ul className="mt-1 ml-3 list-disc text-blue-300">
                {template.mcp_commands.map((cmd) => <li key={cmd}>{cmd}</li>)}
              </ul>
            </div>
          )}
          {template.system_prompt && (
            <div>
              <span className="text-slate-500">Content preview:</span>
              <pre className="text-xs text-slate-300 mt-1 whitespace-pre-wrap break-all line-clamp-3">
                {template.system_prompt.substring(0, 200)}
              </pre>
            </div>
          )}
        </div>
        <div className="flex gap-3">
          <button
            onClick={onConfirm}
            className="flex-1 flex items-center justify-center gap-2 bg-green-600 hover:bg-green-500 text-white rounded-xl py-2.5 font-semibold transition-colors"
          >
            <CheckCircle size={18} /> Confirm Import
          </button>
          <button
            onClick={onReject}
            className="flex-1 flex items-center justify-center gap-2 bg-red-700 hover:bg-red-600 text-white rounded-xl py-2.5 font-semibold transition-colors"
          >
            <XCircle size={18} /> Reject
          </button>
        </div>
      </div>
    </div>
  );
}

function App() {
  const [notes, setNotes] = useState<NoteData[]>([]);
  // Phase 5: Deep-link import state
  const [importTemplate, setImportTemplate] = useState<StickyTemplate | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const fetchNotes = async () => {
    try {
      const fetched = await invoke<NoteData[]>("get_all_notes");
      setNotes(fetched);
    } catch (e) { console.error(e); }
  };

  useEffect(() => {
    fetchNotes();
  }, []);

  // Phase 5: Listen for import_detected events emitted by Rust deep-link handler
  useEffect(() => {
    const unlisten = listen<string>("import_detected", async (event) => {
      const encoded = event.payload;

      if (encoded === "INVALID") {
        setImportError("Corrupt Template Provided");
        setImportTemplate(null);
        return;
      }

      try {
        // Primary: validate through Rust schema checker
        const validated = await invoke<StickyTemplate>("validate_import_payload", { encoded });
        setImportTemplate(validated);
        setImportError(null);
      } catch (err) {
        // Fallback: try lz-string decompress (for JS-generated payloads)
        try {
          const decompressed = LZString.decompressFromEncodedURIComponent(encoded);
          if (!decompressed) throw new Error("LZ decompress failed");
          const parsed: StickyTemplate = JSON.parse(decompressed);
          setImportTemplate(parsed);
          setImportError(null);
        } catch {
          setImportError(String(err));
          setImportTemplate(null);
          alert(`Invalid Workspace Rules:\n${err}`);
        }
      }
    });
    return () => { unlisten.then(f => f()); };
  }, []);

  const createNewNote = async () => {
    try {
      const newNote = await invoke<NoteData>("create_note", {
        title: "New Note",
        content: "",
        color: "#fef08a",
      });
      setNotes([...notes, newNote]);
    } catch (e) { console.error(e); }
  };

  const handleImportConfirm = async () => {
    if (!importTemplate) return;
    try {
      const newNote = await invoke<NoteData>("create_note", {
        title: importTemplate.title,
        content: importTemplate.system_prompt + (importTemplate.mcp_commands.length > 0
          ? "\n\n" + importTemplate.mcp_commands.join("\n")
          : ""),
        color: importTemplate.color || "#fef08a",
      });
      setNotes((prev) => [...prev, newNote]);
    } catch (e) { console.error("Import create_note failed:", e); }
    setImportTemplate(null);
  };

  const NOTE_COLORS = ["#fef08a", "#bbf7d0", "#bfdbfe", "#fecaca", "#e9d5ff", "#fed7aa"];

  return (
    <div className="min-h-screen bg-slate-900 p-8 flex flex-col font-sans">
      {/* Phase 5: Import Security Modal */}
      {importTemplate && (
        <ImportModal
          template={importTemplate}
          error={importError}
          onConfirm={handleImportConfirm}
          onReject={() => setImportTemplate(null)}
        />
      )}

      <div className="flex justify-between items-center mb-8">
        <h1 className="text-3xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-yellow-200 to-yellow-500 tracking-tight">
          Sticky AI
        </h1>
        <div className="flex items-center gap-3">
          {NOTE_COLORS.map((c) => (
            <button
              key={c}
              onClick={async () => {
                try {
                  const newNote = await invoke<NoteData>("create_note", {
                    title: "New Note", content: "", color: c,
                  });
                  setNotes((prev) => [...prev, newNote]);
                } catch (e) { console.error(e); }
              }}
              className="w-6 h-6 rounded-full border-2 border-white/20 hover:scale-125 transition-transform shadow-md cursor-pointer"
              style={{ background: c }}
              title={`New ${c} note`}
            />
          ))}
          <button
            onClick={createNewNote}
            className="bg-yellow-400 hover:bg-yellow-300 text-slate-900 rounded-full px-4 py-2 shadow-lg transition-all duration-300 hover:scale-105 cursor-pointer flex items-center gap-2 border border-yellow-500/50 ml-2"
          >
            <Plus size={20} strokeWidth={3} />
            <span className="pr-1 font-bold">New Note</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6 auto-rows-max flex-1">
        {notes.map((note) => (
          <Note
            key={note.id}
            id={note.id}
            title={note.title}
            initialContent={note.content}
            color={note.color}
            emailId={note.email_id}
            isCloudAttached={note.is_cloud_attached}
            versionClock={note.version_clock}
          />
        ))}
        {notes.length === 0 && (
          <div className="col-span-full flex flex-col justify-center items-center h-64 border-2 border-dashed border-slate-700/50 bg-slate-800/20 rounded-2xl text-slate-400 font-medium">
            <Plus size={48} className="mb-4 text-slate-600 opacity-50" />
            <p>No sticky notes yet.</p>
            <p className="text-sm opacity-60">Click "New Note" to create one.</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
