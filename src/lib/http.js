const { AppError } = require("./errors");

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body)
  });
  res.end(body);
}

function sendError(res, statusCode, code, message, details) {
  sendJson(res, statusCode, {
    error: {
      code,
      message,
      ...(details ? { details } : {})
    }
  });
}

async function readJsonBody(req, maxSizeKb) {
  const maxBytes = maxSizeKb * 1024;
  let body = "";
  let totalBytes = 0;

  for await (const chunk of req) {
    totalBytes += chunk.length;
    if (totalBytes > maxBytes) {
      throw new AppError(413, "PAYLOAD_TOO_LARGE", `Request body exceeds ${maxSizeKb}KB limit`);
    }

    body += chunk.toString("utf8");
  }

  if (!body.trim()) {
    return {};
  }

  try {
    return JSON.parse(body);
  } catch {
    throw new AppError(400, "INVALID_JSON", "Request body is not valid JSON");
  }
}

function getBearerToken(req) {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    return null;
  }

  const [scheme, token] = authHeader.split(" ");
  if (scheme !== "Bearer" || !token) {
    return null;
  }

  return token.trim();
}

module.exports = {
  sendJson,
  sendError,
  readJsonBody,
  getBearerToken
};
