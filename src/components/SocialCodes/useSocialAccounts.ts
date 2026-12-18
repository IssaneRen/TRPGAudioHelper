import { useEffect, useState } from "react";

const platforms = [
  { key: "douyin", label: "抖音", prefix: "抖音号" },
  { key: "bilibili", label: "B 站", prefix: "UID" },
  { key: "rednote", label: "小红书", prefix: "小红书号" },
] as const;

type Social = { name: string; account?: string; qr: string; format?: string };
export type SocialAccount = typeof platforms[number] & Social;

async function loadAccounts(signal: AbortSignal) {
  async function read(path: string) {
    const response = await fetch(path, { signal, cache: "no-cache" });
    return response.ok ? response.json() : null;
  }
  const manifest = await read("/content-assets/social/accounts.json").catch(() => null);
  const data = manifest ?? (await read("/config/runtime.json"))?.socials;
  return platforms.flatMap(platform => {
    const item = data?.[platform.key];
    if (typeof item?.name !== "string" || !item.name.trim() || typeof item.qr !== "string" ||
        !/^\/content-assets\/social\/[\w-]+\.(png|webp|jpg)$/.test(item.qr)) return [];
    return [{
      ...platform, name: item.name.trim(), qr: item.qr, format: item.format,
      account: typeof item.account === "string" ? item.account.trim() : undefined,
    }];
  });
}

export function useSocialAccounts() {
  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    loadAccounts(controller.signal).then(setAccounts).catch(() => {});
    return () => controller.abort();
  }, []);
  return accounts;
}
