import express from 'express';
import { statementFileQueries, transactionQueries, accountBalanceQueries } from '../db/queries.js';
import XLSX from 'xlsx';

const router = express.Router();

// Get all statement files (for file library)
router.get('/files', (req, res) => {
	try {
		const files = statementFileQueries.getAll().map(withFileUrl);
		res.json(files);
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

// Get statement files for a specific month
router.get('/files/:year/:month', (req, res) => {
	try {
		const { year, month } = req.params;
		const files = statementFileQueries.getByMonth(parseInt(year), parseInt(month)).map(withFileUrl);
		res.json(files);
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

// Get unique months/years for file library navigation
router.get('/months', (req, res) => {
	try {
		const months = statementFileQueries.getMonths();
		res.json(months);
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

// Export transactions to Excel for a specific month
router.get('/export/:year/:month', (req, res) => {
	try {
		const { year, month } = req.params;
		const transactions = transactionQueries.getByMonth(parseInt(year), parseInt(month));

		// Convert to worksheet format
		const worksheet = XLSX.utils.json_to_sheet(transactions);
		const workbook = XLSX.utils.book_new();
		XLSX.utils.book_append_sheet(workbook, worksheet, 'Transactions');

		// Generate buffer
		const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

		// Set headers for file download
		const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
		const monthName = monthNames[parseInt(month) - 1];
		const filename = `transactions_${monthName}_${year}.xlsx`;

		res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
		res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
		res.send(buffer);
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

// Get account balances by account name
router.get('/account-balances/:accountName', (req, res) => {
	try {
		const { accountName } = req.params;
		const balances = accountBalanceQueries.getByAccountName(decodeURIComponent(accountName));
		res.json(balances);
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

// Get all unique account names
router.get('/account-names', (req, res) => {
	try {
		const accounts = accountBalanceQueries.getUniqueAccountNames();
		res.json(accounts.map(a => a.account_name));
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

function withFileUrl(file) {
	// Convert absolute or relative path to a /uploads/... URL
	if (!file?.file_path) return file;
	const normalized = file.file_path.replace(/\\/g, '/');
	const uploadsIdx = normalized.lastIndexOf('/uploads/');
	if (uploadsIdx >= 0) {
		const rel = normalized.slice(uploadsIdx + '/uploads'.length);
		return { ...file, url: `/uploads${rel}` };
	}
	// Fallback: if stored path is already relative
	return { ...file, url: `/uploads/${normalized}` };
}

export default router;

