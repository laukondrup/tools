// Places, forecasts and the parts the weather page is built from.
import { h } from "https://esm.sh/preact@10.26.6";
import { drawSymbol } from "./symbols.js";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "https://esm.sh/preact@10.26.6/hooks";

const symbolLabels = {
  clearsky: "Clear",
  fair: "Fair",
  partlycloudy: "Partly Cloudy",
  cloudy: "Cloudy",
  rainshowers: "Rain Showers",
  rainshowersandthunder: "Thunder Showers",
  sleetshowers: "Sleet Showers",
  snowshowers: "Snow Showers",
  rain: "Rain",
  heavyrain: "Heavy Rain",
  heavyrainandthunder: "Heavy Rain & Thunder",
  sleet: "Sleet",
  snow: "Snow",
  snowandthunder: "Snow & Thunder",
  fog: "Fog",
  sleetshowersandthunder: "Sleet & Thunder",
  snowshowersandthunder: "Snow & Thunder",
  rainandthunder: "Rain & Thunder",
  sleetandthunder: "Sleet & Thunder",
  lightrainshowers: "Light Rain Showers",
  heavyrainshowers: "Heavy Rain Showers",
  lightsleetshowers: "Light Sleet Showers",
  heavysleetshowers: "Heavy Sleet Showers",
  lightsnowshowers: "Light Snow Showers",
  heavysnowshowers: "Heavy Snow Showers",
  lightrain: "Light Rain",
  lightsleet: "Light Sleet",
  heavysleet: "Heavy Sleet",
  lightsnow: "Light Snow",
  heavysnow: "Heavy Snow",
  lightrainandthunder: "Light Rain & Thunder",
  lightsleetandthunder: "Light Sleet & Thunder",
  heavysleetandthunder: "Heavy Sleet & Thunder",
  lightsnowandthunder: "Light Snow & Thunder",
  heavysnowandthunder: "Heavy Snow & Thunder",
  lightrainshowersandthunder: "Light Rain Showers & Thunder",
  heavyrainshowersandthunder: "Heavy Rain Showers & Thunder",
  lightssleetshowersandthunder: "Light Sleet Showers & Thunder",
  heavysleetshowersandthunder: "Heavy Sleet Showers & Thunder",
  lightssnowshowersandthunder: "Light Snow Showers & Thunder",
  heavysnowshowersandthunder: "Heavy Snow Showers & Thunder",
};
const WEATHER_CACHE_PREFIX = "yr-weather-cache-v1:";
const WEATHER_PLACE_KEY = "yr-weather-place-v2";
const FAVORITES_KEY = "yr-weather-favorites-v1";
const OLD_STATE_KEY = "yr-weather-state-v1";

export function getSymbolLabel(symbolCode) {
  const baseCode = String(symbolCode || "").replace(
    /_day|_night|_polartwilight/g,
    "",
  );
  return symbolLabels[baseCode] || baseCode || "Unknown";
}

export function WeatherIcon({ symbolCode, size = 32, x, y }) {
  const label = getSymbolLabel(symbolCode);
  return h(
    "svg",
    {
      class: "symbol",
      x,
      y,
      width: size,
      height: size,
      viewBox: "0 0 48 48",
      role: "img",
      "aria-label": label,
    },
    [h("title", null, label), drawSymbol(symbolCode)],
  );
}

const HOME_TIME_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const clocks = new Map();

function isTimeZone(timeZone) {
  try {
    return Boolean(timeZone && new Intl.DateTimeFormat("en-GB", { timeZone }));
  } catch {
    return false;
  }
}

// The day and time on a clock at the place, which may not be the viewer's.
export function toLocal(date, timeZone) {
  if (!clocks.has(timeZone)) {
    clocks.set(
      timeZone,
      new Intl.DateTimeFormat("en-GB", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }),
    );
  }
  const parts = Object.fromEntries(
    clocks
      .get(timeZone)
      .formatToParts(date)
      .map(({ type, value }) => [type, value]),
  );
  return {
    day: `${parts.year}-${parts.month}-${parts.day}`,
    hour: Number(parts.hour),
    label: parts.minute === "00" ? parts.hour : `${parts.hour}:${parts.minute}`,
  };
}

export function formatDay(dateKey, timeZone) {
  const date = new Date(`${dateKey}T00:00:00`);
  const isToday = dateKey === toLocal(new Date(), timeZone).day;
  const weekday = isToday
    ? "Today"
    : date.toLocaleDateString("en-GB", { weekday: "long" });
  const month = date.toLocaleDateString("en-GB", { month: "short" });
  return `${weekday} ${date.getDate()} ${month}`;
}

function roundCoord(value) {
  return Math.round(value * 10000) / 10000;
}

function formatCoords(lat, lng) {
  return `${lat.toFixed(4)} ${lng.toFixed(4)}`;
}

function getCacheKey(lat, lon) {
  return `${WEATHER_CACHE_PREFIX}${lat.toFixed(4)},${lon.toFixed(4)}`;
}

function readCache(lat, lon) {
  try {
    const raw = localStorage.getItem(getCacheKey(lat, lon));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCache(lat, lon, payload) {
  try {
    localStorage.setItem(getCacheKey(lat, lon), JSON.stringify(payload));
  } catch {}
}

function toPlace(value) {
  const lat = typeof value?.lat === "number" ? value.lat : NaN;
  const lng = typeof value?.lng === "number" ? value.lng : NaN;
  if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) return null;
  const text = (field) => (typeof field === "string" ? field.trim() : "");
  return {
    lat: roundCoord(lat),
    lng: roundCoord(lng),
    name: text(value.name) || formatCoords(lat, lng),
    region: text(value.region),
    // Empty when the search didn't say.
    tz: isTimeZone(value.tz) ? value.tz : "",
  };
}

export function readJson(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

export function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function isSamePlace(a, b) {
  return a?.lat === b?.lat && a?.lng === b?.lng;
}

function readSavedPlace() {
  const saved = toPlace(readJson(WEATHER_PLACE_KEY));
  if (saved) return saved;
  // Places saved before they had a name of their own.
  const old = readJson(OLD_STATE_KEY);
  const [name, ...region] = String(old?.label || old?.q || "").split(", ");
  return toPlace({ ...old?.coords, name, region: region.join(", ") });
}

function readFavorites() {
  const saved = readJson(FAVORITES_KEY);
  return Array.isArray(saved) ? saved.map(toPlace).filter(Boolean) : [];
}

function readUrl() {
  const params = new URLSearchParams(window.location.search);
  const number = (name) =>
    params.get(name)?.trim() ? Number(params.get(name)) : NaN;
  const place = toPlace({
    lat: number("lat"),
    lng: number("lng"),
    name: params.get("name"),
    region: params.get("region"),
    tz: params.get("tz"),
  });
  const saved = readSavedPlace();
  return {
    query: (params.get("q") || "").trim(),
    place:
      place && !params.get("name") && isSamePlace(place, saved) ? saved : place,
  };
}

function writePlaceToUrl(place) {
  const params = new URLSearchParams(window.location.search);
  params.delete("q");
  for (const key of ["lat", "lng", "name", "region", "tz"]) {
    if (place[key] === "") params.delete(key);
    else params.set(key, String(place[key]));
  }
  window.history.replaceState(
    {},
    "",
    `${window.location.pathname}?${params}${window.location.hash}`,
  );
}

function toStep(entry, timeZone) {
  const now = entry?.data?.instant?.details || {};
  if (
    typeof now.air_temperature !== "number" ||
    typeof now.wind_speed !== "number"
  ) {
    return null;
  }

  const hour = entry.data.next_1_hours;
  const sixHours = entry.data.next_6_hours;
  const next = hour || sixHours;
  const start = new Date(entry.time);
  const end = new Date(start.getTime() + (hour ? 1 : 6) * 60 * 60 * 1000);
  const temps = [now.air_temperature];
  if (!hour && sixHours) {
    temps.push(
      sixHours.details?.air_temperature_max,
      sixHours.details?.air_temperature_min,
    );
  }

  return {
    start,
    end,
    local: toLocal(start, timeZone),
    localEnd: toLocal(end, timeZone),
    isHour: Boolean(hour),
    temp: now.air_temperature,
    temps: temps.filter((temp) => typeof temp === "number"),
    wind: now.wind_speed,
    gust: now.wind_speed_of_gust ?? null,
    windFrom: now.wind_from_direction ?? null,
    uv: now.ultraviolet_index_clear_sky ?? 0,
    precipitation: next?.details?.precipitation_amount ?? 0,
    symbol: next?.summary?.symbol_code || null,
    periodSymbol:
      sixHours?.summary?.symbol_code || next?.summary?.symbol_code || null,
  };
}

function summarizeForecast(forecast, timeZone) {
  const steps = (forecast?.properties?.timeseries || [])
    .map((entry) => toStep(entry, timeZone))
    .filter((step) => step?.symbol);
  const thisHour = Date.now() - 60 * 60 * 1000;
  const upcoming = steps.filter((step) => step.start.getTime() > thisHour);
  const byDate = new Map();

  for (const step of upcoming) {
    const date = step.local.day;
    if (!byDate.has(date)) byDate.set(date, []);
    byDate.get(date).push(step);
  }

  const days = Array.from(byDate, ([date, daySteps]) => {
    const temps = daySteps.flatMap((step) => step.temps);
    const gusts = daySteps
      .map((step) => step.gust)
      .filter((gust) => gust != null);
    const symbols = [null, null, null, null];
    for (const step of daySteps) {
      symbols[Math.floor(step.local.hour / 6)] ??= step.periodSymbol;
    }
    return {
      date,
      steps: daySteps,
      symbols,
      high: Math.max(...temps),
      low: Math.min(...temps),
      precipitation: daySteps.reduce(
        (sum, step) => sum + step.precipitation,
        0,
      ),
      wind: Math.max(...daySteps.map((step) => step.wind)),
      gust: gusts.length ? Math.max(...gusts) : null,
    };
  });

  return { now: upcoming[0] || null, steps: upcoming, days };
}

// The wind chill formula, which only holds in cool, moving air.
export function feelsLike(temp, wind) {
  if (temp > 10 || wind < 1.34) return temp;
  const speed = (wind * 3.6) ** 0.16;
  return 13.12 + 0.6215 * temp - 11.37 * speed + 0.3965 * temp * speed;
}

export function formatTime(step) {
  return step.isHour
    ? step.local.label
    : `${step.local.label}–${step.localEnd.label}`;
}

/** How high the sun stands, in degrees. Below zero it has set. */
function sunHeight(date, { lat, lng }) {
  const rad = Math.PI / 180;
  const days = date.getTime() / 86400000 - 10957.5;
  const mean = (357.529 + 0.98560028 * days) * rad;
  const longitude =
    (280.459 +
      0.98564736 * days +
      1.915 * Math.sin(mean) +
      0.02 * Math.sin(2 * mean)) *
    rad;
  const tilt = 23.439 * rad;
  const declination = Math.asin(Math.sin(tilt) * Math.sin(longitude));
  const ascension = Math.atan2(
    Math.cos(tilt) * Math.sin(longitude),
    Math.cos(longitude),
  );
  const sidereal = (280.46062 + 360.98564737 * days + lng) * rad;
  return (
    Math.asin(
      Math.sin(lat * rad) * Math.sin(declination) +
        Math.cos(lat * rad) *
          Math.cos(declination) *
          Math.cos(sidereal - ascension),
    ) / rad
  );
}

// The sun counts as up while its top edge shows, bent a little by the air.
const HORIZON = -0.833;

/**
 * Finds each sunrise and sunset between two times, in order. Near the poles
 * there can be none for weeks, or a sunset just after midnight.
 */
export function findSunEvents(from, to, place) {
  const minute = 60 * 1000;
  const isUp = (time) => sunHeight(new Date(time), place) > HORIZON;
  const events = [];
  for (let start = from; start < to; start += 5 * minute) {
    const end = Math.min(start + 5 * minute, to);
    const isRise = isUp(end);
    if (isUp(start) === isRise) continue;
    let before = start;
    let after = end;
    while (after - before > 1000) {
      const middle = (before + after) / 2;
      if (isUp(middle) === isRise) after = middle;
      else before = middle;
    }
    const time = Math.round(after / minute) * minute;
    events.push({ time, name: isRise ? "Sunrise" : "Sunset" });
  }
  return events;
}

/** The sunrise and sunset on one date at the place, and whether the sun is up at noon. */
export function findDaylight(date, place, timeZone) {
  // No clock is more than 14 hours from UTC, so this holds the whole local day.
  const noon = Date.parse(`${date}T12:00:00Z`);
  const reach = 27 * 60 * 60 * 1000;
  const events = findSunEvents(noon - reach, noon + reach, place).filter(
    ({ time }) => toLocal(new Date(time), timeZone).day === date,
  );
  // Noon by the sun, whatever the clock says.
  const solarNoon = noon - (place.lng / 15) * 60 * 60 * 1000;
  return { events, isUp: sunHeight(new Date(solarNoon), place) > HORIZON };
}

/** A clock time that always has minutes, such as 08:00. */
export function formatClock(time, timeZone) {
  const { label } = toLocal(new Date(time), timeZone);
  return label.includes(":") ? label : `${label}:00`;
}

/** Names the sky over a place right now, for the color of the header. */
function describeSky(step, place) {
  if (!step) return "cloudy";
  if (sunHeight(new Date(), place) < -4) return "night";
  if (step.precipitation > 0) return "rain";
  return /clearsky|fair|partly/.test(step.symbol) ? "clear" : "cloudy";
}

export function Icon({ path, size = 20, rotate, class: className }) {
  return h(
    "svg",
    {
      class: className,
      width: size,
      height: size,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": 2,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
      style: rotate == null ? null : `transform: rotate(${rotate}deg)`,
    },
    h("path", { d: path }),
  );
}

export const ICONS = {
  search: "M10.5 3a7.5 7.5 0 1 0 0 15a7.5 7.5 0 0 0 0-15M16 16l5 5",
  locate: "M12 5a7 7 0 1 0 0 14a7 7 0 0 0 0-14M12 2v3M12 19v3M2 12h3M19 12h3",
  clock: "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18M12 7v5l3 2",
  thermometer: "M9 14V5a3 3 0 0 1 6 0v9a5 5 0 1 1-6 0M12 9v9",
  umbrella: "M3 12a9 9 0 0 1 18 0zM12 3v-1M12 12v7a2 2 0 0 1-4 0",
  wind: "M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7a2.500 2.500 0 1 1-2.500 2.500",
  sunrise: "M2 20h20M6 20a6 6 0 0 1 12 0M12 10V3M8.500 6.500L12 3l3.500 3.500",
  sunset: "M2 20h20M6 20a6 6 0 0 1 12 0M12 3v7M8.500 6.500L12 10l3.500-3.500",
  arrow: "M12 21V3M7 9l5-6l5 6",
  chevron: "M5 9l7 7l7-7",
  star: "M12 2.500l2.900 6.100l6.700 .900l-4.900 4.600l1.200 6.700l-5.900-3.200l-5.900 3.200l1.200-6.700l-4.900-4.600l6.700-.900z",
};

export function Temp({ value }) {
  const rounded = Math.round(value) || 0;
  return h("span", { class: rounded < 0 ? "cold" : "warm" }, `${rounded}°`);
}

export function Precipitation({ value }) {
  return h("span", { class: "precip" }, `${Math.round(value * 10) / 10} mm`);
}

export function isStrongWind(wind, gust) {
  return wind > 8 || gust >= 15.5;
}

export function formatWind(
  wind,
  gust,
  { unit = " m/s", precise = false } = {},
) {
  const round = precise ? (value) => Math.round(value * 10) / 10 : Math.round;
  const gustText = gust == null ? "" : ` (${round(gust)})`;
  return `${round(wind)}${gustText}${unit}`;
}

export function Wind({ wind, gust, from, unit, precise }) {
  const isStrong = isStrongWind(wind, gust);
  return h("span", { class: isStrong ? "wind strong-wind" : "wind" }, [
    formatWind(wind, gust, { unit, precise }),
    from == null
      ? null
      : h(Icon, { path: ICONS.arrow, size: 16, rotate: from + 180 }),
  ]);
}

async function fetchForecast(lat, lon) {
  const url = `https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`;
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(
      response.status === 429
        ? "Too many forecast requests. Try again in a few minutes."
        : `Forecast request failed: ${response.status} ${response.statusText}`,
    );
  }

  return {
    expires: response.headers.get("Expires") || null,
    data: await response.json(),
  };
}

async function loadForecast({ lat, lng }) {
  const cached = readCache(lat, lng);
  if (cached?.forecast && cached.expiresAt > Date.now()) return cached.forecast;

  const { data, expires } = await fetchForecast(lat, lng);
  const expiresAt = Date.parse(expires);
  writeCache(lat, lng, {
    forecast: data,
    expiresAt: Number.isFinite(expiresAt)
      ? expiresAt
      : Date.now() + 30 * 60 * 1000,
  });
  return data;
}

const radarCache = new Map();

/** Rain every five minutes for the next two hours, or null outside the Nordics. */
async function loadRadar({ lat, lng }) {
  // Roughly the area the radars cover. Asking elsewhere only gives errors.
  if (lat < 53 || lat > 74 || lng < 0 || lng > 42) return null;

  const key = getCacheKey(lat, lng);
  const cached = radarCache.get(key);
  if (cached?.expiresAt > Date.now()) return cached.points;

  const response = await fetch(
    `https://api.met.no/weatherapi/nowcast/2.0/complete?lat=${lat}&lon=${lng}`,
  );
  if (!response.ok) {
    throw new Error(`Radar request failed: ${response.status}`);
  }
  const { properties } = await response.json();
  const points =
    properties?.meta?.radar_coverage === "ok"
      ? properties.timeseries.map((point) => ({
          time: Date.parse(point.time),
          rate: point.data.instant.details.precipitation_rate,
        }))
      : null;
  const expiresAt = Date.parse(response.headers.get("Expires"));
  radarCache.set(key, {
    points,
    expiresAt: expiresAt > Date.now() ? expiresAt : Date.now() + 5 * 60 * 1000,
  });
  return points;
}

async function getMyPlace() {
  if (!navigator.geolocation) {
    throw new Error("This browser can’t share your location.");
  }
  try {
    const { coords } = await new Promise((resolve, reject) =>
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: false,
        timeout: 10000,
      }),
    );
    return toPlace({
      lat: coords.latitude,
      lng: coords.longitude,
      name: "My location",
      tz: HOME_TIME_ZONE,
    });
  } catch (error) {
    throw new Error(
      error.code === 1
        ? "Location access is off. Allow it in your browser and try again."
        : "Your location wasn’t found. Try again or search for a place.",
    );
  }
}

async function findPlaces(query, signal) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&name=${encodeURIComponent(query)}`;
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(
      `Location search failed: ${response.status} ${response.statusText}`,
    );
  }
  const { results = [] } = await response.json();
  return results
    .map((result) =>
      toPlace({
        lat: result.latitude,
        lng: result.longitude,
        name: result.name,
        tz: result.timezone,
        region: [...new Set([result.admin1, result.country])]
          .filter((part) => part && part !== result.name)
          .join(", "),
      }),
    )
    .filter(Boolean);
}

// Finds addresses and "town, country", which findPlaces can't. Its rules forbid
// searching while the user types.
async function findAddress(query) {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&accept-language=en&q=${encodeURIComponent(query)}`;
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(
      `Location search failed: ${response.status} ${response.statusText}`,
    );
  }
  const [first] = await response.json();
  if (!first) return null;
  const [name, ...region] = String(first.display_name || query).split(", ");
  return toPlace({
    lat: Number(first.lat),
    lng: Number(first.lon),
    name,
    region: region.join(", "),
  });
}

async function findPlace(query) {
  const [match] = query.includes(",") ? [] : await findPlaces(query);
  const place = match || (await findAddress(query));
  if (!place) throw new Error(`No place found for “${query}”.`);
  return place;
}

function PlaceSearch({ isLoading, isOpen: isShown, onSelect, onSearch }) {
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState([]);
  const [active, setActive] = useState(-1);
  const [isOpen, setIsOpen] = useState(false);
  const input = useRef(null);
  const text = query.trim();
  const options = isOpen ? places : [];

  useEffect(() => {
    setActive(-1);
    if (text.length < 2) {
      setPlaces([]);
      return undefined;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const found = await findPlaces(text, controller.signal);
        if (!controller.signal.aborted) setPlaces(found);
      } catch {
        // Suggestions are optional: submitting still searches and shows errors.
        if (!controller.signal.aborted) setPlaces([]);
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text]);

  function finish(action, value) {
    setIsOpen(false);
    setQuery("");
    input.current.blur();
    action(value);
  }

  function submit(event) {
    event.preventDefault();
    if (options[active]) finish(onSelect, options[active]);
    else if (text) finish(onSearch, text);
    else input.current.focus();
  }

  function handleKey(event) {
    if (event.key === "Escape") setIsOpen(false);
    const change = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!change || !places.length) return;
    event.preventDefault();
    setIsOpen(true);
    // One extra stop, -1, is the text as typed.
    const stops = places.length + 1;
    setActive(((active + 1 + change + stops) % stops) - 1);
  }

  return h(
    "form",
    {
      class: isShown ? "search" : "search is-closed",
      role: "search",
      onSubmit: submit,
    },
    [
      h("input", {
        tabindex: isShown ? 0 : -1,
        ref: input,
        type: "text",
        value: query,
        onInput: (event) => {
          setQuery(event.currentTarget.value);
          setIsOpen(true);
        },
        onFocus: () => setIsOpen(true),
        onBlur: () => setIsOpen(false),
        onKeyDown: handleKey,
        placeholder: "Search for a place",
        "aria-label": "Search for a place",
        role: "combobox",
        "aria-autocomplete": "list",
        "aria-expanded": String(options.length > 0),
        "aria-controls": "places",
        "aria-activedescendant": options[active]
          ? `place-${active}`
          : undefined,
        autocomplete: "off",
        autocorrect: "off",
        spellcheck: false,
        enterkeyhint: "search",
      }),
      h(
        "button",
        { type: "submit", "aria-label": "Search", disabled: isLoading },
        h(Icon, { path: ICONS.search, size: 24 }),
      ),
      h(
        "ul",
        {
          id: "places",
          class: "places",
          role: "listbox",
          "aria-label": "Places",
          hidden: !options.length,
          // Keeps focus in the field, which would close the list before the click.
          onMouseDown: (event) => event.preventDefault(),
        },
        options.map((place, index) =>
          h(
            "li",
            {
              key: `${place.lat},${place.lng}`,
              id: `place-${index}`,
              role: "option",
              "aria-selected": String(index === active),
              onClick: () => finish(onSelect, place),
            },
            [h("strong", null, place.name), h("span", null, place.region)],
          ),
        ),
      ),
    ],
  );
}

function useWeather() {
  const [status, setStatus] = useState(
    "Search for a place or use your location to see the forecast.",
  );
  const [forecast, setForecast] = useState(null);
  const [place, setPlace] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [favorites, setFavorites] = useState(readFavorites);
  const [radar, setRadar] = useState(null);
  const isFavorite = favorites.some((favorite) => isSamePlace(favorite, place));

  const timeZone = place?.tz || HOME_TIME_ZONE;
  const { now, steps, days } = useMemo(
    () => summarizeForecast(forecast, timeZone),
    [forecast, timeZone],
  );

  const homeNow = toLocal(now?.start || new Date(), HOME_TIME_ZONE);

  async function run(message, action) {
    setIsLoading(true);
    setStatus(message);
    try {
      await action();
      setStatus("");
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : "Something went wrong.",
      );
    } finally {
      setIsLoading(false);
    }
  }

  async function showForecast(nextPlace) {
    const nextForecast = await loadForecast(nextPlace);
    setForecast(nextForecast);
    setPlace(nextPlace);
    writePlaceToUrl(nextPlace);
    writeJson(WEATHER_PLACE_KEY, nextPlace);
  }

  function toggleFavorite() {
    // Read again: another tab may have changed the list.
    const others = readFavorites().filter(
      (favorite) => !isSamePlace(favorite, place),
    );
    const next = isFavorite ? others : [...others, place];
    setFavorites(next);
    writeJson(FAVORITES_KEY, next);
  }

  const selectPlace = (nextPlace) =>
    run("Loading forecast...", () => showForecast(nextPlace));

  const searchPlace = (query) =>
    run("Searching...", async () => showForecast(await findPlace(query)));

  const locate = () =>
    run("Finding your location...", async () =>
      showForecast(await getMyPlace()),
    );

  useEffect(() => {
    const url = readUrl();
    const start = url.place || (url.query ? null : readSavedPlace());
    if (start) void selectPlace(start);
    else if (url.query) void searchPlace(url.query);
  }, []);

  useEffect(() => {
    if (!place) return undefined;
    let isCurrent = true;
    async function refresh() {
      if (document.hidden) return;
      try {
        const latest = await loadForecast(place);
        // A new object, so the current hour moves on even when the data is the same.
        if (isCurrent) setForecast({ ...latest });
      } catch {
        // Keep the forecast on screen, and try again next time.
      }
    }
    async function refreshRadar() {
      if (document.hidden) return;
      try {
        const points = await loadRadar(place);
        if (isCurrent) setRadar(points && [...points]);
      } catch {
        // Old radar images mislead, and the forecast still covers the hour.
        if (isCurrent) setRadar(null);
      }
    }
    function refreshAll() {
      void refresh();
      void refreshRadar();
    }
    setRadar(null);
    void refreshRadar();
    const timer = setInterval(refreshAll, 5 * 60 * 1000);
    document.addEventListener("visibilitychange", refreshAll);
    return () => {
      isCurrent = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshAll);
    };
  }, [place]);

  return {
    status,
    place,
    now,
    steps,
    days,
    radar,
    timeZone,
    isLoading,
    favorites,
    isFavorite,
    isAway:
      now?.local.label !== homeNow.label || now?.local.day !== homeNow.day,
    toggleFavorite,
    selectPlace,
    searchPlace,
    locate,
  };
}

// Everything around a forecast. `children` is a function that draws the forecast.
/** `top` draws inside the sky, `children` below it. Both are functions. */
export function WeatherPage({ top, children }) {
  const weather = useWeather();
  const { status, place, now, isLoading, favorites, isFavorite } = weather;
  const { toggleFavorite, selectPlace, searchPlace, locate } = weather;

  const [isSearching, setIsSearching] = useState(false);
  const isOpen = isSearching || !place;
  const locateButton = h(
    "button",
    {
      type: "button",
      "aria-label": "Use my location",
      onClick: locate,
      disabled: isLoading,
    },
    h(Icon, { path: ICONS.locate, size: 22 }),
  );

  const sky = describeSky(now, place);
  useEffect(() => {
    const header = document.querySelector(".sky");
    document.querySelector('meta[name="theme-color"]').content =
      getComputedStyle(header).backgroundColor;
  }, [sky]);

  return h("main", null, [
    h("header", { class: `sky is-${sky}` }, [
      h("div", { class: "toolbar" }, [
        isOpen
          ? null
          : h("h1", null, [
              place.name,
              place.region
                ? h("small", null, ` ${place.region.split(", ").pop()}`)
                : null,
            ]),
        // Always here, so a tap can focus it at once. Phones only open the
        // keyboard for a focus that happens during the tap.
        h(PlaceSearch, {
          key: "search",
          isLoading,
          isOpen,
          onSelect: (found) => {
            setIsSearching(false);
            void selectPlace(found);
          },
          onSearch: (query) => {
            setIsSearching(false);
            void searchPlace(query);
          },
        }),
        isOpen
          ? null
          : h(
              "button",
              {
                type: "button",
                class: "star",
                "aria-label": "Favorite",
                "aria-pressed": String(isFavorite),
                onClick: toggleFavorite,
              },
              h(Icon, { path: ICONS.star, size: 22 }),
            ),
        isOpen && place ? null : locateButton,
        isOpen
          ? null
          : h(
              "button",
              {
                type: "button",
                "aria-label": "Search for a place",
                onClick: () => {
                  document.querySelector(".search input").focus();
                  setIsSearching(true);
                },
              },
              h(Icon, { path: ICONS.search, size: 22 }),
            ),
        isOpen && place
          ? h(
              "button",
              { type: "button", onClick: () => setIsSearching(false) },
              "Cancel",
            )
          : null,
      ]),
      favorites.length
        ? h(
            "nav",
            { class: "favorites", "aria-label": "Favorites" },
            favorites.map((favorite) =>
              h(
                "button",
                {
                  key: `${favorite.lat},${favorite.lng}`,
                  type: "button",
                  title: favorite.region || null,
                  "aria-current": isSamePlace(favorite, place) ? "true" : null,
                  disabled: isLoading,
                  onClick: () => selectPlace(favorite),
                },
                favorite.name,
              ),
            ),
          )
        : null,
      now ? top(weather) : null,
    ]),
    h("div", { class: "below" }, [
      h(
        "div",
        { role: "status" },
        status ? h("p", { class: "card message" }, status) : null,
      ),
      now ? children(weather) : null,
      now && weather.isAway
        ? h("p", { class: "note" }, `Times are local to ${place.name}.`)
        : null,
      now && !place.tz
        ? h("p", { class: "note" }, "Times are in your own time zone.")
        : null,
      h("footer", null, [
        "Weather data from ",
        h(
          "a",
          { href: "https://www.yr.no/", target: "_blank", rel: "noreferrer" },
          "Yr",
        ),
        " / MET Norway, summarized by day. Not an official Yr app. Places from ",
        h(
          "a",
          {
            href: "https://open-meteo.com/",
            target: "_blank",
            rel: "noreferrer",
          },
          "Open-Meteo",
        ),
        " / GeoNames and ",
        h(
          "a",
          {
            href: "https://www.openstreetmap.org/copyright",
            target: "_blank",
            rel: "noreferrer",
          },
          "OpenStreetMap",
        ),
        ". Forecast and GeoNames data licensed under ",
        h(
          "a",
          {
            href: "https://creativecommons.org/licenses/by/4.0/",
            target: "_blank",
            rel: "noreferrer",
          },
          "CC BY 4.0",
        ),
        ".",
      ]),
    ]),
  ]);
}
