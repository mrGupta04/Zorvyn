const test = require("node:test");
const assert = require("node:assert/strict");
const { createApp } = require("../src/app");

function createTestConfig(overrides = {}) {
  return {
    port: 0,
    dbFile: ":memory:",
    tokenSecret: "test-secret",
    tokenTtlHours: 4,
    requestBodyLimitKb: 256,
    loginRateLimitMaxRequests: 20,
    loginRateLimitWindowMinutes: 15,
    writeRateLimitMaxRequests: 100,
    writeRateLimitWindowMinutes: 1,
    defaultAdmin: {
      name: "Test Admin",
      email: "admin@finance.local",
      password: "Admin@123"
    },
    ...overrides
  };
}

async function bootstrapServer(configOverrides = {}) {
  const app = createApp(createTestConfig(configOverrides));
  await new Promise((resolve) => app.server.listen(0, resolve));
  const port = app.server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;

  async function request(path, options = {}) {
    const response = await fetch(`${baseUrl}${path}`, options);
    const data = await response.json().catch(() => ({}));
    return { response, data };
  }

  async function close() {
    await new Promise((resolve) => app.server.close(resolve));
    app.db.close();
  }

  return {
    app,
    request,
    close
  };
}

async function login(request, email, password) {
  const { response, data } = await request("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password })
  });
  assert.equal(response.status, 200);
  return data.token;
}

test("admin can create records and dashboard reflects totals", async () => {
  const server = await bootstrapServer();
  try {
    const adminToken = await login(server.request, "admin@finance.local", "Admin@123");

    const createIncome = await server.request("/api/records", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        amount: 3000,
        type: "income",
        category: "Salary",
        date: "2026-04-01"
      })
    });
    assert.equal(createIncome.response.status, 201);

    const createExpense = await server.request("/api/records", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        amount: 800,
        type: "expense",
        category: "Rent",
        date: "2026-04-01"
      })
    });
    assert.equal(createExpense.response.status, 201);

    const summary = await server.request("/api/dashboard/summary", {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(summary.response.status, 200);
    assert.equal(summary.data.totals.totalIncome, 3000);
    assert.equal(summary.data.totals.totalExpenses, 800);
    assert.equal(summary.data.totals.netBalance, 2200);
  } finally {
    await server.close();
  }
});

test("analyst cannot create records but can read records", async () => {
  const server = await bootstrapServer();
  try {
    const adminToken = await login(server.request, "admin@finance.local", "Admin@123");

    const createAnalyst = await server.request("/api/users", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        name: "Analyst User",
        email: "analyst@finance.local",
        password: "Analyst@123",
        role: "analyst",
        status: "active"
      })
    });
    assert.equal(createAnalyst.response.status, 201);

    const createRecordAsAdmin = await server.request("/api/records", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        amount: 200,
        type: "expense",
        category: "Utilities",
        date: "2026-04-02"
      })
    });
    assert.equal(createRecordAsAdmin.response.status, 201);

    const analystToken = await login(server.request, "analyst@finance.local", "Analyst@123");

    const createRecordAsAnalyst = await server.request("/api/records", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${analystToken}`
      },
      body: JSON.stringify({
        amount: 100,
        type: "expense",
        category: "Food",
        date: "2026-04-02"
      })
    });
    assert.equal(createRecordAsAnalyst.response.status, 403);

    const listRecordsAsAnalyst = await server.request("/api/records", {
      headers: { Authorization: `Bearer ${analystToken}` }
    });
    assert.equal(listRecordsAsAnalyst.response.status, 200);
    assert.equal(listRecordsAsAnalyst.data.totalItems, 1);
  } finally {
    await server.close();
  }
});

test("admin can delete a user without records", async () => {
  const server = await bootstrapServer();
  try {
    const adminToken = await login(server.request, "admin@finance.local", "Admin@123");

    const createViewer = await server.request("/api/users", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        name: "Viewer User",
        email: "viewer@finance.local",
        password: "Viewer@123",
        role: "viewer",
        status: "active"
      })
    });
    assert.equal(createViewer.response.status, 201);
    const viewerId = createViewer.data.user.id;

    const deleteViewer = await server.request(`/api/users/${viewerId}`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${adminToken}`
      }
    });
    assert.equal(deleteViewer.response.status, 200);

    const getDeletedUser = await server.request(`/api/users/${viewerId}`, {
      headers: {
        Authorization: `Bearer ${adminToken}`
      }
    });
    assert.equal(getDeletedUser.response.status, 404);
  } finally {
    await server.close();
  }
});

test("record listing supports search and sorting", async () => {
  const server = await bootstrapServer();
  try {
    const adminToken = await login(server.request, "admin@finance.local", "Admin@123");

    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`
    };

    const payloads = [
      { amount: 900, type: "expense", category: "Groceries", date: "2026-04-02", notes: "weekly shopping" },
      { amount: 3200, type: "income", category: "Salary", date: "2026-04-01", notes: "monthly salary" },
      { amount: 120, type: "expense", category: "Transport", date: "2026-04-03", notes: "cab rides" }
    ];

    for (const payload of payloads) {
      const createRes = await server.request("/api/records", {
        method: "POST",
        headers,
        body: JSON.stringify(payload)
      });
      assert.equal(createRes.response.status, 201);
    }

    const searchRes = await server.request("/api/records?search=shop", {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(searchRes.response.status, 200);
    assert.equal(searchRes.data.totalItems, 1);
    assert.equal(searchRes.data.items[0].category, "Groceries");

    const sortedRes = await server.request("/api/records?sortBy=amount&sortOrder=asc", {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.equal(sortedRes.response.status, 200);
    assert.equal(sortedRes.data.items[0].amount, 120);
    assert.equal(sortedRes.data.items[1].amount, 900);
    assert.equal(sortedRes.data.items[2].amount, 3200);
  } finally {
    await server.close();
  }
});

test("audit logs capture create update delete actions", async () => {
  const server = await bootstrapServer();
  try {
    const adminToken = await login(server.request, "admin@finance.local", "Admin@123");

    const createUserRes = await server.request("/api/users", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        name: "Log Target",
        email: "logs@finance.local",
        password: "Logs@1234",
        role: "viewer",
        status: "active"
      })
    });
    assert.equal(createUserRes.response.status, 201);
    const targetId = createUserRes.data.user.id;

    const updateUserRes = await server.request(`/api/users/${targetId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        status: "inactive"
      })
    });
    assert.equal(updateUserRes.response.status, 200);

    const deleteUserRes = await server.request(`/api/users/${targetId}`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${adminToken}`
      }
    });
    assert.equal(deleteUserRes.response.status, 200);

    const logsRes = await server.request("/api/audit-logs?resourceType=user&page=1&pageSize=50", {
      headers: {
        Authorization: `Bearer ${adminToken}`
      }
    });
    assert.equal(logsRes.response.status, 200);

    const actionsForTarget = logsRes.data.items
      .filter((item) => item.resourceId === targetId)
      .map((item) => item.action);

    assert.equal(actionsForTarget.includes("create"), true);
    assert.equal(actionsForTarget.includes("update"), true);
    assert.equal(actionsForTarget.includes("delete"), true);
  } finally {
    await server.close();
  }
});

test("login endpoint is rate limited", async () => {
  const server = await bootstrapServer({
    loginRateLimitMaxRequests: 2,
    loginRateLimitWindowMinutes: 10
  });
  try {
    const loginBody = JSON.stringify({
      email: "admin@finance.local",
      password: "wrong-password"
    });

    const first = await server.request("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: loginBody
    });
    assert.equal(first.response.status, 401);

    const second = await server.request("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: loginBody
    });
    assert.equal(second.response.status, 401);

    const third = await server.request("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: loginBody
    });
    assert.equal(third.response.status, 429);
    assert.equal(third.data.error.code, "RATE_LIMIT_EXCEEDED");
  } finally {
    await server.close();
  }
});

test("write endpoints are rate limited for authenticated user", async () => {
  const server = await bootstrapServer({
    writeRateLimitMaxRequests: 2,
    writeRateLimitWindowMinutes: 10
  });
  try {
    const adminToken = await login(server.request, "admin@finance.local", "Admin@123");

    const createUser = (email) =>
      server.request("/api/users", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`
        },
        body: JSON.stringify({
          name: "Rate Limited User",
          email,
          password: "Temp@1234",
          role: "viewer",
          status: "active"
        })
      });

    const first = await createUser("rl1@finance.local");
    assert.equal(first.response.status, 201);

    const second = await createUser("rl2@finance.local");
    assert.equal(second.response.status, 201);

    const third = await createUser("rl3@finance.local");
    assert.equal(third.response.status, 429);
    assert.equal(third.data.error.code, "RATE_LIMIT_EXCEEDED");
  } finally {
    await server.close();
  }
});
