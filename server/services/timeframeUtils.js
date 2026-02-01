/**
 * Resolves a timeframe string to date range and bucket size
 * @param {string} timeframe - The timeframe identifier ('30d', '90d', 'mtd', 'ytd', '1y')
 * @returns {{ startDate: Date, endDate: Date, bucket: string }} Object with start date, end date, and bucket size
 * @throws {Error} If timeframe is invalid
 */
export function resolveTimeframe(timeframe) {
	if (!timeframe || typeof timeframe !== 'string') {
		throw new Error(`Invalid timeframe: ${timeframe}`);
	}

	const now = new Date();
	const endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
	endDate.setHours(23, 59, 59, 999); // End of today

	let startDate;
	let bucket;

	switch (timeframe.toLowerCase()) {
		case '30d': {
			startDate = new Date(endDate);
			startDate.setDate(startDate.getDate() - 30);
			startDate.setHours(0, 0, 0, 0);
			bucket = 'daily';
			break;
		}

		case '90d': {
			startDate = new Date(endDate);
			startDate.setDate(startDate.getDate() - 90);
			startDate.setHours(0, 0, 0, 0);
			bucket = 'weekly';
			break;
		}

		case 'mtd': {
			// Month-to-date: start of current month
			startDate = new Date(now.getFullYear(), now.getMonth(), 1);
			startDate.setHours(0, 0, 0, 0);
			bucket = 'daily';
			break;
		}

		case 'ytd': {
			// Year-to-date: start of current year
			startDate = new Date(now.getFullYear(), 0, 1);
			startDate.setHours(0, 0, 0, 0);
			bucket = 'monthly';
			break;
		}

		case '1y': {
			startDate = new Date(endDate);
			startDate.setFullYear(startDate.getFullYear() - 1);
			startDate.setHours(0, 0, 0, 0);
			bucket = 'monthly';
			break;
		}

		default:
			throw new Error(`Invalid timeframe: ${timeframe}. Supported timeframes: 30d, 90d, mtd, ytd, 1y`);
	}

		return { startDate, endDate, bucket };
}

/**
 * Returns the SQLite strftime format string for a given bucket
 * @param {string} bucket - 'daily' | 'weekly' | 'monthly'
 * @returns {string} SQLite strftime format string
 * @throws {Error} If bucket is not supported
 */
export function getSqliteDateFormat(bucket) {
	if (!bucket || typeof bucket !== 'string') {
		throw new Error(`Invalid bucket: ${bucket}`);
	}

	switch (bucket.toLowerCase()) {
		case 'daily':
			return '%Y-%m-%d';
		case 'weekly':
			return '%Y-%W';
		case 'monthly':
			return '%Y-%m';
		default:
			throw new Error(`Unsupported bucket: ${bucket}. Supported buckets: daily, weekly, monthly`);
	}
}

