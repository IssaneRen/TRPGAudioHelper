import { useEffect, useState } from "react";
import { useSiteAccount } from "@/features/account/SiteAccount";
import { Link } from "react-router";
import { ArrowRight, ArrowUpRight, ChevronDown, Dices, Image as Picture, Layers3 } from "lucide-react";
import { apps } from "../AppsDirectory/catalog";
import { SiteFrame } from "./SiteFrame";
import "./lakeside.css";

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

function Starlight() {
  return <svg className="lake-stars" viewBox="0 0 740 410" fill="none" aria-hidden="true">
    <defs>
      <path id="star-glint" d="M0-12Q1-1 9 0 1 1 0 12-1 1-9 0-1-1 0-12"/>
    </defs>
    <path d="M72 345Q206 379 454 261T659 51" stroke="currentColor" strokeWidth="1" opacity=".6" strokeDasharray="1 6" strokeLinecap="round" />
    <path d="m495 93 48-30 45 33 69-46 14 53" stroke="currentColor" opacity=".43" />
    <g fill="currentColor">
      <circle cx="495" cy="93" r="2.3"/><circle cx="543" cy="63" r="3"/><circle cx="588" cy="96" r="2"/>
      <circle cx="671" cy="103" r="2"/><circle cx="616" cy="154" r="2.5"/>
      <use href="#star-glint" x="657" y="50"/><use href="#star-glint" x="521" y="226"/>
      <use href="#star-glint" x="371" y="295"/>
    </g>
  </svg>;
}

function Welcome() {
  return <section className="lake-hero" aria-labelledby="lake-title">
    <div className="lake-art">
      <img fetchPriority="high" src="/apps/gallery/media/dawn-lake.webp" width="1536" height="1024" alt="清晨，银发旅人在雪山湖畔回眸" />
    </div>
    <div className="lake-wrap lake-content">
      <div className="lake-intro">
        <Starlight />
        <h1 id="lake-title">
          <span>你好，我是</span>
          <strong>Lucius<svg viewBox="0 0 360 80" fill="none" aria-hidden="true">
            <path d="M4 64Q78 41 209 39T335 24Q357 15 345 6" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"/>
            <path d="M283 23q1 17 14 18-13 1-14 18-1-17-14-18 13-1 14-18" fill="currentColor" />
          </svg></strong>
        </h1>
        <p>跑团时，大家叫我白羽。<br/>平时写代码，也写故事、编曲。</p>
        <div className="lake-actions">
          <Link to="/apps/" data-insight="tools">探索应用 <ArrowRight size={18}/></Link>
          <Link to="/trpg" data-insight="tool"><Dices size={21}/>去跑团</Link>
        </div>
      </div>
      <div className="lake-edge">
        <a href="#discover"><ChevronDown size={19}/> 继续探索</a>
        <a className="lake-caption" href="/apps/gallery/#dawn-lake" data-insight="cover" aria-label="在画廊查看《湖上初光》">
          <Picture size={16}/>湖上初光<ArrowUpRight size={15}/>
        </a>
      </div>
    </div>
  </section>;
}

const favorites = apps.filter(app => app.icon !== null && [
  "story-house", "clocktower-quiz", "reading", "writing", "music", "aesthetics",
].includes(app.id));

function AppShelf() {
  const [pick, setPick] = useState(-1);
  const [rolling, setRolling] = useState(false);
  useEffect(() => {
    if (!rolling) return;
    const timer = window.setTimeout(() => {
      setPick(last => (last + 1 + Math.floor(Math.random() * (favorites.length - (last < 0 ? 0 : 1)))) % favorites.length);
      setRolling(false);
    }, 460);
    return () => window.clearTimeout(timer);
  }, [rolling]);

  return <section id="discover" className="lake-shelf" aria-labelledby="apps-heading">
    <div className="lake-heading">
      <h2 id="apps-heading">常用应用</h2>
      <Link to="/apps/" data-insight="tools">全部应用 <ArrowRight size={17}/></Link>
    </div>
    <div className="lake-icons">
      {favorites.map(({id, name, icon, href}, i) => <a key={id} href={href} data-insight="tool"
        className={pick === i && !rolling ? "is-picked" : ""}>
        {icon && <img width="86" height="86" src={icon} loading="lazy" alt="" />}
        {name}
      </a>)}
    </div>
    <div className="lake-roll">
      <button type="button" disabled={rolling} onClick={()=>setRolling(true)}>
        <Dices size={21}/>{pick === -1 ? "掷骰子，帮我选" : "再掷一次"}
      </button>
      <span aria-live="polite">{pick >= 0 && !rolling &&
        <a href={favorites[pick].href} data-insight="tool">打开{favorites[pick].name} <ArrowRight size={16}/></a>}
      </span>
    </div>
  </section>;
}

export default function HomePage() {
  const account = useSiteAccount();
  return <SiteFrame>
    <main id="personal-main" tabIndex={-1}>
      <Welcome />
      <div className="lake-wrap">
        <AppShelf />
        <section className="lake-studio" aria-labelledby="studio-heading">
          <div className="lake-heading">
            <h2 id="studio-heading">创作手记</h2>
            <Link to="/create" data-insight="studio">全部创作 <ArrowRight size={17}/></Link>
          </div>
          <div className="lake-works">
            <a className="lake-feature" href="/apps/gallery/#alpine-meadow" data-insight="creation">
              <img src="/apps/gallery/media/alpine-meadow.webp" width="1536" height="1024" loading="lazy" alt="银发旅人坐在山间花甸望向镜头"/>
              <span>花甸余晖 <small>美学·画 <ArrowUpRight size={16}/></small></span>
            </a>
            <div className="lake-index">
              <a href="/trpg/blog" data-insight="creation"><span>跑团故事与战报<small>跟着调查员，走一遍骰子选中的路。</small></span><ArrowUpRight /></a>
              <a href="/apps/music-listen/" data-insight="creation"><span>听一首小曲<small>用四条音轨写成的循环旋律。</small></span><ArrowUpRight /></a>
              <a href="/portfolio" data-insight="creation"><span>作品集<small>翻翻我公开的作品和创作记录。</small></span><Layers3 /></a>
            </div>
          </div>
        </section>
        {account === null && <aside className="lake-join">
          <div><h2>下次，接着玩。</h2><p>注册后可以保存文游进度，写下自己的模组手记。</p></div>
          <Link data-insight="register" to="/account?mode=register">注册账号 <ArrowRight size={18}/></Link>
        </aside>}
        <SocialLinks />
      </div>
    </main>
  </SiteFrame>;
}
