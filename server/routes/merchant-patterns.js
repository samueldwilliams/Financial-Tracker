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

export default router;

