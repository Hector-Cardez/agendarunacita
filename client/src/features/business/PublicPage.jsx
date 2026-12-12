import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { businessPaths } from "@agendarunacita/contracts";
import { useLocale } from "../../app/locale.jsx";
import { SiteHeader } from "../../components/SiteHeader.jsx";
import { api } from "../../lib/api.js";
import { BusinessCard, visitorCity } from "./BusinessCard.jsx";
import styles from "./business.module.css";

export function PublicPage() {
  const { slug } = useParams();
  const { copy } = useLocale();
  const [organization, setOrganization] = useState(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api(`/api/v1/organizations/${slug}`)
      .then((data) => {
        if (!cancelled) setOrganization(data);
      })
      .catch((error) => {
        if (!cancelled && error.code === "not_found") setMissing(true);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  useEffect(() => {
    document.title = organization ? `${organization.name} · AgendarUnaCita` : copy.documentTitle;
  }, [organization, copy]);

  return (
    <div className={styles.shell}>
      <SiteHeader />
      {missing ? (
        <p className={styles.notice} role="status">
          {copy.missingBusiness}
        </p>
      ) : null}
      {organization ? (
        <BusinessCard
          name={organization.name}
          city={visitorCity(organization.clinics ?? [])}
          summary={organization.summary}
          accentColor={organization.accentColor}
          images={organization.images}
          whatsapp={organization.whatsapp}
          copy={copy}
          slug={organization.slug}
          clinics={organization.clinics ?? []}
          extra={
            <Link className={styles.link} to={businessPaths(organization.slug).adminPath}>
              {copy.openAdmin}
            </Link>
          }
        />
      ) : null}
    </div>
  );
}
