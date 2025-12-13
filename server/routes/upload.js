import express from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import { existsSync, mkdirSync, readFileSync, renameSync } from 'fs';
import { statementFileQueries, accountBalanceQueries, transactionQueries } from '../db/queries.js';
import pdfParse from 'pdf-parse';
import { extractTransactions } from '../services/pdfParser.js';
import { applyMerchantMappings } from '../services/merchantMatcher.js';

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
		const fileIdNum = parseInt(fileId);
		
		if (isNaN(fileIdNum)) {
			return res.status(400).json({ error: 'Invalid file ID' });
		}
		
		// Get file record
		const file = statementFileQueries.getById(fileIdNum);
		if (!file) {
			return res.status(404).json({ error: 'File not found' });
		}

		// Check if file exists on disk
		if (!existsSync(file.file_path)) {
			return res.status(404).json({ error: `PDF file not found at path: ${file.file_path}` });
		}

		// Check if already extracted (check if transactions exist for this file)
		const existingTransactions = transactionQueries.getByFileId(fileIdNum);
		if (existingTransactions.length > 0) {
			return res.json({
				message: 'File already extracted',
				extractedTransactions: existingTransactions.length,
				insertedTransactions: existingTransactions.length
			});
		}

		// Read and parse PDF
		let pdfBuffer;
		try {
			pdfBuffer = readFileSync(file.file_path);
		} catch (readError) {
			return res.status(500).json({ error: `Failed to read PDF file: ${readError.message}` });
		}

		let pdfData;
		let text;
		try {
			pdfData = await pdfParse(pdfBuffer);
			text = pdfData.text;
		} catch (parseError) {
			return res.status(500).json({ error: `Failed to parse PDF: ${parseError.message}` });
		}

		// Extract transactions from PDF text
		let extractedTransactions = [];
		try {
			extractedTransactions = extractTransactions(text, file.year, file.month).map(txn => ({
				...txn,
				// Ensure required fields are present
				account_type: txn.account_type || 'checking',
				statement_file_id: fileIdNum
			}));
		} catch (extractError) {
			return res.status(500).json({ error: `Failed to extract transactions: ${extractError.message}` });
		}

		// Apply merchant mappings to extracted transactions
		const transactionsWithMappings = applyMerchantMappings(extractedTransactions);

		// Insert extracted transactions
		let insertedCount = 0;
		if (transactionsWithMappings.length > 0) {
			try {
				transactionQueries.insertMany(transactionsWithMappings);
				insertedCount = transactionsWithMappings.length;
			} catch (insertError) {
				return res.status(500).json({ error: `Failed to insert transactions: ${insertError.message}` });
			}
		}

		res.json({
			message: 'Extraction completed',
			fileId: fileIdNum,
			textPreview: text.substring(0, 500),
			extractedTransactions: extractedTransactions.length,
			insertedTransactions: insertedCount
		});
	} catch (error) {
		console.error('Extract error:', error);
		res.status(500).json({ error: error.message || 'Unknown error occurred' });
	}
});

// Debug endpoint to see extracted PDF text
router.get('/extract/debug/:fileId', async (req, res) => {
	try {
		const { fileId } = req.params;
		const fileIdNum = parseInt(fileId);
		
		if (isNaN(fileIdNum)) {
			return res.status(400).json({ error: 'Invalid file ID' });
		}
		
		const file = statementFileQueries.getById(fileIdNum);
		if (!file) {
			return res.status(404).json({ error: 'File not found' });
		}

		if (!existsSync(file.file_path)) {
			return res.status(404).json({ error: `PDF file not found at path: ${file.file_path}` });
		}

		const pdfBuffer = readFileSync(file.file_path);
		const pdfData = await pdfParse(pdfBuffer);
		
		// Return the raw text so we can see what format it's in
		res.json({
			text: pdfData.text,
			textPreview: pdfData.text.substring(0, 3000), // First 3000 chars
			lineCount: pdfData.text.split('\n').length,
			statementYear: file.year,
			statementMonth: file.month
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

