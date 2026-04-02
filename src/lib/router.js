function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function compilePath(pathPattern) {
  if (pathPattern === "/") {
    return {
      regex: /^\/$/,
      paramNames: []
    };
  }

  const paramNames = [];
  const parts = pathPattern.split("/").filter(Boolean);
  const regexParts = parts.map((part) => {
    if (part.startsWith(":")) {
      paramNames.push(part.slice(1));
      return "([^/]+)";
    }

    return escapeRegex(part);
  });

  const regex = new RegExp(`^/${regexParts.join("/")}/?$`);
  return { regex, paramNames };
}

async function runHandlers(handlers, ctx) {
  let index = -1;

  async function dispatch(nextIndex) {
    if (nextIndex <= index) {
      throw new Error("next() called multiple times");
    }

    index = nextIndex;
    const handler = handlers[nextIndex];
    if (!handler) {
      return;
    }

    await handler(ctx, () => dispatch(nextIndex + 1));
  }

  await dispatch(0);
}

class Router {
  constructor() {
    this.routes = [];
  }

  register(method, pathPattern, ...handlers) {
    const { regex, paramNames } = compilePath(pathPattern);
    this.routes.push({
      method: method.toUpperCase(),
      pathPattern,
      regex,
      paramNames,
      handlers
    });
  }

  get(pathPattern, ...handlers) {
    this.register("GET", pathPattern, ...handlers);
  }

  post(pathPattern, ...handlers) {
    this.register("POST", pathPattern, ...handlers);
  }

  patch(pathPattern, ...handlers) {
    this.register("PATCH", pathPattern, ...handlers);
  }

  delete(pathPattern, ...handlers) {
    this.register("DELETE", pathPattern, ...handlers);
  }

  async handle(req, res, baseContext = {}) {
    const method = req.method.toUpperCase();
    const parsedUrl = new URL(req.url, "http://localhost");
    const pathname = parsedUrl.pathname;

    const route = this.routes.find((candidate) => {
      if (candidate.method !== method) {
        return false;
      }

      return candidate.regex.test(pathname);
    });

    if (!route) {
      return false;
    }

    const match = pathname.match(route.regex);
    const params = {};
    if (match) {
      route.paramNames.forEach((name, index) => {
        params[name] = decodeURIComponent(match[index + 1]);
      });
    }

    const query = {};
    for (const [key, value] of parsedUrl.searchParams.entries()) {
      query[key] = value;
    }

    const ctx = {
      ...baseContext,
      req,
      res,
      params,
      query
    };

    await runHandlers(route.handlers, ctx);
    return true;
  }
}

module.exports = {
  Router
};
