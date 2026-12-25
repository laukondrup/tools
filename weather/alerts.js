// Decides which days have something to be aware of, and names it.
import { h } from "https://esm.sh/preact@10.26.6";
import { Hours, Icon, ICONS, formatDay, toLocal } from "./shared.js";

export const NOTICE = 1;
export const SEVERE = 2;

const HOUR_MS = 60 * 60 * 1000;
const hoursOf = (step) => (step.end - step.start) / HOUR_MS;
const has = (step, word) => (step.symbol || "").includes(word);
const isFrozen = (step) => has(step, "snow") || has(step, "sleet");
const pick = (value, notice, severe) =>
  value >= severe ? SEVERE : value >= notice ? NOTICE : 0;
const largest = (steps, getValue) => Math.max(...steps.map(getValue));
const millimeters = (steps) =>
  steps.reduce((sum, step) => sum + step.precipitation, 0);
const formatMillimeters = (value) => `${Math.round(value * 10) / 10} mm`;

// Change a limit here and every version of the page follows. `rate` judges one step of the
// forecast, and `rateDay` can judge the steps it picked together. Most serious first.
export const HAZARDS = [
  {
    kind: "thunder",
    name: "Thunder",
    icon: "M13 2L5 14h6l-1 8l8-12h-6z",
    rate: (step) => (has(step, "thunder") ? SEVERE : 0),
    describe: () => "",
  },
  {
    kind: "wind",
    name: "Strong wind",
    icon: ICONS.wind,
    rate: (step) =>
      Math.max(
        step.wind > 8 ? pick(step.wind, 0, 14) : 0,
        pick(step.gust, 15.5, 21),
      ),
    describe: (steps) => {
      const gust = largest(steps, (step) => step.gust ?? 0);
      const wind = Math.round(largest(steps, (step) => step.wind));
      return gust ? `${wind} (${Math.round(gust)}) m/s` : `${wind} m/s`;
    },
  },
  {
    kind: "snow",
    name: "Snow or sleet",
    icon: "M12 2v20M3.300 7l17.400 10M20.700 7l-17.400 10",
    rate: (step) => (isFrozen(step) && step.precipitation > 0 ? NOTICE : 0),
    rateDay: (steps) => pick(millimeters(steps), 0, 10),
    describe: (steps) => formatMillimeters(millimeters(steps)),
  },
  {
    kind: "ice",
    name: "Icy ground",
    icon: "M12 3L2 21h20zM12 10v5M12 18v.01",
    // Freezing now, with rain or snow in the last 12 hours.
    rate: (step, all) =>
      step.temp <= 0 &&
      all.some(
        (other) =>
          other.precipitation > 0 &&
          other.start <= step.start &&
          step.start - other.end < 12 * HOUR_MS,
      )
        ? NOTICE
        : 0,
    describe: (steps) =>
      `${Math.round(Math.min(...steps.map((step) => step.temp))) || 0}°`,
  },
  {
    kind: "rain",
    name: "Rain",
    icon: ICONS.umbrella,
    rate: (step) => (step.precipitation > 0 && !isFrozen(step) ? NOTICE : 0),
    rateDay: (steps) =>
      Math.max(
        pick(millimeters(steps), 3, 20),
        pick(
          largest(steps, (step) => step.precipitation / hoursOf(step)),
          2,
          6,
        ),
      ),
    describe: (steps) => formatMillimeters(millimeters(steps)),
  },
  {
    kind: "fog",
    name: "Fog",
    icon: "M4 8h16M6 12h12M4 16h16",
    rate: (step) => (has(step, "fog") && step.local.hour >= 6 ? NOTICE : 0),
    rateDay: (steps) =>
      steps.reduce((sum, step) => sum + hoursOf(step), 0) >= 3 ? NOTICE : 0,
    describe: () => "",
  },
  {
    kind: "heat",
    name: "Hot",
    icon: ICONS.thermometer,
    rate: (step) => pick(step.temp, 27, 32),
    describe: (steps) => `${Math.round(largest(steps, (step) => step.temp))}°`,
  },
  {
    kind: "cold",
    name: "Very cold",
    icon: ICONS.thermometer,
    rate: (step) => pick(-step.temp, 10, 20),
    describe: (steps) =>
      `${Math.round(Math.min(...steps.map((step) => step.temp)))}°`,
  },
  {
    kind: "uv",
    name: "Strong sun",
    icon: "M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500L19 19M19 5l-1.500 1.500M6.500 17.500L5 19",
    rate: (step) =>
      ["clearsky", "fair", "partlycloudy"].some((sky) => has(step, sky))
        ? pick(step.uv, 6, 8)
        : 0,
    describe: (steps) => `UV ${Math.round(largest(steps, (step) => step.uv))}`,
  },
];

const CHANGE = { kind: "change", name: "Big change", icon: ICONS.thermometer };

function findTempChange(day, previous) {
  // What is left of today can miss its warmest hours.
  if (!previous || previous.steps[0].local.hour >= 12) return null;
  const change = Math.round(day.high) - Math.round(previous.high);
  if (Math.abs(change) < 5) return null;
  return {
    ...CHANGE,
    name: change > 0 ? "Much warmer" : "Much colder",
    level: NOTICE,
    value: `${change > 0 ? "+" : "−"}${Math.abs(change)}°`,
    time: "",
    steps: [],
  };
}

function formatRange(steps, day) {
  const last = steps[steps.length - 1];
  if (steps.length === day.steps.length && steps.length > 1) return "all day";
  // From midnight to midnight, but with breaks.
  if (last.end - steps[0].start > 20 * HOUR_MS) return "on and off";
  return `${steps[0].local.label}–${last.localEnd.label}`;
}

/** Adds `alerts`, the worst `level` and names to each day. */
export function findAlerts(days, steps, timeZone) {
  const today = toLocal(new Date(), timeZone).day;
  return days.map((day, index) => {
    const alerts = [];
    for (const hazard of HAZARDS) {
      const hits = day.steps
        .map((step) => ({ step, level: hazard.rate(step, steps) }))
        .filter((hit) => hit.level);
      if (!hits.length) continue;
      const hitSteps = hits.map((hit) => hit.step);
      const level = hazard.rateDay
        ? hazard.rateDay(hitSteps)
        : Math.max(...hits.map((hit) => hit.level));
      if (!level) continue;
      alerts.push({
        kind: hazard.kind,
        name: hazard.name,
        icon: hazard.icon,
        level,
        value: hazard.describe(hitSteps),
        time: formatRange(hitSteps, day),
        steps: hitSteps,
      });
    }
    const change = findTempChange(day, days[index - 1]);
    if (change) alerts.push(change);
    alerts.sort((a, b) => b.level - a.level);

    const date = new Date(`${day.date}T00:00:00`);
    const away = Math.round(
      (date - new Date(`${today}T00:00:00`)) / (24 * HOUR_MS),
    );
    const weekday = date.toLocaleDateString("en-GB", { weekday: "long" });
    return {
      ...day,
      alerts,
      level: Math.max(0, ...alerts.map((alert) => alert.level)),
      away,
      dayOfMonth: date.getDate(),
      weekday,
      // A weekday alone is unclear a week or more ahead.
      name:
        away === 0
          ? "Today"
          : away === 1
            ? "Tomorrow"
            : away < 7
              ? weekday
              : formatDay(day.date, timeZone),
    };
  });
}

export function shortName(day) {
  const weekday = day.weekday.slice(0, 3);
  if (day.away < 2) return day.name;
  return day.away < 7 ? weekday : `${weekday} ${day.dayOfMonth}`;
}

export function levelClass(level) {
  return ["calm", "notice", "severe"][level];
}

export function AlertList({ alerts }) {
  return h(
    "ul",
    { class: "alerts" },
    alerts.map((alert) =>
      h("li", { key: alert.kind }, [
        h(
          "span",
          { class: `badge ${levelClass(alert.level)}` },
          h(Icon, { path: alert.icon }),
        ),
        h("strong", null, alert.name),
        h("span", null, alert.value),
        h("span", { class: "alert-time" }, alert.time),
      ]),
    ),
  );
}

export function DayDetails({ day, timeZone }) {
  return h("section", { class: "card details", "aria-live": "polite" }, [
    h("h2", null, formatDay(day.date, timeZone)),
    day.alerts.length
      ? h(AlertList, { alerts: day.alerts })
      : h("p", { class: "nothing" }, "Nothing to be aware of."),
    h("details", { key: day.date }, [
      h("summary", null, "Hour by hour"),
      h(Hours, { day, change: null }),
    ]),
  ]);
}

/** Links the versions, so they are easy to compare for the same place. */
export function VersionNav({ current }) {
  const versions = [
    ["./", "Main"],
    ["./v1.html", "Headline"],
    ["./v2.html", "Calendar"],
    ["./v3.html", "Grid"],
    ["./v4.html", "Day bars"],
  ];
  return h(
    "nav",
    { class: "versions", "aria-label": "Versions of this page" },
    versions.map(([href, name]) =>
      h("a", { href, "aria-current": name === current ? "page" : null }, name),
    ),
  );
}
