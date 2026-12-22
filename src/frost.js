// Real data: Open-Meteo geocoding + ten years of ERA5 daily minimum temperatures,
// reduced to frost climatology by garden.js (the same pure maths Sow Clock uses).
import { analyseFrost, dateInYear, findCrop, cropCatalog, scheduleFor } from "./garden.js";

export function todayIso(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return y + "-" + m + "-" + d;
}

/** Ask Open-Meteo's geocoding API for up to five matching places. */
export async function searchPlaces(query, signal) {
  const text = String(query ?? "").trim().slice(0, 80);
  if (text.length < 2) throw new Error("Type at least two characters of a place name.");
  const url = "https://geocoding-api.open-meteo.com/v1/search?name=" + encodeURIComponent(text) + "&count=5&language=en&format=json";
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error("Open-Meteo geocoding answered " + res.status);
  const data = await res.json();
  const results = (Array.isArray(data.results) ? data.results : []).slice(0, 5).map((item) => ({
    id: item.id, name: item.name, country: item.country || "", countryCode: item.country_code || "",
    admin: item.admin1 || "", latitude: item.latitude, longitude: item.longitude,
    timezone: item.timezone || "auto",
  }));
  if (!results.length) throw new Error("No place matched that name.");
  return results;
}

/** Pull ten complete years of daily minimum temperature (ERA5) and analyse frost. */
export async function loadClimate(place, now = new Date(), signal) {
  const endYear = now.getFullYear() - 1;
  const startYear = endYear - 9;
  const start = startYear + "-01-01";
  const end = endYear + "-12-31";
  const latitude = Number(place.latitude);
  const longitude = Number(place.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) throw new Error("That place has no usable coordinates.");
  const url = "https://archive-api.open-meteo.com/v1/archive?latitude=" + latitude + "&longitude=" + longitude +
    "&start_date=" + start + "&end_date=" + end + "&daily=temperature_2m_min&timezone=auto&models=era5";
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error("Open-Meteo archive answered " + res.status);
  const data = await res.json();
  const dates = data && data.daily && data.daily.time;
  const tmin = data && data.daily && data.daily.temperature_2m_min;
  if (!Array.isArray(dates) || !Array.isArray(tmin) || !dates.length) throw new Error("No daily minimum temperatures for that place.");
  return analyseFrost(dates, tmin, latitude);
}

/** Which year the anchorned planting calendar is for: the next median last frost. */
export function seasonYear(analysis, now = new Date()) {
  const year = now.getFullYear();
  if (!analysis || !analysis.lastFrost || !analysis.lastFrost.median) return year;
  const base = dateInYear(year, analysis.lastFrost.median.month, analysis.lastFrost.median.day);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return base >= today ? year : year + 1;
}

/** Match what the caller said ("tomatoes", "sweet corn") to a catalog crop. */
export function matchCrop(text) {
  const wanted = String(text ?? "").trim().toLowerCase().replace(/[^a-z -]/g, "").replace(/\s+/g, " ");
  if (!wanted) return null;
  const list = cropCatalog();
  const exact = list.find((c) => c.id === wanted || c.name.toLowerCase() === wanted);
  if (exact) return exact;
  const singular = wanted.replace(/s$/, "");
  const byId = list.find((c) => c.id.replace(/-/g, " ") === singular || c.id === singular);
  if (byId) return byId;
  return list.find((c) => c.name.toLowerCase().replace(/s$/, "") === singular || c.name.toLowerCase().startsWith(singular) || singular.startsWith(c.name.toLowerCase())) || null;
}

export function frostSummary(place, analysis) {
  const lf = analysis.lastFrost;
  const ff = analysis.firstFrost;
  const share = (v) => (v ? v.text : null);
  return {
    place: { name: place.name, admin: place.admin || "", country: place.country || "" },
    period: analysis.period,
    lastFrost: share(lf.median),
    lastFrostRange: lf.p10 && lf.p90 ? share(lf.p10) + " to " + share(lf.p90) : null,
    firstFrost: share(ff.median),
    frostFreeDays: analysis.frostFreeDays ? Math.round(analysis.frostFreeDays.median) : null,
    years: lf.years || 0,
  };
}
