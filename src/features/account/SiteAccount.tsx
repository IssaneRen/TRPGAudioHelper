import {
  createContext,
  useContext,
  useEffect,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { Link, Outlet, useLocation } from "react-router";
import {
  clearStoredAiToken,
  storeAiToken,
} from "@/features/ai/ai-gateway-client";
import { identifyAnalyticsSession } from "@/features/analytics/analytics-client";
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
      <main className="account-page">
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
  if (location.pathname.startsWith("/account")) return null;
  return (
    <Link className="site-account-link" to="/account">
      {user?.nickname || "账号登录"}
    </Link>
  );
}
export function AccountPage() {
  const user = useContext(AccountContext);
  const managing = useLocation().pathname === "/account/users";
  const [mode, setMode] = useState("login"),
    [note, setNote] = useState(""),
    [busy, setBusy] = useState(false),
    [users, setUsers] = useState<User[]>([]);
  const [remove, setRemove] = useState("");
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
        const next =
          location.search.startsWith("?next=/weekly/") ? location.search.slice(6) :
          new URLSearchParams(location.search).get("next") || location.pathname;
        const target = new URL(next, location.origin);
        location.assign(
          target.origin === location.origin ? target.href : "/account",
        );
      } else if (action === "profile" && user) {
        let avatar = user.avatar;
        const file = f.get("photo");
        if (file instanceof File && file.size) {
          if (
            file.size > 250000 ||
            !["image/jpeg", "image/png", "image/webp"].includes(file.type)
          )
            throw Error("请选择 250 KB 以内的 PNG、JPEG 或 WebP 图片");
          avatar = await new Promise<string>((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(String(r.result));
            r.onerror = reject;
            r.readAsDataURL(file);
          });
        }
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
        setNote("资料已保存");
      } else if (action === "create") {
        await api("users", "POST", {
          id: val("id"),
          nickname: val("nickname"),
          password: val("password"),
        });
        setUsers(await api<User[]>("users"));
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
    required = true,
    value = "",
  ) => (
    <label>
      {label}
      <input name={name} type={type} defaultValue={value} required={required} />
    </label>
  );
  const button = (label: string) => <button disabled={busy}>{label}</button>;
  return (
    <div className="account-shell">
      <header>
        <Link to="/">ISSANE</Link>
        <span>账号中心</span>
      </header>
      <main className="account-page">
        <aside>
          <Link to="/account">个人账号</Link>
          {user?.role === "admin" && <Link to="/account/users">账号管理</Link>}
          <Link to="/">返回首页</Link>
        </aside>
        <article>
          <h1>
            {managing && user?.role === "admin"
              ? "账号管理"
              : user
                ? "个人账号"
                : "账号登录"}
          </h1>
          <p role="status">{note}</p>
          {user === undefined ? (
            <p>正在加载…</p>
          ) : !user ? (
            <>
              <nav>
                {[
                  ["login", "账号登录"],
                  ["register", "注册入口"],
                  ["setup", "初始化管理员"],
                ].map(([k, t]) => (
                  <button
                    key={k}
                    onClick={() => {
                      setMode(k);
                      setNote("");
                    }}
                  >
                    {t}
                  </button>
                ))}
              </nav>
              <form key={mode} onSubmit={(e) => submit(e, mode)}>
                {mode === "register" ? (
                  <>
                    {field("email", "邮箱", "email")}
                    {button("发送验证码")}
                  </>
                ) : (
                  <>
                    {mode === "login"
                      ? field("id", "账号 ID")
                      : field("keeper", "原 KP 凭据", "password")}
                    {field(
                      "password",
                      mode === "setup" ? "设置管理员密码" : "密码",
                      "password",
                    )}
                    {button(mode === "setup" ? "创建管理员" : "登录")}
                  </>
                )}
              </form>
            </>
          ) : (
            <>
              <p>
                {user.avatar && <img src={user.avatar} alt="当前头像" />}{" "}
                {user.id} · {roles[user.role]}
              </p>
              <nav>
                <a href="/trpg/tools/ai-chat">AI Chat</a>
                <a href="/trpg/blog">战报</a>
                {user.role === "admin" && (
                  <>
                    <a href="/weekly/">周报</a>
                    <a href="/admin/content">战报授权与内容管理</a>
                    <a href="/workbench">工作台</a>
                    <a href="/apps/xinzhi-reader/">私人书库</a>
                  </>
                )}
              </nav>
              {!managing && (
                <form key={user.id} onSubmit={(e) => submit(e, "profile")}>
                  <h2>个人资料</h2>
                  {field("nickname", "昵称", "text", true, user.nickname)}
                  <label>
                    更换头像
                    <input
                      type="file"
                      name="photo"
                      accept="image/png,image/jpeg,image/webp"
                    />
                  </label>
                  {field(
                    "password",
                    "新密码（选填，修改后重新登录）",
                    "password",
                    false,
                  )}
                  {button("保存资料")}
                </form>
              )}
              {managing && user.role === "admin" && (
                <section>
                  <h2>全部账号 · {users.length}</h2>
                  <table>
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>昵称</th>
                        <th>等级</th>
                        <th>操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {users.map((u) => (
                        <tr key={u.id}>
                          <td>{u.id}</td>
                          <td>{u.nickname}</td>
                          <td>{roles[u.role]}</td>
                          <td>
                            {u.role !== "admin" && (
                              <button onClick={() => setRemove(u.id)}>
                                删除
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {remove && (
                    <form onSubmit={(e) => submit(e, "delete")}>
                      <p>删除 {remove} 并终止其登录？</p>
                      {button("确认删除")}
                      <button type="button" onClick={() => setRemove("")}>
                        取消
                      </button>
                    </form>
                  )}
                  <form onSubmit={(e) => submit(e, "create")}>
                    <h2>新增注册账号</h2>
                    {field("id", "唯一账号 ID")}
                    {field("nickname", "昵称")}
                    {field("password", "初始密码", "password")}
                    {button("创建账号")}
                  </form>
                </section>
              )}
              <form onSubmit={(e) => submit(e, "logout")}>
                {button("退出本站账号")}
              </form>
            </>
          )}
        </article>
      </main>
    </div>
  );
}
