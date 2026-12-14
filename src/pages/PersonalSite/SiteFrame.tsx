import { useEffect, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router";
import { UserRound } from "lucide-react";
import { useSiteAccount } from "@/features/account/SiteAccount";
import "./personal-site.css";

export function SiteFrame({ children }: { children: ReactNode }) {
  const account = useSiteAccount();
  const { pathname, hash, search } = useLocation();
  const home = pathname === "/";
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    else window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname, hash, search]);
  return <div className={home ? "personal-site lakeside" : "personal-site"}>
    <a className="personal-skip" href="#personal-main">跳到正文</a>
    <div className="personal-shell">
      <header className="personal-header">
        <Link className="personal-brand" to="/">
          {home ? <>
            <svg width="42" height="42" viewBox="0 0 48 48" aria-hidden="true" fill="currentColor">
              <path d="M5 44C12 23 18 9 42 4c-5 5-5 10-12 14l6-1c-4 6-8 10-16 12l5 1c-5 4-10 4-14 5L5 44Z"/>
              <path d="M8 39Q21 18 39 7" stroke="white" strokeWidth="1.5" fill="none"/>
              <path d="M35 27q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9M12 3q.6 5 5 6-4.4 1-5 6-.6-5-5-6 4.4-1 5-6" fill="#cb8129"/>
            </svg>Issane
          </> : <>issane<span>.cn</span></>}
        </Link>
        <nav aria-label="个人网站导航">
          <NavLink to="/" end>首页</NavLink>
          <NavLink to="/apps/" data-insight="tools">应用</NavLink>
          <NavLink to="/trpg" data-insight="tool">跑团</NavLink>
          <NavLink to="/create" data-insight="studio">创作</NavLink>
          <NavLink className="personal-account" to="/account">
            {home && <UserRound size={18} aria-hidden="true" />}
            {account === null ? "登录 / 注册" : "账号"}
          </NavLink>
        </nav>
      </header>
      {children}
      <footer className="personal-footer">
        <span>Issane / Lucius</span>
        <a href="https://beian.miit.gov.cn/" target="_blank" rel="noreferrer">沪ICP备2025112187号-2</a>
      </footer>
    </div>
  </div>;
}
