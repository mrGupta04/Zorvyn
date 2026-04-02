const { randomUUID } = require("node:crypto");

function parseDetails(detailsJson) {
  if (!detailsJson) {
    return null;
  }

  try {
    return JSON.parse(detailsJson);
  } catch {
    return null;
  }
}

function recordAuditLog(db, auditEvent) {
  const now = new Date().toISOString();
  const detailsJson = auditEvent.details ? JSON.stringify(auditEvent.details) : null;

  db.prepare(
    `
      INSERT INTO audit_logs
      (id, actor_user_id, actor_email, actor_role, action, resource_type, resource_id, details_json, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
  ).run(
    randomUUID(),
    auditEvent.actorUserId,
    auditEvent.actorEmail,
    auditEvent.actorRole,
    auditEvent.action,
    auditEvent.resourceType,
    auditEvent.resourceId,
    detailsJson,
    now
  );
}

function listAuditLogs(db, filters) {
  const whereClauses = ["1=1"];
  const params = [];

  if (filters.action) {
    whereClauses.push("action = ?");
    params.push(filters.action);
  }
  if (filters.resourceType) {
    whereClauses.push("resource_type = ?");
    params.push(filters.resourceType);
  }
  if (filters.actorUserId) {
    whereClauses.push("actor_user_id = ?");
    params.push(filters.actorUserId);
  }

  const whereSql = whereClauses.join(" AND ");
  const countRow = db
    .prepare(`SELECT COUNT(*) AS total FROM audit_logs WHERE ${whereSql}`)
    .get(...params);

  const offset = (filters.page - 1) * filters.pageSize;
  const rows = db
    .prepare(
      `
        SELECT *
        FROM audit_logs
        WHERE ${whereSql}
        ORDER BY created_at DESC
        LIMIT ? OFFSET ?
      `
    )
    .all(...params, filters.pageSize, offset);

  return {
    items: rows.map((row) => ({
      id: row.id,
      actorUserId: row.actor_user_id,
      actorEmail: row.actor_email,
      actorRole: row.actor_role,
      action: row.action,
      resourceType: row.resource_type,
      resourceId: row.resource_id,
      details: parseDetails(row.details_json),
      createdAt: row.created_at
    })),
    page: filters.page,
    pageSize: filters.pageSize,
    totalItems: countRow.total,
    totalPages: Math.max(1, Math.ceil(countRow.total / filters.pageSize))
  };
}

module.exports = {
  recordAuditLog,
  listAuditLogs
};
