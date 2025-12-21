import express from 'express';
import { merchantQueries } from '../db/queries.js';

const router = express.Router();

// Get all merchants
router.get('/', (req, res) => {
	try {
		const merchants = merchantQueries.getAll();
		res.json(merchants);
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

export default router;

