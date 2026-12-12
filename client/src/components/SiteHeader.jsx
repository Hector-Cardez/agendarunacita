import { Link } from "react-router-dom";
import { useLocale } from "../app/locale.jsx";
import styles from "./SiteHeader.module.css";

export function SiteHeader() {
  const { copy, switchLocale } = useLocale();

  return (
    <header className={styles.header}>
      <Link className={styles.brand} to="/">
        {copy.brand}
      </Link>
      <button
        type="button"
        className={styles.language}
        onClick={switchLocale}
        aria-label={copy.languageLabel}
      >
        {copy.language}
      </button>
    </header>
  );
}
