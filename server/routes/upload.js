import express from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import { existsSync, mkdirSync, readFileSync, renameSync } from 'fs';
import { statementFileQueries, accountBalanceQueries, transactionQueries } from '../db/queries.js';
import pdfParse from 'pdf-parse';
import { extractTransactions } from '../services/pdfParser.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const router = express.Router();

// Configure multer for file uploads - use temp directory first
const tempUploadPath = path.join(__dirname, '../../uploads', 'temp');
if (!existsSync(tempUploadPath)) {
	mkdirSync(tempUploadPath, { recursive: true });
}

const storage = multer.diskStorage({
	destination: (req, file, cb) => {
		// Use temp directory since req.body isn't available yet
		cb(null, tempUploadPath);
	},
	filename: (req, file, cb) => {
		const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
		cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
	}
});

const upload = multer({ storage });

// Upload PDF (without extraction)
router.post('/pdf', upload.single('pdf'), async (req, res) => {
	try {
		if (!req.file) {
			return res.status(400).json({ error: 'No file uploaded' });
		}

		const { year, month } = req.body;
		if (!year || !month) {
			return res.status(400).json({ error: 'Year and month are required' });
		}

		// Move file from temp to final location
		const finalUploadPath = path.join(__dirname, '../../uploads', year.toString(), month.toString());
		if (!existsSync(finalUploadPath)) {
			mkdirSync(finalUploadPath, { recursive: true });
		}
		
		const finalFilePath = path.join(finalUploadPath, req.file.filename);
		renameSync(req.file.path, finalFilePath);

		// Store file record in database (without extraction)
		const fileRecord = statementFileQueries.insert(
			req.file.originalname,
			finalFilePath,
			parseInt(month),
			parseInt(year)
		);

		res.json({
			message: 'PDF uploaded successfully',
			fileId: fileRecord.lastInsertRowid,
			filename: req.file.originalname,
			path: finalFilePath
		});
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

// Extract transactions from uploaded PDF
router.post('/extract/:fileId', async (req, res) => {
	try {
		const { fileId } = req.params;
		
		// Get file record
		const file = statementFileQueries.getById(parseInt(fileId));
		if (!file) {
			return res.status(404).json({ error: 'File not found' });
		}

		// Check if already extracted (check if transactions exist for this file)
		const existingTransactions = transactionQueries.getByFileId(parseInt(fileId));
		if (existingTransactions.length > 0) {
			return res.json({
				message: 'File already extracted',
				extractedTransactions: existingTransactions.length,
				insertedTransactions: existingTransactions.length
			});
		}

		// Read and parse PDF
		const pdfBuffer = readFileSync(file.file_path);
		const pdfData = await pdfParse(pdfBuffer);
		const text = pdfData.text;

		// Extract transactions from PDF text
		const extractedTransactions = extractTransactions(text).map(txn => ({
			...txn,
			// Ensure required fields are present
			account_type: txn.account_type || 'checking',
			statement_file_id: parseInt(fileId)
		}));

		// Insert extracted transactions
		let insertedCount = 0;
		if (extractedTransactions.length > 0) {
			transactionQueries.insertMany(extractedTransactions);
			insertedCount = extractedTransactions.length;
		}

		res.json({
			message: 'Extraction completed',
			fileId: parseInt(fileId),
			textPreview: text.substring(0, 500),
			extractedTransactions: extractedTransactions.length,
			insertedTransactions: insertedCount
		});
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

// Create account balance entry
router.post('/balance', (req, res) => {
	try {
		const { account_name, balance, month, year } = req.body;
		const result = accountBalanceQueries.upsert(account_name, parseFloat(balance), parseInt(month), parseInt(year));
		res.json({ message: 'Balance saved', id: result.lastInsertRowid });
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

export default router;

