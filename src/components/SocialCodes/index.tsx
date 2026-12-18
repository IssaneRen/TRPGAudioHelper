import { Dialog } from "radix-ui";
import { Maximize2, X } from "lucide-react";
import type { SocialAccount } from "./useSocialAccounts";
import styles from "./social.module.css";

function Platform({ item }: { item: SocialAccount }) {
  return <span className={styles.platform}>
    {item.key === "douyin" && <svg aria-hidden="true" viewBox="0 0 32 32">
      <rect width="32" height="32" rx="9" fill="#161722" />
      {["#25f4ee", "#fe2c55", "white"].map((fill, i) =>
        <path key={fill} fill={fill} transform={["translate(-1 -1)", "translate(1 1)", ""][i]}
          d="M17 6h3.5a6 6 0 0 0 5.5 5.5V15a10 10 0 0 1-5.5-1.9v6.6a6.7 6.7 0 1 1-7.7-6.6v3.6a3.15 3.15 0 1 0 4.2 3Z" />)}
    </svg>}
    {item.key === "bilibili" && <svg aria-hidden="true" viewBox="0 0 32 32">
      <rect width="32" height="32" rx="9" fill="#00aeec" />
      <path d="M12.8 10 9 6m10.2 4L23 6M9 10h14q4 0 4 4v7q0 4-4 4H9q-4 0-4-4v-7q0-4 4-4Zm2.5 6v3m9-3v3"
        fill="none" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
    </svg>}
    <span className={item.key === "rednote" ? styles.rednote : undefined}>{item.label}</span>
  </span>;
}

function Code({ item }: { item: SocialAccount }) {
  const poster = item.key === "douyin" && item.format === "douyin-poster";
  return <span className={styles.code}>
    <img className={poster ? styles.poster : undefined} src={item.qr} alt={item.label + "二维码"} />
  </span>;
}

export function SocialCodes({ accounts, theme }: { accounts: SocialAccount[]; theme: "lake" | "trpg" }) {
  if (!accounts.length) return null;
  return <div className={`${styles.row} ${styles[theme]}`} role="group" aria-label="扫码关注我">
    {accounts.map(item => <Dialog.Root key={item.key}>
      <Dialog.Trigger className={styles.entry} aria-label={`放大${item.label}二维码，${item.account || item.name}`}>
        <Code item={item} />
        <span className={styles.caption}>
          <Platform item={item} />
          <span className={styles.account}>{item.account || item.name}</span>
        </span>
        <Maximize2 className={styles.expand} size={15} aria-hidden="true" />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content className={`${styles.dialog} ${styles[theme]}`}>
          <Dialog.Close className={styles.close} aria-label="关闭"><X size={20} /></Dialog.Close>
          <Dialog.Title className={styles.title}><Platform item={item} />{item.name}</Dialog.Title>
          <Code item={item} />
          <Dialog.Description className={styles.description}>
            {item.account && <span>{item.prefix} {item.account}</span>}
            打开{item.label}扫一扫
          </Dialog.Description>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>)}
  </div>;
}
