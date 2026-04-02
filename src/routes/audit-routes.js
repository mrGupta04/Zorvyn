const { sendJson } = require("../lib/http");
const { validateAuditFilters } = require("../lib/validators");
const { listAuditLogs } = require("../services/audit-service");
const { ROLES } = require("../constants");

function registerAuditRoutes(router, auth, { db }) {
  router.get("/api/audit-logs", auth.requireAuth, auth.requireRoles(ROLES.ADMIN), async (ctx) => {
    const filters = validateAuditFilters(ctx.query);
    const result = listAuditLogs(db, filters);
    sendJson(ctx.res, 200, result);
  });
}

module.exports = {
  registerAuditRoutes
};
