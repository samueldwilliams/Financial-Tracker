import express from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import { existsSync, mkdirSync, readFileSync } from 'fs';
import { statementFileQueries, accountBalanceQueries } from '../db/queries.js';
import pdfParse from 'pdf-parse';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const router = express.Router();

// Configure multer for file uploads
const storage = multer.diskStorage({
	destination: (req, file, cb) => {
		const { year, month } = req.body;
		const uploadPath = path.join(__dirname, '../../uploads', year, month.toString());
		
		if (!existsSync(uploadPath)) {
			mkdirSync(uploadPath, { recursive: true });
		}
		
		cb(null, uploadPath);
	},
	filename: (req, file, cb) => {
		const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
		cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
	}
});

const upload = multer({ storage });

// Upload PDF and process
router.post('/pdf', upload.single('pdf'), async (req, res) => {
	try {
		if (!req.file) {
			return res.status(400).json({ error: 'No file uploaded' });
		}

		const { year, month } = req.body;
		if (!year || !month) {
			return res.status(400).json({ error: 'Year and month are required' });
		}

		// Read and parse PDF
		const pdfBuffer = req.file.buffer || readFileSync(req.file.path);
		const pdfData = await pdfParse(pdfBuffer);
		const text = pdfData.text;

		// Store file record in database
		const fileRecord = statementFileQueries.insert(
			req.file.originalname,
			req.file.path,
			parseInt(month),
			parseInt(year)
		);

		// TODO: Extract transactions from PDF text
		// This will be implemented in the pdfParser service
		const extractedTransactions = []; // Placeholder

		res.json({
			message: 'PDF uploaded successfully',
			fileId: fileRecord.lastInsertRowid,
			textPreview: text.substring(0, 500),
			extractedTransactions: extractedTransactions.length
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

