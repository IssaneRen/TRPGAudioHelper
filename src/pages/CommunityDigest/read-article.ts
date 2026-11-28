import type { BlogPostDocument, BlogPostSummary } from '@/features/content-admin/content-admin-client';

export const articleId = 'field-notes';

export async function readPublishedArticle(): Promise<BlogPostDocument> {
  const index = await fetch('/blog/index.json', { cache: 'no-store' });
  if (!index.ok) throw new Error('文章目录暂时无法读取。');
  const posts: BlogPostSummary[] = await index.json();
  const post = posts.find(item => item.id === articleId);
  if (!post) throw new Error('这篇介绍目前未发布。');
  const response = await fetch('/blog/' + post.file, { cache: 'no-store' });
  if (!response.ok) throw new Error('图文暂时无法读取。');
  const markdown = (await response.text()).replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '');
  return { ...post, markdown };
}
