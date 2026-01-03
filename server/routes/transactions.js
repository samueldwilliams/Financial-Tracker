import express from 'express';
import { transactionQueries, merchantMappingQueries, merchantPatternQueries } from '../db/queries.js';

const router = express.Router();

// Get transactions for a specific month
router.get('/month/:year/:month', (req, res) => {
	try {
		const { year, month } = req.params;
		const transactions = transactionQueries.getByMonth(parseInt(year), parseInt(month));
		res.json(transactions);
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

// Get all transactions
router.get('/all', (req, res) => {
	try {
		const transactions = transactionQueries.getAll();
		res.json(transactions);
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

// Get transactions by file ID
router.get('/file/:fileId', (req, res) => {
	try {
		const { fileId } = req.params;
		const transactions = transactionQueries.getByFileId(parseInt(fileId));
		res.json(transactions);
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

// Get unmatched transactions (transactions without merchant_id)
router.get('/unmatched', (req, res) => {
	try {
		const limit = req.query.limit ? parseInt(req.query.limit) : 50;
		const transactions = transactionQueries.getUnmatched(limit);
		res.json(transactions);
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

// Get unique categories from transactions and merchants
router.get('/categories', (req, res) => {
	try {
		const categories = transactionQueries.getUniqueCategories();
		res.json(categories);
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

// Create a new transaction
router.post('/', (req, res) => {
	try {
		// Apply merchant mapping if description matches a pattern
		const transactionWithMapping = applyMerchantMapping(req.body);
		const result = transactionQueries.insert(transactionWithMapping);
		res.json({ id: result.lastInsertRowid, ...transactionWithMapping });
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

// Create multiple transactions
router.post('/bulk', (req, res) => {
	try {
		const transactions = req.body.transactions || [];
		// Apply merchant mappings to all transactions
		const transactionsWithMappings = applyMerchantMappings(transactions);
		transactionQueries.insertMany(transactionsWithMappings);
		res.json({ message: `Inserted ${transactionsWithMappings.length} transactions` });
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

// Update a transaction
router.put('/:id', (req, res) => {
	try {
		const { id } = req.params;
		const result = transactionQueries.update(parseInt(id), req.body);
		if (result.changes === 0) {
			return res.status(404).json({ error: 'Transaction not found' });
		}
		res.json({ message: 'Transaction updated' });
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

// Delete a transaction
router.delete('/:id', (req, res) => {
	try {
		const { id } = req.params;
		const result = transactionQueries.delete(parseInt(id));
		if (result.changes === 0) {
			return res.status(404).json({ error: 'Transaction not found' });
		}
		res.json({ message: 'Transaction deleted' });
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

// Get merchant mappings
router.get('/merchant-mappings', (req, res) => {
	try {
		const mappings = merchantMappingQueries.getAll();
		res.json(mappings);
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

// Create merchant mapping
router.post('/merchant-mappings', (req, res) => {
	try {
		const { merchant_pattern, category, subcategory, frequency } = req.body;
		const result = merchantMappingQueries.insert(merchant_pattern, category, subcategory, frequency);
		
		// Apply to existing transactions (backwards compatibility)
		const updateResult = transactionQueries.updateByMerchantPattern(
			merchant_pattern, 
			category, 
			subcategory, 
			frequency
		);
		
		res.json({ 
			id: result.lastInsertRowid, 
			...req.body,
			updatedExistingTransactions: updateResult.changes 
		});
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

// Update merchant mapping
router.put('/merchant-mappings/:id', (req, res) => {
	try {
		const { id } = req.params;
		const mapping = merchantMappingQueries.getById(parseInt(id));
		if (!mapping) {
			return res.status(404).json({ error: 'Mapping not found' });
		}
		
		const result = merchantMappingQueries.update(parseInt(id), req.body);
		if (result.changes === 0) {
			return res.status(404).json({ error: 'Mapping not found' });
		}
		
		// Get updated mapping to get the pattern and new values
		const updatedMapping = merchantMappingQueries.getById(parseInt(id));
		
		// Apply to existing transactions (backwards compatibility)
		// Use updated values from request body, fallback to existing mapping values
		const category = req.body.category !== undefined ? req.body.category : updatedMapping.category;
		const subcategory = req.body.subcategory !== undefined ? req.body.subcategory : updatedMapping.subcategory;
		const frequency = req.body.frequency !== undefined ? req.body.frequency : updatedMapping.frequency;
		
		const updateResult = transactionQueries.updateByMerchantPattern(
			updatedMapping.merchant_pattern,
			category,
			subcategory,
			frequency
		);
		
		res.json({ 
			message: 'Mapping updated',
			updatedExistingTransactions: updateResult.changes 
		});
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

// Delete merchant mapping
router.delete('/merchant-mappings/:id', (req, res) => {
	try {
		const { id } = req.params;
		const result = merchantMappingQueries.delete(parseInt(id));
		if (result.changes === 0) {
			return res.status(404).json({ error: 'Mapping not found' });
		}
		res.json({ message: 'Mapping deleted' });
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

// Apply a specific merchant mapping to existing transactions
router.post('/merchant-mappings/:id/apply', (req, res) => {
	try {
		const { id } = req.params;
		const mapping = merchantMappingQueries.getById(parseInt(id));
		if (!mapping) {
			return res.status(404).json({ error: 'Mapping not found' });
		}
		
		const updateResult = transactionQueries.updateByMerchantPattern(
			mapping.merchant_pattern,
			mapping.category,
			mapping.subcategory,
			mapping.frequency
		);
		
		res.json({ 
			message: 'Mapping applied to existing transactions',
			updatedTransactions: updateResult.changes 
		});
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

// Apply all merchant mappings to existing transactions
router.post('/merchant-mappings/apply-all', (req, res) => {
	try {
		const mappings = merchantMappingQueries.getAll();
		let totalUpdated = 0;
		
		for (const mapping of mappings) {
			const updateResult = transactionQueries.updateByMerchantPattern(
				mapping.merchant_pattern,
				mapping.category,
				mapping.subcategory,
				mapping.frequency
			);
			totalUpdated += updateResult.changes;
		}
		
		res.json({ 
			message: 'All mappings applied to existing transactions',
			updatedTransactions: totalUpdated,
			mappingsProcessed: mappings.length
		});
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

// Assign merchant to transaction and create pattern
router.post('/assign-merchant', (req, res) => {
	try {
		const { transaction_id, merchant_id, pattern } = req.body;
		
		if (transaction_id == null || merchant_id == null || !pattern || pattern.trim() === '') {
			return res.status(400).json({ error: 'transaction_id, merchant_id, and pattern are required' });
		}
		
		// Use the existing createPatternAndMatchTransactions function
		const result = merchantPatternQueries.createPatternAndMatchTransactions(
			transaction_id,
			merchant_id,
			pattern
		);
		
		res.json({
			message: 'Merchant assigned successfully',
			patternId: result.patternId,
			transactionsUpdated: result.transactionsUpdated
		});
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

// Create merchant and assign pattern to matching transactions atomically
router.post('/create-merchant-and-assign', (req, res) => {
	try {
		const { transaction_id, canonical_name, category, subcategory, frequency, pattern } = req.body;
		
		// Validate required fields
		if (!canonical_name || typeof canonical_name !== 'string' || canonical_name.trim() === '') {
			return res.status(400).json({ error: 'canonical_name is required and must be a non-empty string' });
		}
		
		if (!category || typeof category !== 'string' || category.trim() === '') {
			return res.status(400).json({ error: 'category is required and must be a non-empty string' });
		}
		
		if (!pattern || typeof pattern !== 'string' || pattern.trim() === '') {
			return res.status(400).json({ error: 'pattern is required and must be a non-empty string' });
		}
		
		// Use the atomic function to create merchant, pattern, and update transactions
		const result = merchantPatternQueries.createMerchantAndPatternAndMatchTransactions(
			canonical_name,
			category,
			subcategory || null,
			pattern
		);
		
		res.json({
			merchant_id: result.merchant_id,
			transactionsUpdated: result.transactionsUpdated
		});
	} catch (error) {
		// Handle duplicate canonical_name constraint violation
		if (error.message && error.message.includes('UNIQUE constraint failed')) {
			return res.status(409).json({ error: 'A merchant with this canonical_name already exists' });
		}
		res.status(500).json({ error: error.message });
	}
});

export default router;

