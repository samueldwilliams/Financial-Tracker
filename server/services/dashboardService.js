import db from '../db/database.js';
import { getSqliteDateFormat } from './timeframeUtils.js';

/**
 * Get aggregated financial data for a timeframe and bucket.
 * Joins transactions with merchants, groups by time bucket, and returns
 * expenses, income, and net totals. Supports optional category filtering.
 *
 * @param {Object} params
 * @param {Date} params.startDate - Start of range (inclusive)
 * @param {Date} params.endDate - End of range (inclusive)
 * @param {string} params.bucket - 'daily' | 'weekly' | 'monthly'
 * @param {string[]} [params.categories] - Optional list of categories to include
 * @returns {Array<{ period: string, expenses: number, income: number, net: number }>}
 */
export function getFinancialTimeframeData({ startDate, endDate, bucket, categories }) {
	if (!(startDate instanceof Date) || isNaN(startDate)) {
		throw new Error('startDate must be a valid Date');
	}
	if (!(endDate instanceof Date) || isNaN(endDate)) {
		throw new Error('endDate must be a valid Date');
	}
	if (!bucket || typeof bucket !== 'string') {
		throw new Error('bucket is required and must be a string');
	}

	// Normalize dates to YYYY-MM-DD for SQLite DATE comparisons
	const startStr = startDate.toISOString().slice(0, 10);
	const endStr = endDate.toISOString().slice(0, 10);

	const format = getSqliteDateFormat(bucket);

	let sql = `
		SELECT 
			strftime('${format}', t.date) AS period,
			SUM(CASE WHEN t.amount < 0 THEN -t.amount ELSE 0 END) AS expenses,
			SUM(CASE WHEN t.amount > 0 THEN t.amount ELSE 0 END) AS income,
			SUM(t.amount) AS net
		FROM transactions t
		LEFT JOIN merchants m ON t.merchant_id = m.id
		WHERE date(t.date) BETWEEN date(?) AND date(?)
	`;

	const params = [startStr, endStr];

	// Optional category filtering using effective category (merchant overrides transaction)
	if (Array.isArray(categories) && categories.length > 0) {
		const placeholders = categories.map(() => '?').join(', ');
		sql += `
			AND COALESCE(m.category, t.category) IN (${placeholders})
		`;
		params.push(...categories);
	}

	sql += `
		GROUP BY period
		ORDER BY period ASC
	`;

	return db.prepare(sql).all(...params);
}


