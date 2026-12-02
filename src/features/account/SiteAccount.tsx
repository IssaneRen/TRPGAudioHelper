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
import { identifyAnalyticsSession } from "@/features/analytics/analytics-client";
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
          set(next);
          if (localStorage.getItem("ai-session-token") !== "site-session")
            storeAiToken("site-session");
        }
      } catch (error) {
        if (!controller.signal.aborted && ticket === version) {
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
  if (location.pathname === "/" || location.pathname.startsWith("/account"))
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

export function AccountPage() {
  const user = useContext(AccountContext);
  const managing = useLocation().pathname === "/account/users";
  const [mode, setMode] = useState("login"),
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
      if (action === "register") {
        setNote("暂未开发，请联系管理人员。");
        return;
      }
      if (action === "login" || action === "setup") {
        await api(
          action,
          "POST",
          { id: val("id"), password: val("password") },
          action === "setup" ? val("keeper") : undefined,
        );
        storeAiToken("site-session");
        const next = location.search.startsWith("?next=/weekly/")
          ? location.search.slice(6)
          : new URLSearchParams(location.search).get("next") ||
            location.pathname;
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
    ...(user?.role === "admin"
      ? [
          ["周报", "/weekly/"],
          ["私人书库", "/apps/xinzhi-reader/"],
          ["工作台", "/workbench"],
          ["战报授权与内容管理", "/admin/content"],
          ["账号管理", "/account/users"],
          ["全部文游记录与评分管理", "/apps/story-house/records.html?scope=all"],
          ["日志管理", "/trpg/tools/dashboard#logs"],
        ]
      : []),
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
                  ? "目前由管理员创建本站账号。"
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
                field("email", "邮箱", "email", "email")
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
                  ? "发送验证码"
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
                      注册账号
                    </button>
                    <button type="button" onClick={() => changeMode("setup")}>
                      初始化管理员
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
                    "新密码（选填）",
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
