const { randomUUID } = require("node:crypto");
const { AppError } = require("../lib/errors");

function toRecordResponse(row) {
  return {
    id: row.id,
    amount: Number(row.amount),
    type: row.type,
    category: row.category,
    date: row.record_date,
    notes: row.notes,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function getRecordById(db, recordId) {
  const record = db
    .prepare("SELECT * FROM financial_records WHERE id = ? AND deleted_at IS NULL")
    .get(recordId);

  if (!record) {
    throw new AppError(404, "RECORD_NOT_FOUND", "Financial record was not found");
  }

  return record;
}

function createRecord(db, input, actorUserId) {
  const recordId = randomUUID();
  const now = new Date().toISOString();

  db.prepare(
    `
      INSERT INTO financial_records
      (id, amount, type, category, record_date, notes, created_by, created_at, updated_at, deleted_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
    `
  ).run(
    recordId,
    input.amount,
    input.type,
    input.category,
    input.date,
    input.notes,
    actorUserId,
    now,
    now
  );

  return toRecordResponse(getRecordById(db, recordId));
}

function listRecords(db, filters) {
  const whereClauses = ["deleted_at IS NULL"];
  const params = [];

  if (filters.type) {
    whereClauses.push("type = ?");
    params.push(filters.type);
  }
  if (filters.category) {
    whereClauses.push("category = ?");
    params.push(filters.category);
  }
  if (filters.fromDate) {
    whereClauses.push("record_date >= ?");
    params.push(filters.fromDate);
  }
  if (filters.toDate) {
    whereClauses.push("record_date <= ?");
    params.push(filters.toDate);
  }
  if (filters.minAmount !== undefined) {
    whereClauses.push("amount >= ?");
    params.push(filters.minAmount);
  }
  if (filters.maxAmount !== undefined) {
    whereClauses.push("amount <= ?");
    params.push(filters.maxAmount);
  }
  if (filters.search) {
    whereClauses.push(
      "(LOWER(category) LIKE ? OR LOWER(COALESCE(notes, '')) LIKE ? OR LOWER(type) LIKE ?)"
    );
    const pattern = `%${String(filters.search).toLowerCase()}%`;
    params.push(pattern, pattern, pattern);
  }

  const whereSql = whereClauses.join(" AND ");
  const sortSql = buildRecordSortSql(filters.sortBy, filters.sortOrder);
  const countRow = db
    .prepare(`SELECT COUNT(*) AS total FROM financial_records WHERE ${whereSql}`)
    .get(...params);

  const offset = (filters.page - 1) * filters.pageSize;
  const rows = db
    .prepare(
      `
        SELECT *
        FROM financial_records
        WHERE ${whereSql}
        ORDER BY ${sortSql}
        LIMIT ? OFFSET ?
      `
    )
    .all(...params, filters.pageSize, offset);

  return {
    items: rows.map(toRecordResponse),
    page: filters.page,
    pageSize: filters.pageSize,
    totalItems: countRow.total,
    totalPages: Math.max(1, Math.ceil(countRow.total / filters.pageSize)),
    search: filters.search || null,
    sortBy: filters.sortBy,
    sortOrder: filters.sortOrder
  };
}

function buildRecordSortSql(sortBy, sortOrder) {
  const direction = sortOrder === "asc" ? "ASC" : "DESC";
  const tieBreaker = "created_at DESC";

  switch (sortBy) {
    case "amount":
      return `amount ${direction}, record_date DESC, ${tieBreaker}`;
    case "category":
      return `category ${direction}, record_date DESC, ${tieBreaker}`;
    case "type":
      return `type ${direction}, record_date DESC, ${tieBreaker}`;
    case "createdAt":
      return `created_at ${direction}`;
    case "date":
    default:
      return `record_date ${direction}, ${tieBreaker}`;
  }
}

function updateRecord(db, recordId, input) {
  getRecordById(db, recordId);

  const updates = [];
  const params = [];

  if (input.amount !== undefined) {
    updates.push("amount = ?");
    params.push(input.amount);
  }
  if (input.type !== undefined) {
    updates.push("type = ?");
    params.push(input.type);
  }
  if (input.category !== undefined) {
    updates.push("category = ?");
    params.push(input.category);
  }
  if (input.date !== undefined) {
    updates.push("record_date = ?");
    params.push(input.date);
  }
  if (input.notes !== undefined) {
    updates.push("notes = ?");
    params.push(input.notes);
  }

  updates.push("updated_at = ?");
  params.push(new Date().toISOString());
  params.push(recordId);

  db.prepare(
    `
      UPDATE financial_records
      SET ${updates.join(", ")}
      WHERE id = ? AND deleted_at IS NULL
    `
  ).run(...params);

  return toRecordResponse(getRecordById(db, recordId));
}

function deleteRecord(db, recordId) {
  getRecordById(db, recordId);

  db.prepare(
    `
      UPDATE financial_records
      SET deleted_at = ?, updated_at = ?
      WHERE id = ? AND deleted_at IS NULL
    `
  ).run(new Date().toISOString(), new Date().toISOString(), recordId);
}

module.exports = {
  toRecordResponse,
  getRecordById,
  createRecord,
  listRecords,
  updateRecord,
  deleteRecord
};
