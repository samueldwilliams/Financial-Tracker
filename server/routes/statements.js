import express from 'express';
import { statementFileQueries, transactionQueries, accountBalanceQueries } from '../db/queries.js';
import db from '../db/database.js';
import XLSX from 'xlsx';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

// Get all statement files (for file library)
router.get('/files', (req, res) => {
	try {
		const files = statementFileQueries.getAll().map(file => {
			const fileWithUrl = withFileUrl(file);
			// Check if this file has extracted transactions
			const extractedTransactions = transactionQueries.getByFileId(file.id);
			return {
				...fileWithUrl,
				hasExtractions: extractedTransactions.length > 0,
				extractionCount: extractedTransactions.length
			};
		});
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

// Get unique months/years for transactions by month navigation
// This uses transactions table so it shows all months that have transactions,
// not just months when statements were uploaded
router.get('/months', (req, res) => {
	try {
		const months = transactionQueries.getMonths();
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

// Get all merchants
router.get('/merchants', (req, res) => {
	try {
		const merchants = db.prepare('SELECT * FROM merchants ORDER BY canonical_name').all();
		res.json(merchants);
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});


// Delete a statement file
router.delete('/files/:id', (req, res) => {
	try {
		const { id } = req.params;
		const fileId = parseInt(id);
		
		// Get the file record first
		const file = statementFileQueries.getById(fileId);
		if (!file) {
			return res.status(404).json({ error: 'File not found' });
		}
		
		// Delete associated transactions
		// The foreign key constraint will set statement_file_id to NULL, but we'll delete them to clean up
		const deleteTransactions = db.prepare('DELETE FROM transactions WHERE statement_file_id = ?');
		deleteTransactions.run(fileId);
		
		// Delete the physical file from filesystem
		if (file.file_path && fs.existsSync(file.file_path)) {
			try {
				fs.unlinkSync(file.file_path);
			} catch (fsError) {
				console.error('Error deleting file from filesystem:', fsError);
				// Continue with database deletion even if file deletion fails
			}
		}
		
		// Delete the database record
		statementFileQueries.delete(fileId);
		
		res.json({ success: true, message: 'File deleted successfully' });
	} catch (error) {
		console.error('Error deleting file:', error);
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

