const {
  ROLE_VALUES,
  USER_STATUS_VALUES,
  RECORD_TYPE_VALUES
} = require("../constants");
const { AppError } = require("./errors");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const RECORD_SORT_BY_VALUES = ["date", "amount", "category", "type", "createdAt"];
const SORT_ORDER_VALUES = ["asc", "desc"];
const AUDIT_ACTION_VALUES = ["create", "update", "delete"];
const AUDIT_RESOURCE_VALUES = ["user", "record"];

function isObject(value) {
  return value && typeof value === "object" && !Array.isArray(value);
}

function assertObject(value, message = "Request body must be a JSON object") {
  if (!isObject(value)) {
    throw new AppError(400, "VALIDATION_ERROR", message);
  }
}

function normalizeEmail(email) {
  return String(email).trim().toLowerCase();
}

function validateEmail(email, fieldName = "email") {
  const normalized = normalizeEmail(email);
  if (!EMAIL_REGEX.test(normalized)) {
    throw new AppError(400, "VALIDATION_ERROR", `${fieldName} must be a valid email address`);
  }
  return normalized;
}

function validateString(value, fieldName, minLength = 1, maxLength = 255) {
  if (typeof value !== "string") {
    throw new AppError(400, "VALIDATION_ERROR", `${fieldName} must be a string`);
  }

  const trimmed = value.trim();
  if (trimmed.length < minLength || trimmed.length > maxLength) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      `${fieldName} length must be between ${minLength} and ${maxLength} characters`
    );
  }

  return trimmed;
}

function validateEnum(value, allowedValues, fieldName) {
  if (!allowedValues.includes(value)) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      `${fieldName} must be one of: ${allowedValues.join(", ")}`
    );
  }

  return value;
}

function validateBoolean(value, fieldName) {
  if (typeof value !== "boolean") {
    throw new AppError(400, "VALIDATION_ERROR", `${fieldName} must be a boolean`);
  }

  return value;
}

function validatePositiveNumber(value, fieldName) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new AppError(400, "VALIDATION_ERROR", `${fieldName} must be a number greater than 0`);
  }

  return Number(parsed.toFixed(2));
}

function validateDateString(value, fieldName = "date") {
  if (typeof value !== "string" || !DATE_REGEX.test(value.trim())) {
    throw new AppError(400, "VALIDATION_ERROR", `${fieldName} must be in YYYY-MM-DD format`);
  }

  const trimmed = value.trim();
  const parsed = new Date(`${trimmed}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== trimmed) {
    throw new AppError(400, "VALIDATION_ERROR", `${fieldName} is not a valid calendar date`);
  }

  return trimmed;
}

function validateOptionalDateString(value, fieldName) {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }
  return validateDateString(value, fieldName);
}

function validatePagination(pageRaw, pageSizeRaw) {
  const page = pageRaw === undefined ? 1 : Number(pageRaw);
  const pageSize = pageSizeRaw === undefined ? 20 : Number(pageSizeRaw);

  if (!Number.isInteger(page) || page <= 0) {
    throw new AppError(400, "VALIDATION_ERROR", "page must be a positive integer");
  }
  if (!Number.isInteger(pageSize) || pageSize <= 0 || pageSize > 100) {
    throw new AppError(400, "VALIDATION_ERROR", "pageSize must be an integer between 1 and 100");
  }

  return { page, pageSize };
}

function validateUserCreateInput(input) {
  assertObject(input);
  const name = validateString(input.name, "name", 2, 100);
  const email = validateEmail(input.email);
  const password = validateString(input.password, "password", 8, 128);
  const role = validateEnum(input.role, ROLE_VALUES, "role");
  const status = input.status
    ? validateEnum(input.status, USER_STATUS_VALUES, "status")
    : "active";

  return { name, email, password, role, status };
}

function validateUserUpdateInput(input) {
  assertObject(input);

  const allowedKeys = ["name", "email", "password", "role", "status"];
  const providedKeys = Object.keys(input);

  if (providedKeys.length === 0) {
    throw new AppError(400, "VALIDATION_ERROR", "At least one field must be provided");
  }

  const unexpectedKey = providedKeys.find((key) => !allowedKeys.includes(key));
  if (unexpectedKey) {
    throw new AppError(400, "VALIDATION_ERROR", `Unexpected field: ${unexpectedKey}`);
  }

  const output = {};
  if (input.name !== undefined) {
    output.name = validateString(input.name, "name", 2, 100);
  }
  if (input.email !== undefined) {
    output.email = validateEmail(input.email);
  }
  if (input.password !== undefined) {
    output.password = validateString(input.password, "password", 8, 128);
  }
  if (input.role !== undefined) {
    output.role = validateEnum(input.role, ROLE_VALUES, "role");
  }
  if (input.status !== undefined) {
    output.status = validateEnum(input.status, USER_STATUS_VALUES, "status");
  }

  return output;
}

function validateLoginInput(input) {
  assertObject(input);
  const email = validateEmail(input.email);
  const password = validateString(input.password, "password", 1, 128);
  return { email, password };
}

function validateRecordCreateInput(input) {
  assertObject(input);
  const amount = validatePositiveNumber(input.amount, "amount");
  const type = validateEnum(input.type, RECORD_TYPE_VALUES, "type");
  const category = validateString(input.category, "category", 2, 100);
  const date = validateDateString(input.date, "date");
  const notes =
    input.notes === undefined || input.notes === null || input.notes === ""
      ? null
      : validateString(input.notes, "notes", 1, 500);

  return { amount, type, category, date, notes };
}

function validateRecordUpdateInput(input) {
  assertObject(input);
  const allowedKeys = ["amount", "type", "category", "date", "notes"];
  const providedKeys = Object.keys(input);

  if (providedKeys.length === 0) {
    throw new AppError(400, "VALIDATION_ERROR", "At least one field must be provided");
  }

  const unexpectedKey = providedKeys.find((key) => !allowedKeys.includes(key));
  if (unexpectedKey) {
    throw new AppError(400, "VALIDATION_ERROR", `Unexpected field: ${unexpectedKey}`);
  }

  const output = {};
  if (input.amount !== undefined) {
    output.amount = validatePositiveNumber(input.amount, "amount");
  }
  if (input.type !== undefined) {
    output.type = validateEnum(input.type, RECORD_TYPE_VALUES, "type");
  }
  if (input.category !== undefined) {
    output.category = validateString(input.category, "category", 2, 100);
  }
  if (input.date !== undefined) {
    output.date = validateDateString(input.date, "date");
  }
  if (input.notes !== undefined) {
    output.notes =
      input.notes === null || input.notes === ""
        ? null
        : validateString(input.notes, "notes", 1, 500);
  }

  return output;
}

function validateRecordFilters(query) {
  const type = query.type ? validateEnum(query.type, RECORD_TYPE_VALUES, "type") : undefined;
  const category = query.category ? validateString(query.category, "category", 1, 100) : undefined;
  const search = query.search ? validateString(query.search, "search", 1, 100) : undefined;
  const fromDate = validateOptionalDateString(query.fromDate, "fromDate");
  const toDate = validateOptionalDateString(query.toDate, "toDate");
  const minAmount = query.minAmount !== undefined ? validatePositiveNumber(query.minAmount, "minAmount") : undefined;
  const maxAmount = query.maxAmount !== undefined ? validatePositiveNumber(query.maxAmount, "maxAmount") : undefined;
  const sortBy = query.sortBy
    ? validateEnum(query.sortBy, RECORD_SORT_BY_VALUES, "sortBy")
    : "date";
  const sortOrder = query.sortOrder
    ? validateEnum(String(query.sortOrder).toLowerCase(), SORT_ORDER_VALUES, "sortOrder")
    : "desc";
  const { page, pageSize } = validatePagination(query.page, query.pageSize);

  if (minAmount !== undefined && maxAmount !== undefined && minAmount > maxAmount) {
    throw new AppError(400, "VALIDATION_ERROR", "minAmount cannot be greater than maxAmount");
  }

  if (fromDate && toDate && fromDate > toDate) {
    throw new AppError(400, "VALIDATION_ERROR", "fromDate cannot be greater than toDate");
  }

  return {
    type,
    category,
    search,
    fromDate,
    toDate,
    minAmount,
    maxAmount,
    sortBy,
    sortOrder,
    page,
    pageSize
  };
}

function validateAuditFilters(query) {
  const action = query.action
    ? validateEnum(query.action, AUDIT_ACTION_VALUES, "action")
    : undefined;
  const resourceType = query.resourceType
    ? validateEnum(query.resourceType, AUDIT_RESOURCE_VALUES, "resourceType")
    : undefined;
  const actorUserId = query.actorUserId
    ? validateString(query.actorUserId, "actorUserId", 1, 100)
    : undefined;
  const { page, pageSize } = validatePagination(query.page, query.pageSize);

  return {
    action,
    resourceType,
    actorUserId,
    page,
    pageSize
  };
}

function validateDashboardFilters(query) {
  const fromDate = validateOptionalDateString(query.fromDate, "fromDate");
  const toDate = validateOptionalDateString(query.toDate, "toDate");
  const trendMonthsRaw = query.trendMonths === undefined ? 6 : Number(query.trendMonths);
  const recentLimitRaw = query.recentLimit === undefined ? 10 : Number(query.recentLimit);

  if (!Number.isInteger(trendMonthsRaw) || trendMonthsRaw < 1 || trendMonthsRaw > 24) {
    throw new AppError(400, "VALIDATION_ERROR", "trendMonths must be an integer between 1 and 24");
  }

  if (!Number.isInteger(recentLimitRaw) || recentLimitRaw < 1 || recentLimitRaw > 50) {
    throw new AppError(400, "VALIDATION_ERROR", "recentLimit must be an integer between 1 and 50");
  }

  if (fromDate && toDate && fromDate > toDate) {
    throw new AppError(400, "VALIDATION_ERROR", "fromDate cannot be greater than toDate");
  }

  return {
    fromDate,
    toDate,
    trendMonths: trendMonthsRaw,
    recentLimit: recentLimitRaw
  };
}

module.exports = {
  validateUserCreateInput,
  validateUserUpdateInput,
  validateLoginInput,
  validateRecordCreateInput,
  validateRecordUpdateInput,
  validateRecordFilters,
  validateAuditFilters,
  validateDashboardFilters,
  validateBoolean,
  validateString
};
