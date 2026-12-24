import { ArrowLeft, ArrowRight } from "lucide-react";
import { Link, useSearchParams } from "react-router";
import { apps } from "./catalog";
import styles from "./apps.module.css";
import { SiteFrame } from "@/pages/PersonalSite/SiteFrame";
import { usePublicPortfolio } from "@/features/workbench/use-public-portfolio";
import { useSiteAccount } from "@/features/account/SiteAccount";

type Entry = [label: string, summary: string, path: string, access?: "login" | "member"];
type Group = [title: string, entries: Entry[]];

const tools: Group[] = [
  ["阅读", [
    ["阅读·书", "导入书籍，划线、收藏与回顾。", "/apps/xinzhi-reader/"],
    ["阅读·分析", "抽取文章，标出感兴趣和有 AI 感的段落。", "/apps/reading-analysis/", "login"],
  ]],
  ["故事与练习", [
    ["圣诞·树", "种一棵圣诞树，和朋友交换礼物与贺卡。", "/apps/christmas-tree/", "login"],
    ["剧情·文游", "选一本剧本，用自己的行动推进故事。", "/apps/story-house/", "login"],
    ["我的文游记录", "查看游玩历程，回到上次的选择。", "/apps/story-house/records.html", "login"],
    ["血染·多邻国", "练习血染钟楼的判例，互看答卷与批注。", "/apps/clocktower-quiz/", "login"],
  ]],
  ["跑团资料", [
    ["TRPG 主页", "了解跑团和正在进行的模组。", "/trpg"],
    ["世界 Wiki", "按人物、地点和事件查阅条目。", "/trpg/tools/world-wiki"],
    ["模组目录", "按模组浏览设定与关联条目。", "/trpg/tools/world-wiki/modules"],
    ["模组手记", "记录带团和参团体验，给模组评分。", "/trpg/tools/module-diary", "login"],
  ]],
  ["跑团现场", [
    ["模拟战斗", "管理角色、行动顺序与战斗状态。", "/trpg/tools/battle"],
    ["音效键盘", "用快捷键为场景配上环境声。", "/trpg/tools/soundboard"],
    ["模组线索", "梳理已获授权的线索和关联。", "/trpg/tools/module-clue", "login"],
    ["AI 对话", "与当前账号可访问的角色交谈。", "/trpg/tools/ai-chat", "login"],
  ]],
];

const creation: Group[] = [
  ["开始创作", [
    ["梗图制作器", "做人设九宫格、从夯到拉和单图表情包。", "/apps/meme-maker/"],
    ["写作·笔", "组织章节、大纲、人物关系和设定。", "/apps/writing-pen/"],
    ["TRPG 设定共写桌", "和团友共写世界、绘制地图。", "/apps/writing-pen/?desk", "login"],
    ["音乐·听", "用四条音轨编曲，导出曲谱或 WAV。", "/apps/music-listen/studio/"],
    ["视频·创作", "编排人生 K 线图或地图几何冲刺，在本机渲染。", "/apps/video-studio/", "member"],
  ]],
  ["浏览作品", [
    ["美学·画", "浏览摄影与 AI 影像。", "/apps/gallery/"],
    ["文章作品集", "文章与创作记录。", "/portfolio"],
    ["跑团故事与战报", "回看跑团实录，阅读文章与招募帖。", "/trpg/blog"],
    ["听音乐", "收听公开曲目。", "/apps/music-listen/"],
  ]],
];

function GroupedDirectory({creative}: {creative:boolean}) {
  const account = useSiteAccount();
  const hasPortfolio = usePublicPortfolio(creative);
  return <SiteFrame><main id="personal-main" tabIndex={-1} className="portal">
    <header className="portal-heading">
      <Link to="/apps/" className={styles.backLink}><ArrowLeft size={16} /> 全部应用</Link>
      <h1>{creative ? "创作" : "工具"}</h1>
      {account === null && <a data-insight="register" href={"/account?mode=register&next=" + (creative ? "/create" : "/apps/%3Fview%3Dtools")}>凭邀请码注册，使用更多功能 ↗</a>}
    </header>
    <div className="portal-groups">{(creative ? creation : tools).map(([title,items]) =>
      <section key={title}><h2>{title}</h2>
        {items.filter(item => (item[3] !== "member" || account) && (item[2] !== "/portfolio" || hasPortfolio)).map(([name,desc,path,access]) =>
          <a className="portal-row" key={path} data-insight={creative ? "creation" : "tool"}
            href={!account && access ? "/account?next=" + encodeURIComponent(path) : path}>
            <div><strong>{name}</strong><p>{desc}</p></div>
            <span>{!account && access ? "登录" : "↗"}</span>
          </a>)}
      </section>)}</div>
    </main></SiteFrame>;
}

export default function AppsDirectory({ creative = false }: { creative?: boolean }) {
  const account = useSiteAccount();
  const [params] = useSearchParams();
  const toolsOnly = params.get("view") === "tools";
  if (creative || toolsOnly) return <GroupedDirectory creative={creative} />;
  return (
    <SiteFrame><main id="personal-main" tabIndex={-1} className={styles.directory}>
        <div className={styles.intro}>
          <h1>应用</h1>
          <Link to="/apps/?view=tools" className={styles.groupLink} data-insight="tools">按工具分类 <ArrowRight size={16} /></Link>
        </div>

        <section aria-label="所有应用">
          <ul className={styles.appList} role="list">
            {apps.filter(app => app.id !== "video-studio" || account).map((app) => (
              <li key={app.id}>
                <a className={styles.appRow} href={app.href} data-insight="tool" aria-labelledby={`${app.id}-name ${app.id}-open`} aria-describedby={`${app.id}-summary`}>
                  {app.icon ? <img className={styles.appIcon} src={app.icon} width={74} height={74} alt="" />
                    : <span aria-hidden="true" className={`${styles.appIcon} ${styles.fuIcon}`}>团</span>}
                  <div>
                    <h3 className={styles.appName} id={`${app.id}-name`}>{app.name}</h3>
                    <p className={styles.appSummary} id={`${app.id}-summary`}>{app.summary}</p>
                  </div>
                  <span className={styles.open} id={`${app.id}-open`}>打开</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
    </main></SiteFrame>
  );
}
