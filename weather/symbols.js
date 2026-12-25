// The page's own weather symbols, drawn from MET Norway's symbol codes.
import { h } from "https://esm.sh/preact@10.26.6";

const CLOUD =
  "M13 35a9 9 0 0 1-.500-18A12.500 12.500 0 0 1 36.500 19.500A8 8 0 0 1 36 35z";
const MOON = "M27 8a14 14 0 1 0 13 19a12 12 0 0 1-13-19z";
const BOLT = "M26 27l-8 11h6l-2 9l9-12h-6l3-8z";

export function drawSymbol(code) {
  const [name, time] = String(code || "").split("_");
  const isNight = time === "night";
  const has = (word) => name.includes(word);
  const isClear = name === "clearsky";
  const light = isNight
    ? (transform) => h("path", { class: "s-moon", d: MOON, transform })
    : (transform) =>
        h("circle", { class: "s-sun", cx: 24, cy: 24, r: 14, transform });
  if (isClear) return [light()];

  const isWet = has("rain") || has("sleet") || has("snow");
  const isFog = name === "fog";
  const hasLight = name === "fair" || has("partly") || has("showers");
  // Leaves room below for whatever falls out of the cloud.
  const lift = isWet || isFog || has("thunder") ? -6 : 0;
  const parts = [];
  if (hasLight)
    parts.push(light(`translate(-3 ${Math.max(lift - 5, -8)}) scale(.8)`));
  parts.push(
    h("path", {
      class: isWet && !has("light") ? "s-cloud s-dark" : "s-cloud",
      d: CLOUD,
      transform:
        name === "fair"
          ? "translate(20 20) scale(.6)"
          : `translate(${hasLight ? 3 : 0} ${lift + (hasLight ? 3 : 0)})`,
    }),
  );
  if (isFog) {
    parts.push(h("path", { class: "s-fog", d: "M8 35h32M13 42h22" }));
  }
  if (isWet) {
    const places = has("light") ? [25] : has("heavy") ? [15, 25, 35] : [19, 31];
    parts.push(
      places.map((x, index) =>
        has("snow") || (has("sleet") && index % 2 === 0)
          ? h("circle", { class: "s-snow", cx: x, cy: 40, r: 3.2 })
          : h("path", { class: "s-rain", d: `M${x} 36l-3 8` }),
      ),
    );
  }
  if (has("thunder")) parts.push(h("path", { class: "s-bolt", d: BOLT }));
  return parts;
}
