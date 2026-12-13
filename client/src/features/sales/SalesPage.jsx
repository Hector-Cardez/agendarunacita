import { useEffect, useState } from "react";
import { useLocale } from "../../app/locale.jsx";
import { SiteHeader } from "../../components/SiteHeader.jsx";
import home from "../../app/Home.module.css";
import styles from "../business/business.module.css";

const storageKey = "agendar-sales-token";

async function salesApi(path, token, options = {}) {
  const headers = { authorization: `Bearer ${token}`, ...(options.headers ?? {}) };
  if (options.body && !headers["content-type"]) headers["content-type"] = "application/json";
  const response = await fetch(path, { ...options, headers, cache: "no-store" });
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!response.ok) {
    const error = new Error(data?.code || "request_failed");
    error.code = data?.code || "request_failed";
    throw error;
  }
  return data;
}

export function SalesPage() {
  const { copy } = useLocale();
  const [password, setPassword] = useState("");
  const [token, setToken] = useState(() => {
    try {
      return sessionStorage.getItem(storageKey) ?? "";
    } catch {
      return "";
    }
  });
  const [clients, setClients] = useState(null);
  const [limits, setLimits] = useState({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [savingSlug, setSavingSlug] = useState("");
  const [unconfigured, setUnconfigured] = useState(false);

  useEffect(() => {
    document.title = copy.salesTitle;
    let robots = document.querySelector('meta[name="robots"]');
    const created = !robots;
    if (!robots) {
      robots = document.createElement("meta");
      robots.setAttribute("name", "robots");
      document.head.append(robots);
    }
    const previous = robots.getAttribute("content");
    robots.setAttribute("content", "noindex, nofollow");
    return () => {
      if (created) robots.remove();
      else if (previous == null) robots.removeAttribute("content");
      else robots.setAttribute("content", previous);
    };
  }, [copy.salesTitle]);

  useEffect(() => {
    if (!token) return undefined;
    let cancelled = false;
    salesApi("/api/v1/sales/clients", token)
      .then((data) => {
        if (cancelled) return;
        setClients(data.clients);
        setLimits(Object.fromEntries(data.clients.map((client) => [client.slug, client.maxGoogleAccounts])));
        setUnconfigured(false);
        setError("");
      })
      .catch((caught) => {
        if (cancelled) return;
        if (caught.code === "sales_unconfigured") {
          setUnconfigured(true);
          setToken("");
          return;
        }
        if (caught.code === "sales_required") {
          try {
            sessionStorage.removeItem(storageKey);
          } catch {
            // Private browsing can block storage.
          }
          setToken("");
          setError(copy.salesFailed);
          return;
        }
        setError(copy.salesLoadFailed);
      });
    return () => {
      cancelled = true;
    };
  }, [token, copy.salesFailed, copy.salesLoadFailed]);

  function onUnlock(event) {
    event.preventDefault();
    setError("");
    try {
      sessionStorage.setItem(storageKey, password);
    } catch {
      setError(copy.salesFailed);
      return;
    }
    setToken(password);
    setPassword("");
  }

  async function onSave(client) {
    setNotice("");
    setError("");
    setSavingSlug(client.slug);
    try {
      const saved = await salesApi(`/api/v1/sales/clients/${client.slug}`, token, {
        method: "PATCH",
        body: JSON.stringify({ maxGoogleAccounts: Number(limits[client.slug]) }),
      });
      setClients((current) =>
        current.map((item) => (item.slug === saved.slug ? { ...item, ...saved } : item)),
      );
      setNotice(copy.salesSaved);
    } catch (caught) {
      setError(caught.code === "google_accounts_connected" ? copy.salesLower : copy.saveFailed);
    } finally {
      setSavingSlug("");
    }
  }

  return (
    <div className={styles.shell}>
      <SiteHeader />
      <h1 className={styles.sectionTitle}>{copy.salesTitle}</h1>
      {unconfigured ? <p className={styles.notice}>{copy.salesMissing}</p> : null}
      {!unconfigured && !token ? (
        <form className={styles.section} onSubmit={onUnlock}>
          <p className={styles.help}>{copy.salesIntro}</p>
          <label className={home.label} htmlFor="sales-password">
            {copy.salesPassword}
          </label>
          <input
            id="sales-password"
            className={home.input}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <button className={home.submit} type="submit">
            {copy.salesEnter}
          </button>
          {error ? (
            <p className={styles.notice} role="alert">
              {error}
            </p>
          ) : null}
        </form>
      ) : null}
      {token && !clients && error ? (
        <p className={styles.notice} role="alert">
          {error}
        </p>
      ) : null}
      {token && clients ? (
        <section className={styles.section}>
          <p className={styles.help}>{copy.salesIntro}</p>
          {clients.length === 0 ? <p className={styles.help}>{copy.salesEmpty}</p> : null}
          {clients.map((client) => (
            <article className={styles.salesClient} key={client.slug}>
              <h2 className={styles.sectionTitle}>{client.name}</h2>
              <p className={styles.help}>/{client.slug}</p>
              <p className={styles.help}>
                {copy.salesConnected}:{" "}
                {client.accounts.length === 0
                  ? copy.salesNone
                  : client.accounts.map((account) => account.account).filter(Boolean).join(", ")}
              </p>
              <label className={home.label} htmlFor={`limit-${client.slug}`}>
                {copy.salesAccounts}
              </label>
              <select
                id={`limit-${client.slug}`}
                className={home.input}
                value={limits[client.slug] ?? client.maxGoogleAccounts}
                onChange={(event) =>
                  setLimits((current) => ({ ...current, [client.slug]: Number(event.target.value) }))
                }
              >
                {[1, 2, 3, 4].map((count) => (
                  <option key={count} value={count}>
                    {count}
                  </option>
                ))}
              </select>
              <button
                className={home.submit}
                type="button"
                disabled={savingSlug === client.slug}
                onClick={() => onSave(client)}
              >
                {savingSlug === client.slug ? copy.salesSaving : copy.salesSave}
              </button>
            </article>
          ))}
          {notice ? (
            <p className={styles.saved} role="status">
              {notice}
            </p>
          ) : null}
          {error ? (
            <p className={styles.notice} role="alert">
              {error}
            </p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
