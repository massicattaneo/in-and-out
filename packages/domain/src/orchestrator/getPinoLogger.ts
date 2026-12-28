import pino from "pino";

const transport = { target: "pino-pretty", options: { colorize: true } };

export interface GetPinoLoggerOptions {
  prettier?: boolean;
  level?: string;
  isProduction?: boolean;
}

function isProductionEnv(): boolean {
  return (
    typeof process !== "undefined" &&
    (process.env.NODE_ENV === "production" || Boolean(process.env.APP_CONFIG))
  );
}

function getPinoLogger(options: GetPinoLoggerOptions = {}) {
  const { prettier = true, level, isProduction } = options;
  const resolvedIsProduction = isProduction ?? isProductionEnv();
  const resolvedLevel = level ?? (resolvedIsProduction ? "error" : "info");

  const logger = pino<string>({
    level: resolvedLevel,
    timestamp: pino.stdTimeFunctions.isoTime,
    base: undefined,
    transport: !resolvedIsProduction && prettier ? transport : undefined,
    formatters: {
      level(label: string) {
        return { level: label };
      },
    },
  });
  return logger;
}

export { getPinoLogger };
