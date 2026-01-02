<script>
	import { onMount } from 'svelte';
	
	let transactions = [];
	let merchants = [];
	let loading = true;
	let error = null;
	let assigning = {}; // Track which transactions are being assigned
	let previewCounts = {}; // Track preview counts for each transaction: { transactionId: count }
	let loadingPreviews = {}; // Track which transactions are loading previews
	let messages = {}; // Track success/error messages per transaction: { transactionId: { type: 'success'|'error', text: '...' } }
	
	// Generic patterns that should trigger a warning
	const genericPatterns = ['store', 'online', 'payment', 'purchase', 'transaction', 'charge', 'debit', 'credit', 'transfer', 'withdrawal', 'deposit'];
	
	function getSuggestedPattern(description) {
		if (!description || typeof description !== 'string') return '';
		
		// Start with lowercase
		let pattern = description.toLowerCase();
		
		// Remove numbers
		pattern = pattern.replace(/\d/g, '');
		
		// Remove special characters except spaces
		pattern = pattern.replace(/[^\w\s]/g, '');
		
		// Collapse multiple spaces to single space
		pattern = pattern.replace(/\s+/g, ' ');
		
		// Trim
		pattern = pattern.trim();
		
		// Remove common prefixes (case-insensitive, already lowercase)
		const prefixes = ['pos', 'payment to', 'auth', 'online payment', 'authorized user'];
		for (const prefix of prefixes) {
			// Remove as prefix
			if (pattern.startsWith(prefix + ' ')) {
				pattern = pattern.substring(prefix.length + 1);
			}
			// Remove as suffix
			if (pattern.endsWith(' ' + prefix)) {
				pattern = pattern.substring(0, pattern.length - prefix.length - 1);
			}
			// Remove standalone (entire string)
			if (pattern === prefix) {
				pattern = '';
			}
		}
		
		// Collapse spaces again and trim after removing prefixes
		pattern = pattern.replace(/\s+/g, ' ').trim();
		
		return pattern;
	}
	
	onMount(async () => {
		await Promise.all([loadUnmatched(), loadMerchants()]);
	});
	
	async function loadUnmatched() {
		try {
			loading = true;
			error = null;
			const response = await fetch('/api/transactions/unmatched');
			if (!response.ok) {
				throw new Error('Failed to load unmatched transactions');
			}
			const data = await response.json();
			// Initialize pattern and selectedMerchantId for each transaction
			transactions = data.map(t => ({
				...t,
				pattern: getSuggestedPattern(t.description),
				selectedMerchantId: null,
				previewTimeout: null
			}));
			
			// Load preview counts for all transactions
			for (const transaction of transactions) {
				if (transaction.pattern) {
					await previewPattern(transaction);
				}
			}
		} catch (err) {
			error = err.message;
			console.error('Error loading unmatched transactions:', err);
		} finally {
			loading = false;
		}
	}
	
	async function loadMerchants() {
		try {
			const response = await fetch('/api/merchants');
			if (response.ok) {
				merchants = await response.json();
			}
		} catch (err) {
			console.error('Error loading merchants:', err);
		}
	}
	
	async function previewPattern(transaction) {
		const pattern = transaction.pattern?.trim();
		if (!pattern) {
			previewCounts[transaction.id] = 0;
			return;
		}
		
		loadingPreviews[transaction.id] = true;
		try {
			const response = await fetch(`/api/merchant-patterns/preview?pattern=${encodeURIComponent(pattern)}`);
			if (response.ok) {
				const data = await response.json();
				previewCounts[transaction.id] = data.count || 0;
			} else {
				previewCounts[transaction.id] = 0;
			}
		} catch (err) {
			console.error('Error previewing pattern:', err);
			previewCounts[transaction.id] = 0;
		} finally {
			loadingPreviews[transaction.id] = false;
		}
	}
	
	function handlePatternChange(transaction) {
		// Debounce the preview call
		if (transaction.previewTimeout) {
			clearTimeout(transaction.previewTimeout);
		}
		transaction.previewTimeout = setTimeout(() => {
			previewPattern(transaction);
		}, 300); // Wait 300ms after user stops typing
	}
	
	function isPatternValid(pattern) {
		if (!pattern || typeof pattern !== 'string') return false;
		const trimmed = pattern.trim();
		return trimmed.length >= 3;
	}
	
	function isPatternGeneric(pattern) {
		if (!pattern || typeof pattern !== 'string') return false;
		const normalized = pattern.trim().toLowerCase();
		return genericPatterns.includes(normalized);
	}
	
	async function assignMerchant(transaction) {
		const merchantId = transaction.selectedMerchantId;
		const pattern = transaction.pattern || '';
		const trimmedPattern = pattern.trim();
		
		// Clear any previous messages
		messages[transaction.id] = null;
		
		// Validation checks
		if (merchantId == null || merchantId === '') {
			messages[transaction.id] = { type: 'error', text: 'Please select a merchant' };
			return;
		}
		
		if (!trimmedPattern) {
			messages[transaction.id] = { type: 'error', text: 'Pattern cannot be empty' };
			return;
		}
		
		if (!isPatternValid(trimmedPattern)) {
			messages[transaction.id] = { type: 'error', text: 'Pattern must be at least 3 characters long' };
			return;
		}
		
		// Check preview count
		const previewCount = previewCounts[transaction.id] ?? null;
		if (previewCount === null || previewCount === 0) {
			messages[transaction.id] = { type: 'error', text: 'Pattern must match at least one transaction' };
			return;
		}
		
		assigning[transaction.id] = true;
		messages[transaction.id] = null; // Clear messages when starting
		
		try {
			const response = await fetch('/api/transactions/assign-merchant', {
				method: 'POST',
				headers: {
					'Content-Type': 'application/json'
				},
				body: JSON.stringify({
					transaction_id: transaction.id,
					merchant_id: parseInt(merchantId), // Convert to number
					pattern: trimmedPattern
				})
			});
			
			if (!response.ok) {
				const errorData = await response.json();
				throw new Error(errorData.error || 'Failed to assign merchant');
			}
			
			// Show success message briefly before removing
			messages[transaction.id] = { type: 'success', text: 'Merchant assigned successfully!' };
			
			// Remove the transaction from the list after a short delay
			setTimeout(() => {
				transactions = transactions.filter(t => t.id !== transaction.id);
				messages[transaction.id] = null;
			}, 1500);
		} catch (err) {
			messages[transaction.id] = { type: 'error', text: err.message || 'Failed to assign merchant' };
			console.error('Error assigning merchant:', err);
		} finally {
			assigning[transaction.id] = false;
		}
	}
	
	function formatDate(dateString) {
		if (!dateString) return '';
		const date = new Date(dateString);
		return date.toLocaleDateString('en-US', { 
			year: 'numeric', 
			month: 'short', 
			day: 'numeric' 
		});
	}
	
	function formatCurrency(amount) {
		return new Intl.NumberFormat('en-US', {
			style: 'currency',
			currency: 'USD'
		}).format(amount);
	}
</script>

<div class="page-container">
	<h1>Unmatched Transactions</h1>
	
	{#if loading}
		<p>Loading...</p>
	{:else if error}
		<p class="error">Error: {error}</p>
	{:else if transactions.length === 0}
		<p class="empty-state">No unmatched transactions</p>
	{:else}
		<table>
			<thead>
				<tr>
					<th>Date</th>
					<th>Description</th>
					<th>Amount</th>
					<th>Merchant</th>
					<th>Pattern</th>
					<th>Action</th>
				</tr>
			</thead>
			<tbody>
				{#each transactions as transaction (transaction.id)}
					{@const hasMerchant = transaction.selectedMerchantId != null && transaction.selectedMerchantId !== '' && String(transaction.selectedMerchantId).trim() !== ''}
					{@const pattern = transaction.pattern?.trim() || ''}
					{@const hasPattern = pattern.length > 0}
					{@const isValidPattern = isPatternValid(pattern)}
					{@const isGeneric = isPatternGeneric(pattern)}
					{@const previewCount = previewCounts[transaction.id] ?? null}
					{@const hasMatches = previewCount !== null && previewCount > 0}
					{@const canAssign = hasMerchant && isValidPattern && hasMatches && !assigning[transaction.id]}
					{@const message = messages[transaction.id]}
					<tr>
						<td>{formatDate(transaction.date)}</td>
						<td>{transaction.description}</td>
						<td>{formatCurrency(transaction.amount)}</td>
						<td>
							<select 
								bind:value={transaction.selectedMerchantId}
								disabled={assigning[transaction.id]}
							>
								<option value="">Select merchant...</option>
								{#each merchants as merchant}
									<option value={merchant.id}>{merchant.canonical_name}</option>
								{/each}
							</select>
						</td>
						<td>
							<input 
								type="text"
								bind:value={transaction.pattern}
								on:input={() => {
									handlePatternChange(transaction);
									// Clear messages when user types
									if (messages[transaction.id]) {
										messages[transaction.id] = null;
									}
								}}
								placeholder="Pattern"
								disabled={assigning[transaction.id]}
								class:pattern-error={hasPattern && !isValidPattern}
								class:pattern-warning={isValidPattern && isGeneric}
							/>
							{#if hasPattern}
								<div class="preview-info">
									{#if loadingPreviews[transaction.id]}
										<span class="preview-loading">Checking...</span>
									{:else if previewCount !== null}
										<span class:preview-warning={previewCount === 0} class:preview-success={previewCount > 0}>
											This pattern will match {previewCount} existing transaction{previewCount !== 1 ? 's' : ''}
										</span>
									{/if}
									{#if isValidPattern && isGeneric}
										<div class="generic-warning">
											⚠️ Warning: This pattern is very generic and may match many unrelated transactions
										</div>
									{/if}
									{#if hasPattern && !isValidPattern}
										<div class="validation-error">
											Pattern must be at least 3 characters long
										</div>
									{/if}
								</div>
							{/if}
							{#if message}
								<div class="message" class:message-success={message.type === 'success'} class:message-error={message.type === 'error'}>
									{message.text}
								</div>
							{/if}
						</td>
						<td>
							<button 
								on:click={() => assignMerchant(transaction)}
								disabled={!canAssign || assigning[transaction.id]}
							>
								{assigning[transaction.id] ? 'Assigning...' : 'Assign'}
							</button>
						</td>
					</tr>
				{/each}
			</tbody>
		</table>
	{/if}
</div>

<style>
	.page-container {
		padding: 20px;
		max-width: 1200px;
		margin: 0 auto;
	}
	
	h1 {
		margin-bottom: 20px;
		font-size: 24px;
	}
	
	table {
		width: 100%;
		border-collapse: collapse;
		margin-top: 20px;
	}
	
	thead {
		background-color: #f5f5f5;
	}
	
	th, td {
		padding: 12px;
		text-align: left;
		border-bottom: 1px solid #ddd;
	}
	
	th {
		font-weight: 600;
	}
	
	tbody tr:hover {
		background-color: #f9f9f9;
	}
	
	select, input[type="text"] {
		padding: 6px;
		border: 1px solid #ddd;
		border-radius: 4px;
		font-size: 14px;
		width: 100%;
	}
	
	select:disabled, input:disabled {
		background-color: #f5f5f5;
		cursor: not-allowed;
	}
	
	button {
		padding: 6px 12px;
		background-color: #666;
		color: white;
		border: none;
		border-radius: 4px;
		cursor: pointer;
		font-size: 14px;
	}
	
	button:hover:not(:disabled) {
		background-color: #555;
	}
	
	button:disabled {
		background-color: #ccc;
		cursor: not-allowed;
	}
	
	.empty-state {
		padding: 40px;
		text-align: center;
		color: #666;
		font-style: italic;
	}
	
	.error {
		color: #d32f2f;
		padding: 20px;
		background-color: #ffebee;
		border-radius: 4px;
	}
	
	.preview-info {
		margin-top: 4px;
		font-size: 12px;
	}
	
	.preview-loading {
		color: #666;
		font-style: italic;
	}
	
	.preview-success {
		color: #2e7d32;
	}
	
	.preview-warning {
		color: #d32f2f;
		font-weight: 500;
	}
	
	.pattern-error {
		border-color: #d32f2f !important;
		background-color: #ffebee;
	}
	
	.pattern-warning {
		border-color: #f57c00 !important;
		background-color: #fff3e0;
	}
	
	.generic-warning {
		margin-top: 4px;
		font-size: 11px;
		color: #f57c00;
		font-weight: 500;
	}
	
	.validation-error {
		margin-top: 4px;
		font-size: 11px;
		color: #d32f2f;
		font-weight: 500;
	}
	
	.message {
		margin-top: 6px;
		padding: 6px 8px;
		border-radius: 4px;
		font-size: 12px;
		font-weight: 500;
	}
	
	.message-success {
		background-color: #e8f5e9;
		color: #2e7d32;
		border: 1px solid #4caf50;
	}
	
	.message-error {
		background-color: #ffebee;
		color: #d32f2f;
		border: 1px solid #f44336;
	}
</style>

