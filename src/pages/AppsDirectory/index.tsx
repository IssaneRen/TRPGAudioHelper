import { SiteFrame } from "@/pages/PersonalSite/SiteFrame";
import { useSiteAccount } from "@/features/account/SiteAccount";
import styles from "./apps.module.css";

const apps = [
  {
    id: "story-house",
    name: "剧情·文游",
    summary: "登录后选一本剧本，用自己的行动推进剧情，随时续玩或收尾。",
    href: "/apps/story-house/",
    icon: "/apps/story-house/icon.svg",
  },
  {
    id: "clocktower-quiz",
    name: "血染·多邻国",
    summary: "逐题练习血染钟楼，收好答卷，也给团友留一笔批注。",
    href: "/apps/clocktower-quiz/",
    icon: "/apps/clocktower-quiz/icon.svg",
  },
  {
    id: "reading",
    name: "阅读·书",
    summary: "收藏文章、划线和回顾。",
    href: "/apps/xinzhi-reader/",
    icon: "/apps/xinzhi-reader/reading-icon-192.png",
  },
  {
    id: "reading-analysis",
    name: "阅读·分析",
    summary: "随机读公众号文章，记录偏好和 AI 感选段。",
    href: "/apps/reading-analysis/",
    icon: "/apps/reading-analysis/icon.svg",
  },
  {
    id: "writing",
    name: "写作·笔",
    summary: "章节、大纲连线、关系图谱与设定档案，内容可导入导出。",
    href: "/apps/writing-pen/",
    icon: "/apps/writing-pen/pen-icon-192.png",
  },
  {
    id: "trpg-desk",
    name: "TRPG 设定共写桌",
    summary: "和团友共写世界设定、绘制地图，管理桌上成员。",
    href: "/apps/writing-pen/?desk",
    icon: null,
  },
  {
    id: "music",
    name: "音乐·听",
    summary: "听公开曲目，用四条音轨编曲，导出曲谱或 WAV。",
    href: "/apps/music-listen/studio/",
    icon: "/apps/music-listen/note.png",
  },
  {
    id: "video-studio",
    name: "视频·创作",
    summary: "编排人生 K 线图和地图几何冲刺，在本机生成视频。",
    href: "/apps/video-studio/",
    icon: "/apps/video-studio/icon.svg",
  },
  {
    id: "aesthetics",
    name: "美学·画",
    summary: "浏览摄影与 AIGC 作品。",
    href: "/apps/gallery/",
    icon: "/apps/gallery/icon.png",
  },
] as const;

export default function AppsDirectory() {
  const account = useSiteAccount();
  return (
    <SiteFrame><main id="personal-main" tabIndex={-1} className={styles.directory}>
        <div className={styles.intro}>
          <h1>应用</h1>
        </div>

        <section aria-label="所有应用">
          <ul className={styles.appList} role="list">
            {apps.filter(app => app.id !== "video-studio" || account).map((app) => (
              <li key={app.id}>
                <a className={styles.appRow} href={app.href} aria-labelledby={`${app.id}-name ${app.id}-open`} aria-describedby={`${app.id}-summary`}>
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
