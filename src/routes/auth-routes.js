const { readJsonBody, sendJson } = require("../lib/http");
const { issueToken } = require("../lib/tokens");
const { verifyPassword } = require("../lib/passwords");
const { AppError } = require("../lib/errors");
const { USER_STATUS } = require("../constants");
const { validateLoginInput } = require("../lib/validators");

function registerAuthRoutes(router, { db, config, rateLimiters }) {
  router.post("/api/auth/login", rateLimiters.login, async (ctx) => {
    const body = await readJsonBody(ctx.req, config.requestBodyLimitKb);
    const input = validateLoginInput(body);

    const user = db
      .prepare("SELECT * FROM users WHERE email = ?")
      .get(input.email);

    if (!user) {
      throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
    }

    if (user.status !== USER_STATUS.ACTIVE) {
      throw new AppError(403, "USER_INACTIVE", "User account is inactive");
    }

    const isPasswordValid = verifyPassword(input.password, user.password_hash, user.password_salt);
    if (!isPasswordValid) {
      throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
    }

    const token = issueToken(
      {
        sub: user.id,
        role: user.role,
        email: user.email
      },
      config.tokenSecret,
      config.tokenTtlHours
    );

    sendJson(ctx.res, 200, {
      token,
      expiresInHours: config.tokenTtlHours,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status
      }
    });
  });
}

module.exports = {
  registerAuthRoutes
};
