import { inkForHex, whatsappHref } from "@agendarunacita/contracts";
import home from "../../app/Home.module.css";
import { BookingPanel } from "./BookingPanel.jsx";
import styles from "./business.module.css";

export function visitorCity(clinics) {
  if (clinics.length !== 1) return "";
  const clinic = clinics[0];
  const place = (clinic.place || "").trim();
  const name = (clinic.name || "").trim();
  if (!name || !place || place === name || place.startsWith(`${name},`)) return place || name;
  return `${name}\n${place}`;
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
  publishedClinicIds,
  extra = null,
  reserve = false,
}) {
  const Title = heading;
  const chat = whatsappHref(whatsapp, copy.whatsappDraft.replaceAll("{name}", name || ""));
  const placeLines = (city || "").split("\n").filter((line) => line.trim());
  const shownPlace = reserve && placeLines.length > 0 ? [placeLines[0], placeLines[1] ?? ""] : placeLines;

  return (
    <article
      className={styles.hero}
      style={{ "--accent": accentColor, "--accent-ink": inkForHex(accentColor) }}
    >
      <header className={styles.heroBar}>
        <Title className={styles.heroTitle}>{name || "\u00a0"}</Title>
        {reserve || summary ? <p className={styles.heroSummary}>{summary || "\u00a0"}</p> : null}
        {shownPlace.length > 0 ? (
          <div className={reserve ? styles.heroPlaceSlot : undefined}>
            {shownPlace.map((line, index) => (
              <p
                key={index}
                className={index === 0 && placeLines.length > 1 ? styles.heroPlaceName : undefined}
              >
                {line || "\u00a0"}
              </p>
            ))}
          </div>
        ) : null}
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
        ) : reserve ? (
          <span className={`${styles.whatsapp} ${styles.whatsappHold}`} aria-hidden="true">
            {copy.whatsappButton}
          </span>
        ) : null}
        {slug ? (
          <BookingPanel
            slug={slug}
            clinics={clinics}
            publishedClinicIds={publishedClinicIds}
            onBooked={onBooked}
            refreshKey={refreshKey}
          />
        ) : null}
        {extra}
      </div>
    </article>
  );
}
