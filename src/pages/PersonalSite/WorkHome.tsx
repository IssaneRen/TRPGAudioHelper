import { SiteFrame } from "./SiteFrame";

const groups = [
  ["日常工作", [
    ["周报", "/weekly/"], ["工作文档 · 链接分享", "/workbench?section=works&filter=unlisted"], ["工作台 · 计划与笔记", "/workbench"],
    ["世界观知识库", "/workbench/knowledge"], ["智能工作台", "/agent/"],
    ["私人书库", "/apps/xinzhi-reader/"],
  ]],
  ["站点管理", [
    ["访问与操作统计", "/work/analytics"], ["账号管理", "/account/users"],
    ["战报授权与内容管理", "/admin/content"], ["全部文游记录", "/apps/story-house/records.html?scope=all"],
  ]],
] as const;

export default function WorkHome() {
  return <SiteFrame><main id="personal-main" className="portal">
    <header className="portal-heading"><small>KP / PRIVATE</small><h1>私人工作</h1></header>
    <div className="portal-groups">{groups.map(([name,items]) => <section key={name}>
      <h2>{name}</h2>
      {items.map(([label,href]) => <a className="portal-row" key={href} href={href} target="_blank" rel="noopener noreferrer">
        <strong>{label}</strong><span>↗</span>
      </a>)}
    </section>)}</div>
  </main></SiteFrame>;
}
