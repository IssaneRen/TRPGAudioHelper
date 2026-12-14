import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, basename } from "node:path";
import matter from "gray-matter";
import { imageSizeFromFile } from "image-size/fromFile";

const POSTS_DIR = "public/blog/posts";
const OUTPUT_FILE = "public/blog/index.json";

const files = readdirSync(POSTS_DIR)
  .filter((f) => f.endsWith(".md"))
  .map((f) => join(POSTS_DIR, f))
  .sort();

interface BlogPostMeta {
  id: string;
  title: string;
  file: string;
  cover?: string[];
  coverSizes?: ({ width: number; height: number } | null)[];
  tags: string[];
  players?: string[];
  renderMode?: "markdown" | "wiki";
  wikiEntryId?: string;
  createdAt: string;
  updatedAt: string;
}

const posts: BlogPostMeta[] = [];

for (const file of files) {
  const raw = readFileSync(file, "utf-8");
  const { data, content } = matter(raw);

  if (!data.title) {
    console.warn(`⚠️  跳过 ${basename(file)}：缺少 title 字段`);
    continue;
  }

  if (Array.isArray(data.cover) && data.cover.length) {
    const sizes = await Promise.all(data.cover.map(async (src: string, i: number) => {
      const path = src.split(/[?#]/, 1)[0];
      if (path.startsWith("/blog/images/") && !path.split("/").includes("..")) {
        try {
          const { width, height, orientation } = await imageSizeFromFile(join("public", path));
          return orientation && orientation >= 5 ? { width: height, height: width } : { width, height };
        } catch { return null; }
      }
      const params = URL.canParse(src) ? new URL(src).searchParams : null;
      const width = Number(params?.get("w")), height = Number(params?.get("h"));
      if (params?.get("fit") === "crop" && width > 0 && height > 0) return { width, height };
      return data.coverSizes?.[i] ?? null;
    }));
    if (JSON.stringify(sizes) !== JSON.stringify(data.coverSizes)) {
      writeFileSync(file, matter.stringify(content, { ...data, coverSizes: sizes }));
    }
    data.coverSizes = sizes;
  }

  posts.push({
    id: data.id || basename(file, ".md"),
    title: data.title,
    file: `posts/${basename(file)}`,
    cover: data.cover || undefined,
    coverSizes: data.cover?.length ? data.coverSizes : undefined,
    tags: data.tags || [],
    players: data.players || undefined,
    renderMode: data.renderMode || "markdown",
    wikiEntryId: data.wikiEntryId || undefined,
    createdAt: data.createdAt || new Date().toISOString(),
    updatedAt: data.updatedAt || data.createdAt || new Date().toISOString(),
  });
}

posts.sort(
  (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
);

writeFileSync(OUTPUT_FILE, JSON.stringify(posts, null, 2) + "\n");
console.log(`✅ 生成 ${OUTPUT_FILE}，共 ${posts.length} 篇文章`);
