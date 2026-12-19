/** Tiny leveled logger. level: "debug" | "info" | "warn" | "error" | "silent". */
const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 99 };

export function createLogger(level = "info", out = console) {
  const min = LEVELS[level] ?? LEVELS.info;
  const at = (l) => (...args) => {
    if (LEVELS[l] < min) return;
    const line = [new Date().toISOString(), l.toUpperCase().padEnd(5), ...args];
    (l === "error" ? out.error : l === "warn" ? out.warn : out.log).apply(out, line);
  };
  return { debug: at("debug"), info: at("info"), warn: at("warn"), error: at("error") };
}
