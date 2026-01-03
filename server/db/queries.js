import db from './database.js';
import { normalizeForMatching } from '../services/merchantMatcher.js';

// Transaction queries
export const transactionQueries = {
	// Get all transactions for a specific month
	getByMonth: (year, month) => {
		return db.prepare(`
			SELECT 
				t.id,
				t.date,
				t.post_date,
				t.amount,
				t.description,
				COALESCE(m.category, t.category) as category,
				COALESCE(m.subcategory, t.subcategory) as subcategory,
				t.account_type,
				t.transaction_type,
				t.card_number,
				t.reference_number,
				t.frequency,
				t.statement_file_id,
				t.merchant_id,
				t.month,
				t.year,
				t.created_at
			FROM transactions t
			LEFT JOIN merchants m ON t.merchant_id = m.id
			WHERE t.year = ? AND t.month = ?
			ORDER BY t.date DESC, t.id DESC
		`).all(year, month);
	},

	// Get all transactions (for all-time views)
	getAll: () => {
		return db.prepare(`
			SELECT 
				t.id,
				t.date,
				t.post_date,
				t.amount,
				t.description,
				COALESCE(m.category, t.category) as category,
				COALESCE(m.subcategory, t.subcategory) as subcategory,
				t.account_type,
				t.transaction_type,
				t.card_number,
				t.reference_number,
				t.frequency,
				t.statement_file_id,
				t.merchant_id,
				t.month,
				t.year,
				t.created_at
			FROM transactions t
			LEFT JOIN merchants m ON t.merchant_id = m.id
			ORDER BY t.year DESC, t.month DESC, t.date DESC, t.id DESC
		`).all();
	},

	// Insert a new transaction
	insert: (transaction) => {
		const { date, post_date, amount, description, category, subcategory, 
			account_type, transaction_type, card_number, reference_number, frequency, statement_file_id, merchant_id } = transaction;
		
		// Extract month and year from date
		const dateObj = new Date(date);
		const month = dateObj.getMonth() + 1;
		const year = dateObj.getFullYear();

		return db.prepare(`
			INSERT INTO transactions 
			(date, post_date, amount, description, category, subcategory, 
			 account_type, transaction_type, card_number, reference_number, frequency, statement_file_id, merchant_id, month, year)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`).run(date, post_date || null, amount, description, category || null, subcategory || null,
			account_type, transaction_type || null, card_number || null, reference_number || null,
			frequency || null, statement_file_id || null, merchant_id || null, month, year);
	},

	// Insert multiple transactions
	insertMany: (transactions) => {
		const insert = db.prepare(`
			INSERT INTO transactions 
			(date, post_date, amount, description, category, subcategory, 
			 account_type, transaction_type, card_number, reference_number, frequency, statement_file_id, merchant_id, month, year)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		`);

		const insertMany = db.transaction((transactions) => {
			for (const txn of transactions) {
				const dateObj = new Date(txn.date);
				const month = dateObj.getMonth() + 1;
				const year = dateObj.getFullYear();

				insert.run(
					txn.date, txn.post_date || null, txn.amount, txn.description,
					txn.category || null, txn.subcategory || null, txn.account_type,
					txn.transaction_type || null, txn.card_number || null,
					txn.reference_number || null, txn.frequency || null,
					txn.statement_file_id || null, txn.merchant_id || null, month, year
				);
			}
		});

		return insertMany(transactions);
	},

	// Update a transaction
	update: (id, updates) => {
		const fields = [];
		const values = [];

		Object.keys(updates).forEach(key => {
			if (updates[key] !== undefined) {
				fields.push(`${key} = ?`);
				values.push(updates[key]);
			}
		});

		if (fields.length === 0) return { changes: 0 };

		values.push(id);
		return db.prepare(`UPDATE transactions SET ${fields.join(', ')} WHERE id = ?`).run(...values);
	},

	// Delete a transaction
	delete: (id) => {
		return db.prepare('DELETE FROM transactions WHERE id = ?').run(id);
	},

	// Get transactions by statement file ID
	getByFileId: (fileId) => {
		return db.prepare(`
			SELECT 
				t.id,
				t.date,
				t.post_date,
				t.amount,
				t.description,
				COALESCE(m.category, t.category) as category,
				COALESCE(m.subcategory, t.subcategory) as subcategory,
				t.account_type,
				t.transaction_type,
				t.card_number,
				t.reference_number,
				t.frequency,
				t.statement_file_id,
				t.merchant_id,
				t.month,
				t.year,
				t.created_at
			FROM transactions t
			LEFT JOIN merchants m ON t.merchant_id = m.id
			WHERE t.statement_file_id = ?
			ORDER BY t.date DESC, t.id DESC
		`).all(fileId);
	},

	// Get unique months/years from transactions (for month navigation)
	getMonths: () => {
		return db.prepare(`
			SELECT DISTINCT year, month 
			FROM transactions 
			ORDER BY year DESC, month DESC
		`).all();
	},

	// Update transactions by merchant pattern (for backwards compatibility)
	updateByMerchantPattern: (pattern, category, subcategory, frequency) => {
		// Only update transactions that match the pattern and don't already have a category
		// (to preserve manual edits). You can remove the category IS NULL condition
		// if you want to overwrite existing categories.
		const update = db.prepare(`
			UPDATE transactions 
			SET category = ?,
			    subcategory = COALESCE(?, subcategory),
			    frequency = COALESCE(?, frequency)
			WHERE UPPER(description) LIKE ? 
			  AND category IS NULL
		`);
		
		const patternUpper = `%${pattern.trim().toUpperCase()}%`;
		const result = update.run(category, subcategory || null, frequency || null, patternUpper);
		return result;
	},

	// Get transactions without merchant matches
	getUnmatched: (limit = 50) => {
		return db.prepare(`
			SELECT 
				id,
				description,
				amount,
				date
			FROM transactions
			WHERE merchant_id IS NULL
			ORDER BY created_at DESC
			LIMIT ?
		`).all(limit);
	},

	// Get all unique categories from transactions and merchants
	getUniqueCategories: () => {
		return db.prepare(`
			SELECT DISTINCT category
			FROM (
				SELECT category FROM transactions WHERE category IS NOT NULL
				UNION
				SELECT category FROM merchants WHERE category IS NOT NULL
				UNION
				SELECT category FROM merchant_mappings WHERE category IS NOT NULL
			)
			ORDER BY category
		`).all().map(row => row.category);
	}
};

// Account balance queries
export const accountBalanceQueries = {
	// Get balances for a specific month
	getByMonth: (year, month) => {
		return db.prepare(`
			SELECT * FROM account_balances 
			WHERE year = ? AND month = ?
			ORDER BY account_name
		`).all(year, month);
	},

	// Get all balances
	getAll: () => {
		return db.prepare(`
			SELECT * FROM account_balances 
			ORDER BY year DESC, month DESC, account_name
		`).all();
	},

	// Insert or update balance
	upsert: (account_name, balance, month, year) => {
		return db.prepare(`
			INSERT INTO account_balances (account_name, balance, month, year)
			VALUES (?, ?, ?, ?)
			ON CONFLICT(account_name, month, year) 
			DO UPDATE SET balance = ?, updated_at = CURRENT_TIMESTAMP
		`).run(account_name, balance, month, year, balance);
	},

	// Get unique account names
	getUniqueAccountNames: () => {
		return db.prepare(`
			SELECT DISTINCT account_name 
			FROM account_balances 
			ORDER BY account_name
		`).all();
	},

	// Get balances for a specific account (newest first)
	getByAccountName: (account_name) => {
		return db.prepare(`
			SELECT * FROM account_balances 
			WHERE account_name = ?
			ORDER BY year DESC, month DESC
		`).all(account_name);
	}
};

// Merchant mapping queries
export const merchantMappingQueries = {
	// Get all mappings
	getAll: () => {
		return db.prepare('SELECT * FROM merchant_mappings ORDER BY merchant_pattern').all();
	},

	// Get a specific mapping
	getByPattern: (pattern) => {
		return db.prepare('SELECT * FROM merchant_mappings WHERE merchant_pattern = ?').get(pattern);
	},

	// Get a mapping by ID
	getById: (id) => {
		return db.prepare('SELECT * FROM merchant_mappings WHERE id = ?').get(id);
	},

	// Find matching merchant (case-insensitive partial match)
	// Note: description should already be normalized by normalizeForMatching before calling this
	findMatch: (description) => {
		if (!description || typeof description !== 'string') {
			return null;
		}
		
		const mappings = db.prepare('SELECT * FROM merchant_mappings ORDER BY LENGTH(merchant_pattern) DESC').all();
		
		// Helper function to normalize pattern (matches normalizeForMatching logic)
		const normalizePattern = (pattern) => {
			if (!pattern || typeof pattern !== 'string') return '';
			
			// Base normalization: lowercase, Unicode normalize, remove diacritics, trim
			let normalized = pattern.toLowerCase()
				.normalize('NFD')
				.replace(/[\u0300-\u036f]/g, '')
				.trim();
			
			// Remove punctuation
			normalized = normalized.replace(/[^\w\s]/g, '');
			
			// Normalize whitespace
			normalized = normalized.replace(/\s+/g, ' ').trim();
			
			// Remove payment terms (same as normalizeForMatching)
			const paymentTerms = ['payment to', 'online payment', 'pos', 'auth', 'authorized user'];
			for (const term of paymentTerms) {
				if (normalized.startsWith(term + ' ')) {
					normalized = normalized.substring(term.length + 1);
				}
				if (normalized.endsWith(' ' + term)) {
					normalized = normalized.substring(0, normalized.length - term.length - 1);
				}
				if (normalized === term) {
					normalized = '';
				}
			}
			
			return normalized.replace(/\s+/g, ' ').trim();
		};
		
		// Try to find a match, prioritizing longer patterns (more specific matches first)
		for (const mapping of mappings) {
			if (!mapping.merchant_pattern) continue;
			
			// Normalize pattern using same logic as description
			const normalizedPattern = normalizePattern(mapping.merchant_pattern);
			if (normalizedPattern && description.includes(normalizedPattern)) {
				return mapping;
			}
		}
		return null;
	},

	// Insert a new mapping
	insert: (merchant_pattern, category, subcategory, frequency) => {
		return db.prepare(`
			INSERT INTO merchant_mappings (merchant_pattern, category, subcategory, frequency)
			VALUES (?, ?, ?, ?)
		`).run(merchant_pattern, category, subcategory || null, frequency || null);
	},

	// Update a mapping
	update: (id, updates) => {
		const fields = [];
		const values = [];

		Object.keys(updates).forEach(key => {
			if (updates[key] !== undefined) {
				fields.push(`${key} = ?`);
				values.push(updates[key]);
			}
		});

		if (fields.length === 0) return { changes: 0 };

		values.push(id);
		return db.prepare(`UPDATE merchant_mappings SET ${fields.join(', ')} WHERE id = ?`).run(...values);
	},

	// Delete a mapping
	delete: (id) => {
		return db.prepare('DELETE FROM merchant_mappings WHERE id = ?').run(id);
	}
};

// Merchant queries
export const merchantQueries = {
	// Get all merchants ordered by canonical_name
	getAll: () => {
		return db.prepare('SELECT * FROM merchants ORDER BY canonical_name').all();
	},

	// Get merchant by ID
	getById: (id) => {
		return db.prepare('SELECT * FROM merchants WHERE id = ?').get(id);
	},

	// Get merchant by canonical name
	getByName: (canonical_name) => {
		return db.prepare('SELECT * FROM merchants WHERE canonical_name = ?').get(canonical_name);
	},

	// Insert a new merchant
	insert: (canonical_name, category, subcategory, notes) => {
		return db.prepare(`
			INSERT INTO merchants (canonical_name, category, subcategory, notes)
			VALUES (?, ?, ?, ?)
		`).run(canonical_name, category, subcategory || null, notes || null);
	},

	// Update a merchant
	update: (id, updates) => {
		const fields = [];
		const values = [];

		Object.keys(updates).forEach(key => {
			if (updates[key] !== undefined && key !== 'id') {
				fields.push(`${key} = ?`);
				values.push(updates[key]);
			}
		});

		if (fields.length === 0) return { changes: 0 };

		values.push(id);
		return db.prepare(`UPDATE merchants SET ${fields.join(', ')} WHERE id = ?`).run(...values);
	},

	// Delete a merchant
	delete: (id) => {
		return db.prepare('DELETE FROM merchants WHERE id = ?').run(id);
	}
};

// Merchant pattern queries
export const merchantPatternQueries = {
	// Get all patterns joined with merchants, ordered by priority ASC, then LENGTH(pattern) DESC
	getAll: () => {
		return db.prepare(`
			SELECT 
				mp.*,
				m.canonical_name,
				m.category,
				m.subcategory,
				m.notes
			FROM merchant_patterns mp
			JOIN merchants m ON mp.merchant_id = m.id
			ORDER BY mp.priority ASC, LENGTH(mp.pattern) DESC
		`).all();
	},

	// Get patterns by merchant ID
	getByMerchantId: (merchant_id) => {
		return db.prepare(`
			SELECT * FROM merchant_patterns 
			WHERE merchant_id = ? 
			ORDER BY priority ASC, LENGTH(pattern) DESC
		`).all(merchant_id);
	},

	// Insert a new pattern
	insert: (merchant_id, pattern, match_type = 'contains', priority = 100) => {
		return db.prepare(`
			INSERT INTO merchant_patterns (merchant_id, pattern, match_type, priority)
			VALUES (?, ?, ?, ?)
		`).run(merchant_id, pattern, match_type, priority);
	},

	// Delete a pattern
	delete: (id) => {
		return db.prepare('DELETE FROM merchant_patterns WHERE id = ?').run(id);
	},

	// Find best matching merchant for a description
	findBestMatch: (description) => {
		if (!description || typeof description !== 'string') {
			return null;
		}

		// Normalize description: lowercase and trim
		const normalizedDesc = description.trim().toLowerCase();

		// Build query with conditional matching based on match_type
		// We'll check all patterns and filter in JavaScript for flexibility
		// Or use a more complex SQL query with CASE statements
		const allPatterns = db.prepare(`
			SELECT 
				mp.id,
				mp.merchant_id,
				mp.pattern,
				mp.match_type,
				mp.priority,
				m.category,
				m.subcategory
			FROM merchant_patterns mp
			JOIN merchants m ON mp.merchant_id = m.id
			ORDER BY mp.priority ASC, LENGTH(mp.pattern) DESC
		`).all();

		// Try to find a match, prioritizing by order (priority ASC, then length DESC)
		for (const pattern of allPatterns) {
			if (!pattern.pattern) continue;

			const normalizedPattern = pattern.pattern.trim().toLowerCase();
			let matches = false;

			switch (pattern.match_type) {
				case 'exact':
					matches = normalizedDesc === normalizedPattern;
					break;
				case 'starts_with':
					matches = normalizedDesc.startsWith(normalizedPattern);
					break;
				case 'contains':
				default:
					matches = normalizedDesc.includes(normalizedPattern);
					break;
			}

			if (matches) {
				return {
					merchant_id: pattern.merchant_id,
					category: pattern.category,
					subcategory: pattern.subcategory,
					frequency: null // merchants table doesn't have frequency column
				};
			}
		}

		return null;
	},

	// Count transactions that would match a pattern (read-only, does not modify data)
	countMatchingTransactions: (pattern, match_type = 'contains') => {
		// Normalize the pattern (same normalization used during matching)
		const normalizedPattern = normalizeForMatching(pattern);
		
		if (!normalizedPattern) {
			return 0;
		}
		
		// Get all unmatched transactions
		const allTransactions = db.prepare(`
			SELECT description
			FROM transactions
			WHERE merchant_id IS NULL
		`).all();
		
		// Count matching transactions using the same logic as createPatternAndMatchTransactions
		let count = 0;
		for (const txn of allTransactions) {
			if (!txn.description) continue;
			
			let matches = false;
			
			switch (match_type) {
				case 'exact':
					matches = normalizeForMatching(txn.description) === normalizedPattern;
					break;
				case 'starts_with':
					matches = normalizeForMatching(txn.description).startsWith(normalizedPattern);
					break;
				case 'contains':
				default:
					matches = normalizeForMatching(txn.description).includes(normalizedPattern);
					break;
			}
			
			if (matches) {
				count++;
			}
		}
		
		return count;
	},

	// Create merchant, pattern, and update matching transactions atomically
	createMerchantAndPatternAndMatchTransactions: (canonical_name, category, subcategory, pattern, match_type = 'contains', priority = 100) => {
		// Normalize the pattern before inserting (same normalization used during matching)
		const normalizedPattern = normalizeForMatching(pattern);
		
		if (!normalizedPattern) {
			throw new Error('Pattern cannot be empty after normalization');
		}
		
		// Validate required merchant fields
		if (!canonical_name || typeof canonical_name !== 'string' || canonical_name.trim() === '') {
			throw new Error('canonical_name is required and must be a non-empty string');
		}
		
		if (!category || typeof category !== 'string' || category.trim() === '') {
			throw new Error('category is required and must be a non-empty string');
		}
		
		// Fetch transactions OUTSIDE the transaction to minimize lock time
		// This is safe because we're only reading unmatched transactions
		const allTransactions = db.prepare(`
			SELECT id, description
			FROM transactions
			WHERE merchant_id IS NULL
		`).all();
		
		// Match transactions using the same logic as findBestMatch (outside transaction)
		const matchingTransactionIds = [];
		for (const txn of allTransactions) {
			if (!txn.description) continue;
			
			let matches = false;
			
			switch (match_type) {
				case 'exact':
					matches = normalizeForMatching(txn.description) === normalizedPattern;
					break;
				case 'starts_with':
					matches = normalizeForMatching(txn.description).startsWith(normalizedPattern);
					break;
				case 'contains':
				default:
					matches = normalizeForMatching(txn.description).includes(normalizedPattern);
					break;
			}
			
			if (matches) {
				matchingTransactionIds.push(txn.id);
			}
		}
		
		// Now do the INSERTs and UPDATE in a transaction (minimal lock time)
		return db.transaction((canonical_name, category, subcategory, normalizedPattern, match_type, priority, matchingTransactionIds) => {
			// 1. Insert the new merchant
			const insertMerchant = db.prepare(`
				INSERT INTO merchants (canonical_name, category, subcategory, notes)
				VALUES (?, ?, ?, ?)
			`);
			const merchantResult = insertMerchant.run(
				canonical_name.trim(),
				category.trim(),
				subcategory ? subcategory.trim() : null,
				null // notes field
			);
			const merchantId = merchantResult.lastInsertRowid;
			
			// 2. Insert the new merchant pattern (using normalized pattern)
			const insertPattern = db.prepare(`
				INSERT INTO merchant_patterns (merchant_id, pattern, match_type, priority)
				VALUES (?, ?, ?, ?)
			`);
			insertPattern.run(merchantId, normalizedPattern, match_type, priority);
			
			// 3. Update matching transactions
			let transactionsUpdated = 0;
			if (matchingTransactionIds.length > 0) {
				const placeholders = matchingTransactionIds.map(() => '?').join(',');
				const updateTransactions = db.prepare(`
					UPDATE transactions
					SET merchant_id = ?
					WHERE id IN (${placeholders})
					  AND merchant_id IS NULL
				`);
				const updateResult = updateTransactions.run(merchantId, ...matchingTransactionIds);
				transactionsUpdated = updateResult.changes;
			}
			
			return {
				merchant_id: merchantId,
				transactionsUpdated: transactionsUpdated
			};
		})(canonical_name, category, subcategory, normalizedPattern, match_type, priority, matchingTransactionIds);
	},

	// Create pattern and update matching transactions atomically
	createPatternAndMatchTransactions: (transaction_id, merchant_id, pattern, match_type = 'contains', priority = 100) => {
		// Normalize the pattern before inserting (same normalization used during matching)
		const normalizedPattern = normalizeForMatching(pattern);
		
		if (!normalizedPattern) {
			throw new Error('Pattern cannot be empty after normalization');
		}
		
		// Fetch transactions OUTSIDE the transaction to minimize lock time
		// This is safe because we're only reading unmatched transactions
		const allTransactions = db.prepare(`
			SELECT id, description
			FROM transactions
			WHERE merchant_id IS NULL
		`).all();
		
		// Match transactions using the same logic as findBestMatch (outside transaction)
		const matchingTransactionIds = [];
		for (const txn of allTransactions) {
			if (!txn.description) continue;
			
			let matches = false;
			
			switch (match_type) {
				case 'exact':
					matches = normalizeForMatching(txn.description) === normalizedPattern;
					break;
				case 'starts_with':
					matches = normalizeForMatching(txn.description).startsWith(normalizedPattern);
					break;
				case 'contains':
				default:
					matches = normalizeForMatching(txn.description).includes(normalizedPattern);
					break;
			}
			
			if (matches) {
				matchingTransactionIds.push(txn.id);
			}
		}
		
		// Now do the INSERT and UPDATE in a transaction (minimal lock time)
		return db.transaction((merchant_id, normalizedPattern, match_type, priority, matchingTransactionIds) => {
			// 1. Insert the new merchant pattern (using normalized pattern)
			const insertPattern = db.prepare(`
				INSERT INTO merchant_patterns (merchant_id, pattern, match_type, priority)
				VALUES (?, ?, ?, ?)
			`);
			const patternResult = insertPattern.run(merchant_id, normalizedPattern, match_type, priority);
			
			// 2. Update matching transactions
			let transactionsUpdated = 0;
			if (matchingTransactionIds.length > 0) {
				const placeholders = matchingTransactionIds.map(() => '?').join(',');
				const updateTransactions = db.prepare(`
					UPDATE transactions
					SET merchant_id = ?
					WHERE id IN (${placeholders})
					  AND merchant_id IS NULL
				`);
				const updateResult = updateTransactions.run(merchant_id, ...matchingTransactionIds);
				transactionsUpdated = updateResult.changes;
			}
			
			return {
				patternId: patternResult.lastInsertRowid,
				transactionsUpdated: transactionsUpdated
			};
		})(merchant_id, normalizedPattern, match_type, priority, matchingTransactionIds);
	}
};

// Statement file queries
export const statementFileQueries = {
	// Get all statement files, ordered by newest first
	getAll: () => {
		return db.prepare(`
			SELECT * FROM statement_files 
			ORDER BY year DESC, month DESC, uploaded_at DESC
		`).all();
	},

	// Get files for a specific month
	getByMonth: (year, month) => {
		return db.prepare(`
			SELECT * FROM statement_files 
			WHERE year = ? AND month = ?
			ORDER BY uploaded_at DESC
		`).all(year, month);
	},

	// Get unique months/years (for file library navigation)
	getMonths: () => {
		return db.prepare(`
			SELECT DISTINCT year, month 
			FROM statement_files 
			ORDER BY year DESC, month DESC
		`).all();
	},

	// Insert a new statement file record
	insert: (filename, file_path, month, year) => {
		return db.prepare(`
			INSERT INTO statement_files (filename, file_path, month, year)
			VALUES (?, ?, ?, ?)
		`).run(filename, file_path, month, year);
	},

	// Get a statement file by ID
	getById: (id) => {
		return db.prepare('SELECT * FROM statement_files WHERE id = ?').get(id);
	},

	// Delete a statement file record
	delete: (id) => {
		return db.prepare('DELETE FROM statement_files WHERE id = ?').run(id);
	}
};

