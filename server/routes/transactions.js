import express from 'express';
import { transactionQueries, merchantMappingQueries } from '../db/queries.js';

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

// Create a new transaction
router.post('/', (req, res) => {
	try {
		const result = transactionQueries.insert(req.body);
		res.json({ id: result.lastInsertRowid, ...req.body });
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

// Create multiple transactions
router.post('/bulk', (req, res) => {
	try {
		const transactions = req.body.transactions || [];
		transactionQueries.insertMany(transactions);
		res.json({ message: `Inserted ${transactions.length} transactions` });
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
		res.json({ id: result.lastInsertRowid, ...req.body });
	} catch (error) {
		res.status(500).json({ error: error.message });
	}
});

// Update merchant mapping
router.put('/merchant-mappings/:id', (req, res) => {
	try {
		const { id } = req.params;
		const result = merchantMappingQueries.update(parseInt(id), req.body);
		if (result.changes === 0) {
			return res.status(404).json({ error: 'Mapping not found' });
		}
		res.json({ message: 'Mapping updated' });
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

export default router;

