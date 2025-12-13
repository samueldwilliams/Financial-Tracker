// PDF parsing service - minimal implementation
// Customize the regex parsing to fit your bank statement format.

// Expected output fields for each transaction:
// - date (ISO yyyy-mm-dd)
// - amount (number, negative for debits)
// - description (string)
// - account_type (e.g., 'checking' or 'credit')
// - Optional: post_date, category, subcategory, transaction_type,
//   card_number, reference_number, frequency, statement_file_id

// Example line format handled below:
// 01/15  -23.45  GROCERY STORE ANYTOWN
const lineRegex = /^(\d{1,2}\/\d{1,2})\s+(-?\d{1,3}(?:,\d{3})*(?:\.\d{2})?)\s+(.*)$/;

export function extractTransactions(pdfText) {
	const lines = pdfText.split('\n').map(l => l.trim()).filter(Boolean);
	const currentYear = new Date().getFullYear();
	const transactions = [];

	for (const line of lines) {
		const match = lineRegex.exec(line);
		if (!match) continue;

		const [ , mmdd, amtStr, desc ] = match;
		const [m, d] = mmdd.split('/').map(Number);
		// Heuristic: assume current year; adjust if needed for your statements
		const isoDate = new Date(currentYear, m - 1, d).toISOString().slice(0, 10);

		// Remove commas, parse float
		const amount = parseFloat(amtStr.replace(/,/g, ''));

		transactions.push({
			date: isoDate,
			amount,
			description: desc,
			account_type: 'checking' // adjust if you can infer
		});
	}

	return transactions;
}

export function extractDateRange(pdfText) {
	// Placeholder; can be implemented for duplicate detection
	return {
		startDate: null,
		endDate: null
	};
}

