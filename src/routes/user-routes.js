const { readJsonBody, sendJson } = require("../lib/http");
const {
  validateUserCreateInput,
  validateUserUpdateInput
} = require("../lib/validators");
const {
  listUsers,
  createUser,
  updateUser,
  deleteUser,
  getUserById,
  toUserResponse
} = require("../services/user-service");
const { recordAuditLog } = require("../services/audit-service");
const { ROLES } = require("../constants");

function registerUserRoutes(router, auth, { db, config, rateLimiters }) {
  const writeLimiter = rateLimiters.write;

  router.get("/api/users", auth.requireAuth, auth.requireRoles(ROLES.ADMIN), async (ctx) => {
    const users = listUsers(db);
    sendJson(ctx.res, 200, {
      items: users,
      totalItems: users.length
    });
  });

  router.get("/api/users/:id", auth.requireAuth, auth.requireRoles(ROLES.ADMIN), async (ctx) => {
    const user = getUserById(db, ctx.params.id);
    sendJson(ctx.res, 200, {
      user: toUserResponse(user)
    });
  });

  router.post(
    "/api/users",
    auth.requireAuth,
    auth.requireRoles(ROLES.ADMIN),
    writeLimiter,
    async (ctx) => {
      const body = await readJsonBody(ctx.req, config.requestBodyLimitKb);
      const input = validateUserCreateInput(body);
      const createdUser = createUser(db, input);
      recordAuditLog(db, {
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        actorRole: ctx.user.role,
        action: "create",
        resourceType: "user",
        resourceId: createdUser.id,
        details: {
          name: createdUser.name,
          email: createdUser.email,
          role: createdUser.role,
          status: createdUser.status
        }
      });
      sendJson(ctx.res, 201, { user: createdUser });
    }
  );

  router.patch(
    "/api/users/:id",
    auth.requireAuth,
    auth.requireRoles(ROLES.ADMIN),
    writeLimiter,
    async (ctx) => {
      const body = await readJsonBody(ctx.req, config.requestBodyLimitKb);
      const input = validateUserUpdateInput(body);
      const updatedUser = updateUser(db, ctx.params.id, input);
      recordAuditLog(db, {
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        actorRole: ctx.user.role,
        action: "update",
        resourceType: "user",
        resourceId: updatedUser.id,
        details: {
          updatedFields: Object.keys(input)
        }
      });
      sendJson(ctx.res, 200, { user: updatedUser });
    }
  );

  router.delete(
    "/api/users/:id",
    auth.requireAuth,
    auth.requireRoles(ROLES.ADMIN),
    writeLimiter,
    async (ctx) => {
      const deletedUser = deleteUser(db, ctx.params.id, ctx.user.id);
      recordAuditLog(db, {
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        actorRole: ctx.user.role,
        action: "delete",
        resourceType: "user",
        resourceId: deletedUser.id,
        details: {
          email: deletedUser.email,
          role: deletedUser.role,
          status: deletedUser.status
        }
      });
      sendJson(ctx.res, 200, {
        message: "User deleted successfully",
        user: deletedUser
      });
    }
  );
}

module.exports = {
  registerUserRoutes
};
