const { AppError } = require("../lib/errors");
const { getBearerToken } = require("../lib/http");
const { verifyToken } = require("../lib/tokens");
const { USER_STATUS } = require("../constants");

function requireAuth({ db, config }) {
  return async function authMiddleware(ctx, next) {
    const token = getBearerToken(ctx.req);
    if (!token) {
      throw new AppError(401, "UNAUTHORIZED", "Missing Bearer token");
    }

    const tokenPayload = verifyToken(token, config.tokenSecret);
    const user = db
      .prepare("SELECT * FROM users WHERE id = ?")
      .get(tokenPayload.sub);

    if (!user) {
      throw new AppError(401, "UNAUTHORIZED", "User linked to this token no longer exists");
    }

    if (user.status !== USER_STATUS.ACTIVE) {
      throw new AppError(403, "USER_INACTIVE", "User account is inactive");
    }

    ctx.user = {
      id: user.id,
      email: user.email,
      role: user.role,
      status: user.status,
      name: user.name
    };

    await next();
  };
}

function requireRoles(...allowedRoles) {
  return async function roleMiddleware(ctx, next) {
    if (!ctx.user) {
      throw new AppError(500, "AUTH_PIPELINE_ERROR", "User context missing before role check");
    }

    if (!allowedRoles.includes(ctx.user.role)) {
      throw new AppError(
        403,
        "FORBIDDEN",
        `Role '${ctx.user.role}' is not allowed to perform this action`
      );
    }

    await next();
  };
}

module.exports = {
  requireAuth,
  requireRoles
};
