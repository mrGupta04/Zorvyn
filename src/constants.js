const ROLES = Object.freeze({
  VIEWER: "viewer",
  ANALYST: "analyst",
  ADMIN: "admin"
});

const ROLE_VALUES = Object.freeze(Object.values(ROLES));

const USER_STATUS = Object.freeze({
  ACTIVE: "active",
  INACTIVE: "inactive"
});

const USER_STATUS_VALUES = Object.freeze(Object.values(USER_STATUS));

const RECORD_TYPES = Object.freeze({
  INCOME: "income",
  EXPENSE: "expense"
});

const RECORD_TYPE_VALUES = Object.freeze(Object.values(RECORD_TYPES));

module.exports = {
  ROLES,
  ROLE_VALUES,
  USER_STATUS,
  USER_STATUS_VALUES,
  RECORD_TYPES,
  RECORD_TYPE_VALUES
};
