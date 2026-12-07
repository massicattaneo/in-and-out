import pino from "pino";

const transport = { target: "pino-pretty", options: { colorize: true } };

const isProduction =
  typeof process !== "undefined" &&
  (process.env.NODE_ENV === "production" || Boolean(process.env.APP_CONFIG));

function getPinoLogger({ prettier = true } = {}) {
  const logger = pino<string>({
    level: "info",
    timestamp: pino.stdTimeFunctions.isoTime,
    base: undefined,
    transport: !isProduction && prettier ? transport : undefined,
    formatters: {
      level(label: string) {
        return { level: label };
      },
    },
  });
  return logger;
}

export { getPinoLogger };
