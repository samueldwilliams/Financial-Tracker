// PDF parsing service for bank statements
// Supports: Wells Fargo checking statements and credit card statements

/**
 * Detect statement type based on PDF text
 */
function detectStatementType(pdfText) {
	if (!pdfText || typeof pdfText !== 'string') {
		console.log('Invalid PDF text provided');
		return 'checking';
	}
	
	const text = pdfText.toLowerCase();
	
	console.log('Detecting statement type...');
	console.log('Text length:', text.length);
	console.log('Text preview (first 500 chars):', text.substring(0, 500));
	
	// Credit card indicators - check multiple patterns
	const hasPurchases = text.includes('purchases, balance transfers') || 
	                     text.includes('purchases balance transfers') ||
	                     text.includes('purchases, balance');
	const hasCardEnding = text.includes('card ending') || text.includes('cardending');
	const hasCreditCardHeaders = text.includes('trans date') && text.includes('post date') && text.includes('charges');
	
	console.log('Credit card indicators:', {
		hasPurchases,
		hasCardEnding,
		hasCreditCardHeaders
	});
	
	if (hasPurchases || hasCardEnding || hasCreditCardHeaders) {
		console.log('✓ Detected as CREDIT_CARD');
		return 'credit_card';
	}
	
	console.log('✓ Detected as CHECKING (default)');
	return 'checking';
}

/**
 * Extract transactions from credit card statement
 * Format: Card Ending | Trans Date | Post Date | Reference Number | Description | Credits | Charges
 * Example: 6023 08/12 08/12 24137467101A8DDDJ USPS PO 0711340751 BUENA VISTA CO 9.59
 */
function extractCreditCardTransactions(pdfText, statementYear, statementMonth) {
	const lines = pdfText.split('\n').map(l => l.trim()).filter(Boolean);
	const transactions = [];
	
	// Regex to match date (MM/DD format)
	const dateRegex = /(\d{1,2}\/\d{1,2})/g;
	
	// Regex to match amounts (with or without commas, with decimal)
	const amountRegex = /(\d{1,3}(?:,\d{3})*\.\d{2})/g;
	
	// Regex to match reference number (long alphanumeric, 10+ chars)
	const refNumberRegex = /\b([A-Z0-9]{10,})\b/;
	
	let inPurchasesSection = false;
	let pastHeader = false;
	
	// Debug: log first few lines to see what we're working with
	console.log('Credit card parser - first 20 lines:', lines.slice(0, 20));
	
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		const lineLower = line.toLowerCase();
		
		// Detect when we enter the purchases section
		if (lineLower.includes('purchases, balance transfers') || 
		    lineLower.includes('purchases balance transfers') ||
		    lineLower.includes('purchases, balance')) {
			inPurchasesSection = true;
			pastHeader = false;
			console.log('Found purchases section at line', i);
			continue;
		}
		
		// Stop at totals - only stop at the actual total line, not section headers
		if (inPurchasesSection && (
			lineLower.includes('total purchases, balance transfers') ||
			lineLower.includes('total purchases balance transfers') ||
			(lineLower.includes('total purchases') && (lineLower.includes('this period') || amountRegex.test(line)))
		)) {
			console.log('Stopping at TOTAL line', i, ':', line);
			break;
		}
		
		if (!inPurchasesSection) continue;
		
		// Skip header row (Card Ending, Trans Date, etc.)
		// Header might be on one line or split across lines
		if (!pastHeader) {
			// Check if this looks like a header line with column names
			if (lineLower.includes('card ending') || 
			    (lineLower.includes('trans date') && lineLower.includes('post date')) ||
			    (lineLower.includes('reference number') && lineLower.includes('description'))) {
				pastHeader = true;
				console.log('Header detected at line', i, '- marking as past header');
				continue;
			}
			// If we're in purchases section and see a line that starts with 4 digits (card ending),
			// we've definitely passed the header - start processing transactions
			if (line.match(/^\d{4}/)) {
				pastHeader = true;
				console.log('Transaction line found at line', i, '- marking as past header');
				// Don't continue - process this line as a transaction below
			} else {
				// Still in header or other non-transaction content, skip this line
				continue;
			}
		}
		
		// Log transaction lines we're processing
		if (line.match(/^\d{4}/)) {
			console.log('Processing transaction line', i, ':', line.substring(0, 80));
		}
		
		// Look for lines that start with card ending (4 digits) followed by dates
		// Pattern from debug: 602308/1208/1224137467101A8DDDJUSPS PO 0711340751 BUENA VISTA  CO9.59
		// Format: CARD(4digits)DATE(MM/DD)DATE(MM/DD)REFNUM DESCRIPTION AMOUNT
		
		// Check if line starts with 4 digits
		const cardEndingMatch = line.match(/^(\d{4})/);
		if (!cardEndingMatch) continue;
		
		const cardNumber = cardEndingMatch[1];
		const lineAfterCard = line.substring(4);
		
		// Debug log
		console.log('Processing line', i, ':', line.substring(0, 80));
		
		// Extract dates (should be two dates: Trans Date and Post Date)
		// Dates might be concatenated like "08/1208/12" or have spaces "08/12 08/12"
		const dates = [];
		while (true) {
			const dateMatch = dateRegex.exec(lineAfterCard);
			if (!dateMatch) break;
			dates.push({
				date: dateMatch[1],
				index: dateMatch.index + 4 // Add 4 for card ending offset
			});
			dateRegex.lastIndex = dateMatch.index + dateMatch[0].length;
		}
		dateRegex.lastIndex = 0; // Reset
		
		// Need at least one date, preferably two
		if (dates.length < 1) {
			console.log('  No dates found, skipping');
			continue;
		}
		
		console.log('  Found', dates.length, 'dates:', dates.map(d => d.date));
		
		// Use first date as transaction date, second as post date
		const transDateStr = dates[0].date;
		const postDateStr = dates.length > 1 ? dates[1].date : null;
		
		const [transMonth, transDay] = transDateStr.split('/').map(Number);
		// Determine year based on transaction month relative to statement month
		// Statements often include transactions from adjacent months, and can span year boundaries
		let transYear = statementYear;
		
		if (transMonth > statementMonth) {
			// Transaction month is after statement month
			const monthDiff = transMonth - statementMonth;
			if (monthDiff > 6) {
				// Large gap - likely from previous year
				// Examples: Jan statement (1) with Dec transactions (12): diff=11 → previous year
				//            Feb statement (2) with Dec transactions (12): diff=10 → previous year
				transYear = statementYear - 1;
			}
			// Small gap (1-6 months) - same year
			// Examples: May statement (5) with June transactions (6): diff=1 → same year
		} else if (transMonth < statementMonth) {
			// Transaction month is before statement month
			const monthDiff = statementMonth - transMonth;
			if (monthDiff > 6) {
				// Large gap - likely from next year
				// Examples: Dec statement (12) with Jan transactions (1): diff=11 → next year
				//            Nov statement (11) with Jan transactions (1): diff=10 → next year
				transYear = statementYear + 1;
			}
			// Small gap (1-6 months) - same year
			// Examples: May statement (5) with April transactions (4): diff=1 → same year
		}
		// If transMonth === statementMonth, use same year (already set)
		
		const isoDate = `${transYear}-${String(transMonth).padStart(2, '0')}-${String(transDay).padStart(2, '0')}`;
		
		let postDate = null;
		if (postDateStr) {
			const [postMonth, postDay] = postDateStr.split('/').map(Number);
			let postYear = statementYear;
			
			if (postMonth > statementMonth) {
				const monthDiff = postMonth - statementMonth;
				if (monthDiff > 6) {
					postYear = statementYear - 1;
				}
			} else if (postMonth < statementMonth) {
				const monthDiff = statementMonth - postMonth;
				if (monthDiff > 6) {
					postYear = statementYear + 1;
				}
			}
			
			postDate = `${postYear}-${String(postMonth).padStart(2, '0')}-${String(postDay).padStart(2, '0')}`;
		}
		
		// Find where dates end (start of reference number)
		const lastDateEnd = dates.length > 1 
			? dates[1].index + dates[1].date.length 
			: dates[0].index + dates[0].date.length;
		const lineAfterDates = line.substring(lastDateEnd);
		
		// Extract reference number - it's always exactly 17 characters long, all alphanumeric
		// The description starts immediately after the reference number (no space)
		// Pattern: REFNUMDESCRIPTION (e.g., "24137467101A8DDDJUSPS PO...")
		const referenceNumber = lineAfterDates.substring(0, 17);
		const descStartIndex = lastDateEnd + 17;
		
		// Extract amount (last amount in the line, typically at the end)
		const amounts = [];
		let amountSearchStart = 0;
		while (true) {
			const match = amountRegex.exec(line);
			if (!match) break;
			amounts.push({
				value: parseFloat(match[0].replace(/,/g, '')),
				index: match.index
			});
			amountSearchStart = match.index + match[0].length;
			amountRegex.lastIndex = amountSearchStart;
		}
		amountRegex.lastIndex = 0; // Reset
		
		let chargeAmount = null;
		let amountEndIndex = null;
		let description = '';
		
		// Check if amount is on the same line
		if (amounts.length > 0) {
			// Standard single-line transaction
			chargeAmount = amounts[amounts.length - 1].value;
			amountEndIndex = amounts[amounts.length - 1].index;
			description = line.substring(descStartIndex, amountEndIndex).trim();
		} else {
			// Multi-line transaction (e.g., airline tickets with flight details)
			// Look ahead in subsequent lines for description and amount
			console.log('  No amount on same line, checking for multi-line transaction');
			
			let foundDescription = false;
			let foundAmount = false;
			// Look ahead up to 30 lines, but stop if we hit the next transaction (another 4-digit card line)
			const maxLookahead = Math.min(i + 30, lines.length);
			
			for (let j = i + 1; j < maxLookahead && (!foundDescription || !foundAmount); j++) {
				const nextLineRaw = lines[j];
				const nextLine = nextLineRaw.trim();

				// If we hit the next REAL transaction line, stop looking.
				// A real transaction line starts with 4 digits (card ending) immediately
				// followed by concatenated dates like 10/04 (no space, but with '/'),
				// e.g. "602310/0410/04...". Lines like "7405..." without a "/" right
				// after are often just extra reference lines, not new transactions.
				if (nextLine.match(/^\d{4}\d{2}\/\d{2}/) || nextLine.match(/^\d{4}\s+\d{1,2}\/\d{1,2}/)) {
					console.log('  Hit next transaction at line', j, '- stopping multiline scan');
					break;
				}
				
				// Skip specific detail lines (but NOT merchant descriptions, even if all caps):
				// - Dates in MM/DD/YY format
				// - Flight numbers like "1 AA Q" or "2 QR Q"
				// - Currency info like "JP YEN"
				// - Conversion rate lines like "589.00  X    0.00645161"
				// - Simple city pairs (exactly two words, both all caps)
				// - Lines starting with "-" (post date indicators)
				if (nextLine.match(/^\d{1,2}\/\d{1,2}\/\d{2}$/) || // Date alone
				    nextLine.match(/^\d+\s+[A-Z]{2}\s+[A-Z]$/) || // Flight number
				    nextLine.match(/^[A-Z]{2}\s+YEN$/i) || // Currency like "JP YEN"
				    nextLine.match(/\d+\.\d+\s+X\s+\d+\.\d+/) || // Conversion rate
				    nextLine.match(/^-\s*\d{1,2}\/\d{1,2}$/) || // Post date indicator
				    (nextLine.match(/^[A-Z]+\s+[A-Z]+$/) && nextLine.length < 30)) { // Short city pair (2 words, <30 chars)
					continue; // Skip these detail lines
				}
				
				// Check if this line is the description (contains merchant name)
				// Merchant descriptions can be all caps, have numbers, have location info
				if (!foundDescription && nextLine.length > 5 && 
				    /[A-Z]/.test(nextLine) && 
				    !nextLine.match(/^\d{1,3}(?:,\d{3})*\.\d{2}$/) && // Not just an amount
				    !nextLine.match(/^\d+\.\d+\s+X\s+\d+\.\d+/) && // Not a conversion rate
				    !nextLine.match(/^[A-Z]{2}\s+YEN$/i)) { // Not currency info
					// This looks like a description line
					description = nextLine;
					foundDescription = true;
					console.log('  Found description on line', j, ':', description.substring(0, 80));
					continue;
				}
				
				// Check if this line is just an amount (e.g. "686.66")
				if (foundDescription && !foundAmount) {
					const amountMatch = nextLine.match(/^(\d{1,3}(?:,\d{3})*\.\d{2})$/);
					if (amountMatch) {
						chargeAmount = parseFloat(amountMatch[1].replace(/,/g, ''));
						foundAmount = true;
						console.log('  Found amount on line', j, ':', chargeAmount);
						break; // Found both, stop looking
					}
				}
			}
			
			// If we didn't find both, this might not be a valid transaction
			if (!foundDescription || !foundAmount) {
				console.log('  Could not find description or amount in multi-line transaction, skipping');
				continue;
			}
		}
		
		// Clean up description - remove extra whitespace
		description = description.replace(/\s+/g, ' ').trim();
		
		// Skip if description is empty or too short
		if (!description || description.length < 3) {
			console.log('  Description too short or empty:', description);
			continue;
		}
		
		// Determine transaction type and amount
		let transactionType = null;
		const descLower = description.toLowerCase();
		
		// Determine amount - credit card charges are expenses (negative by default)
		// Payments/credits are positive (reduce debt)
		let amount;
		if (descLower.includes('payment') || descLower.includes('credit')) {
			transactionType = 'payment';
			amount = chargeAmount; // Positive for payments/credits
		} else {
			amount = -chargeAmount; // Negative for charges
			if (descLower.includes('fee')) {
				transactionType = 'fee';
			} else if (descLower.includes('interest')) {
				transactionType = 'interest';
			}
		}
		
		console.log('  Extracted transaction:', {
			cardNumber,
			date: isoDate,
			postDate,
			referenceNumber,
			description: description.substring(0, 50),
			amount
		});
		
		transactions.push({
			date: isoDate,
			post_date: postDate,
			amount: amount,
			description: description,
			account_type: 'credit_card',
			card_number: cardNumber,
			reference_number: referenceNumber,
			transaction_type: transactionType
		});
	}
	
	return transactions;
}

/**
 * Main extraction function - auto-detects statement type and routes to appropriate parser
 */
export function extractTransactions(pdfText, statementYear, statementMonth) {
	console.log('extractTransactions called with year:', statementYear, 'month:', statementMonth);
	const statementType = detectStatementType(pdfText);
	
	if (statementType === 'credit_card') {
		console.log('Routing to credit card parser');
		return extractCreditCardTransactions(pdfText, statementYear, statementMonth);
	}
	
	console.log('Routing to checking account parser');
	// Default to checking account parser
	return extractCheckingTransactions(pdfText, statementYear, statementMonth);
}

/**
 * Extract transactions from checking account statement
 * Format: Date | Check# | Description | Deposits/Additions | Withdrawals/Subtractions | Balance
 */
function extractCheckingTransactions(pdfText, statementYear, statementMonth) {
	const lines = pdfText.split('\n').map(l => l.trim()).filter(Boolean);
	const transactions = [];
	
	// Regex to match date at start of line (MM/DD format)
	const dateRegex = /^(\d{1,2}\/\d{1,2})/;
	
	// Regex to match amounts (with or without commas, with decimal)
	const amountRegex = /(\d{1,3}(?:,\d{3})*\.\d{2})/g;
	
	let currentTransaction = null;
	let inTransactionHistory = false;
	
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i];
		
		// Detect when we enter the transaction history section
		if (line.toLowerCase().includes('transaction history')) {
			inTransactionHistory = true;
			continue;
		}
		
		// Stop at totals row
		if (line.toLowerCase().includes('totals') && inTransactionHistory) {
			break;
		}
		
		if (!inTransactionHistory) continue;
		
		// Check if line starts with a date
		const dateMatch = line.match(dateRegex);
		
		if (dateMatch) {
			// Save previous transaction if exists
			if (currentTransaction) {
				transactions.push(currentTransaction);
			}
			
			// Start new transaction
			const dateStr = dateMatch[1];
			const [month, day] = dateStr.split('/').map(Number);
			
			// Determine year based on transaction month relative to statement month
			// Statements often include transactions from adjacent months, and can span year boundaries
			let year = statementYear;
			
			if (month > statementMonth) {
				// Transaction month is after statement month
				const monthDiff = month - statementMonth;
				if (monthDiff > 6) {
					// Large gap - likely from previous year
					// Examples: Jan statement (1) with Dec transactions (12): diff=11 → previous year
					//            Feb statement (2) with Dec transactions (12): diff=10 → previous year
					year = statementYear - 1;
				}
				// Small gap (1-6 months) - same year
				// Examples: May statement (5) with June transactions (6): diff=1 → same year
			} else if (month < statementMonth) {
				// Transaction month is before statement month
				const monthDiff = statementMonth - month;
				if (monthDiff > 6) {
					// Large gap - likely from next year
					// Examples: Dec statement (12) with Jan transactions (1): diff=11 → next year
					//            Nov statement (11) with Jan transactions (1): diff=10 → next year
					year = statementYear + 1;
				}
				// Small gap (1-6 months) - same year
				// Examples: May statement (5) with April transactions (4): diff=1 → same year
			}
			// If month === statementMonth, use same year (already set)
			
			const isoDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
			
			// Find all amounts in the line and their positions
			const allAmountMatches = [];
			let searchStart = 0;
			while (true) {
				const match = amountRegex.exec(line);
				if (!match) break;
				allAmountMatches.push({
					amount: match[0],
					index: match.index,
					value: parseFloat(match[0].replace(/,/g, ''))
				});
				searchStart = match.index + match[0].length;
				amountRegex.lastIndex = searchStart;
			}
			// Reset regex
			amountRegex.lastIndex = 0;
			
			// Find description - everything between date and first amount
			const descStartIndex = dateMatch.index + dateMatch[0].length;
			let description = '';
			
			if (allAmountMatches.length > 0) {
				// Description is between date and first amount
				// Make sure we stop before the first amount
				const firstAmountIndex = allAmountMatches[0].index;
				description = line.substring(descStartIndex, firstAmountIndex).trim();
			} else {
				// No amounts on this line, description is rest of line
				description = line.substring(descStartIndex).trim();
			}
			
			// Remove check number if present (just digits at start of description)
			description = description.replace(/^\d+\s+/, '');
			
			// Clean up any trailing amounts that might have been included
			// Remove any amount-like patterns at the end of description
			description = description.replace(/\s+\d{1,3}(?:,\d{3})*\.\d{2}\s*$/, '').trim();
			
			// Determine if deposit or withdrawal using the amounts we found
			// Pattern: Date [Check#] Description | Deposits/Additions | Withdrawals/Subtractions | Balance
			let amount = 0;
			
			if (allAmountMatches.length === 0) {
				// No amounts on this line - might be on continuation line
				amount = 0;
			} else if (allAmountMatches.length === 1) {
				// Only one amount - could be deposit or withdrawal
				// Check description for clues
				const descLower = description.toLowerCase();
				if (descLower.includes('reward') || descLower.includes('deposit') || 
				    descLower.includes('addition') || descLower.includes('credit')) {
					amount = allAmountMatches[0].value; // Deposit (positive)
				} else {
					amount = -allAmountMatches[0].value; // Withdrawal (negative)
				}
			} else if (allAmountMatches.length === 2) {
				// Two amounts - first is transaction, second is balance
				// Check description to see if it's a deposit or withdrawal
				const descLower = description.toLowerCase();
				if (descLower.includes('reward') || descLower.includes('deposit') || 
				    descLower.includes('addition') || descLower.includes('credit')) {
					// Deposit - first amount is the transaction (positive)
					amount = allAmountMatches[0].value;
				} else {
					// Withdrawal - first amount is the transaction (negative)
					amount = -allAmountMatches[0].value;
				}
			} else if (allAmountMatches.length >= 3) {
				// Three or more amounts - likely: deposit column, withdrawal column, balance
				// The balance is usually the last one
				// First two are likely deposit and withdrawal columns
				// Check description to determine which one to use
				const descLower = description.toLowerCase();
				if (descLower.includes('reward') || descLower.includes('deposit') || 
				    descLower.includes('addition') || descLower.includes('credit')) {
					// Deposit - use first amount (deposit column)
					amount = allAmountMatches[0].value;
				} else {
					// Withdrawal - use second amount (withdrawal column) or first if second is zero
					if (allAmountMatches[1].value > 0) {
						amount = -allAmountMatches[1].value;
					} else {
						amount = -allAmountMatches[0].value;
					}
				}
			}
			
			// Extract card number from description (Card XXXX pattern)
			const cardMatch = description.match(/Card\s+(\d{4})/i);
			const cardNumber = cardMatch ? cardMatch[1] : null;
			
			// Extract reference number (various patterns like S followed by digits)
			const refMatch = description.match(/S(\d+)/) ||
			                 description.match(/(?:Ref|Reference|ID)\s*[#:]?\s*(\w+)/i);
			const referenceNumber = refMatch ? refMatch[1] : null;
			
			// Determine transaction type from description
			let transactionType = null;
			if (description.includes('Recurring Payment')) {
				transactionType = 'recurring';
			} else if (description.includes('ATM')) {
				transactionType = 'atm';
			} else if (description.includes('Auto Pay')) {
				transactionType = 'autopay';
			} else if (description.includes('Fee')) {
				transactionType = 'fee';
			} else if (description.includes('Rewards')) {
				transactionType = 'reward';
			}
			
			currentTransaction = {
				date: isoDate,
				amount: amount,
				description: description.trim(),
				account_type: 'checking',
				card_number: cardNumber,
				reference_number: referenceNumber,
				transaction_type: transactionType
			};
		} else if (currentTransaction) {
			// Continuation line - could be description or amount line
			// Check if this line has amounts
			const amounts = [];
			let searchStart = 0;
			while (true) {
				const match = amountRegex.exec(line);
				if (!match) break;
				amounts.push({
					amount: match[0],
					value: parseFloat(match[0].replace(/,/g, ''))
				});
				searchStart = match.index + match[0].length;
				amountRegex.lastIndex = searchStart;
			}
			// Reset regex
			amountRegex.lastIndex = 0;
			
			if (amounts.length > 0 && currentTransaction.amount === 0) {
				// This line has amounts and we haven't set the amount yet
				// This is the amount line for the current transaction
				if (amounts.length === 1) {
					// Single amount - check if it's a deposit based on description
					const descLower = currentTransaction.description.toLowerCase();
					if (descLower.includes('reward') || descLower.includes('deposit') || 
					    descLower.includes('addition') || descLower.includes('credit')) {
						currentTransaction.amount = amounts[0].value; // Deposit (positive)
					} else {
						currentTransaction.amount = -amounts[0].value; // Withdrawal (negative)
					}
				} else if (amounts.length === 2) {
					// Two amounts - first is transaction, second is balance
					// First amount is the transaction amount (withdrawal)
					currentTransaction.amount = -amounts[0].value;
				}
			} else if (!dateRegex.test(line)) {
				// No amounts or amount already set - continuation of description
				currentTransaction.description += ' ' + line;
			}
		}
	}
	
	// Don't forget the last transaction
	if (currentTransaction) {
		transactions.push(currentTransaction);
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

