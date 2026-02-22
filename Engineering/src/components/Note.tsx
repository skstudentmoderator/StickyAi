import { useEffect, useState, useRef, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Mail, Settings2, Cloud, CloudOff, Share2, Eye, Pencil } from "lucide-react";
import { supabase, isSupabaseConfigured } from "../lib/supabaseClient";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface NoteProps {
    id: string;
    title: string;
    initialContent: string;
    color: string;
    emailId?: string;
    isCloudAttached?: boolean;
    versionClock?: number;
}

export default function Note({
    id, title, initialContent, color,
    emailId: initialEmail,
    isCloudAttached: initialCloudAttached,
    versionClock
}: NoteProps) {
    const [content, setContent] = useState(initialContent);
    const [email, setEmail] = useState(initialEmail || "");
    const [isEditingEmail, setIsEditingEmail] = useState(false);
    const [isCloudAttached, setIsCloudAttached] = useState(initialCloudAttached || false);
    const [isSyncing, setIsSyncing] = useState(false);
    // Phase 5: Toggle between textarea editor and GFM rendered markdown view
    const [isRendering, setIsRendering] = useState(false);
    const [slashQuery, setSlashQuery] = useState({ active: false, query: "", position: 0 });
    const timeoutRef = useRef<number | null>(null);

    // ── Content Persistence ──────────────────────────────────────────────
    useEffect(() => {
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        timeoutRef.current = window.setTimeout(async () => {
            if (content !== initialContent) {
                try {
                    await invoke("update_note_content", { id, content, isAiEdit: false });
                } catch (e) { console.error("Failed to update note", e); }
            }
        }, 500);
        return () => { if (timeoutRef.current) clearTimeout(timeoutRef.current); };
    }, [content, id, initialContent]);

    useEffect(() => {
        return () => {
            if (content !== initialContent) {
                invoke("update_note_content", { id, content, isAiEdit: false }).catch(console.error);
            }
        };
    }, [id, content, initialContent]);

    // ── AI Token Streaming ───────────────────────────────────────────────
    useEffect(() => {
        let isSavingAi = false;
        const unlisten = listen(`ai_token_${id}`, async (event) => {
            const token = event.payload as string;
            setContent((prev) => prev + token);
            if (!isSavingAi) {
                isSavingAi = true;
                setTimeout(() => {
                    invoke("update_note_content", { id, content: content + token, isAiEdit: true }).catch(console.error);
                    isSavingAi = false;
                }, 1000);
            }
        });
        return () => { unlisten.then((f) => f()); };
    }, [id, content]);

    // ── Slash Command Tokenizer ──────────────────────────────────────────
    const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
        const value = e.target.value;
        setContent(value);
        const cursorPosition = e.target.selectionStart;
        const textBeforeCursor = value.slice(0, cursorPosition);
        const match = textBeforeCursor.match(/(?:^|\n)(\/@\S*)$/);
        if (match) {
            setSlashQuery({ active: true, query: match[1], position: cursorPosition });
        } else {
            setSlashQuery({ active: false, query: "", position: 0 });
        }
    };

    const slashOptions = ["/@YoutubeDataAPI", "/@OpenAI", "/@LocalFile", "/@ReadCSV", "/@EchoTool"];
    const filteredOptions = slashOptions.filter(o => o.toLowerCase().startsWith(slashQuery.query.toLowerCase()));

    const applySlashCommand = (cmd: string) => {
        const textBefore = content.slice(0, slashQuery.position - slashQuery.query.length);
        const textAfter = content.slice(slashQuery.position);
        setContent(textBefore + cmd + " " + textAfter);
        setSlashQuery({ active: false, query: "", position: 0 });
    };

    // ── Phase 5: Checkbox Toggle (Perk 10) ──────────────────────────────
    const handleCheckboxToggle = useCallback(async (checked: boolean, index: number) => {
        // Regex-replace the n-th occurrence of `[ ]` or `[x]`
        let count = 0;
        const newContent = content.replace(/\[([ x])\]/g, (match) => {
            if (count === index) {
                count++;
                return checked ? "[x]" : "[ ]";
            }
            count++;
            return match;
        });
        setContent(newContent);
        // Immediately bypass debounce — sync checkbox state to SQLite now (Edge Case 2)
        try {
            await invoke("update_note_content", { id, content: newContent, isAiEdit: false });
        } catch (e) { console.error("Checkbox sync failed:", e); }
    }, [content, id]);

    // ── Key Handler ──────────────────────────────────────────────────────
    const handleKeyDown = async (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (slashQuery.active) {
            if (e.key === "Escape") {
                setSlashQuery({ active: false, query: "", position: 0 });
            } else if (e.key === "Enter" || e.key === "Tab") {
                e.preventDefault();
                if (filteredOptions.length > 0) applySlashCommand(filteredOptions[0]);
            }
            return;
        }
        if (e.key === "Enter") {
            const lines = content.split("\n");
            const lastLine = lines[lines.length - 1] || "";
            if (lastLine.trim().startsWith("/ai ")) {
                e.preventDefault();
                let prompt = lastLine.trim().substring(4);
                // Phase 4: Inter-Note Resolver
                const noteRefMatch = prompt.match(/\/@([^@]+?)(?:\s|$)/);
                if (noteRefMatch) {
                    const noteRef = noteRefMatch[1].trim();
                    try {
                        const resolved = await invoke<string>("resolve_note", { query: noteRef });
                        prompt = prompt.replace(`/@${noteRef}`, `\n<INTER_NOTE_CONTEXT>\n${resolved}\n</INTER_NOTE_CONTEXT>\n`);
                    } catch (err) { console.warn("Inter-note resolve failed:", err); }
                }
                const newContent = lines.slice(0, lines.length - 1).join("\n") + (lines.length > 1 ? "\n\n" : "");
                setContent(newContent);
                try {
                    await invoke("generate_text", { prompt, noteId: id, strategy: "local" });
                } catch (err) { console.error("Frontend invoke generation error:", err); }
            } else if (lastLine.trim().startsWith("/@")) {
                const pieces = lastLine.trim().split(" ");
                const command = pieces[0];
                const args = pieces.slice(1).join(" ");
                if (["/@LocalFile", "/@ReadCSV", "/@OpenAI", "/@YoutubeDataAPI", "/@EchoTool"].includes(command)) {
                    e.preventDefault();
                    try {
                        await invoke("execute_slash_command", { noteId: id, command, args });
                    } catch (err) { console.error("Slash execution failed:", err); }
                }
            }
        }
    };

    // ── Email Update ─────────────────────────────────────────────────────
    const handleEmailBlur = async () => {
        setIsEditingEmail(false);
        if (email !== initialEmail) {
            try { await invoke("update_note_email", { id, email }); }
            catch (e) { console.error("Failed to update email", e); }
        }
    };

    // ── Phase 4: Cloud Sync Toggle ────────────────────────────────────────
    const toggleCloudSync = async () => {
        const newVal = !isCloudAttached;
        setIsCloudAttached(newVal);
        try {
            await invoke("update_cloud_attached_status", { id, attached: newVal });
            if (newVal && isSupabaseConfigured() && supabase) {
                setIsSyncing(true);
                const { error } = await supabase.from("notes").upsert({
                    id, title, content, color, email_id: email,
                    version_clock: (versionClock || 1),
                    updated_at: Math.floor(Date.now() / 1000)
                });
                if (!error) { await invoke("mark_note_synced", { id }); }
                else { console.error("Supabase sync error:", error); }
                setIsSyncing(false);
            }
        } catch (err) { console.error("Cloud toggle failed:", err); setIsSyncing(false); }
    };

    // ── Phase 5: Export Sticky Agent URL (Task 2) ─────────────────────────
    const handleExport = async () => {
        try {
            const result = await invoke<string>("generate_share_link", { noteId: id });
            if (result.startsWith("sticky://")) {
                await navigator.clipboard.writeText(result);
                alert(`Copied to clipboard!\n\n${result.substring(0, 80)}...`);
            }
        } catch (err: unknown) {
            const msg = String(err);
            if (msg.startsWith("PAYLOAD_TOO_LARGE:")) {
                // Fallback: download a .stk file
                const blob = new Blob([msg.replace("PAYLOAD_TOO_LARGE:", "")], { type: "application/json" });
                const a = document.createElement("a");
                a.href = URL.createObjectURL(blob);
                a.download = `${title.replace(/\s/g, "_")}.stk`;
                a.click();
            } else {
                console.error("Export failed:", err);
            }
        }
    };

    // ── Custom ReactMarkdown checkbox component ────────────────────────────
    let checkboxRenderIndex = 0;
    const CheckboxComponent = ({ checked }: { checked?: boolean }) => {
        const idx = checkboxRenderIndex++;
        return (
            <input
                type="checkbox"
                checked={!!checked}
                onChange={(e) => handleCheckboxToggle(e.target.checked, idx)}
                className="mr-2 accent-yellow-500 cursor-pointer"
            />
        );
    };

    return (
        <div
            className="p-4 rounded-xl shadow-lg flex flex-col h-64 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl group relative"
            style={{ backgroundColor: color || "#fef08a" }}
        >
            {/* Slash Autocomplete Dropdown */}
            {slashQuery.active && filteredOptions.length > 0 && (
                <div className="absolute bottom-16 left-4 bg-white shadow-xl rounded-lg border border-gray-100 z-50 overflow-hidden w-48 text-sm text-gray-800">
                    <div className="px-3 py-1 bg-gray-50 border-b border-gray-100 text-xs font-semibold text-gray-500">Integrations</div>
                    {filteredOptions.map((opt, i) => (
                        <div
                            key={opt}
                            onClick={() => applySlashCommand(opt)}
                            className={`px-3 py-2 cursor-pointer transition-colors ${i === 0 ? "bg-blue-50" : "hover:bg-gray-50"}`}
                        >
                            {opt}
                        </div>
                    ))}
                </div>
            )}

            {/* Header */}
            <div className="flex justify-between items-center mb-1">
                <div className="font-bold text-gray-800 truncate text-sm" title={title || "Untitled Note"}>
                    {title || "Untitled Note"}
                </div>
                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    {/* Phase 5: Preview/Edit Toggle */}
                    <button
                        onClick={() => setIsRendering(!isRendering)}
                        title={isRendering ? "Edit mode" : "Render markdown"}
                        className="text-gray-500 hover:text-gray-800 transition-colors p-1"
                    >
                        {isRendering ? <Pencil size={14} /> : <Eye size={14} />}
                    </button>
                    {/* Phase 5: Export Agent URL */}
                    <button
                        onClick={handleExport}
                        title="Export as Sticky Agent URL"
                        className="text-gray-500 hover:text-purple-600 transition-colors p-1"
                    >
                        <Share2 size={14} />
                    </button>
                    {/* Phase 4: Cloud Sync */}
                    <button
                        onClick={toggleCloudSync}
                        title={isCloudAttached ? "Cloud synced" : "Sync to cloud"}
                        className={`p-1 transition-colors ${isCloudAttached ? "text-blue-500" : "text-gray-400 hover:text-gray-700"} ${isSyncing ? "animate-pulse" : ""}`}
                    >
                        {isCloudAttached ? <Cloud size={14} /> : <CloudOff size={14} />}
                    </button>
                    <button
                        onClick={() => setIsEditingEmail(!isEditingEmail)}
                        className="text-gray-500 hover:text-gray-800 transition-colors p-1"
                    >
                        <Settings2 size={14} />
                    </button>
                </div>
            </div>

            {/* Email Metadata */}
            <div className="mb-2 text-xs flex items-center gap-1 text-gray-600/70 border-b border-black/10 pb-1.5">
                <Mail size={11} />
                {isEditingEmail ? (
                    <input
                        type="email" autoFocus value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        onBlur={handleEmailBlur}
                        onKeyDown={(e) => e.key === "Enter" && handleEmailBlur()}
                        className="bg-white/40 px-1 rounded outline-none w-full"
                        placeholder="Linked Email..."
                    />
                ) : (
                    <span className="truncate cursor-pointer hover:text-gray-800" onClick={() => setIsEditingEmail(true)}>
                        {email || "Click to link email..."}
                    </span>
                )}
            </div>

            {/* Phase 5: Dual-mode content area — Markdown Render or Textarea Edit */}
            {isRendering ? (
                <div
                    className="w-full h-full overflow-y-auto text-gray-800 text-sm prose prose-sm max-w-none cursor-text"
                    onClick={() => setIsRendering(false)}
                >
                    <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        components={{
                            input: ({ checked }) => <CheckboxComponent checked={checked} />,
                        }}
                    >
                        {content || "*Click to start editing...*"}
                    </ReactMarkdown>
                </div>
            ) : (
                <textarea
                    className="w-full h-full bg-transparent resize-none outline-none text-gray-800 font-medium text-sm placeholder-gray-500/50"
                    value={content}
                    onChange={handleTextChange}
                    onKeyDown={handleKeyDown}
                    onBlur={() => { if (content.includes("[ ]") || content.includes("[x]")) setIsRendering(true); }}
                    placeholder="Type your notes... (/ai, /@ for tools, [ ] for tasks)"
                />
            )}
        </div>
    );
}
