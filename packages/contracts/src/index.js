export const healthLivePath = "/api/v1/health/live";
export const healthReadyPath = "/api/v1/health/ready";

export function slugify(name) {
  return String(name ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

export function businessPaths(slug) {
  return {
    publicPath: `/${slug}`,
    adminPath: `/${slug}/admin`,
  };
}

export function inkForHex(hex) {
  const red = Number.parseInt(hex.slice(1, 3), 16);
  const green = Number.parseInt(hex.slice(3, 5), 16);
  const blue = Number.parseInt(hex.slice(5, 7), 16);
  const luminance = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
  return luminance > 0.62 ? "#1c1915" : "#ffffff";
}

export function whatsappHref(digits, text) {
  if (!/^52\d{10}$/.test(digits ?? "")) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function formatPlace(place) {
  if (!place) return "";
  const parts = [];
  if (place.neighborhood) parts.push(place.neighborhood);
  if (place.city && place.city !== place.municipality && place.city !== place.state) {
    parts.push(place.city);
  }
  if (place.municipality && place.municipality !== place.state) parts.push(place.municipality);
  if (place.state) parts.push(place.state);
  return parts.join(", ");
}
