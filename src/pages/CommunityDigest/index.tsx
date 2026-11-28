import { lazy, Suspense, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Article } from './Article';
import { ChevronLeft, Pencil } from 'lucide-react';
import { useSiteAccount } from '@/features/account/SiteAccount';
import type { BlogPostDocument } from '@/features/content-admin/content-admin-client';
import { readPublishedArticle } from './read-article';
import css from './digest.module.css';

const Editor = lazy(() => import('./Editor'));

export default function CommunityDigest() {
  const user = useSiteAccount();
  const [article, setArticle] = useState<BlogPostDocument>();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setError('');
    readPublishedArticle().then(value => { if (active) setArticle(value); })
      .catch(reason => { if (active) setError(reason.message); });
    return () => { active = false; };
  }, [attempt]);
  return <div className={css.page}>
    <nav className={css.bar} aria-label="图文操作">
      <Link to="/trpg"><ChevronLeft size={16} />跑团主页</Link>
      {user?.role === 'admin' && !editing && article && <button onClick={() => setEditing(true)}><Pencil size={15}/>编辑图文</button>}
      {!user && user !== undefined && <Link to="/account?next=%2Ftrpg%2Ffield-notes">管理员登录</Link>}
    </nav>
    {editing && user?.role === 'admin' ? <Suspense fallback={<p>正在打开编辑器…</p>}><Editor onClose={() => setEditing(false)} onSaved={saved => { setArticle(saved); setEditing(false); }} /></Suspense>
      : article ? <Article article={article} /> : <p role="status">{error || '正在读取图文…'} {error && <button onClick={() => setAttempt(attempt + 1)}>重试</button>}</p>}
  </div>;
}
