import { useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowDown, ArrowDownRight, ArrowRight, ArrowUpRight, BookOpen, ChevronDown, Compass, Dices, FileText, Hand, House, MapPin, MessageCircle, Minus, Plus, RotateCcw, Sparkles, Sprout } from 'lucide-react';
import { official, reviewDate, reviewGroups, scenarios } from './content';
import cover from './lighthouse.webp';
import styles from './digest.module.css';

const scenarioIcons = [Compass, House, Sprout];
const clues = [
  { label: '港务记录', detail: '账簿写着补给船改在午夜靠岸。', icon: FileText },
  { label: '酒馆证词', detail: '酒保记得船员约好午夜后在码头交货。', icon: MessageCircle },
  { label: '箱底收据', detail: '收据背面的签收时间是零点。', icon: MapPin },
];
const clockStages = ['风暴逼近，吊桥还能通行。', '雨势加剧，视线开始变差。', '桥面湿滑，木板吱呀作响。', '缆索快撑不住了。', '吊桥断裂，队伍须另寻路线。'];
const totalPosts = reviewGroups.reduce((total, group) => total + group.posts.length, 0);

function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return <a className={styles.external} href={href} target="_blank" rel="noreferrer">{children}<ArrowUpRight aria-hidden="true" size={15} /></a>;
}

function Hero() {
  return (
    <>
      <header className={styles.hero}>
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow}><span aria-hidden="true" /> TRPG FIELD NOTES</p>
          <h1>跑团<span>现场手册</span></h1>
          <p className={styles.dek}>CoC 7 版的选本、线索和掷骰。<br />另附《最终物语》的共创与进度钟。</p>
          <a className={styles.start} href="#first-session">从首团选本开始 <ArrowDown size={16} aria-hidden="true" /></a>
        </div>
        <figure className={styles.heroArt}>
          <img src={cover} alt="旧地图上的灯塔照片，一根红线绕过黄铜罗盘" width="1200" height="800" fetchPriority="high" />
          <figcaption><Compass size={16} aria-hidden="true" /> CoC 7th <span>克苏鲁的呼唤</span></figcaption>
        </figure>
      </header>
      <nav className={styles.contents} aria-label="手册目录">
        <div>
          <a href="#first-session">首团选本</a>
          <a href="#keeper-desk">CoC 主持桌</a>
          <a href="#fabula">最终物语</a>
        </div>
        <a href="#community-sources">{totalPosts} 篇社区原帖 <ArrowDownRight size={15} aria-hidden="true" /></a>
      </nav>
    </>
  );
}

function ScenarioGuide() {
  return (
    <section className={styles.section} id="first-session" aria-labelledby="first-session-title">
      <div className={styles.sectionHeading}>
        <div><p className={styles.kicker}>CALL OF CTHULHU · 选本</p><h2 id="first-session-title">第一场，跑哪本？</h2></div>
        <p>按这桌想玩的氛围选。无剧透。</p>
      </div>
      <div className={styles.scenarios}>
        {scenarios.map((scenario, index) => {
          const Icon = scenarioIcons[index];
          return (
            <article key={scenario.id} className={styles.scenario} data-scenario={scenario.id}>
              <div className={styles.scenarioTop}><Icon aria-hidden="true" size={22} strokeWidth={1.6} /><span>{scenario.tone}</span></div>
              <h3>{scenario.name}</h3>
              <p className={styles.scenarioTitle}>{scenario.title}</p>
              <p>{scenario.use}</p>
              <p className={styles.prep}>{scenario.prep}</p>
              <ExternalLink href={scenario.href}>{scenario.link}</ExternalLink>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function ClueBoard() {
  const [active, setActive] = useState(0);
  return (
    <article className={styles.clueBoard}>
      <div className={styles.boardIntro}>
        <span className={styles.kicker}>备团示例 · 港口失踪案</span>
        <h3>给关键线索留三条路</h3>
        <p>点击来源，看不同的证据如何指向同一个结论。</p>
      </div>
      <div className={styles.clueGrid} role="group" aria-label="选择线索来源">
        {clues.map(({ label, icon: Icon }, index) => (
          <button type="button" key={label} aria-pressed={active === index} onClick={() => setActive(index)}>
            <Icon size={18} aria-hidden="true" />{label}
          </button>
        ))}
      </div>
      <div className={styles.clueWires} aria-hidden="true">
        {clues.map(({label}, index) => <span key={label} data-active={active === index} />)}
      </div>
      <div className={styles.boardResult}>
        <div><span>共同结论</span><strong>午夜去码头</strong></div>
        <p aria-live="polite">{clues[active].detail}</p>
      </div>
    </article>
  );
}

function KeeperDesk() {
  return (
    <section className={styles.section} id="keeper-desk" aria-labelledby="keeper-title">
      <div className={styles.sectionHeading}>
        <div><p className={styles.kicker}>CALL OF CTHULHU · 带团</p><h2 id="keeper-title">CoC 主持桌</h2></div>
        <p>让调查继续，也让选择有代价。</p>
      </div>
      <div className={styles.desk}>
        <ClueBoard />
        <div className={styles.deskNotes}>
          <article className={styles.note}>
            <Dices aria-hidden="true" size={21} />
            <h3>孤注一掷前，先说风险</h3>
            <p>技能检定失败后，说明这次要多花什么力气或冒什么险。掷骰前说清再次失败会发生什么。</p>
            <p className={styles.example}>“你可以翻窗。再失败，巡逻员会发现你。”</p>
          </article>
          <article className={styles.note}>
            <Hand aria-hidden="true" size={21} />
            <h3>不舒服，可以喊停</h3>
            <p>开场先约好暂停信号。听见信号就停下，一起跳过或换个方向。</p>
          </article>
        </div>
      </div>
    </section>
  );
}

function FuGuide() {
  const [step, setStep] = useState(0);
  const max = clockStages.length - 1;
  return (
    <section id="fabula" className={styles.fu} aria-labelledby="fu-title">
      <div className={styles.fuText}>
        <p className={styles.kicker}><Sparkles aria-hidden="true" size={15} /> FABULA ULTIMA</p>
        <h2 id="fu-title">最终物语</h2>
        <p>零号团时，每人提一个地点，再说自己的角色为什么在意它。</p>
        <ol className={styles.worldSteps}>
          <li>一个地点</li><li>一段牵挂</li><li>一个共同目标</li>
        </ol>
        <ExternalLink href={official.fu}>Press Start · 官方免费试玩</ExternalLink>
      </div>
      <article className={styles.clock}>
        <div className={styles.clockDial} role="progressbar" aria-label="风暴进度" aria-valuenow={step} aria-valuemin={0} aria-valuemax={max} style={{ '--clock-angle': `${(step / max) * 360}deg` } as React.CSSProperties}>
          <span>{step}<small> / {max}</small></span>
        </div>
        <div className={styles.clockInfo}>
          <span className={styles.kicker}>进度钟 · 桌边示例</span>
          <h3>风暴摧毁吊桥</h3>
          <p aria-live="polite">{clockStages[step]}</p>
          <div className={styles.clockControls}>
            <button type="button" aria-label="回退一格" disabled={step === 0} onClick={() => setStep(step - 1)}><Minus aria-hidden="true" size={16} /></button>
            <button type="button" aria-label="推进一格" disabled={step === max} onClick={() => setStep(step + 1)}><Plus aria-hidden="true" size={16} />推进</button>
            <button type="button" aria-label="重置进度钟" disabled={step === 0} onClick={() => setStep(0)}><RotateCcw aria-hidden="true" size={15} /></button>
          </div>
        </div>
      </article>
    </section>
  );
}

function Sources() {
  return (
    <section className={styles.section} id="community-sources" aria-labelledby="sources-title">
      <div className={styles.sectionHeading}>
        <div><p className={styles.kicker}><BookOpen aria-hidden="true" size={14} /> 延伸阅读</p><h2 id="sources-title">社区原帖</h2></div>
        <p><time dateTime={reviewDate}>{reviewDate.replace(/-/g, '.')}</time> 整理 · {totalPosts} 篇</p>
      </div>
      <div className={styles.sources}>
        {reviewGroups.map((group) => (
          <details key={group.name}>
            <summary><strong>{group.name}</strong><span>{group.kind}</span><span>{group.posts.length} 篇</span><ChevronDown aria-hidden="true" size={18} /></summary>
            <ul>{group.posts.map((post) => (
              <li key={post.url}><ExternalLink href={post.url}>{post.title}</ExternalLink><span>{post.note}</span></li>
            ))}</ul>
          </details>
        ))}
      </div>
      <p className={styles.endnote}>社区经验适合参考。原帖可能含剧透，小红书链接可能需要登录。</p>
    </section>
  );
}

export default function CommunityDigest() {
  return (
    <div className={styles.page}>
      <Hero />
      <div className={styles.body}>
        <ScenarioGuide />
        <KeeperDesk />
        <FuGuide />
        <Sources />
      </div>
      <footer className={styles.footer}><a href="#first-session">回到首团选本 <ArrowRight size={15} aria-hidden="true" /></a></footer>
    </div>
  );
}
