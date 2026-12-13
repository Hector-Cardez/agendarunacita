import { useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { businessPaths, formatPlace } from "@agendarunacita/contracts";
import { BusinessCard, visitorCity } from "./BusinessCard.jsx";
import { useLocale } from "../../app/locale.jsx";
import { SiteHeader } from "../../components/SiteHeader.jsx";
import home from "../../app/Home.module.css";
import { api } from "../../lib/api.js";
import { formatInterval } from "../../lib/when.js";
import styles from "./business.module.css";

const maxImageBytes = 2 * 1024 * 1024;
const imageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

function previewAccent(value, fallback) {
  return /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback;
}

function hasUnsavedChanges(form, organization, imagesChanged) {
  const savedPhone = organization.whatsapp ? organization.whatsapp.slice(2) : "";
  return (
    imagesChanged ||
    form.name !== organization.name ||
    form.summary !== organization.summary ||
    form.accentColor.toLowerCase() !== organization.accentColor.toLowerCase() ||
    form.whatsapp !== savedPhone ||
    form.emailConfirmation !== organization.automations.emailConfirmation ||
    form.emailReminder !== organization.automations.emailReminder ||
    Number(form.reminderHoursBefore) !== organization.automations.reminderHoursBefore
  );
}

function savedForm(organization) {
  return {
    name: organization.name,
    summary: organization.summary,
    accentColor: organization.accentColor,
    whatsapp: organization.whatsapp ? organization.whatsapp.slice(2) : "",
    emailConfirmation: organization.automations.emailConfirmation,
    emailReminder: organization.automations.emailReminder,
    reminderHoursBefore: organization.automations.reminderHoursBefore,
  };
}

function clinicSignature(drafts) {
  return JSON.stringify(
    drafts.map((draft) => ({
      id: draft.id,
      name: draft.name ?? "",
      postalCode: draft.postalCode ?? "",
      neighborhood: draft.neighborhood ?? "",
      calendarId: draft.calendarId ?? "",
      googleAccountId: draft.googleAccountId ?? "",
    })),
  );
}

function draftsFromOrganization(organization, calendars = []) {
  return (organization?.clinics ?? []).map((clinic) => ({
    id: clinic.id,
    name: clinic.name === clinic.neighborhood ? "" : clinic.name,
    postalCode: clinic.postalCode ?? "",
    neighborhood: clinic.neighborhood ?? "",
    calendarId: calendars.find((item) => item.clinicId === clinic.id)?.id ?? "",
    googleAccountId: calendars.find((item) => item.clinicId === clinic.id)?.googleAccountId ?? "",
    placeState: clinic.state ?? "",
    placeMunicipality: clinic.municipality ?? "",
    placeCity: clinic.city ?? "",
    calendarTouched: false,
  }));
}

function effectiveDrafts(drafts, calendars) {
  return drafts.map((draft) => {
    if (draft.calendarId || draft.calendarTouched) return draft;
    const match = calendars.find((item) => item.clinicId === draft.id);
    return match
      ? { ...draft, calendarId: match.id, googleAccountId: match.googleAccountId ?? "" }
      : draft;
  });
}

function previewClinics(drafts) {
  return drafts
    .filter((draft) => draft.neighborhood && draft.placeState)
    .map((draft) => ({
      id: draft.id,
      name: draft.name || draft.neighborhood,
      place: formatPlace({
        neighborhood: draft.neighborhood,
        city: draft.placeCity,
        municipality: draft.placeMunicipality,
        state: draft.placeState,
      }),
    }));
}

function draftKey(slug) {
  return `agendar-clinic-draft:${slug}`;
}

function readClinicStash(slug) {
  try {
    const raw = sessionStorage.getItem(draftKey(slug));
    if (!raw) return null;
    sessionStorage.removeItem(draftKey(slug));
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function cleanDraft(draft) {
  if (!draft || typeof draft.id !== "string" || draft.id.length > 80) return null;
  return {
    id: draft.id,
    name: String(draft.name ?? "").slice(0, 40),
    postalCode: String(draft.postalCode ?? "").replace(/\D/g, "").slice(0, 5),
    neighborhood: String(draft.neighborhood ?? "").slice(0, 100),
    calendarId: String(draft.calendarId ?? "").slice(0, 300),
    googleAccountId: String(draft.googleAccountId ?? "").slice(0, 80),
    placeState: String(draft.placeState ?? "").slice(0, 80),
    placeMunicipality: String(draft.placeMunicipality ?? "").slice(0, 80),
    placeCity: String(draft.placeCity ?? "").slice(0, 80),
    calendarTouched: true,
  };
}

function formFromStash(base, saved) {
  if (!saved || typeof saved !== "object") return base;
  const color =
    typeof saved.accentColor === "string" && /^#[0-9a-fA-F]{6}$/.test(saved.accentColor)
      ? saved.accentColor
      : base.accentColor;
  const hours = Number(saved.reminderHoursBefore);
  return {
    name: typeof saved.name === "string" ? saved.name.slice(0, 99) : base.name,
    summary: typeof saved.summary === "string" ? saved.summary.slice(0, 150) : base.summary,
    accentColor: color,
    whatsapp:
      typeof saved.whatsapp === "string" ? saved.whatsapp.replace(/\D/g, "").slice(0, 10) : base.whatsapp,
    emailConfirmation:
      typeof saved.emailConfirmation === "boolean" ? saved.emailConfirmation : base.emailConfirmation,
    emailReminder: typeof saved.emailReminder === "boolean" ? saved.emailReminder : base.emailReminder,
    reminderHoursBefore: Number.isInteger(hours) && hours >= 1 && hours <= 72 ? hours : base.reminderHoursBefore,
  };
}

function clinicLabel(draft) {
  return (draft.name || draft.neighborhood || "").toLocaleLowerCase("es-MX");
}

function ClinicEditor({
  draft,
  calendars,
  takenIds,
  copy,
  onChange,
  onRemove,
  googleStatus,
  onConnect,
  showAccount,
  nameTaken,
  autoFocus,
  isNew,
}) {
  const cardRef = useRef(null);
  const postalRef = useRef(null);
  const [choices, setChoices] = useState([]);
  const [status, setStatus] = useState("");

  useEffect(() => {
    if (!autoFocus) return;
    postalRef.current?.focus();
    cardRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [autoFocus]);

  useEffect(() => {
    if (!/^\d{5}$/.test(draft.postalCode)) {
      setChoices([]);
      setStatus("");
      return undefined;
    }
    let cancelled = false;
    setStatus("loading");
    api(`/api/v1/postal-codes/${draft.postalCode}`)
      .then((data) => {
        if (cancelled) return;
        setChoices(data.neighborhoods);
        setStatus("");
        const neighborhood = data.neighborhoods.includes(draft.neighborhood)
          ? draft.neighborhood
          : data.neighborhoods.length === 1
            ? data.neighborhoods[0]
            : "";
        onChange({
          neighborhood,
          placeState: data.state,
          placeMunicipality: data.municipality,
          placeCity: data.city,
        });
      })
      .catch(() => {
        if (!cancelled) {
          setChoices([]);
          setStatus("invalid");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [draft.postalCode]);

  const options = calendars.filter(
    (calendar) => calendar.accessRole === "owner" && (!takenIds.has(calendar.id) || calendar.id === draft.calendarId),
  );

  const readyPlace =
    draft.neighborhood && draft.placeState
      ? formatPlace({
          neighborhood: draft.neighborhood,
          city: draft.placeCity,
          municipality: draft.placeMunicipality,
          state: draft.placeState,
        })
      : "";

  const step = !/^\d{5}$/.test(draft.postalCode)
    ? copy.clinicStepPostal
    : !draft.neighborhood
      ? copy.clinicStepNeighborhood
      : nameTaken
        ? copy.clinicNameNeeded
        : isNew
          ? copy.clinicStepSave
          : "";

  return (
    <div className={styles.clinicCard} ref={cardRef}>
      <div className={styles.clinicHead}>
        <p className={styles.placeReady}>{draft.name || draft.neighborhood || copy.clinicNew}</p>
        <button className={home.language} type="button" onClick={onRemove}>
          {copy.removeClinic}
        </button>
      </div>
      {status === "invalid" || status === "loading" || !step ? null : (
        <p className={styles.help} aria-live="polite">
          {step}
        </p>
      )}
      <label className={home.label} htmlFor={`clinic-postal-${draft.id}`}>
        {copy.postalCode}
      </label>
      <input
        id={`clinic-postal-${draft.id}`}
        className={home.input}
        inputMode="numeric"
        autoComplete="postal-code"
        maxLength={5}
        ref={postalRef}
        value={draft.postalCode}
        onChange={(event) =>
          onChange({
            postalCode: event.target.value.replace(/\D/g, "").slice(0, 5),
            neighborhood: "",
            placeState: "",
            placeMunicipality: "",
            placeCity: "",
          })
        }
      />
      {status === "loading" ? <p className={styles.help}>{copy.postalLooking}</p> : null}
      {status === "invalid" ? (
        <p className={styles.notice} role="alert">
          {copy.postalInvalid}
        </p>
      ) : null}
      {choices.length > 0 ? (
        <>
          <label className={home.label} htmlFor={`clinic-neighborhood-${draft.id}`}>
            {copy.postalNeighborhood}
          </label>
          <select
            id={`clinic-neighborhood-${draft.id}`}
            className={home.input}
            value={draft.neighborhood}
            onChange={(event) => onChange({ neighborhood: event.target.value })}
          >
            <option value="">{copy.postalChoose}</option>
            {choices.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </>
      ) : null}
      {readyPlace ? (
        <p className={styles.help}>
          {copy.clinicPatientSees}: {draft.name ? `${draft.name}. ` : ""}
          {readyPlace}
        </p>
      ) : null}
      {draft.neighborhood || draft.name || draft.calendarId ? (
      <>
      <label className={home.label} htmlFor={`clinic-name-${draft.id}`}>
        {copy.clinicName}
      </label>
      <input
        id={`clinic-name-${draft.id}`}
        className={home.input}
        value={draft.name}
        maxLength={40}
        placeholder={copy.clinicNameExample}
        onChange={(event) => onChange({ name: event.target.value })}
      />
      <p className={styles.help}>{copy.clinicNameHint}</p>
      {options.length > 0 ? (
        <>
          <label className={home.label} htmlFor={`clinic-calendar-${draft.id}`}>
            {copy.clinicCalendar}
          </label>
          <select
            id={`clinic-calendar-${draft.id}`}
            className={home.input}
            value={draft.calendarId}
            onChange={(event) => {
              const calendar = options.find((item) => item.id === event.target.value);
              onChange({
                calendarId: event.target.value,
                googleAccountId: calendar?.googleAccountId ?? "",
                calendarTouched: true,
              });
            }}
          >
            <option value="">{copy.clinicCalendarNone}</option>
            {options.map((calendar) => (
              <option key={`${calendar.googleAccountId ?? ""}-${calendar.id}`} value={calendar.id}>
                {showAccount && calendar.account ? `${calendar.account} · ${calendar.name}` : calendar.name}
              </option>
            ))}
          </select>
          <p className={styles.help}>{copy.clinicCalendarHint}</p>
        </>
      ) : googleStatus === "not_connected" ? (
        <>
          <p className={styles.placeReady}>{copy.clinicCalendar}</p>
          <p className={styles.help}>{copy.clinicCalendarConnect}</p>
          <button className={home.submit} type="button" onClick={onConnect}>
            {copy.googleConnect}
          </button>
        </>
      ) : (
        <>
          <p className={styles.placeReady}>{copy.clinicCalendar}</p>
          <p className={styles.help}>
            {googleStatus === "not_configured" ? copy.googleMissing : copy.clinicCalendarLater}
          </p>
        </>
      )}
      </>
      ) : null}
    </div>
  );
}

function PagePreview({
  form,
  city,
  clinics,
  publishedClinicIds,
  copy,
  fallbackColor,
  images,
  onRemove,
  slug,
  onBooked,
  refreshKey,
}) {
  const accent = previewAccent(form.accentColor, fallbackColor);
  const digits = form.whatsapp.replace(/\D/g, "");
  const whatsapp = digits.length >= 10 ? `52${digits.slice(-10)}` : "";

  return (
    <section className={styles.preview} aria-label={copy.preview}>
      <h2 className={styles.sectionTitle}>{copy.preview}</h2>
      <p className={styles.help}>{copy.previewHelp}</p>
      <BusinessCard
        name={form.name}
        city={city}
        summary={form.summary}
        accentColor={accent}
        images={images}
        whatsapp={whatsapp}
        copy={copy}
        slug={slug}
        heading="h2"
        clinics={clinics}
        publishedClinicIds={publishedClinicIds}
        onRemoveImage={onRemove}
        onBooked={onBooked}
        refreshKey={refreshKey}
        reserve
      />
    </section>
  );
}

const emptyForm = {
  name: "",
  summary: "",
  accentColor: "#0c5c45",
  whatsapp: "",
  emailConfirmation: false,
  emailReminder: false,
  reminderHoursBefore: 24,
};

export function AdminPage() {
  const { slug } = useParams();
  const [searchParams] = useSearchParams();
  const { copy, locale } = useLocale();
  const copyRef = useRef(copy);
  copyRef.current = copy;
  const [organization, setOrganization] = useState(null);
  const [missing, setMissing] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [createName, setCreateName] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState("");
  const [saveError, setSaveError] = useState("");
  const [bookings, setBookings] = useState([]);
  const [bookingsReady, setBookingsReady] = useState(false);
  const [removedIds, setRemovedIds] = useState([]);
  const [pendingImages, setPendingImages] = useState([]);
  const [imageError, setImageError] = useState("");
  const [googleChoices, setGoogleChoices] = useState([]);
  const [googleError, setGoogleError] = useState("");
  const [scheduleVersion, setScheduleVersion] = useState(0);
  const [clinicDrafts, setClinicDrafts] = useState([]);
  const [locked, setLocked] = useState(false);
  const [password, setPassword] = useState("");
  const [adminGate, setAdminGate] = useState(0);
  const [focusClinicId, setFocusClinicId] = useState("");
  const [removedClinics, setRemovedClinics] = useState([]);
  const pendingRef = useRef([]);
  pendingRef.current = pendingImages;

  useEffect(
    () => () => {
      for (const image of pendingRef.current) URL.revokeObjectURL(image.url);
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    setOrganization(null);
    setMissing(false);
    setLocked(false);
    setError("");
    setRemovedIds([]);
    setPendingImages((current) => {
      for (const image of current) URL.revokeObjectURL(image.url);
      return [];
    });
    api(`/api/v1/organizations/${slug}/editor`)
      .then((data) => {
        if (cancelled) return;
        setOrganization(data);
        setBookingsReady(false);
        api(`/api/v1/organizations/${slug}/bookings`)
          .then((payload) => {
            if (!cancelled) {
              setBookings(payload.bookings);
              setBookingsReady(true);
            }
          })
          .catch(() => {
            if (!cancelled) {
              setBookings([]);
              setBookingsReady(true);
            }
          });
        const baseForm = savedForm(data);
        const stash = readClinicStash(slug);
        setForm(formFromStash(baseForm, stash?.form));
        setClinicDrafts(
          Array.isArray(stash?.clinics)
            ? stash.clinics.map(cleanDraft).filter(Boolean).slice(0, 4)
            : draftsFromOrganization(data),
        );
        if (stash?.imagesPending) setImageError(copyRef.current.photosNeedAgain);
      })
      .catch((caught) => {
        if (!cancelled && caught.code === "not_found") setMissing(true);
        else if (!cancelled && caught.code === "admin_required") setLocked(true);
        else if (!cancelled) setError(copyRef.current.loadFailed);
      });
    return () => {
      cancelled = true;
    };
  }, [slug, adminGate]);

  useEffect(() => {
    if (searchParams.get("google") === "denied") setGoogleError(copy.googleDenied);
    if (searchParams.get("google") === "partial") setGoogleError(copy.googlePartial);
    if (searchParams.get("google") === "limit") setGoogleError(copy.googleAccountLimit);
  }, [searchParams, copy.googleDenied, copy.googlePartial, copy.googleAccountLimit]);

  useEffect(() => {
    if (organization?.googleCalendar?.status !== "connected") return undefined;
    let cancelled = false;
    api(`/api/v1/organizations/${slug}/google/calendars`)
      .then((data) => {
        if (cancelled) return;
        setGoogleChoices(data.calendars);
        setClinicDrafts((current) =>
          current.map((draft) => {
            if (draft.calendarTouched || draft.calendarId) return draft;
            const match = data.calendars.find((item) => item.clinicId === draft.id);
            return match
              ? { ...draft, calendarId: match.id, googleAccountId: match.googleAccountId ?? "" }
              : draft;
          }),
        );
      })
      .catch((caught) => {
        if (!cancelled) {
          setGoogleError(
            caught.code === "google_calendar_forbidden" ? copy.googleReadOnly : copy.googleNotConnected,
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [organization?.googleCalendar?.status, slug, copy.googleNotConnected, copy.googleReadOnly]);

  useEffect(() => {
    document.title = organization
      ? `${organization.name} · ${copy.adminTitle}`
      : copy.adminTitle;
  }, [organization, copy.adminTitle]);

  function update(event) {
    const { name, type, checked, value } = event.target;
    setForm((current) => ({
      ...current,
      [name]: type === "checkbox" ? checked : value,
    }));
    setSaveNotice("");
    setSaveError("");
    setImageError("");
  }

  async function onCreate(event) {
    event.preventDefault();
    setError("");
    try {
      const created = await api("/api/v1/organizations", {
        method: "POST",
        body: JSON.stringify({ name: createName, slug }),
      });
      window.location.assign(businessPaths(created.slug).adminPath);
    } catch (caught) {
      setError(caught.code === "slug_taken" ? copy.addressTaken : copy.invalidBusinessName);
    }
  }

  const draftImages = organization
    ? [
        ...organization.images.filter((image) => !removedIds.includes(image.id)),
        ...pendingImages,
      ]
    : [];
  const imagesChanged = removedIds.length > 0 || pendingImages.length > 0;

  function stageImage(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setSaveNotice("");
    setImageError("");
    if (file.size > maxImageBytes) {
      setImageError(copy.imageTooLarge);
      return;
    }
    if (file.type && !imageTypes.has(file.type)) {
      setImageError(copy.invalidImage);
      return;
    }
    if (draftImages.length >= 6) {
      setImageError(copy.tooManyImages);
      return;
    }
    setPendingImages((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        url: URL.createObjectURL(file),
        alt: form.name || slug,
        file,
      },
    ]);
  }

  function discardImage(image) {
    setSaveNotice("");
    setImageError("");
    if (image.file) {
      URL.revokeObjectURL(image.url);
      setPendingImages((current) => current.filter((item) => item.id !== image.id));
      return;
    }
    setRemovedIds((current) => (current.includes(image.id) ? current : [...current, image.id]));
  }

  function keepImage(imageId) {
    setSaveNotice("");
    setRemovedIds((current) => current.filter((id) => id !== imageId));
  }

  async function onSave(event) {
    event.preventDefault();
    setError("");
    setSaveNotice("");
    setSaveError("");
    setImageError("");
    if (clinicDrafts.some((draft) => draft.postalCode !== "" && !/^\d{5}$/.test(draft.postalCode))) {
      setSaveError(copy.postalInvalid);
      return;
    }
    if (clinicDrafts.some((draft) => /^\d{5}$/.test(draft.postalCode) && !draft.neighborhood)) {
      setSaveError(copy.postalChoose);
      return;
    }
    setSaving(true);
    const started = Date.now();
    const removedLeft = [...removedIds];
    const pendingLeft = [...pendingImages];
    let latest = null;
    try {
      while (removedLeft.length > 0) {
        latest = await api(`/api/v1/organizations/${slug}/images/${removedLeft[0]}`, {
          method: "DELETE",
        });
        removedLeft.shift();
      }
      while (pendingLeft.length > 0) {
        const image = pendingLeft[0];
        const body = new FormData();
        body.append("image", image.file);
        body.append("alt", form.name || slug);
        latest = await api(`/api/v1/organizations/${slug}/images`, { method: "POST", body });
        URL.revokeObjectURL(image.url);
        pendingLeft.shift();
      }
      const readyClinics = effectiveDrafts(clinicDrafts, googleChoices);
      const clinicsChanged =
        clinicSignature(readyClinics) !==
        clinicSignature(draftsFromOrganization(organization, googleChoices));
      if (clinicsChanged) {
        latest = await api(`/api/v1/organizations/${slug}/clinics`, {
          method: "PUT",
          body: JSON.stringify({
            clinics: readyClinics.map((draft) => ({
              id: draft.id,
              name: draft.name,
              postalCode: draft.postalCode,
              neighborhood: draft.neighborhood,
              calendarId: draft.calendarId || null,
              googleAccountId: draft.googleAccountId || null,
            })),
          }),
        });
      }
      const saved = await api(`/api/v1/organizations/${slug}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: form.name,
          summary: form.summary,
          accentColor: form.accentColor,
          whatsapp: form.whatsapp,
          emailConfirmation: form.emailConfirmation,
          emailReminder: form.emailReminder,
          reminderHoursBefore: Number(form.reminderHoursBefore),
        }),
      });
      const pause = 500 - (Date.now() - started);
      if (pause > 0) await new Promise((resolve) => setTimeout(resolve, pause));
      setOrganization(saved);
      setForm(savedForm(saved));
      setClinicDrafts(
        draftsFromOrganization(saved, googleChoices).map((draft, index) => ({
          ...draft,
          calendarId: draft.calendarId || readyClinics[index]?.calendarId || "",
          googleAccountId: draft.googleAccountId || readyClinics[index]?.googleAccountId || "",
          calendarTouched: true,
        })),
      );
      setRemovedIds([]);
      setPendingImages([]);
      setSaveNotice(copy.saved);
      setRemovedClinics([]);
      try {
        sessionStorage.removeItem(draftKey(slug));
      } catch {
        // Private browsing can block storage.
      }
    } catch (caught) {
      if (latest) setOrganization(latest);
      setRemovedIds(removedLeft);
      setPendingImages(pendingLeft);
      const codes = {
        invalid_whatsapp: copy.invalidWhatsapp,
        invalid_image: copy.invalidImage,
        file_too_large: copy.imageTooLarge,
        too_many_images: copy.tooManyImages,
        unknown_postal_code: copy.postalInvalid,
        unknown_neighborhood: copy.postalChoose,
        unknown_clinic: copy.chooseClinic,
        duplicate_clinic: copy.duplicateClinic,
        calendar_already_used: copy.calendarAlreadyUsed,
        too_many_clinics: copy.tooManyClinics,
        invalid_calendar: copy.clinicCalendarNone,
        google_not_connected: copy.googleNotConnected,
      };
      setSaveError(codes[caught.code] || copy.saveFailed);
    } finally {
      setSaving(false);
    }
  }

  const paths = businessPaths(slug);

  async function leaveForGoogle() {
    try {
      sessionStorage.setItem(
        draftKey(slug),
        JSON.stringify({
          form,
          clinics: clinicDrafts,
          imagesPending: pendingImages.length > 0,
        }),
      );
    } catch {
      // Private browsing can block storage. Google still opens.
    }
    try {
      const started = await api(`/api/v1/organizations/${slug}/google/start`, {
        headers: { accept: "application/json" },
      });
      if (!started?.url?.startsWith("https://accounts.google.com/")) {
        setGoogleError(copy.googleStartFailed);
        return;
      }
      window.location.assign(started.url);
    } catch (caught) {
      if (caught.code === "admin_required") setLocked(true);
      setGoogleError(copy.googleStartFailed);
    }
  }

  function onUnlock(event) {
    event.preventDefault();
    try {
      sessionStorage.setItem("agendar-admin-token", password);
    } catch {
      setError(copy.adminLockFailed);
      return;
    }
    setPassword("");
    setLocked(false);
    setAdminGate((value) => value + 1);
  }

  let savedAdmin = false;
  try {
    savedAdmin = Boolean(sessionStorage.getItem("agendar-admin-token"));
  } catch {
    savedAdmin = false;
  }

  return (
    <div className={`${styles.shell} ${styles.shellWide}`}>
      <SiteHeader />
      {savedAdmin || locked ? null : <p className={styles.notice}>{copy.localAdminNotice}</p>}
      {error ? (
        <p className={styles.notice} role="alert">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className={styles.status} role="status">
          {message}
        </p>
      ) : null}

      {locked ? (
        <form className={styles.section} onSubmit={onUnlock}>
          <h1 className={styles.sectionTitle}>{copy.adminLockTitle}</h1>
          <p className={styles.help}>{copy.adminLockHelp}</p>
          <label className={home.label} htmlFor="admin-password">
            {copy.adminLockLabel}
          </label>
          <input
            id="admin-password"
            className={home.input}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          <button className={home.submit} type="submit">
            {copy.adminLockAction}
          </button>
        </form>
      ) : null}

      {missing && !locked ? (
        <form className={styles.section} onSubmit={onCreate}>
          <h1 className={styles.sectionTitle}>{copy.adminTitle}</h1>
          <p className={styles.help}>{copy.createAtAddress}</p>
          <label className={home.label} htmlFor="create-name">
            {copy.businessName}
          </label>
          <input
            id="create-name"
            className={home.input}
            value={createName}
            onChange={(event) => setCreateName(event.target.value)}
            required
            minLength={2}
            maxLength={99}
          />
          <button className={home.submit} type="submit">
            {copy.openAdmin}
          </button>
        </form>
      ) : null}

      {organization ? (
        <section className={styles.section}>
        <div className={styles.work}>
        <form id="business-editor" className={styles.editor} onSubmit={onSave}>
          <h1 className={styles.sectionTitle}>{copy.adminTitle}</h1>
          <p className={styles.help}>
            <Link to={paths.publicPath}>{paths.publicPath}</Link>
            {" · "}
            {paths.adminPath}
          </p>
          <label className={home.label} htmlFor="name">
            {copy.businessName}
          </label>
          <input
            id="name"
            className={home.input}
            name="name"
            value={form.name}
            onChange={update}
            required
            minLength={2}
            maxLength={99}
          />
          <label className={home.label} htmlFor="summary">
            {copy.summary}
          </label>
          <textarea
            id="summary"
            className={home.input}
            name="summary"
            value={form.summary}
            onChange={update}
            maxLength={150}
            rows={3}
          />
          <h2 className={styles.sectionTitle}>{copy.whereLabel}</h2>
          <p className={styles.help}>{copy.clinicsHelp}</p>
          {(organization.clinics ?? []).length === 0 ? (
            <p className={styles.help}>{copy.calendarAfterClinic}</p>
          ) : null}
          {clinicDrafts.map((draft) => (
            <ClinicEditor
              key={draft.id}
              draft={draft}
              calendars={googleChoices}
              takenIds={
                new Set(
                  clinicDrafts
                    .filter((item) => item.id !== draft.id && item.calendarId)
                    .map((item) => item.calendarId),
                )
              }
              copy={copy}
              googleStatus={organization.googleCalendar?.status}
              showAccount={(organization.googleCalendar?.maxAccounts ?? 1) > 1}
              nameTaken={
                Boolean(draft.neighborhood) &&
                clinicDrafts.some(
                  (other) => other.id !== draft.id && clinicLabel(other) === clinicLabel(draft) && clinicLabel(other),
                )
              }
              autoFocus={draft.id === focusClinicId}
              isNew={!(organization.clinics ?? []).some((clinic) => clinic.id === draft.id)}
              onConnect={leaveForGoogle}
              onChange={(patch) =>
                setClinicDrafts((current) =>
                  current.map((item) => (item.id === draft.id ? { ...item, ...patch } : item)),
                )
              }
              onRemove={() => {
                const kept =
                  (organization.clinics ?? []).some((clinic) => clinic.id === draft.id) ||
                  draft.postalCode ||
                  draft.name ||
                  draft.neighborhood;
                if (kept) {
                  setRemovedClinics((current) => [
                    ...current.filter((item) => item.id !== draft.id),
                    draft,
                  ]);
                }
                setClinicDrafts((current) => current.filter((item) => item.id !== draft.id));
              }}
            />
          ))}
          {removedClinics.map((draft) => (
            <p className={styles.help} key={draft.id}>
              {draft.name || draft.neighborhood || copy.clinicNew}. {copy.clinicRemovedPending}{" "}
              <button
                className={home.language}
                type="button"
                onClick={() => {
                  setRemovedClinics((current) => current.filter((item) => item.id !== draft.id));
                  setClinicDrafts((current) =>
                    current.some((item) => item.id === draft.id) ? current : [...current, draft],
                  );
                }}
              >
                {copy.clinicUndo}
              </button>
            </p>
          ))}
          {clinicDrafts.length < 4 ? (
            <button
              className={`${home.submit} ${styles.addClinic}`}
              type="button"
              onClick={() => {
                const id = crypto.randomUUID();
                setFocusClinicId(id);
                setClinicDrafts((current) => [
                  ...current,
                  {
                    id,
                    name: "",
                    postalCode: "",
                    neighborhood: "",
                    calendarId: "",
                    googleAccountId: "",
                    placeState: "",
                    placeMunicipality: "",
                    placeCity: "",
                    calendarTouched: true,
                  },
                ]);
              }}
            >
              {copy.addClinic}
            </button>
          ) : (
            <p className={styles.help}>{copy.tooManyClinics}</p>
          )}
          <h2 className={styles.sectionTitle}>{copy.color}</h2>
          <div className={styles.row}>
            <input
              className={styles.color}
              type="color"
              name="accentColor"
              value={form.accentColor}
              onChange={update}
              aria-label={copy.color}
            />
            <input
              className={home.input}
              name="accentColor"
              value={form.accentColor}
              onChange={update}
              pattern="#[0-9a-fA-F]{6}"
              aria-label={copy.colorHex}
            />
          </div>

          <h2 className={styles.sectionTitle}>{copy.whatsapp}</h2>
          <p className={styles.help}>{copy.whatsappHelp}</p>
          <input
            className={home.input}
            name="whatsapp"
            inputMode="tel"
            autoComplete="tel"
            placeholder={copy.whatsappPlaceholder}
            value={form.whatsapp}
            onChange={update}
            aria-label={copy.whatsapp}
          />

          <h2 className={styles.sectionTitle}>{copy.images}</h2>
          <p className={styles.help}>{copy.imagesHelp}</p>
          <label className={home.submit}>
            {copy.addImage}
            <input
              className={styles.file}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={stageImage}
            />
          </label>
          {imageError ? (
            <p className={styles.notice} role="alert">
              {imageError}
            </p>
          ) : null}
          {organization.images
            .filter((image) => removedIds.includes(image.id))
            .map((image) => (
              <p className={styles.help} key={image.id}>
                {copy.imageWillRemove}{" "}
                <button className={home.language} type="button" onClick={() => keepImage(image.id)}>
                  {copy.keepImage}
                </button>
              </p>
            ))}
        </form>
        <div className={styles.previewColumn}>
          <PagePreview
            form={form}
            city={visitorCity(previewClinics(clinicDrafts))}
            clinics={previewClinics(clinicDrafts)}
            publishedClinicIds={(organization.clinics ?? []).map((clinic) => clinic.id)}
            copy={copy}
            fallbackColor={organization.accentColor}
            images={draftImages}
            onRemove={discardImage}
            slug={slug}
            refreshKey={scheduleVersion}
            onBooked={async () => {
              const payload = await api(`/api/v1/organizations/${slug}/bookings`);
              setBookings(payload.bookings);
            }}
          />
          <p className={styles.help} aria-live="polite">
            {hasUnsavedChanges(form, organization, imagesChanged) ||
            clinicSignature(effectiveDrafts(clinicDrafts, googleChoices)) !==
              clinicSignature(draftsFromOrganization(organization, googleChoices))
              ? copy.previewDraft
              : "\u00a0"}
          </p>
          <button
            className={`${home.submit} ${styles.saveButton}`}
            type="submit"
            form="business-editor"
            disabled={saving}
            aria-busy={saving}
          >
            {saving ? <span className={styles.spinner} aria-hidden="true" /> : null}
            {saving ? copy.saving : copy.save}
          </button>
          {saveNotice ? (
            <p className={styles.saved} role="status">
              {saveNotice}
            </p>
          ) : null}
          {saveError ? (
            <p className={styles.notice} role="alert">
              {saveError}
            </p>
          ) : null}
        </div>
        </div>
        <h2 className={styles.sectionTitle}>{copy.automations}</h2>
        <p className={styles.help}>{copy.automationsHelp}</p>
        <label className={home.label}>
          <input
            form="business-editor"
            type="checkbox"
            name="emailConfirmation"
            checked={form.emailConfirmation}
            onChange={update}
          />{" "}
          {copy.emailConfirmation}
        </label>
        <label className={home.label}>
          <input
            form="business-editor"
            type="checkbox"
            name="emailReminder"
            checked={form.emailReminder}
            onChange={update}
          />{" "}
          {copy.emailReminder}
        </label>
        <label className={home.label} htmlFor="hours">
          {copy.reminderHours}
        </label>
        <input
          id="hours"
          className={home.input}
          form="business-editor"
          name="reminderHoursBefore"
          type="number"
          min={1}
          max={72}
          value={form.reminderHoursBefore}
          onChange={update}
        />
        </section>
      ) : null}

      {organization ? (
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>{copy.appointments}</h2>
          {bookingsReady && bookings.length === 0 ? (
            <p className={styles.help}>{copy.noAppointments}</p>
          ) : null}
          <ul className={styles.events}>
            {bookings.map((booking) => (
              <li className={styles.event} key={booking.id}>
                <strong>{booking.name}</strong>
                <div>{formatInterval(booking.start, booking.end, locale, false)}</div>
                <div>{booking.phone}</div>
                {organization.clinics?.find((clinic) => clinic.id === booking.clinicId)?.name ? (
                  <div>{organization.clinics.find((clinic) => clinic.id === booking.clinicId).name}</div>
                ) : null}
                <button
                  className={home.language}
                  type="button"
                  onClick={async () => {
                    const payload = await api(
                      `/api/v1/organizations/${slug}/bookings/${booking.id}`,
                      { method: "DELETE" },
                    );
                    setBookings(payload.bookings);
                    setScheduleVersion((version) => version + 1);
                  }}
                >
                  {copy.removeBooking}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {organization && ((organization.clinics ?? []).length > 0 || clinicDrafts.length > 0) ? (
        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>{copy.googleTitle}</h2>
          {organization.googleCalendar?.status === "not_configured" ? (
            <p className={styles.help}>{copy.googleMissing}</p>
          ) : null}
          {organization.googleCalendar?.status === "not_connected" ? (
            <p className={styles.help}>{copy.clinicCalendarConnect}</p>
          ) : null}
          {organization.googleCalendar?.status === "connected" ? (
            <>
              <p className={styles.help}>{copy.googleHelp}</p>
              {(organization.googleCalendar.accounts ?? []).map((account) => (
                <p className={styles.help} key={account.id}>
                  {account.account}{" "}
                  <button
                    className={home.language}
                    type="button"
                    onClick={async () => {
                      const several = (organization.googleCalendar.accounts ?? []).length > 1;
                      setOrganization(
                        await api(
                          `/api/v1/organizations/${slug}/google${several ? `?accountId=${account.id}` : ""}`,
                          { method: "DELETE" },
                        ),
                      );
                      setGoogleChoices((current) =>
                        current.filter((calendar) => calendar.googleAccountId !== account.id),
                      );
                      setClinicDrafts((current) =>
                        current.map((draft) =>
                          !several || draft.googleAccountId === account.id
                            ? { ...draft, calendarId: "", googleAccountId: "", calendarTouched: true }
                            : draft,
                        ),
                      );
                    }}
                  >
                    {copy.googleDisconnect}
                  </button>
                </p>
              ))}
              {(organization.googleCalendar.maxAccounts ?? 1) >
              (organization.googleCalendar.accounts ?? []).length ? (
                <button className={home.submit} type="button" onClick={leaveForGoogle}>
                  {copy.googleAdd}
                </button>
              ) : null}
              {googleError ? (
                <p className={styles.notice} role="alert">
                  {googleError}
                </p>
              ) : null}
            </>
          ) : null}
          {organization.googleCalendar?.status !== "connected" && googleError ? (
            <p className={styles.notice} role="alert">
              {googleError}
            </p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
