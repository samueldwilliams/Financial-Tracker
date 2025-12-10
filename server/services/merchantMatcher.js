import { merchantMappingQueries } from '../db/queries.js';

/**
 * Match a transaction description to a merchant mapping
 * Returns the mapping if found, null otherwise
 */
export function matchMerchant(description) {
	return merchantMappingQueries.findMatch(description);
}

/**
 * Apply merchant mapping to a transaction
 * Returns transaction with category, subcategory, and frequency filled in if match found
 */
export function applyMerchantMapping(transaction) {
	const mapping = matchMerchant(transaction.description);
	
	if (mapping) {
		return {
			...transaction,
			category: mapping.category,
			subcategory: mapping.subcategory || transaction.subcategory,
			frequency: mapping.frequency || transaction.frequency
		};
	}
	
	return transaction;
}

/**
 * Apply merchant mappings to multiple transactions
 */
export function applyMerchantMappings(transactions) {
	return transactions.map(transaction => applyMerchantMapping(transaction));
}

