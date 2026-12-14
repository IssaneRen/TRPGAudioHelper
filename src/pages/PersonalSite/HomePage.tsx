import { useEffect, useState } from "react";
import { useSiteAccount } from "@/features/account/SiteAccount";
import { Link } from "react-router";
import { SiteFrame } from "./SiteFrame";

const platforms = { bilibili: "哔哩哔哩", rednote: "小红书", douyin: "抖音" };
type Social = { name: string; qr: string };

function SocialLinks() {
  const [socials, setSocials] = useState<Record<string, Social>>({});
  useEffect(() => {
    const controller = new AbortController();
    fetch("/config/runtime.json", { signal:controller.signal, cache:"no-cache" })
      .then(async r => r.ok ? await r.json() : null).then(cfg => setSocials(cfg?.socials || {})).catch(() => {});
    return () => controller.abort();
  }, []);
  return <div className="folio-links">
    <a href="https://github.com/IssaneRen" target="_blank" rel="noreferrer">GitHub / IssaneRen ↗</a>
    {Object.entries(platforms).map(([id, platform]) => {
      const item = socials[id];
      if (typeof item?.name !== "string" || !item.name.trim() || !/^\/content-assets\/social\/[\w-]+\.(png|webp|jpg)$/.test(item.qr)) return null;
      return <details key={id}><summary>{platform} · {item.name}</summary>
        <img src={item.qr} width="144" height="144" alt={platform + "二维码"} loading="lazy" />
      </details>;
    })}
  </div>;
}

export default function HomePage() {
  const account = useSiteAccount();
  return <SiteFrame>
    <main id="personal-main" className="folio" tabIndex={-1}>
      <section className="folio-cover">
        <div className="folio-intro">
          <small>LUCIUS &nbsp; / &nbsp; 个人主页</small>
          <h1>Issane<span>.</span></h1>
          <p>我是 Lucius，写代码，也带团。<br/>我把读书和跑团时用的小工具放在这里，也在这里分享故事、音乐和画作。</p>
          <div className="folio-actions">
            <Link to="/apps/" data-insight="tools">探索工具　→</Link>
            <Link to="/create" data-insight="studio">看创作　↗</Link>
          </div>
        </div>
        <a className="folio-print" href="/apps/gallery/#dawn-lake" data-insight="cover">
          <img src="/apps/gallery/media/dawn-lake.webp" width="900" height="600" alt="雪山和晨光映在湖面上，银发旅人站在湖边回望" />
          <span>湖上初光 <i>美学·画　↗</i></span>
        </a>
      </section>
      <div className="portal-groups">
        <section><h2><em>01</em> 工具 <Link to="/apps/" data-insight="tools">全部工具 →</Link></h2>
          <a className="portal-row" data-insight="tool" href="/trpg"><div><strong>跑团助手</strong><p>查世界 Wiki、模拟战斗，给现场配音效。</p></div><span>↗</span></a>
          <a className="portal-row" data-insight="tool" href="/apps/xinzhi-reader/"><div><strong>阅读·书</strong><p>打开一本书，给喜欢的句子划线。</p></div><span>↗</span></a>
          <a className="portal-row" data-insight="tool" href={account ? "/apps/story-house/" : "/account?next=/apps/story-house/"}><div><strong>剧情·文游</strong><p>选一个剧本，自己决定下一步怎么走。</p></div><span>{account ? "↗" : "登录"}</span></a>
        </section>
        <section><h2><em>02</em> 创作 <Link to="/create" data-insight="studio">全部创作 →</Link></h2>
          <a className="portal-row" data-insight="creation" href="/trpg/blog"><div><strong>跑团故事与战报</strong><p>沿着调查员的足迹，重温桌边的故事。</p></div><span>↗</span></a>
          <a className="portal-row" data-insight="creation" href="/apps/writing-pen/"><div><strong>写作·笔</strong><p>从一条人物关系开始，写出一个世界。</p></div><span>↗</span></a>
          <a className="portal-row" data-insight="creation" href="/apps/music-listen/studio/"><div><strong>音乐·听</strong><p>听一段循环旋律，或自己编一首四轨小曲。</p></div><span>↗</span></a>
        </section>
      </div>
      {account === null && <aside className="folio-join">
        <p>想接着上次的故事往下玩？<br/><small>注册后可以保存文游进度、写模组手记，解锁更多创作工具。</small></p>
        <Link data-insight="register" to="/account?mode=register">注册账号　→</Link>
        <Link to="/account">登录</Link>
      </aside>}
      <SocialLinks />
    </main>
  </SiteFrame>;
}
