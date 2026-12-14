import { useEffect, useState } from "react";
import { readPortfolio } from "./workbench-client";

export function usePublicPortfolio(enabled = true) {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    readPortfolio().then(items => {
      if (active) setAvailable(items.some(item => item.status === "published"));
    }).catch(() => { if (active) setAvailable(false); });
    return () => { active = false; };
  }, [enabled]);
  return enabled && available;
}
