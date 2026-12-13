import { useEffect, useState } from "react";
import { useLocale } from "../../app/locale.jsx";
import home from "../../app/Home.module.css";
import { api } from "../../lib/api.js";
import { formatHour, todayInZone } from "../../lib/when.js";
import styles from "./business.module.css";

export function BookingPanel({ slug, clinics = [], publishedClinicIds, onBooked, refreshKey = 0 }) {
  const { copy, locale } = useLocale();
  const [date, setDate] = useState(todayInZone);
  const [slots, setSlots] = useState([]);
  const [selected, setSelected] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const [clinicId, setClinicId] = useState("");
  const clinicKey = clinics.map((clinic) => clinic.id).join(",");
  const canLoadHours = Boolean(clinicId) && (!publishedClinicIds || publishedClinicIds.includes(clinicId));

  useEffect(() => {
    setClinicId((current) => {
      if (clinics.length === 1) return clinics[0].id;
      return clinics.some((clinic) => clinic.id === current) ? current : "";
    });
  }, [clinicKey, clinics]);

  useEffect(() => {
    if (clinics.length === 0 || (clinics.length > 1 && !clinicId) || !canLoadHours) {
      setSlots([]);
      setSelected("");
      setError("");
      setReady(false);
      return undefined;
    }
    if (!clinicId) return undefined;
    let cancelled = false;
    setSelected("");
    setDone("");
    setError("");
    setReady(false);
    const clinicQuery = clinicId ? `&clinicId=${encodeURIComponent(clinicId)}` : "";
    api(`/api/v1/organizations/${slug}/availability?date=${date}${clinicQuery}`)
      .then((data) => {
        if (!cancelled) {
          setSlots(data.slots);
          setReady(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSlots([]);
          setError(copy.saveFailed);
          setReady(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [slug, date, copy.saveFailed, refreshKey, clinicId, clinics.length, canLoadHours]);

  async function onBook(event) {
    event.preventDefault();
    setError("");
    setDone("");
    setLoading(true);
    try {
      const saved = await api(`/api/v1/organizations/${slug}/bookings`, {
        method: "POST",
        body: JSON.stringify({
          start: selected,
          name,
          phone,
          ...(clinicId ? { clinicId } : {}),
        }),
      });
      setDone(`${copy.bookDone} ${formatHour(saved.start, locale)}`);
      setName("");
      setPhone("");
      setSelected("");
      const clinicQuery = clinicId ? `&clinicId=${encodeURIComponent(clinicId)}` : "";
      const fresh = await api(`/api/v1/organizations/${slug}/availability?date=${date}${clinicQuery}`);
      setSlots(fresh.slots);
      if (onBooked) await onBooked();
    } catch (caught) {
      const codes = {
        hour_busy: copy.hourBusy,
        hour_past: copy.hourPast,
        invalid_phone: copy.invalidPhone,
        unknown_clinic: copy.chooseClinic,
        clinic_required: copy.noClinicHours,
      };
      setError(codes[caught.code] || copy.saveFailed);
    } finally {
      setLoading(false);
    }
  }

  if (clinics.length === 0) {
    return (
      <section>
        <h2 className={styles.sectionTitle}>{copy.bookTitle}</h2>
        <p className={styles.help}>{copy.noClinicHours}</p>
      </section>
    );
  }

  return (
    <section>
      <h2 className={styles.sectionTitle}>{copy.bookTitle}</h2>
      {clinics.length > 1 ? (
        <>
          <p className={styles.help}>{copy.clinicBookHelp}</p>
          <div className={styles.places} role="group" aria-label={copy.chooseClinic}>
            {clinics.map((clinic) => (
              <button
                key={clinic.id}
                className={clinicId === clinic.id ? styles.placeSelected : styles.place}
                type="button"
                aria-pressed={clinicId === clinic.id}
                onClick={() => setClinicId(clinic.id)}
              >
                <span className={styles.placeName}>{clinic.name}</span>
                {clinic.place ? <span className={styles.placeAddress}>{clinic.place}</span> : null}
              </button>
            ))}
          </div>
        </>
      ) : canLoadHours ? (
        <p className={styles.help}>{copy.bookHelp}</p>
      ) : (
        <p className={styles.help}>
          {publishedClinicIds ? copy.hoursAfterSave : copy.noClinicHours}
        </p>
      )}
      {clinics.length > 1 && !clinicId ? null : canLoadHours ? (
        <>
      <label className={home.label} htmlFor="visit-date">
        {copy.bookDate}
      </label>
      <input
        id="visit-date"
        className={home.input}
        type="date"
        value={date}
        min={todayInZone()}
        onChange={(event) => setDate(event.target.value)}
        required
      />
      <div className={styles.slots}>
        {slots.map((slot) => {
          const busy = slot.state === "busy";
          const active = selected === slot.start;
          return (
            <button
              key={slot.start}
              className={busy ? styles.slotBusy : active ? styles.slotSelected : styles.slot}
              type="button"
              disabled={busy}
              aria-pressed={active}
              onClick={() => setSelected(slot.start)}
            >
              {formatHour(slot.start, locale)}
              {busy ? ` · ${copy.busy}` : ""}
            </button>
          );
        })}
      </div>
      {ready && slots.length === 0 ? <p className={styles.help}>{copy.bookNone}</p> : null}
      {selected ? (
        <form className={styles.bookForm} onSubmit={onBook}>
          <label className={home.label} htmlFor="visit-name">
            {copy.bookName}
          </label>
          <input
            id="visit-name"
            className={home.input}
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="name"
            required
            minLength={2}
          />
          <label className={home.label} htmlFor="visit-phone">
            {copy.bookPhone}
          </label>
          <input
            id="visit-phone"
            className={home.input}
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            inputMode="tel"
            autoComplete="tel"
            required
            minLength={10}
          />
          {error ? (
            <p className={styles.notice} role="alert">
              {error}
            </p>
          ) : null}
          <button className={home.submit} type="submit" disabled={loading}>
            {loading ? copy.bookSending : copy.bookSubmit}
          </button>
        </form>
      ) : clinics.length > 1 && publishedClinicIds ? (
        <p className={styles.help}>{copy.hoursAfterSave}</p>
      ) : null}
      {!selected && error ? (
        <p className={styles.notice} role="alert">
          {error}
        </p>
      ) : null}
      {done ? (
        <p className={styles.status} role="status">
          {done}
        </p>
      ) : null}
        </>
      ) : null}
    </section>
  );
}
