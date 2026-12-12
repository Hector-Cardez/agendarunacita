import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { businessPaths } from "@agendarunacita/contracts";
import { useLocale } from "../../app/locale.jsx";
import { SiteHeader } from "../../components/SiteHeader.jsx";
import { api } from "../../lib/api.js";
import styles from "../../app/Home.module.css";

export function HomePage() {
  const { copy } = useLocale();
  const navigate = useNavigate();
  const [businessName, setBusinessName] = useState("");
  const [businessError, setBusinessError] = useState("");

  async function onCreate(event) {
    event.preventDefault();
    setBusinessError("");
    try {
      const organization = await api("/api/v1/organizations", {
        method: "POST",
        body: JSON.stringify({ name: businessName }),
      });
      navigate(businessPaths(organization.slug).adminPath);
    } catch (error) {
      setBusinessError(error.code === "invalid_name" ? copy.invalidBusinessName : copy.saveFailed);
    }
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
              onChange={(event) => setBusinessName(event.target.value)}
              autoComplete="organization"
              required
              minLength={2}
              maxLength={99}
            />
          </div>
          <button className={styles.submit} type="submit">
            {copy.openAdmin}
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
