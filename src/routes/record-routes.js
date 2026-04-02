const { readJsonBody, sendJson } = require("../lib/http");
const {
  validateRecordCreateInput,
  validateRecordUpdateInput,
  validateRecordFilters
} = require("../lib/validators");
const {
  getRecordById,
  createRecord,
  listRecords,
  updateRecord,
  deleteRecord,
  toRecordResponse
} = require("../services/record-service");
const { recordAuditLog } = require("../services/audit-service");
const { ROLES } = require("../constants");

function registerRecordRoutes(router, auth, { db, config, rateLimiters }) {
  const canReadRecords = auth.requireRoles(ROLES.ANALYST, ROLES.ADMIN);
  const canWriteRecords = auth.requireRoles(ROLES.ADMIN);
  const writeLimiter = rateLimiters.write;

  router.get("/api/records", auth.requireAuth, canReadRecords, async (ctx) => {
    const filters = validateRecordFilters(ctx.query);
    const result = listRecords(db, filters);
    sendJson(ctx.res, 200, result);
  });

  router.get("/api/records/:id", auth.requireAuth, canReadRecords, async (ctx) => {
    const record = getRecordById(db, ctx.params.id);
    sendJson(ctx.res, 200, {
      record: toRecordResponse(record)
    });
  });

  router.post("/api/records", auth.requireAuth, canWriteRecords, writeLimiter, async (ctx) => {
    const body = await readJsonBody(ctx.req, config.requestBodyLimitKb);
    const input = validateRecordCreateInput(body);
    const record = createRecord(db, input, ctx.user.id);

    recordAuditLog(db, {
      actorUserId: ctx.user.id,
      actorEmail: ctx.user.email,
      actorRole: ctx.user.role,
      action: "create",
      resourceType: "record",
      resourceId: record.id,
      details: {
        amount: record.amount,
        type: record.type,
        category: record.category,
        date: record.date
      }
    });

    sendJson(ctx.res, 201, {
      record
    });
  });

  router.patch(
    "/api/records/:id",
    auth.requireAuth,
    canWriteRecords,
    writeLimiter,
    async (ctx) => {
      const body = await readJsonBody(ctx.req, config.requestBodyLimitKb);
      const input = validateRecordUpdateInput(body);
      const updated = updateRecord(db, ctx.params.id, input);

      recordAuditLog(db, {
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        actorRole: ctx.user.role,
        action: "update",
        resourceType: "record",
        resourceId: updated.id,
        details: {
          updatedFields: Object.keys(input)
        }
      });

      sendJson(ctx.res, 200, {
        record: updated
      });
    }
  );

  router.delete(
    "/api/records/:id",
    auth.requireAuth,
    canWriteRecords,
    writeLimiter,
    async (ctx) => {
      const existing = getRecordById(db, ctx.params.id);
      deleteRecord(db, ctx.params.id);

      recordAuditLog(db, {
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        actorRole: ctx.user.role,
        action: "delete",
        resourceType: "record",
        resourceId: existing.id,
        details: {
          amount: existing.amount,
          type: existing.type,
          category: existing.category,
          date: existing.record_date
        }
      });

      sendJson(ctx.res, 200, {
        message: "Record deleted successfully"
      });
    }
  );
}

module.exports = {
  registerRecordRoutes
};
