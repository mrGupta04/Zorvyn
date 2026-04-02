const { randomUUID } = require("node:crypto");
const { AppError } = require("../lib/errors");
const { hashPassword } = require("../lib/passwords");

function toUserResponse(userRow) {
  return {
    id: userRow.id,
    name: userRow.name,
    email: userRow.email,
    role: userRow.role,
    status: userRow.status,
    createdAt: userRow.created_at,
    updatedAt: userRow.updated_at
  };
}

function getUserById(db, userId) {
  const user = db
    .prepare("SELECT * FROM users WHERE id = ?")
    .get(userId);

  if (!user) {
    throw new AppError(404, "USER_NOT_FOUND", "User was not found");
  }

  return user;
}

function getUserByEmail(db, email) {
  return db
    .prepare("SELECT * FROM users WHERE email = ?")
    .get(email);
}

function listUsers(db) {
  const users = db
    .prepare("SELECT * FROM users ORDER BY created_at DESC")
    .all();

  return users.map(toUserResponse);
}

function createUser(db, input) {
  const existingUser = getUserByEmail(db, input.email);
  if (existingUser) {
    throw new AppError(409, "EMAIL_IN_USE", "A user with this email already exists");
  }

  const now = new Date().toISOString();
  const userId = randomUUID();
  const { passwordHash, salt } = hashPassword(input.password);

  db.prepare(
    `
      INSERT INTO users (id, name, email, password_hash, password_salt, role, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
  ).run(
    userId,
    input.name,
    input.email,
    passwordHash,
    salt,
    input.role,
    input.status,
    now,
    now
  );

  return toUserResponse(getUserById(db, userId));
}

function updateUser(db, userId, input) {
  const existingUser = getUserById(db, userId);
  const updates = [];
  const params = [];

  if (input.name !== undefined) {
    updates.push("name = ?");
    params.push(input.name);
  }

  if (input.email !== undefined) {
    const emailOwner = getUserByEmail(db, input.email);
    if (emailOwner && emailOwner.id !== userId) {
      throw new AppError(409, "EMAIL_IN_USE", "A user with this email already exists");
    }

    updates.push("email = ?");
    params.push(input.email);
  }

  if (input.role !== undefined) {
    updates.push("role = ?");
    params.push(input.role);
  }

  if (input.status !== undefined) {
    updates.push("status = ?");
    params.push(input.status);
  }

  if (input.password !== undefined) {
    const { passwordHash, salt } = hashPassword(input.password);
    updates.push("password_hash = ?");
    params.push(passwordHash);
    updates.push("password_salt = ?");
    params.push(salt);
  }

  if (updates.length === 0) {
    return toUserResponse(existingUser);
  }

  updates.push("updated_at = ?");
  params.push(new Date().toISOString());
  params.push(userId);

  db.prepare(
    `
      UPDATE users
      SET ${updates.join(", ")}
      WHERE id = ?
    `
  ).run(...params);

  return toUserResponse(getUserById(db, userId));
}

function deleteUser(db, userId, actorUserId) {
  const targetUser = getUserById(db, userId);

  if (targetUser.id === actorUserId) {
    throw new AppError(
      400,
      "SELF_DELETE_NOT_ALLOWED",
      "You cannot delete your own account"
    );
  }

  const recordsCount = db
    .prepare("SELECT COUNT(*) AS total FROM financial_records WHERE created_by = ?")
    .get(userId).total;

  if (recordsCount > 0) {
    throw new AppError(
      409,
      "USER_HAS_RECORDS",
      "User cannot be deleted because financial records reference this user. Set status to inactive instead."
    );
  }

  db.prepare("DELETE FROM users WHERE id = ?").run(userId);

  return toUserResponse(targetUser);
}

module.exports = {
  toUserResponse,
  getUserById,
  getUserByEmail,
  listUsers,
  createUser,
  updateUser,
  deleteUser
};
