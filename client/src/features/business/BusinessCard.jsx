import { inkForHex, whatsappHref } from "@agendarunacita/contracts";
import home from "../../app/Home.module.css";
import { BookingPanel } from "./BookingPanel.jsx";
import styles from "./business.module.css";

export function visitorCity(clinics) {
  if (clinics.length === 1) return clinics[0].place || "";
  return "";
}

export function BusinessCard({
  name,
  city,
  summary,
  accentColor,
  images,
  whatsapp,
  copy,
  slug,
  heading = "h1",
  onRemoveImage,
  onBooked,
  refreshKey,
  clinics = [],
  extra = null,
}) {
  const Title = heading;
  const chat = whatsappHref(whatsapp, copy.whatsappDraft.replaceAll("{name}", name || ""));

  return (
    <article
      className={styles.hero}
      style={{ "--accent": accentColor, "--accent-ink": inkForHex(accentColor) }}
    >
      <header className={styles.heroBar}>
        <Title className={styles.heroTitle}>{name || "\u00a0"}</Title>
        {summary ? <p className={styles.heroSummary}>{summary}</p> : null}
        {city ? <p>{city}</p> : null}
      </header>
      <div className={styles.heroBody}>
        {images.length > 0 ? (
          <ul className={styles.gallery}>
            {images.map((image) => (
              <li key={image.id}>
                <img className={styles.photo} src={image.url} alt={image.alt || name} />
                {onRemoveImage ? (
                  <button className={home.language} type="button" onClick={() => onRemoveImage(image)}>
                    {copy.removeImage}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
        {chat ? (
          <a className={styles.whatsapp} href={chat} target="_blank" rel="noreferrer">
            {copy.whatsappButton}
          </a>
        ) : null}
        {slug ? (
          <BookingPanel slug={slug} clinics={clinics} onBooked={onBooked} refreshKey={refreshKey} />
        ) : null}
        {extra}
      </div>
    </article>
  );
}
