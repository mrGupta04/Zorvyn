const { sendJson } = require("../lib/http");
const { validateDashboardFilters } = require("../lib/validators");
const { getDashboardSummary } = require("../services/dashboard-service");
const { ROLES } = require("../constants");

function registerDashboardRoutes(router, auth, { db }) {
  router.get(
    "/api/dashboard/summary",
    auth.requireAuth,
    auth.requireRoles(ROLES.VIEWER, ROLES.ANALYST, ROLES.ADMIN),
    async (ctx) => {
      const filters = validateDashboardFilters(ctx.query);
      const summary = getDashboardSummary(db, filters);
      sendJson(ctx.res, 200, summary);
    }
  );
}

module.exports = {
  registerDashboardRoutes
};
