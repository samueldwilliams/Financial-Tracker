import express from 'express';
import { merchantPatternQueries } from '../db/queries.js';

const router = express.Router();

// Get all merchant patterns (joined with merchant info)
router.get('/', (req, res) => {
	try {
		const patterns = merchantPatternQueries.getAll();
		res.json(patterns);
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

// Preview: Count transactions that would match a pattern (read-only)
router.get('/preview', (req, res) => {
	try {
		const { pattern, match_type } = req.query;
		
		if (!pattern) {
			return res.status(400).json({ error: 'Pattern parameter is required' });
		}
		
		const count = merchantPatternQueries.countMatchingTransactions(
			pattern,
			match_type || 'contains'
		);
		
		res.json({ count });
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

export default router;

