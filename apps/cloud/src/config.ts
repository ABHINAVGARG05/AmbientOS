import { z } from "zod";
import {
  defaults,
  choices,
  bounds,
  type Config,
} from "../../../packages/core/model";
function field(k: keyof Config) {
  if (k === "caption") return z.boolean().transform(() => false);
  const v = defaults[k],
    range = bounds[k],
    options = choices[k];
  if (typeof v === "boolean") return z.boolean();
  if (typeof v === "number" && range)
    return z.number().min(range[0]).max(range[1]);
  if (options) return z.string().refine((v) => options.includes(v));
  if (k === "zone")
    return z
      .string()
      .max(60)
      .refine((v) => {
        try {
          new Intl.DateTimeFormat("en", { timeZone: v });
          return Boolean(v);
        } catch {
          return false;
        }
      });
  if (k === "color" || k === "nightColor")
    return z.string().regex(/^#[a-f0-9]{6}$/i);
  if (k === "start" || k === "end") return z.iso.time({ precision: -1 });
  if (k === "countdown") return z.union([z.literal(""), z.iso.date()]);
  return z.string().max(140);
}
export const config = z.object(
  Object.fromEntries(
    (Object.keys(defaults) as (keyof Config)[]).map((k) => [k, field(k)]),
  ),
) as unknown as z.ZodType<Config>;
