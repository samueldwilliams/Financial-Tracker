import { merchantMappingQueries, merchantPatternQueries } from '../db/queries.js';

/**
 * Base normalization: lowercase, Unicode normalize, remove diacritics, trim
 */
function normalizeBase(text) {
	if (!text || typeof text !== 'string') {
		return '';
	}

	// Convert to lowercase
	let normalized = text.toLowerCase();

	// Unicode normalize to NFD (decomposed form)
	normalized = normalized.normalize('NFD');

	// Remove diacritics (combining marks)
	normalized = normalized.replace(/[\u0300-\u036f]/g, '');

	// Trim whitespace
	normalized = normalized.trim();

	return normalized;
}

/**
 * Text normalization: base normalization + remove punctuation + normalize whitespace
 */
function normalizeText(text) {
	if (!text || typeof text !== 'string') {
		return '';
	}

	// Start with base normalization
	let normalized = normalizeBase(text);

	// Remove punctuation (keep alphanumeric and whitespace)
	normalized = normalized.replace(/[^\w\s]/g, '');

	// Normalize whitespace: collapse multiple spaces/tabs/newlines to single space
	normalized = normalized.replace(/\s+/g, ' ');

	// Trim again after whitespace normalization
	normalized = normalized.trim();

	return normalized;
}

/**
 * Normalize text for merchant matching
 * - Applies text normalization
 * - Removes common payment prefixes/suffixes
 * - Removes payment processor prefixes (sq *, square *, paypal *, stripe *)
 */
export function normalizeForMatching(text) {
	if (!text || typeof text !== 'string') {
		return '';
	}

	// Remove payment processor prefixes BEFORE normalization (they contain special chars)
	// These patterns match: "sq *", "square *", "paypal *", "stripe *", "ls *" (case-insensitive)
	let preprocessed = text;
	preprocessed = preprocessed.replace(/^sq\s*\*/i, '');
	preprocessed = preprocessed.replace(/^square\s*\*/i, '');
	preprocessed = preprocessed.replace(/^paypal\s*\*/i, '');
	preprocessed = preprocessed.replace(/^stripe\s*\*/i, '');
	preprocessed = preprocessed.replace(/^ls\s*\*/i, '');
	
	// Trim after removing prefixes
	preprocessed = preprocessed.trim();

	// Start with text normalization
	let normalized = normalizeText(preprocessed);

	// Common payment prefixes/suffixes to remove
	const paymentTerms = [
		'payment to',
		'online payment',
		'pos',
		'auth',
		'authorized user',
		'purchase authorized',
		'authorized purchase',
		'purchase',
		'authorized'
	];

	// Remove payment terms (case-insensitive, as text is already lowercase)
	for (const term of paymentTerms) {
		// Remove as prefix
		if (normalized.startsWith(term + ' ')) {
			normalized = normalized.substring(term.length + 1);
		}
		// Remove as suffix
		if (normalized.endsWith(' ' + term)) {
			normalized = normalized.substring(0, normalized.length - term.length - 1);
		}
		// Remove standalone (entire string)
		if (normalized === term) {
			normalized = '';
		}
	}

	// Normalize whitespace again after removing terms
	normalized = normalized.replace(/\s+/g, ' ').trim();

	return normalized;
}

/**
 * Match a transaction description to a merchant mapping
 * Returns the mapping if found, null otherwise
 * (Backward compatibility - unchanged)
 */
export function matchMerchant(description) {
	// Normalize the description before matching
	const normalizedDescription = normalizeForMatching(description);
	return merchantMappingQueries.findMatch(normalizedDescription);
}

/**
 * Match a transaction description to a merchant using pattern-based matching
 * Returns merchant info if found, null otherwise
 */
export function matchMerchantByPattern(description) {
	return merchantPatternQueries.findBestMatch(description);
}

/**
 * Apply merchant mapping to a transaction
 * Returns transaction with category, subcategory, and frequency filled in if match found
 * - First attempts pattern-based matching
 * - Falls back to legacy merchantMappingQueries if no pattern match found
 */
export function applyMerchantMapping(transaction) {
	// First attempt pattern-based matching
	const patternMatch = matchMerchantByPattern(transaction.description);
	
	if (patternMatch) {
		return {
			...transaction,
			merchant_id: patternMatch.merchant_id,
			category: patternMatch.category,
			subcategory: patternMatch.subcategory || transaction.subcategory,
			frequency: patternMatch.frequency || transaction.frequency
		};
	}
	
	// Fall back to existing merchantMappingQueries logic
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

