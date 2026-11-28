import { useEffect, useRef, useState } from 'react';
import { BlockNoteEditor, type BlockNoteEditorHandle } from '@/features/editor/BlockNoteEditor';
import { fetchBlogDocument, saveBlogDocument, uploadContentImage, type BlogPostDocument } from '@/features/content-admin/content-admin-client';
import { articleId } from './read-article';
import { Article } from './Article';
import css from './digest.module.css';

export default function Editor({ onClose, onSaved }: { onClose: () => void; onSaved: (article: BlogPostDocument) => void }) {
  const [draft, setDraft] = useState<BlogPostDocument>();
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploads, setUploads] = useState(0);
  const [error, setError] = useState('');
  const editor = useRef<BlockNoteEditorHandle>(null);
  const original = useRef<BlogPostDocument | null>(null);
  useEffect(() => {
    let active = true;
    fetchBlogDocument('site-session', articleId).then(post => {
      if (active) { original.current = post; setDraft(post); }
    }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, []);

  const snapshot = () => draft && { ...draft, markdown: editor.current?.flush() ?? draft.markdown };
  async function upload(file: File) {
    setUploads(n => n + 1);
    try { return (await uploadContentImage('site-session', file)).url; }
    catch (e) { setError(e instanceof Error ? e.message : '上传失败'); throw e; }
    finally { setUploads(n => n - 1); }
  }
  async function publish() {
    const next = snapshot();
    if (!next?.title.trim() || !next.markdown.trim()) return setError('请填写标题和正文。');
    setBusy(true);
    setError('');
    try {
      const latest = await fetchBlogDocument('site-session', articleId);
      if (latest.updatedAt !== original.current?.updatedAt) throw new Error('文章已被其他编辑更新。请复制你的修改，重新打开编辑器后合并。');
      onSaved(await saveBlogDocument('site-session', { ...next, updatedAt: new Date().toISOString() }));
    } catch (e) { setError(e instanceof Error ? e.message : '发布失败，请重试。'); }
    finally { setBusy(false); }
  }
  function cancel() {
    const next = snapshot();
    if (JSON.stringify(next) !== JSON.stringify(original.current) && draft && !window.confirm('放弃本次尚未发布的修改？')) return;
    onClose();
  }
  return <section className={css.editor}>
    <div className={css.tools}>
      <strong>{preview ? '发布前预览' : '编辑图文'}</strong>
      <button disabled={busy || !!uploads} onClick={cancel}>取消</button>
      <button disabled={!draft || busy || !!uploads} onClick={() => { setDraft(snapshot()); setPreview(!preview); }}>{preview ? '继续编辑' : '预览'}</button>
      <button className={css.publish} disabled={!draft || busy || !!uploads} onClick={publish}>{busy ? '正在发布…' : '保存并发布'}</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {!draft ? !error && <p>正在读取可编辑版本…</p> : preview ? <Article article={draft} /> :
      <fieldset disabled={busy} className={css.fields}>
        <label>文章标题<input value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })} /></label>
        <label>标签（用逗号分隔）<input key={draft.id} defaultValue={draft.tags.join('，')} onChange={e => setDraft({ ...draft, tags: e.target.value.split(/[,，]/).map(t => t.trim()).filter(Boolean) })} /></label>
        <div className={css.coverRow}>
          {draft.cover?.[0] && <img src={draft.cover[0]} alt="当前封面" />}
          <label>更换封面<input type="file" accept="image/*" disabled={!!uploads} onChange={async e => {
            const file = e.target.files?.[0]; e.target.value = '';
            if (!file) return;
            try { const url = await upload(file); setDraft(current => current && { ...current, cover: [url] }); } catch { /* upload displays the error */ }
          }} /></label>
          {draft.cover?.length ? <button type="button" onClick={() => setDraft({ ...draft, cover: [] })}>移除封面</button> : null}
        </div>
        <p>正文可直接点选修改。拖动段落手柄调整顺序，输入 / 插入图片或标题。</p>
        <BlockNoteEditor ref={editor} value={draft.markdown} onChange={markdown => setDraft(current => current && { ...current, markdown })} uploadImage={upload} />
      </fieldset>}
  </section>;
}
