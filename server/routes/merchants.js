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

// Create a new merchant
router.post('/', (req, res) => {
	try {
		const { canonical_name, category, subcategory, frequency } = req.body;
		
		// Validate required fields
		if (!canonical_name || typeof canonical_name !== 'string' || canonical_name.trim() === '') {
			return res.status(400).json({ error: 'canonical_name is required and must be a non-empty string' });
		}
		
		if (!category || typeof category !== 'string' || category.trim() === '') {
			return res.status(400).json({ error: 'category is required and must be a non-empty string' });
		}
		
		// Insert the merchant (frequency is not stored in the merchants table, so we ignore it)
		const result = merchantQueries.insert(
			canonical_name.trim(),
			category.trim(),
			subcategory ? subcategory.trim() : null,
			null // notes field is not provided in the request
		);
		
		// Fetch and return the created merchant
		const merchant = merchantQueries.getById(result.lastInsertRowid);
		
		if (!merchant) {
			return res.status(500).json({ error: 'Failed to retrieve created merchant' });
		}
		
		res.status(201).json(merchant);
	} catch (error) {
		// Handle duplicate canonical_name constraint violation
		if (error.message && error.message.includes('UNIQUE constraint failed')) {
			return res.status(409).json({ error: 'A merchant with this canonical_name already exists' });
		}
		res.status(500).json({ error: error.message });
	}
});

export default router;

