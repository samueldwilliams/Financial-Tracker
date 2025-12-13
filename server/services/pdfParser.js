// PDF parsing service for Wells Fargo checking statements
// Format: Date | Check# | Description | Deposits/Additions | Withdrawals/Subtractions | Balance

export function extractTransactions(pdfText, statementYear, statementMonth) {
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
			
			// Use statement year/month, but if date is in next month, use previous year
			let year = statementYear;
			if (month > statementMonth) {
				year = statementYear - 1;
			}
			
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

