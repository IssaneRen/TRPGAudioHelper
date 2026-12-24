import { selectWikiAccount } from "@/features/wiki/wiki-entry-cache";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useRef,
  type FormEvent,
  type ReactNode,
} from "react";
import { Link, Outlet, useLocation } from "react-router";
import {
  clearStoredAiToken,
  storeAiToken,
} from "@/features/ai/ai-gateway-client";
import { trackAnalyticsEvent, identifyAnalyticsSession } from "@/features/analytics/analytics-client";
import { SiteFrame } from "@/pages/PersonalSite/SiteFrame";
import { ArrowRight, ArrowUpRight, ChevronLeft } from "lucide-react";
import { AvatarPicker } from "./AvatarPicker";
import "./account.css";

type User = {
  id: string;
  nickname: string;
  role: "admin" | "registered" | "verified";
  avatar: string;
};
const roles = {
  admin: "管理员",
  registered: "注册账号",
  verified: "实名制账号",
};
async function api<T>(
  path: string,
  method = "GET",
  data?: unknown,
  keeper?: string,
): Promise<T> {
  const headers = new Headers();
  if (data !== undefined) headers.set("content-type", "application/json");
  if (keeper) headers.set("authorization", "Bearer " + keeper);
  const response = await fetch("/site-api/api/account/" + path, {
    method,
    headers,
    body: data === undefined ? undefined : JSON.stringify(data),
    cache: "no-store",
  });
  if (!response.ok)
    throw Object.assign(
      new Error(
        (await response.json().catch(() => ({}))).error || "账号服务暂不可用",
      ),
      { status: response.status },
    );
  return response.json();
}
const AccountContext = createContext<User | null | undefined>(undefined);
export function useSiteAccount() {
  return useContext(AccountContext);
}
export function SiteAccounts({ children }: { children: ReactNode }) {
  const [user, set] = useState<User | null>();
  useEffect(() => {
    const controller = new AbortController();
    let version = 0;
    const refresh = async () => {
      const ticket = ++version;
      try {
        const next = await api<User>("me");
        if (!controller.signal.aborted && ticket === version) {
          selectWikiAccount(next.id);
          set(next);
          if (localStorage.getItem("ai-session-token") !== "site-session")
            storeAiToken("site-session");
        }
      } catch (error) {
        if (!controller.signal.aborted && ticket === version) {
          selectWikiAccount();
          set(null);
          if (
            (error as { status?: number }).status === 401 &&
            localStorage.getItem("ai-session-token")
          )
            clearStoredAiToken();
        }
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key === "ai-session-token") void refresh();
    };
    void refresh();
    window.addEventListener("ai-session-token-change", refresh);
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", refresh);
    return () => {
      controller.abort();
      window.removeEventListener("ai-session-token-change", refresh);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  useEffect(() => {
    if (user !== undefined)
      identifyAnalyticsSession(
        user
          ? {
              playerId: user.id,
              displayName: user.nickname,
              isKeeper: user.role === "admin",
            }
          : null,
      );
  }, [user]);
  return (
    <AccountContext.Provider value={user} key={user?.id || "guest"}>
      {children}
    </AccountContext.Provider>
  );
}
export function AccountGuard({ admin = false }: { admin?: boolean }) {
  const user = useContext(AccountContext),
    location = useLocation();
  if (user === undefined) return <p>正在读取账号…</p>;
  if (!user || (admin && user.role !== "admin"))
    return (
      <main className="account-gate">
        <h1>{user ? "需要管理员权限" : "请先登录"}</h1>
        <Link
          to={
            "/account?next=" +
            encodeURIComponent(location.pathname + location.search)
          }
        >
          进入账号中心
        </Link>
      </main>
    );
  return <Outlet />;
}
export function AccountLink() {
  const user = useContext(AccountContext);
  const location = useLocation();
  if (user?.role === "admin" && /^\/(workbench|work\/analytics|admin|account\/users|trpg\/tools\/dashboard)(\/|$)/.test(location.pathname))
    return <Link className="site-account-link" to="/work/">← 私人工作</Link>;
  if (/^\/(?:account|work|apps|create)?\/?$/.test(location.pathname))
    return null;
  return (
    <Link className="site-account-link" to="/account">
      {user?.nickname || "账号登录"}
    </Link>
  );
}
function encodeAvatar(canvas: HTMLCanvasElement) {
  // Leave room for the base64 wrapper within the account API's 350,000-character limit.
  const result = canvas.toDataURL("image/webp", 0.86);
  if (result.length <= 333333) return result;
  const small = document.createElement("canvas");
  small.width = small.height = 192;
  const context = small.getContext("2d");
  if (!context) throw Error("无法处理头像，请重新选择图片");
  context.drawImage(canvas, 0, 0, 192, 192);
  return small.toDataURL("image/png");
}

type Invite = {
  id: number;
  suffix: string;
  expiresAt: number;
  maxUses: number;
  used: number;
};

function RegistrationInvites() {
  const [invites, setInvites] = useState<Invite[]>();
  const [codes, setCodes] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const list = await api<Invite[]>("invites");
        if (active) setInvites(list);
      } catch (error) {
        if (active) setNote(error instanceof Error ? error.message : "读取邀请码失败");
      }
    };
    if (busy) return;
    void refresh();
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [busy]);

  async function update(data: FormData | number) {
    setBusy(true);
    setNote("");
    try {
      if (typeof data === "number") {
        await api("invites/" + data, "DELETE");
        setInvites(list => list?.filter(item => item.id !== data));
        setNote("已撤销邀请码，已注册的账号可继续使用。");
      } else {
        const { code, ...invite } = await api<Invite & { code: string }>("invites", "POST", {
          hours: Number(data.get("hours")),
          maxUses: Number(data.get("maxUses")),
        });
        setCodes(prev => ({ ...prev, [invite.id]: code }));
        setInvites(list => [invite, ...(list ?? [])]);
        setNote("请现在复制邀请码。离开或刷新页面后只能看到尾号。");
      }
    } catch (error) {
      setNote(error instanceof Error ? error.message : "操作失败");
    } finally {
      setBusy(false);
    }
  }

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setNote("邀请码已复制");
    } catch {
      setNote("请选中邀请码手动复制");
    }
  }

  return (
    <section className="account-invites" aria-labelledby="invites-heading">
      <h2 id="invites-heading">注册邀请码</h2>
      <p>每个邀请码到期或名额用完后自动失效。完整码仅在本页显示，请及时复制。</p>
      <form onSubmit={e => { e.preventDefault(); void update(new FormData(e.currentTarget)); }}>
        <label className="account-field">
          有效期（小时）
          <input type="number" name="hours" min="1" max="168" defaultValue="24" required />
        </label>
        <label className="account-field">
          可注册人数
          <input type="number" name="maxUses" min="1" max="100" defaultValue="1" required />
        </label>
        <button className="account-primary" disabled={busy}>生成邀请码</button>
      </form>
      <p className="account-feedback" role="status">{note}</p>
      {invites?.length === 0 && <small>暂无有效邀请码，游客无法注册。</small>}
      {invites?.map(item => (
        <div className="account-invite" key={item.id}>
          <div>
            <code>{codes[item.id] || "…" + item.suffix}</code>
            <small>剩余 {item.maxUses - item.used} / {item.maxUses} 个名额 · {new Date(item.expiresAt).toLocaleString("zh-CN", { hour12: false })} 到期</small>
          </div>
          {codes[item.id] && <button className="account-text" onClick={() => copy(codes[item.id])}>复制</button>}
          <button className="account-danger" disabled={busy} onClick={() => update(item.id)}>撤销</button>
        </div>
      ))}
    </section>
  );
}

export function AccountPage() {
  const user = useContext(AccountContext);
  const managing = useLocation().pathname === "/account/users";
  const initial = new URLSearchParams(useLocation().search).get("mode");
  const [mode, setMode] = useState(initial === "register" || initial === "setup" ? initial : "login"),
    [note, setNote] = useState(""),
    [busy, setBusy] = useState(false),
    [users, setUsers] = useState<User[]>([]);
  const avatarCanvas = useRef<HTMLCanvasElement>(null);
  const avatarDirty = useRef(false);
  const [avatarVersion, setAvatarVersion] = useState(0);
  const [remove, setRemove] = useState("");
  const [creating, setCreating] = useState(false);
  useEffect(() => {
    let active = true;
    if (managing && user?.role === "admin")
      api<User[]>("users")
        .then((x) => {
          if (active) setUsers(x);
        })
        .catch((e) => {
          if (active) setNote(e.message);
        });
    return () => {
      active = false;
    };
  }, [user, managing]);
  async function submit(e: FormEvent<HTMLFormElement>, action: string) {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      val = (k: string) => String(f.get(k) || "");
    setBusy(true);
    setNote("");
    try {
      if (action === "register" && val("password") !== val("confirm")) {
        setNote("两次输入的密码不一致");
        return;
      }
      if (action === "login" || action === "setup" || action === "register") {
        await api(
          action,
          "POST",
          {
            id: val("id"), nickname: val("nickname"), password: val("password"),
            inviteCode: action === "register" ? val("inviteCode").trim() : undefined,
          },
          action === "setup" ? val("keeper") : undefined,
        );
        storeAiToken("site-session");
        if (action === "register") trackAnalyticsEvent({ eventName: "click_registered" });
        const next = location.search.startsWith("?next=/weekly/")
          ? location.search.slice(6)
          : new URLSearchParams(location.search).get("next") ||
            (action === "register" ? "/apps/" : location.pathname);
        const target = new URL(next, location.origin);
        location.assign(
          target.origin === location.origin ? target.href : "/account",
        );
      } else if (action === "profile" && user) {
        const avatar = avatarDirty.current && avatarCanvas.current ? encodeAvatar(avatarCanvas.current) : user.avatar;
        await api("me", "PUT", {
          nickname: val("nickname"),
          avatar,
          password: val("password"),
        });
        if (val("password")) {
          clearStoredAiToken();
          location.assign("/account");
          return;
        }
        window.dispatchEvent(new Event("ai-session-token-change"));
        avatarDirty.current = false;
        setAvatarVersion(v => v + 1);
        setNote("资料已保存");
      } else if (action === "create") {
        await api("users", "POST", {
          id: val("id"),
          nickname: val("nickname"),
          password: val("password"),
        });
        setUsers(await api<User[]>("users"));
        setCreating(false);
        setNote("账号已创建");
      } else if (action === "delete") {
        await api("users/" + encodeURIComponent(remove), "DELETE");
        setRemove("");
        setUsers(await api<User[]>("users"));
        setNote("账号已删除");
      } else if (action === "logout") {
        await api("logout", "POST", {});
        clearStoredAiToken();
        location.assign("/account");
      }
    } catch (e) {
      setNote(e instanceof Error ? e.message : "操作失败");
    } finally {
      setBusy(false);
    }
  }
  const field = (
    name: string,
    label: string,
    type = "text",
    complete?: string,
    value = "",
    required = true,
  ) => (
    <label className="account-field">
      <span>{label}</span>
      <input
        name={name}
        type={type}
        defaultValue={value}
        required={required}
        autoComplete={complete}
      />
    </label>
  );
  const primary = (label: string) => (
    <button className="account-primary" disabled={busy}>
      {label}
      <ArrowRight size={17} aria-hidden />
    </button>
  );
  const feedback = (
    <p className="account-feedback" role="status">
      {note}
    </p>
  );
  const titles: Record<string, string> = {
    login: "账号登录",
    register: "注册账号",
    setup: "初始化管理员",
  };
  function changeMode(next: string) {
    setMode(next);
    setNote("");
  }
  const shortcuts = [
    ["我的文游记录", "/apps/story-house/records.html"],
    ["AI 对话", "/trpg/tools/ai-chat"],
    ["战报", "/trpg/blog"],
    ["视频·创作", "/apps/video-studio/"],
    ...(user?.role === "admin" ? [["私人工作", "/work/"]] : []),
  ];
  return (
    <SiteFrame>
      <main className="account-content" id="personal-main" tabIndex={-1}>
        {user === undefined ? (
          <p role="status">正在读取账号…</p>
        ) : !user ? (
          <section className="account-spread" aria-labelledby="account-title">
            <header className="account-intro">
              <h1 id="account-title">{titles[mode]}</h1>
              <p>
                {mode === "register"
                  ? "本站仅限受邀注册。请向管理员索取邀请码，在有效期内完成注册。"
                  : mode === "setup"
                    ? "首次使用时，凭原 KP 凭据为管理员 kp 设置密码。"
                    : "登录后可继续 AI 对话，阅读已授权的战报。"}
              </p>
            </header>
            <form
              key={mode}
              className="account-form account-auth"
              onSubmit={(e) => submit(e, mode)}
            >
              {mode === "register" ? (
                <>
                  {field("inviteCode", "邀请码", "text", "off")}
                  {field("id", "账号 ID", "text", "username")}
                  <small>3 至 32 位，以英文字母开头，可含数字、下划线和短横线。账号创建后无法更改。</small>
                  {field("nickname", "昵称", "text", "nickname")}
                  {field("password", "密码（至少 8 位）", "password", "new-password")}
                  {field("confirm", "确认密码", "password", "new-password")}
                </>
              ) : (
                <>
                  {mode === "setup"
                    ? field("keeper", "原 KP 凭据", "password", "off")
                    : field("id", "账号 ID", "text", "username")}
                  {field(
                    "password",
                    mode === "setup" ? "设置管理员密码" : "密码",
                    "password",
                    mode === "setup" ? "new-password" : "current-password",
                  )}
                </>
              )}
              {primary(
                mode === "register"
                  ? "注册并登录"
                  : mode === "setup"
                    ? "创建管理员"
                    : "登录",
              )}
              {feedback}
              <div className="account-alternatives">
                {mode === "login" ? (
                  <>
                    <button
                      type="button"
                      onClick={() => changeMode("register")}
                    >
                      使用邀请码注册
                    </button>

                  </>
                ) : (
                  <button type="button" onClick={() => changeMode("login")}>
                    <ChevronLeft size={14} aria-hidden />
                    返回登录
                  </button>
                )}
              </div>
            </form>
          </section>
        ) : managing ? (
          <section className="account-admin">
            <Link className="account-back" to="/account">
              <ChevronLeft size={15} aria-hidden />
              个人账号
            </Link>
            <header className="account-bar">
              <h1>账号管理</h1>
              <button
                className="account-primary"
                aria-expanded={creating}
                onClick={() => {
                  setCreating(!creating);
                  setNote("");
                }}
              >
                {creating ? "取消新增" : "新增账号"}
              </button>
            </header>
            {creating && (
              <form
                className="account-form account-create"
                onSubmit={(e) => submit(e, "create")}
              >
                {field("id", "唯一账号 ID", "text", "off")}
                {field("nickname", "昵称", "text", "off")}
                {field("password", "初始密码", "password", "new-password")}
                {primary("创建账号")}
              </form>
            )}
            {feedback}
            <RegistrationInvites />
            <table className="account-table">
              <caption>全部账号 · {users.length}</caption>
              <thead>
                <tr>
                  <th scope="col">用户</th>
                  <th scope="col">等级</th>
                  <th scope="col">操作</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <strong>{u.nickname}</strong>
                      <code>{u.id}</code>
                    </td>
                    <td>{roles[u.role]}</td>
                    <td>
                      {u.role === "admin" ? (
                        "—"
                      ) : remove === u.id ? (
                        <form
                          className="account-confirm"
                          onSubmit={(e) => submit(e, "delete")}
                        >
                          <span>删除并终止登录？</span>
                          <button className="account-danger" disabled={busy}>
                            确认删除
                          </button>
                          <button type="button" onClick={() => setRemove("")}>
                            取消
                          </button>
                        </form>
                      ) : (
                        <button
                          className="account-danger"
                          aria-label={`删除 ${u.nickname}`}
                          onClick={() => setRemove(u.id)}
                        >
                          删除
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ) : (
          <>
            <header className="account-identity">
              <a href="#avatar-editor" className="avatar-edit-link" aria-label="编辑头像">
              {user.avatar ? (
                <img
                  className="account-avatar"
                  src={user.avatar}
                  alt="当前头像"
                />
              ) : (
                <span className="account-avatar" aria-hidden>
                  {Array.from(user.nickname)[0]}
                </span>
              )}
              <span>编辑头像</span></a>
              <div>
                <h1>{user.nickname}</h1>
                <p>
                  <code>{user.id}</code> · {roles[user.role]}
                </p>
              </div>
              <form onSubmit={(e) => submit(e, "logout")}>
                <button className="account-text" disabled={busy}>
                  退出登录
                </button>
              </form>
            </header>
            <div className="account-columns">
              <section>
                <h2>个人资料</h2>
                <form
                  className="account-form"
                  key={user.id}
                  onSubmit={(e) => submit(e, "profile")}
                >
                  {field("nickname", "昵称", "text", "nickname", user.nickname)}
                  <AvatarPicker key={avatarVersion} current={user.avatar} dirty={avatarDirty} canvas={avatarCanvas} disabled={busy} />
                  {field(
                    "password",
                    "新密码（选填，至少 8 位）",
                    "password",
                    "new-password",
                    "",
                    false,
                  )}
                  <small>修改密码后，所有设备需要重新登录。</small>
                  {primary("保存资料")}
                  {feedback}
                </form>
              </section>
              <section>
                <h2>我的入口</h2>
                <nav className="account-shortcuts" aria-label="我的入口">
                  {shortcuts.map(([label, url]) => (
                    <a key={url} href={url}>
                      {label}
                      <ArrowUpRight size={16} aria-hidden />
                    </a>
                  ))}
                </nav>
              </section>
            </div>
          </>
        )}
      </main>
    </SiteFrame>
  );
}
