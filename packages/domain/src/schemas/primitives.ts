import { z } from "zod";

/** Normalizes a MongoDB ObjectId (or string) into a non-empty string. */
export const mongoIdSchema = z.preprocess((value) => {
  if (typeof value === "string") return value;
  if (
    value !== null &&
    typeof value === "object" &&
    "_bsontype" in value &&
    typeof (value as { toString: () => string }).toString === "function"
  ) {
    return (value as { toString: () => string }).toString();
  }
  return value;
}, z.string().min(1));

/** Normalizes a MongoDB ObjectId (or possibly empty string) into a string. */
export const mongoIdOrEmptySchema = z.preprocess((value) => {
  if (typeof value === "string") return value;
  if (
    value !== null &&
    typeof value === "object" &&
    "_bsontype" in value &&
    typeof (value as { toString: () => string }).toString === "function"
  ) {
    return (value as { toString: () => string }).toString();
  }
  return value;
}, z.string());

/** Accepts Date objects, ISO strings, or epoch timestamps. */
export const legacyDateSchema = z.union([z.date(), z.string(), z.number()]);

export const LEGACY_CENTER_IDS = [
  "salitre",
  "buenaventura",
  "portanueva",
  "compania",
  "online",
] as const;

export const legacyCenterIdSchema = z.enum(LEGACY_CENTER_IDS);
export type LegacyCenterId = z.infer<typeof legacyCenterIdSchema>;

export const treatmentCodeSchema = z
  .string()
  .regex(/^TRT-\d+$/)
  .transform((v) => v as `TRT-${number}`);

export const productCodeSchema = z
  .string()
  .regex(/^PRD-\d+$/)
  .transform((v) => v as `PRD-${number}`);

export const bonusCardCodeSchema = z
  .string()
  .regex(/^TAR-\d+$/)
  .transform((v) => v as `TAR-${number}`);

export const promotionCodeSchema = z
  .string()
  .regex(/^PROM-\d+$/)
  .transform((v) => v as `PROM-${number}`);

export const beautyPartyCodeSchema = z
  .string()
  .regex(/^BEA-\d+$/)
  .transform((v) => v as `BEA-${number}`);

export const newsCodeSchema = z
  .string()
  .regex(/^NOV-\d+$/)
  .transform((v) => v as `NOV-${number}`);

export const equipmentCodeSchema = z
  .string()
  .regex(/^EQUI-\d+$/)
  .transform((v) => v as `EQUI-${number}`);
