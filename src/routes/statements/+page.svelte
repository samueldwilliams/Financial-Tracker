<script>
	import { onMount } from 'svelte';
	
	let months = [];
	let selectedYear = null;
	let selectedMonth = null;
	let transactions = [];
	let loading = true;

	const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

	onMount(async () => {
		await loadMonths();
	});

	async function loadMonths() {
		try {
			const response = await fetch('/api/statements/months');
			const data = await response.json();
			
			// Group by year
			const grouped = {};
			data.forEach(item => {
				if (!grouped[item.year]) {
					grouped[item.year] = [];
				}
				grouped[item.year].push(item.month);
			});
			
			months = Object.keys(grouped)
				.sort((a, b) => parseInt(b) - parseInt(a))
				.map(year => ({
					year: parseInt(year),
					months: grouped[year].sort((a, b) => parseInt(b) - parseInt(a))
				}));
		} catch (error) {
			console.error('Error loading months:', error);
		}
	}

	async function selectMonth(year, month) {
		selectedYear = year;
		selectedMonth = month;
		loading = true;
		
		try {
			const response = await fetch(`/api/transactions/month/${year}/${month}`);
			transactions = await response.json();
		} catch (error) {
			console.error('Error loading transactions:', error);
		} finally {
			loading = false;
		}
	}

	async function exportToExcel() {
		if (!selectedYear || !selectedMonth) return;
		
		try {
			const response = await fetch(`/api/statements/export/${selectedYear}/${selectedMonth}`);
			const blob = await response.blob();
			const url = window.URL.createObjectURL(blob);
			const a = document.createElement('a');
			a.href = url;
			a.download = `transactions_${monthNames[selectedMonth - 1]}_${selectedYear}.xlsx`;
			document.body.appendChild(a);
			a.click();
			window.URL.revokeObjectURL(url);
			document.body.removeChild(a);
		} catch (error) {
			console.error('Error exporting:', error);
		}
	}
</script>

<div class="statements-page">
	<div class="file-library">
		<h2>Folder of Statements</h2>
		<div class="months-list">
			{#each months as { year, months: yearMonths }}
				<div class="year-group">
					<div class="year-label">{year}</div>
					{#each yearMonths as month}
						<button
							class="month-button"
							class:active={selectedYear === year && selectedMonth === month}
							on:click={() => selectMonth(year, month)}
						>
							{monthNames[month - 1]}
						</button>
					{/each}
				</div>
			{/each}
		</div>
	</div>

	<div class="database-viewer">
		<div class="viewer-header">
			<h2>SQLite Viewer of Database</h2>
			{#if selectedYear && selectedMonth}
				<button class="export-button" on:click={exportToExcel}>
					Export to Excel
				</button>
			{/if}
		</div>

		{#if loading}
			<div class="loading">Loading...</div>
		{:else if selectedYear && selectedMonth}
			<div class="table-container">
				<table class="transactions-table">
					<thead>
						<tr>
							<th>ID</th>
							<th>Date</th>
							<th>Post Date</th>
							<th>Description</th>
							<th>Amount</th>
							<th>Category</th>
							<th>Subcategory</th>
							<th>Account Type</th>
							<th>Transaction Type</th>
							<th>Card #</th>
							<th>Ref #</th>
							<th>Frequency</th>
						</tr>
					</thead>
					<tbody>
						{#each transactions as transaction}
							<tr>
								<td>{transaction.id}</td>
								<td>{transaction.date}</td>
								<td>{transaction.post_date || '-'}</td>
								<td>{transaction.description}</td>
								<td>${transaction.amount.toFixed(2)}</td>
								<td>{transaction.category || '-'}</td>
								<td>{transaction.subcategory || '-'}</td>
								<td>{transaction.account_type}</td>
								<td>{transaction.transaction_type || '-'}</td>
								<td>{transaction.card_number || '-'}</td>
								<td>{transaction.reference_number || '-'}</td>
								<td>{transaction.frequency || '-'}</td>
							</tr>
						{/each}
					</tbody>
				</table>
				{#if transactions.length === 0}
					<div class="empty-state">No transactions found for this month.</div>
				{/if}
			</div>
		{:else}
			<div class="empty-state">Select a month to view transactions</div>
		{/if}
	</div>
</div>

<style>
	.statements-page {
		display: flex;
		gap: 20px;
		height: calc(100vh - 100px);
	}

	.file-library {
		width: 250px;
		border: 1px solid #ddd;
		border-radius: 8px;
		padding: 15px;
		background-color: #f9f9f9;
		overflow-y: auto;
	}

	.file-library h2 {
		margin: 0 0 15px 0;
		font-size: 16px;
		font-weight: 600;
	}

	.months-list {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.year-group {
		display: flex;
		flex-direction: column;
		gap: 5px;
	}

	.year-label {
		font-weight: 600;
		font-size: 14px;
		margin-top: 10px;
	}

	.year-group:first-child .year-label {
		margin-top: 0;
	}

	.month-button {
		padding: 8px 12px;
		text-align: left;
		border: 1px solid #ddd;
		border-radius: 4px;
		background-color: white;
		cursor: pointer;
		font-size: 13px;
		margin-left: 15px;
		transition: all 0.2s;
	}

	.month-button:hover {
		background-color: #f0f0f0;
	}

	.month-button.active {
		background-color: #666;
		color: white;
		border-color: #666;
	}

	.database-viewer {
		flex: 1;
		border: 1px solid #ddd;
		border-radius: 8px;
		padding: 20px;
		background-color: white;
		display: flex;
		flex-direction: column;
		overflow: hidden;
	}

	.viewer-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 20px;
	}

	.viewer-header h2 {
		margin: 0;
		font-size: 18px;
	}

	.export-button {
		padding: 8px 16px;
		background-color: #4CAF50;
		color: white;
		border: none;
		border-radius: 4px;
		cursor: pointer;
		font-size: 14px;
	}

	.export-button:hover {
		background-color: #45a049;
	}

	.table-container {
		flex: 1;
		overflow: auto;
	}

	.transactions-table {
		width: 100%;
		border-collapse: collapse;
		font-size: 12px;
	}

	.transactions-table th {
		background-color: #f5f5f5;
		padding: 10px 8px;
		text-align: left;
		border-bottom: 2px solid #ddd;
		font-weight: 600;
		position: sticky;
		top: 0;
	}

	.transactions-table td {
		padding: 8px;
		border-bottom: 1px solid #eee;
	}

	.transactions-table tr:hover {
		background-color: #f9f9f9;
	}

	.loading,
	.empty-state {
		text-align: center;
		padding: 40px;
		color: #666;
	}
</style>

