import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { BlogPostDocument } from '@/features/content-admin/content-admin-client';
import css from './digest.module.css';

export function Article({ article }: { article: BlogPostDocument }) {
  const appendix = /^## 延伸阅读[ \t]*\r?$/m.exec(article.markdown);
  const body = appendix ? article.markdown.slice(0, appendix.index) : article.markdown;
  const sources = appendix && article.markdown.slice(appendix.index + appendix[0].length);
  return <article>
    <header className={css.hero}>
      <div><p className={css.tags}>{article.tags.join('　/　')}</p><h1>{article.title}</h1></div>
      {article.cover?.[0] && <img src={article.cover[0]} alt="文章封面" />}
    </header>
    <div className={css.prose}>
      <Markdown remarkPlugins={[remarkGfm]}>{body}</Markdown>
      {sources && <details><summary>延伸阅读</summary><Markdown remarkPlugins={[remarkGfm]}>{sources}</Markdown></details>}
    </div>
  </article>;
}
