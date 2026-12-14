import { useEffect } from "react";
import { useLocation } from "react-router";
import { trackPageView, trackAnalyticsEvent } from "./analytics-client";

export function AnalyticsRouteTracker() {
  const location = useLocation();

  useEffect(() => {
    trackPageView(location.pathname);
  }, [location.pathname]);

  useEffect(() => {
    function observe(e: Event) {
      const target = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-insight]") : null;
      if (target && (target.tagName === "FORM") === (e.type === "submit") &&
          /^(tool|tools|studio|creation|register|cover|chat|diary)$/.test(target.dataset.insight || ""))
        trackAnalyticsEvent({eventName: "click_" + target.dataset.insight});
    }
    document.addEventListener("click", observe, true);
    document.addEventListener("submit", observe, true);
    return () => {
      document.removeEventListener("click", observe, true);
      document.removeEventListener("submit", observe, true);
    };
  }, []);

  return null;
}
