const http = require("node:http");
const config = require("./config");
const { initDatabase } = require("./db");
const { Router } = require("./lib/router");
const { AppError, isAppError } = require("./lib/errors");
const { sendError, sendJson } = require("./lib/http");
const { requireAuth, requireRoles } = require("./middleware/auth");
const { createRateLimiter, getClientIp } = require("./middleware/rate-limit");
const { registerAuthRoutes } = require("./routes/auth-routes");
const { registerUserRoutes } = require("./routes/user-routes");
const { registerRecordRoutes } = require("./routes/record-routes");
const { registerDashboardRoutes } = require("./routes/dashboard-routes");
const { registerAuditRoutes } = require("./routes/audit-routes");

function createApp(customConfig = config) {
  const db = initDatabase(customConfig);
  const router = new Router();

  const auth = {
    requireAuth: requireAuth({ db, config: customConfig }),
    requireRoles
  };
  const rateLimiters = {
    login: createRateLimiter({
      scope: "login",
      maxRequests: customConfig.loginRateLimitMaxRequests,
      windowMs: customConfig.loginRateLimitWindowMinutes * 60 * 1000,
      keyGenerator: (ctx) => getClientIp(ctx.req)
    }),
    write: createRateLimiter({
      scope: "write",
      maxRequests: customConfig.writeRateLimitMaxRequests,
      windowMs: customConfig.writeRateLimitWindowMinutes * 60 * 1000,
      keyGenerator: (ctx) => (ctx.user?.id ? `user:${ctx.user.id}` : `ip:${getClientIp(ctx.req)}`)
    })
  };

  router.get("/health", async (ctx) => {
    sendJson(ctx.res, 200, {
      status: "ok",
      timestamp: new Date().toISOString()
    });
  });

  registerAuthRoutes(router, { db, config: customConfig, rateLimiters });
  registerUserRoutes(router, auth, { db, config: customConfig, rateLimiters });
  registerRecordRoutes(router, auth, { db, config: customConfig, rateLimiters });
  registerDashboardRoutes(router, auth, { db });
  registerAuditRoutes(router, auth, { db });

  const server = http.createServer(async (req, res) => {
    try {
      const handled = await router.handle(req, res, {
        config: customConfig,
        db
      });

      if (!handled) {
        sendError(res, 404, "NOT_FOUND", `No route found for ${req.method} ${req.url}`);
      }
    } catch (error) {
      if (isAppError(error)) {
        sendError(res, error.statusCode, error.code, error.message, error.details);
        return;
      }

      if (error instanceof SyntaxError) {
        sendError(res, 400, "INVALID_JSON", "Request body is not valid JSON");
        return;
      }

      sendError(
        res,
        500,
        "INTERNAL_SERVER_ERROR",
        "Something went wrong while processing the request"
      );
      console.error(error);
    }
  });

  return {
    server,
    db,
    close: () => {
      db.close();
      server.close();
    }
  };
}

module.exports = {
  createApp
};
