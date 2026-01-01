<script>
	import { onMount } from 'svelte';
	
	let transactions = [];
	let loading = true;
	let error = null;
	
	onMount(async () => {
		await loadUnmatched();
	});
	
	async function loadUnmatched() {
		try {
			loading = true;
			error = null;
			const response = await fetch('/api/transactions/unmatched');
			if (!response.ok) {
				throw new Error('Failed to load unmatched transactions');
			}
			transactions = await response.json();
		} catch (err) {
			error = err.message;
			console.error('Error loading unmatched transactions:', err);
		} finally {
			loading = false;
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
				</tr>
			</thead>
			<tbody>
				{#each transactions as transaction}
					<tr>
						<td>{formatDate(transaction.date)}</td>
						<td>{transaction.description}</td>
						<td>{formatCurrency(transaction.amount)}</td>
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
</style>

