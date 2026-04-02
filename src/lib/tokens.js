const { createHmac, timingSafeEqual } = require("node:crypto");
const { AppError } = require("./errors");

function base64UrlEncode(value) {
  return Buffer.from(value).toString("base64url");
}

function base64UrlDecode(value) {
  return Buffer.from(value, "base64url").toString("utf8");
}

function createSignature(encodedPayload, secret) {
  return createHmac("sha256", secret).update(encodedPayload).digest("base64url");
}

function issueToken(payload, secret, ttlHours) {
  const expiresAt = Date.now() + ttlHours * 60 * 60 * 1000;
  const tokenPayload = {
    ...payload,
    exp: expiresAt
  };

  const encodedPayload = base64UrlEncode(JSON.stringify(tokenPayload));
  const signature = createSignature(encodedPayload, secret);
  return `${encodedPayload}.${signature}`;
}

function verifyToken(token, secret) {
  if (!token || typeof token !== "string") {
    throw new AppError(401, "UNAUTHORIZED", "Authentication token is missing");
  }

  const tokenParts = token.split(".");
  if (tokenParts.length !== 2) {
    throw new AppError(401, "INVALID_TOKEN", "Authentication token format is invalid");
  }

  const [encodedPayload, receivedSignature] = tokenParts;
  const expectedSignature = createSignature(encodedPayload, secret);

  const expectedBuffer = Buffer.from(expectedSignature);
  const receivedBuffer = Buffer.from(receivedSignature);

  if (expectedBuffer.length !== receivedBuffer.length || !timingSafeEqual(expectedBuffer, receivedBuffer)) {
    throw new AppError(401, "INVALID_TOKEN", "Authentication token signature is invalid");
  }

  let payload;
  try {
    payload = JSON.parse(base64UrlDecode(encodedPayload));
  } catch {
    throw new AppError(401, "INVALID_TOKEN", "Authentication token payload is invalid");
  }

  if (!payload.exp || Number(payload.exp) < Date.now()) {
    throw new AppError(401, "TOKEN_EXPIRED", "Authentication token has expired");
  }

  return payload;
}

module.exports = {
  issueToken,
  verifyToken
};
