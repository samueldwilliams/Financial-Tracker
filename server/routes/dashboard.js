import express from 'express';
import { transactionQueries, accountBalanceQueries } from '../db/queries.js';
import { resolveTimeframe } from '../services/timeframeUtils.js';
import { getFinancialTimeframeData } from '../services/dashboardService.js';

const router = express.Router();

// Get summary statistics (placeholder for now)
router.get('/summary', (req, res) => {
	try {
		// This will be expanded later with actual calculations
		res.json({
			totalNet: 0,
			totalRetirement: 0,
			totalSavings: 0,
			availableCash: 0
		});
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

// Get account balances
router.get('/balances', (req, res) => {
	try {
		const { year, month } = req.query;
		if (year && month) {
			const balances = accountBalanceQueries.getByMonth(parseInt(year), parseInt(month));
			res.json(balances);
		} else {
			const balances = accountBalanceQueries.getAll();
			res.json(balances);
		}
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

// Get unique account names
router.get('/account-names', (req, res) => {
	try {
		const accounts = accountBalanceQueries.getUniqueAccountNames();
		res.json(accounts.map(a => a.account_name));
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

// Get financial data for a timeframe
router.get('/timeframe', (req, res) => {
	try {
		const { timeframe, categories } = req.query;

		// Default timeframe to '30d' if missing
		const timeframeValue = timeframe && typeof timeframe === 'string' ? timeframe : '30d';

		// Resolve timeframe to get date range and bucket
		let timeframeData;
		try {
			timeframeData = resolveTimeframe(timeframeValue);
		} catch (error) {
			return res.status(400).json({ error: error.message });
		}

		const { startDate, endDate, bucket } = timeframeData;

		// Safely parse categories from query params
		// Handle: single value, comma-separated, or array format
		let categoryArray = null;
		if (categories) {
			if (Array.isArray(categories)) {
				// Filter out empty values and trim whitespace
				categoryArray = categories
					.map(c => typeof c === 'string' ? c.trim() : String(c).trim())
					.filter(c => c.length > 0);
			} else if (typeof categories === 'string') {
				// Handle comma-separated string - split, trim, and filter empty values
				categoryArray = categories
					.split(',')
					.map(c => c.trim())
					.filter(c => c.length > 0);
			}
		}

		// Get financial data
		let data;
		try {
			data = getFinancialTimeframeData({
				startDate,
				endDate,
				bucket,
				categories: categoryArray && categoryArray.length > 0 ? categoryArray : undefined
			});
		} catch (error) {
			return res.status(400).json({ error: error.message });
		}

		// Ensure data is an array (should always be, but be defensive)
		// Results are already sorted by period ASC from the SQL query
		if (!Array.isArray(data)) {
			data = [];
		}

		// Return response with requested structure
		res.json({
			timeframe: timeframeValue,
			bucket,
			start_date: startDate.toISOString().slice(0, 10),
			end_date: endDate.toISOString().slice(0, 10),
			data
		});
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

export default router;

