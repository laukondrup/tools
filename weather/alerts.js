// Decides which days have something to be aware of, and names it.
import { ICONS, formatWind, isStrongWind, toLocal } from "./shared.js?v=2";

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
const rainIntensity = (rate) => pick(rate, 2, 6);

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
    rate: (step) => {
      if (step.wind >= 14 || step.gust >= 21) return SEVERE;
      return isStrongWind(step.wind, step.gust) ? NOTICE : 0;
    },
    describe: (steps) => {
      const gust = largest(steps, (step) => step.gust ?? 0);
      const wind = largest(steps, (step) => step.wind);
      return formatWind(wind, gust || null, { precise: true });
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
    severeName: "Heavy rain",
    icon: ICONS.umbrella,
    rate: (step) => (step.precipitation > 0 && !isFrozen(step) ? NOTICE : 0),
    ratePeriod: (step) =>
      isFrozen(step) ? 0 : rainIntensity(step.precipitation / hoursOf(step)),
    rateDay: (steps) =>
      Math.max(
        pick(millimeters(steps), 3, 20),
        rainIntensity(
          largest(steps, (step) => step.precipitation / hoursOf(step)),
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
        ? pick(step.uv, 6, Infinity)
        : 0,
    describe: (steps) => `UV ${Math.round(largest(steps, (step) => step.uv))}`,
  },
];

/** Rate each period without the daily duration or accumulation rules. */
export function findPeriodAlerts(step, steps) {
  const alerts = [];
  for (const hazard of HAZARDS) {
    const level = (hazard.ratePeriod ?? hazard.rate)(step, steps);
    if (level) {
      alerts.push({
        level,
        name:
          level === SEVERE ? (hazard.severeName ?? hazard.name) : hazard.name,
      });
    }
  }
  return alerts.sort((a, b) => b.level - a.level);
}

// Hours of the day, and how many of them a notice has to last.
const WAKING = { from: 7, to: 22 };
const SHORTEST_NOTICE = 2;

/** Cuts a step down to its waking hours, with that share of its rain or snow. */
function keepWakingPart(step) {
  const from = Math.max(step.local.hour, WAKING.from);
  const to = Math.min(step.local.hour + hoursOf(step), WAKING.to);
  if (to <= from) return null;
  const startsAt = from - step.local.hour;
  return {
    ...step,
    start: new Date(step.start.getTime() + startsAt * HOUR_MS),
    end: new Date(step.start.getTime() + (to - step.local.hour) * HOUR_MS),
    precipitation: (step.precipitation * (to - from)) / hoursOf(step),
  };
}

function rateSteps(hazard, hits, steps) {
  if (hazard.rateDay) return hazard.rateDay(hits);
  return Math.max(...hits.map((step) => hazard.rate(step, steps)));
}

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

function formatRange(steps, day, timeZone) {
  const last = steps[steps.length - 1];
  const hours = steps.reduce((sum, step) => sum + hoursOf(step), 0);
  const span = (last.end - steps[0].start) / HOUR_MS;
  const allDay = WAKING.to - WAKING.from;
  if (span >= allDay && hours >= allDay) return "all day";
  // Long, but with breaks.
  if (hours < span / 2) return "on and off";
  const label = (date) => toLocal(date, timeZone).label;
  return `${label(steps[0].start)}–${label(last.end)}`;
}

/** Adds `alerts`, the worst `level` and how many days `away` it is to each day. */
export function findAlerts(days, steps, timeZone) {
  const today = toLocal(new Date(), timeZone).day;
  return days.map((day, index) => {
    const alerts = [];
    for (const hazard of HAZARDS) {
      const hits = day.steps.filter((step) => hazard.rate(step, steps));
      if (!hits.length) continue;
      // Severe weather counts at any hour. The rest has to last while people are up.
      let hitSteps = hits;
      let level = rateSteps(hazard, hits, steps);
      if (level < SEVERE) {
        hitSteps = hits.map(keepWakingPart).filter(Boolean);
        const hours = hitSteps.reduce((sum, step) => sum + hoursOf(step), 0);
        level =
          hours >= SHORTEST_NOTICE ? rateSteps(hazard, hitSteps, steps) : 0;
      }
      if (!level) continue;
      alerts.push({
        kind: hazard.kind,
        name: hazard.name,
        icon: hazard.icon,
        level,
        value: hazard.describe(hitSteps),
        time: formatRange(hitSteps, day, timeZone),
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
    return {
      ...day,
      alerts,
      level: Math.max(0, ...alerts.map((alert) => alert.level)),
      away,
      dayOfMonth: date.getDate(),
      weekday: date.toLocaleDateString("en-GB", { weekday: "long" }),
    };
  });
}

export function levelClass(level) {
  return ["calm", "notice", "severe"][level];
}
