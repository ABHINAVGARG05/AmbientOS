import { z } from "zod";
const condition = (n: number) =>
  n === 0
    ? "☀ Clear"
    : n < 4
      ? "☁ Cloudy"
      : n < 49
        ? "≋ Fog"
        : n < 68
          ? "☂ Rain"
          : n < 78
            ? "❄ Snow"
            : n < 90
              ? "☂ Showers"
              : "ϟ Storms";
export async function forecast(query: Record<string, string | undefined>) {
  const { lat, lon, unit } = z
    .object({
      lat: z.coerce.number().min(-90).max(90),
      lon: z.coerce.number().min(-180).max(180),
      unit: z.enum(["celsius", "fahrenheit"]),
    })
    .parse(query);
  const url =
    "https://api.open-meteo.com/v1/forecast?" +
    new URLSearchParams({
      latitude: String(lat),
      longitude: String(lon),
      temperature_unit: unit,
      timezone: "auto",
      forecast_days: "1",
      current: "temperature_2m,weather_code,apparent_temperature",
      daily: "temperature_2m_max,temperature_2m_min",
    });
  const res = await fetch(url, {
    cf: { cacheTtl: 1800, cacheEverything: true },
    signal: AbortSignal.timeout(9000),
  });
  if (!res.ok) throw Error("Weather unavailable");
  const data = z
    .object({
      current: z.object({
        temperature_2m: z.number(),
        weather_code: z.number(),
        apparent_temperature: z.number(),
      }),
      daily: z.object({
        temperature_2m_max: z.array(z.number()),
        temperature_2m_min: z.array(z.number()),
      }),
    })
    .parse(await res.json());
  const { current, daily } = data,
    fmt = (n: number) => Math.round(n) + "°" + unit[0].toUpperCase();
  return {
    temp: fmt(current.temperature_2m),
    condition: condition(current.weather_code),
    feels: "Feels " + fmt(current.apparent_temperature),
    range:
      "↑ " +
      fmt(daily.temperature_2m_max[0]) +
      " ↓ " +
      fmt(daily.temperature_2m_min[0]),
  };
}
