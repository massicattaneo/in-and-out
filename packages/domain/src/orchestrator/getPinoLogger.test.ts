import { afterEach, describe, expect, it } from "vitest";
import { getPinoLogger } from "./getPinoLogger.js";

describe("getPinoLogger", () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalAppConfig = process.env.APP_CONFIG;

  afterEach(() => {
    if (originalNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalNodeEnv;
    }
    if (originalAppConfig === undefined) {
      delete process.env.APP_CONFIG;
    } else {
      process.env.APP_CONFIG = originalAppConfig;
    }
  });

  it("logs only error and fatal levels in production mode", () => {
    const logger = getPinoLogger({ isProduction: true });
    expect(logger.level).toBe("error");
    expect(logger.isLevelEnabled("info")).toBe(false);
    expect(logger.isLevelEnabled("warn")).toBe(false);
    expect(logger.isLevelEnabled("error")).toBe(true);
    expect(logger.isLevelEnabled("fatal")).toBe(true);
  });

  it("defaults to error level when NODE_ENV=production", () => {
    process.env.NODE_ENV = "production";
    delete process.env.APP_CONFIG;

    const logger = getPinoLogger({ prettier: false });
    expect(logger.level).toBe("error");
    expect(logger.isLevelEnabled("info")).toBe(false);
    expect(logger.isLevelEnabled("warn")).toBe(false);
    expect(logger.isLevelEnabled("error")).toBe(true);
  });

  it("defaults to info level in non-production mode", () => {
    process.env.NODE_ENV = "test";
    delete process.env.APP_CONFIG;

    const logger = getPinoLogger({ prettier: false });
    expect(logger.level).toBe("info");
    expect(logger.isLevelEnabled("info")).toBe(true);
    expect(logger.isLevelEnabled("warn")).toBe(true);
    expect(logger.isLevelEnabled("error")).toBe(true);
  });
});
