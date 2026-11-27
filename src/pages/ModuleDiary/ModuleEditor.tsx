import { useState } from "react";
import type { WikiModule } from "@/types/wiki";
import { saveModuleDocument, uploadContentImage } from "@/features/content-admin/content-admin-client";

const fields = [
  ["displayName", "名称", 160], ["author", "作者", 160], ["ruleSystem", "规则", 120],
  ["playerCount", "人数", 80], ["duration", "时长", 80], ["summary", "简介", 4000],
] as const;

export function ModuleEditor({ module, saved, cancel }: {
  module: WikiModule; saved: (record: WikiModule) => void; cancel: () => void;
}) {
  const [original] = useState(module);
  const [draft, setDraft] = useState(original);
  const [file, setFile] = useState<File>();
  const [uploaded, setUploaded] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit() {
    setBusy(true);
    setError("");
    try {
      const changes: Partial<WikiModule> = {};
      for (const [key] of fields) {
        if (draft[key] !== original[key]) changes[key] = draft[key];
      }
      if (file) {
        changes.cover = uploaded || (await uploadContentImage("site-session", file)).url;
        setUploaded(changes.cover);
      }
      saved(await saveModuleDocument(original, changes));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return <form className="diary-editor" onSubmit={event => { event.preventDefault(); void submit(); }}>
    <fieldset disabled={busy}>
      <legend>编辑模组资料</legend>
      {fields.map(([key, label, limit]) => <label key={key}>{label}
        {key === "summary"
          ? <textarea aria-label={label} value={draft[key] ?? ""} maxLength={limit} onChange={e => setDraft({ ...draft, [key]: e.target.value })}/>
          : <input aria-label={label} required={key === "displayName"} value={draft[key] ?? ""} maxLength={limit} onChange={e => setDraft({ ...draft, [key]: e.target.value })}/>}
      </label>)}
      <label>替换封面<input type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" onChange={e => {
        setFile(e.target.files?.[0]); setUploaded("");
      }}/></label>
      {error && <p role="alert">{error}</p>}
      <div className="diary-actions"><button className="diary-solid">{busy ? "保存中…" : "保存模组资料"}</button>
        <button type="button" onClick={cancel}>取消</button></div>
    </fieldset>
  </form>;
}
