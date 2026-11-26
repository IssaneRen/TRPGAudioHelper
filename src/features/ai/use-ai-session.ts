import { useMemo } from "react";
import { useSiteAccount } from "@/features/account/SiteAccount";
import { clearStoredAiToken } from "./ai-gateway-client";

export function useAiSession() {
  const account = useSiteAccount();
  const session = useMemo(() => account ? {
    playerId: account.id,
    displayName: account.nickname,
    isKeeper: account.role === "admin",
  } : null, [account?.id, account?.nickname, account?.role]);
  async function logout() {
    const response = await fetch("/site-api/api/account/logout", { method: "POST" });
    if (response.ok) {
      clearStoredAiToken();
      window.location.assign("/account");
    }
  }
  return { session, token: account ? "site-session" : "", loading: account === undefined, logout };
}
