function buildDateFilters(filters) {
  const whereClauses = ["deleted_at IS NULL"];
  const params = [];

  if (filters.fromDate) {
    whereClauses.push("record_date >= ?");
    params.push(filters.fromDate);
  }

  if (filters.toDate) {
    whereClauses.push("record_date <= ?");
    params.push(filters.toDate);
  }

  return {
    whereSql: whereClauses.join(" AND "),
    params
  };
}

function getDashboardSummary(db, filters) {
  const { whereSql, params } = buildDateFilters(filters);

  const totals = db
    .prepare(
      `
        SELECT
          COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS total_income,
          COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS total_expenses
        FROM financial_records
        WHERE ${whereSql}
      `
    )
    .get(...params);

  const categoryRows = db
    .prepare(
      `
        SELECT
          category,
          COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS income,
          COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS expenses
        FROM financial_records
        WHERE ${whereSql}
        GROUP BY category
        ORDER BY category ASC
      `
    )
    .all(...params);

  const recentActivityRows = db
    .prepare(
      `
        SELECT id, amount, type, category, record_date, notes, created_by, created_at
        FROM financial_records
        WHERE ${whereSql}
        ORDER BY record_date DESC, created_at DESC
        LIMIT ?
      `
    )
    .all(...params, filters.recentLimit);

  const monthlyTrendRows = db
    .prepare(
      `
        SELECT
          SUBSTR(record_date, 1, 7) AS month,
          COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS income,
          COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS expenses
        FROM financial_records
        WHERE ${whereSql}
        GROUP BY month
        ORDER BY month DESC
        LIMIT ?
      `
    )
    .all(...params, filters.trendMonths)
    .reverse();

  const totalIncome = Number(totals.total_income);
  const totalExpenses = Number(totals.total_expenses);

  return {
    dateRange: {
      fromDate: filters.fromDate || null,
      toDate: filters.toDate || null
    },
    totals: {
      totalIncome,
      totalExpenses,
      netBalance: Number((totalIncome - totalExpenses).toFixed(2))
    },
    categoryTotals: categoryRows.map((row) => ({
      category: row.category,
      income: Number(row.income),
      expenses: Number(row.expenses),
      net: Number((Number(row.income) - Number(row.expenses)).toFixed(2))
    })),
    recentActivity: recentActivityRows.map((row) => ({
      id: row.id,
      amount: Number(row.amount),
      type: row.type,
      category: row.category,
      date: row.record_date,
      notes: row.notes,
      createdBy: row.created_by,
      createdAt: row.created_at
    })),
    monthlyTrends: monthlyTrendRows.map((row) => ({
      month: row.month,
      income: Number(row.income),
      expenses: Number(row.expenses),
      net: Number((Number(row.income) - Number(row.expenses)).toFixed(2))
    }))
  };
}

module.exports = {
  getDashboardSummary
};
