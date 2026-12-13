import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { businessPaths, slugify } from "@agendarunacita/contracts";
import { useLocale } from "../../app/locale.jsx";
import { SiteHeader } from "../../components/SiteHeader.jsx";
import { api } from "../../lib/api.js";
import styles from "../../app/Home.module.css";

const reserved = new Set(["admin", "adminsales", "api", "assets", "health", "nuevo", "empezar"]);

function rememberPassword(password) {
  try {
    sessionStorage.setItem("agendar-admin-token", password);
    return true;
  } catch {
    return false;
  }
}

function forgetPassword() {
  try {
    sessionStorage.removeItem("agendar-admin-token");
  } catch {
    // Private browsing can block storage.
  }
}

export function HomePage() {
  const { copy } = useLocale();
  const navigate = useNavigate();
  const [businessName, setBusinessName] = useState("");
  const [businessError, setBusinessError] = useState("");
  const [password, setPassword] = useState("");
  const [needsPassword, setNeedsPassword] = useState(false);

  async function openOrCreate(name, passwordAttempt) {
    const slug = slugify(name);
    if (!slug || reserved.has(slug)) {
      setBusinessError(copy.invalidBusinessName);
      return;
    }
    try {
      await api(`/api/v1/organizations/${slug}`);
      navigate(businessPaths(slug).adminPath);
      return;
    } catch (error) {
      if (error.code !== "not_found") {
        setBusinessError(copy.saveFailed);
        return;
      }
    }
    try {
      const organization = await api("/api/v1/organizations", {
        method: "POST",
        body: JSON.stringify({ name }),
      });
      navigate(businessPaths(organization.slug).adminPath);
    } catch (error) {
      if (error.code === "admin_required") {
        if (passwordAttempt) {
          forgetPassword();
          setBusinessError(copy.adminLockFailed);
        }
        setNeedsPassword(true);
        return;
      }
      const codes = {
        invalid_name: copy.invalidBusinessName,
        slug_taken: copy.addressTaken,
      };
      setBusinessError(codes[error.code] || copy.saveFailed);
    }
  }

  async function onCreate(event) {
    event.preventDefault();
    setBusinessError("");
    if (needsPassword) {
      if (!rememberPassword(password)) {
        setBusinessError(copy.adminLockFailed);
        return;
      }
      setPassword("");
      await openOrCreate(businessName, true);
      return;
    }
    await openOrCreate(businessName, false);
  }

  return (
    <div className={styles.shell}>
      <SiteHeader />
      <main className={styles.panel}>
        <h1 className={styles.title}>{copy.title}</h1>
        <p className={styles.lede}>{copy.lede}</p>
        <h2 className={styles.emptyTitle}>{copy.businessHeading}</h2>
        <p className={styles.lede}>{copy.businessLede}</p>
        <form className={styles.form} onSubmit={onCreate}>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="business-name">
              {copy.businessName}
            </label>
            <input
              id="business-name"
              className={styles.input}
              value={businessName}
              onChange={(event) => {
                setBusinessName(event.target.value);
                setNeedsPassword(false);
                setBusinessError("");
              }}
              autoComplete="organization"
              required
              minLength={2}
              maxLength={99}
            />
          </div>
          {needsPassword ? (
            <div className={styles.field}>
              <p className={styles.lede}>{copy.adminLockHelp}</p>
              <label className={styles.label} htmlFor="admin-password">
                {copy.adminLockLabel}
              </label>
              <input
                id="admin-password"
                className={styles.input}
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </div>
          ) : null}
          <button className={styles.submit} type="submit">
            {needsPassword ? copy.adminLockAction : copy.openAdmin}
          </button>
          {businessError ? (
            <p role="alert" className={styles.emptyText}>
              {businessError}
            </p>
          ) : null}
        </form>
        <p className={styles.lede}>{copy.directoryNote}</p>
      </main>
    </div>
  );
}
