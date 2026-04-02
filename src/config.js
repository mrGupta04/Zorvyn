const path = require("node:path");

function getNumberEnv(name, fallback) {
  const rawValue = process.env[name];
  if (!rawValue) {
    return fallback;
  }

  const parsed = Number(rawValue);
  return Number.isFinite(parsed) ? parsed : fallback;
}

module.exports = {
  port: getNumberEnv("PORT", 3000),
  dbFile: process.env.DB_FILE || path.join(process.cwd(), "data", "finance.db"),
  tokenSecret: process.env.TOKEN_SECRET || "change-this-secret-for-production",
  tokenTtlHours: getNumberEnv("TOKEN_TTL_HOURS", 12),
  requestBodyLimitKb: getNumberEnv("REQUEST_BODY_LIMIT_KB", 256),
  loginRateLimitMaxRequests: getNumberEnv("LOGIN_RATE_LIMIT_MAX_REQUESTS", 5),
  loginRateLimitWindowMinutes: getNumberEnv("LOGIN_RATE_LIMIT_WINDOW_MINUTES", 15),
  writeRateLimitMaxRequests: getNumberEnv("WRITE_RATE_LIMIT_MAX_REQUESTS", 60),
  writeRateLimitWindowMinutes: getNumberEnv("WRITE_RATE_LIMIT_WINDOW_MINUTES", 1),
  defaultAdmin: {
    name: process.env.DEFAULT_ADMIN_NAME || "Finance Admin",
    email: process.env.DEFAULT_ADMIN_EMAIL || "admin@finance.local",
    password: process.env.DEFAULT_ADMIN_PASSWORD || "Admin@123"
  }
};
