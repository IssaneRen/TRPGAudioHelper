import { useEffect, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router";
import { useSiteAccount } from "@/features/account/SiteAccount";
import "./personal-site.css";

export function SiteFrame({ children }: { children: ReactNode }) {
  const account = useSiteAccount();
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    else window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [pathname, hash]);
  return <div className="personal-site">
    <a className="personal-skip" href="#personal-main">跳到正文</a>
    <div className="personal-shell">
      <header className="personal-header">
        <Link className="personal-brand" to="/">issane<span>.cn</span></Link>
        <nav aria-label="个人网站导航">
          <NavLink to="/" end>首页</NavLink>
          <NavLink to="/apps/">工具</NavLink>
          <NavLink to="/create">创作</NavLink>
          <NavLink to="/account">{account === null ? "登录 / 注册" : "账号"}</NavLink>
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
