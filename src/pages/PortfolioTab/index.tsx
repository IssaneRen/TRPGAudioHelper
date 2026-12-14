import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { useTheme } from "@/components/theme-provider";
import { WorkMarkdown } from "@/features/workbench/WorkMarkdown";
import { readPortfolio, readPublishedWork, type PublishedWork, type WorkSummary } from "@/features/workbench/workbench-client";
import "./portfolio-reader.css";

const labels: Record<PublishedWork["kind"], string> = { "ai-comic": "AI 漫剧", "trpg-log": "跑团 Log", "ai-image": "AI 生图", "ai-novel": "AI 小说", novel: "自写小说", html: "HTML 作品", module: "模组", setting: "设定" };
const readingThemes = [["system", "系统"], ["light", "浅色"], ["dark", "深色"]] as const;

// 工作台的纯文本 HTML 用公共文章样式，带布局或脚本的 HTML 继续在沙箱里运行。
function readPlainHtml(body: string): string | null {
  if (!body.includes("data-workbench-body")) return null;
  const template = document.createElement("template");
  template.innerHTML = body;
  const elements = Array.from(template.content.children).filter(node => !node.matches("meta[charset]"));
  const [paragraph] = elements;
  const hasOtherText = Array.from(template.content.childNodes).some(node => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
  if (hasOtherText || elements.length !== 1 || !paragraph.matches("p[data-workbench-body]") || paragraph.childElementCount) return null;
  return paragraph.textContent ?? "";
}

// 给自定义 HTML 提供与作品集一致的默认颜色，文档自己的样式可以覆盖。
function themedHtml(body: string) {
  const defaults = `<style>@layer issane-portfolio-defaults {
    html { color-scheme: light; background: #eff4f5; color: #182c35; font-family: system-ui, sans-serif; }
    @media (prefers-color-scheme: dark) { html { color-scheme: dark; background: #101f26; color: #edf6f7; } }
  }</style>`;
  const openingHead = /^\s*(?:<!doctype[^>]*>\s*)?(?:<html\b[^>]*>\s*)?<head\b[^>]*>/i;
  const insertionPoint = body.match(openingHead)?.[0] ?? body.match(/^\s*<!doctype[^>]*>/i)?.[0] ?? "";
  return insertionPoint + defaults + body.slice(insertionPoint.length);
}

export default function PortfolioTab() {
  const { workId } = useParams();
  // 作品变化时重建阅读页状态，读取下一篇期间清除旧标题、正文和错误提示。
  return <PortfolioView key={workId ?? "list"} workId={workId} />;
}

// 公共列表和正文直接读取作品 API，进入这个页面无需建立维护者会话。
function PortfolioView({ workId }: { workId?: string }) {
  const [list, setList] = useState<WorkSummary[] | null>(null);
  const [work, setWork] = useState<PublishedWork | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    if (workId) readPublishedWork(workId).then((item) => { if (active) setWork(item); }).catch(() => { if (active) setError("作品不存在或尚未发布。"); });
    else readPortfolio().then((items) => { if (active) setList(items); }).catch(() => { if (active) setError("作品列表暂时不可用。"); });
    return () => { active = false; };
  }, [workId]);
  useEffect(() => {
    if (work?.status !== "unlisted") return;
    const robots = document.createElement("meta");
    robots.name = "robots";
    robots.content = "noindex, nofollow";
    document.head.append(robots);
    return () => robots.remove();
  }, [work]);
  const plainHtml = work?.kind === "html" ? readPlainHtml(work.body) : null;
  const framedWork = work?.kind === "html" && plainHtml === null ? work : null;
  return (
    <main className={framedWork ? "portfolio-reader portfolio-reader--frame" : "portfolio-reader"}>
      <PortfolioBar detail={Boolean(workId)} shared={work?.status === "unlisted"} />
      {framedWork ? (
        <iframe title={framedWork.title} sandbox="allow-scripts" referrerPolicy="no-referrer" srcDoc={themedHtml(framedWork.body)} />
      ) : (
        <div className="portfolio-surface">
          {error && <p role="alert" className="portfolio-message">{error}</p>}
          {work && (
            <article className="portfolio-article">
              <header className="portfolio-title">
                <p className="portfolio-kind">{labels[work.kind]}</p>
                <h1>{work.title}</h1>
                {work.summary && <p>{work.summary}</p>}
              </header>
              {work.coverUrl && <img className="portfolio-cover" src={work.coverUrl} alt="" />}
              <div className="prose portfolio-prose"><WorkMarkdown body={plainHtml ?? work.body} /></div>
            </article>
          )}
          {!workId && (
            <section className="portfolio-index">
              <header className="portfolio-title"><h1>作品集</h1><p>故事、图像与实验。</p></header>
              <div className="portfolio-list">
                {list?.map(item => (
                  <Link key={item.id} to={`/portfolio/${item.id}`} className="portfolio-card">
                    {item.coverUrl && <img src={item.coverUrl} alt="" />}
                    <span className="portfolio-kind">{labels[item.kind]}</span>
                    <h2>{item.title}</h2>
                    {item.summary && <p>{item.summary}</p>}
                  </Link>
                ))}
              </div>
              {list?.length === 0 && <p>暂无已发布作品。</p>}
            </section>
          )}
        </div>
      )}
    </main>
  );
}

function PortfolioBar({ detail, shared }: { detail: boolean; shared: boolean }) {
  const { theme, setTheme } = useTheme();
  return (
    <header className="portfolio-reader-bar">
      {shared ? <span className="portfolio-kind">链接分享</span> : <Link className="portfolio-reader-back" to={detail ? "/portfolio" : "/"}><span aria-hidden="true">←</span> {detail ? "作品集" : "首页"}</Link>}
      <div className="portfolio-reader-theme" role="group" aria-label="阅读主题">
        {readingThemes.map(([value, label]) => (
          <button type="button" key={value} aria-pressed={theme === value} onClick={() => setTheme(value)}>{label}</button>
        ))}
      </div>
    </header>
  );
}
