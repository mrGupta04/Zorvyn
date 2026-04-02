const { randomBytes, scryptSync, timingSafeEqual } = require("node:crypto");

function hashPassword(password, salt = randomBytes(16).toString("hex")) {
  const passwordHash = scryptSync(password, salt, 64).toString("hex");
  return {
    salt,
    passwordHash
  };
}

function verifyPassword(password, passwordHash, salt) {
  const providedHash = scryptSync(password, salt, 64).toString("hex");

  const providedBuffer = Buffer.from(providedHash, "hex");
  const storedBuffer = Buffer.from(passwordHash, "hex");

  if (providedBuffer.length !== storedBuffer.length) {
    return false;
  }

  return timingSafeEqual(providedBuffer, storedBuffer);
}

module.exports = {
  hashPassword,
  verifyPassword
};
