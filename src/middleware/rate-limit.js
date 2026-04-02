const { AppError } = require("../lib/errors");

function getClientIp(req) {
  const forwardedFor = req.headers["x-forwarded-for"];
  if (typeof forwardedFor === "string" && forwardedFor.trim()) {
    return forwardedFor.split(",")[0].trim();
  }

  const realIp = req.headers["x-real-ip"];
  if (typeof realIp === "string" && realIp.trim()) {
    return realIp.trim();
  }

  return req.socket?.remoteAddress || "unknown";
}

function createRateLimiter({ scope, maxRequests, windowMs, keyGenerator }) {
  const counters = new Map();
  let requestCounter = 0;

  function cleanupExpired(now) {
    for (const [key, value] of counters.entries()) {
      if (now >= value.resetAt) {
        counters.delete(key);
      }
    }
  }

  return async function rateLimitMiddleware(ctx, next) {
    const now = Date.now();
    requestCounter += 1;
    if (requestCounter % 250 === 0) {
      cleanupExpired(now);
    }

    const identity = keyGenerator ? keyGenerator(ctx) : getClientIp(ctx.req);
    const key = `${scope}:${identity || "unknown"}`;
    let bucket = counters.get(key);

    if (!bucket || now >= bucket.resetAt) {
      bucket = {
        count: 0,
        resetAt: now + windowMs
      };
      counters.set(key, bucket);
    }

    bucket.count += 1;
    const remaining = Math.max(0, maxRequests - bucket.count);
    const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));

    ctx.res.setHeader("X-RateLimit-Limit", String(maxRequests));
    ctx.res.setHeader("X-RateLimit-Remaining", String(remaining));
    ctx.res.setHeader("X-RateLimit-Reset", String(Math.ceil(bucket.resetAt / 1000)));

    if (bucket.count > maxRequests) {
      ctx.res.setHeader("Retry-After", String(retryAfterSeconds));
      throw new AppError(429, "RATE_LIMIT_EXCEEDED", "Too many requests", {
        scope,
        retryAfterSeconds
      });
    }

    await next();
  };
}

module.exports = {
  createRateLimiter,
  getClientIp
};
