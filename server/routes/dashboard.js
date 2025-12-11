import express from 'express';
import { transactionQueries, accountBalanceQueries } from '../db/queries.js';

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

export default router;

