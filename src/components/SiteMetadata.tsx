import { useEffect } from "react";
import { useLocation } from "react-router";
import { legacyTrpgTarget } from "@/lib/trpg-routes";

export function SiteMetadata() {
  const { pathname } = useLocation();
  useEffect(() => {
    const path = legacyTrpgTarget(pathname) ?? pathname;
    const isTrpg = path === "/trpg" || path.startsWith("/trpg/");
    const isApps = path === "/apps" || path === "/apps/";
    document.title = path === "/" ? "Issane · 个人主页" : isApps ? "应用 · Issane" : path.startsWith("/create") ? "创作 · Issane" : isTrpg ? "TRPG Lucius Helper" : path.startsWith("/work") ? "Issane · 私人工作" : path.startsWith("/portfolio") ? "Issane · 作品集" : "Issane";
    const description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (description) description.content = isTrpg ? "TRPG 跑团主页、模组、世界 Wiki 与工具箱。" : "Issane / Lucius 的个人主页。阅读、跑团、写作、音乐和影像。";
  }, [pathname]);
  return null;
}
