<script>
	import { onMount } from 'svelte';
	
	// Declare params prop to silence SvelteKit warning
	export const params = {};
	
	let months = [];
	let accountNames = [];
	let statementFiles = [];
	let selectedYear = null;
	let selectedMonth = null;
	let selectedAccount = null;
	let selectedFile = null;
	let transactions = [];
	let accountBalances = [];
	let loading = true;
	let viewMode = 'transactions'; // 'transactions' or 'balances'

	const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

	onMount(async () => {
		await Promise.all([
			loadMonths(),
			loadAccountNames(),
			loadFiles()
		]);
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

	async function loadAccountNames() {
		try {
			const response = await fetch('/api/statements/account-names');
			if (response.ok) {
				accountNames = await response.json();
			}
		} catch (error) {
			console.error('Error loading account names:', error);
		}
	}

	async function loadFiles() {
		try {
			const response = await fetch('/api/statements/files');
			if (response.ok) {
				statementFiles = await response.json();
			}
		} catch (error) {
			console.error('Error loading files:', error);
		}
	}

	async function selectMonth(year, month) {
		selectedYear = year;
		selectedMonth = month;
		selectedAccount = null;
		selectedFile = null;
		viewMode = 'transactions';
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

	async function selectAccount(accountName) {
		selectedAccount = accountName;
		selectedYear = null;
		selectedMonth = null;
		viewMode = 'balances';
		loading = true;
		
		try {
			const response = await fetch(`/api/statements/account-balances/${encodeURIComponent(accountName)}`);
			if (response.ok) {
				accountBalances = await response.json();
			}
		} catch (error) {
			console.error('Error loading account balances:', error);
		} finally {
			loading = false;
		}
	}

	function groupFilesByAccount() {
		// If filenames contain account info, adjust grouping. Here we group by filename prefix before first '_'
		const grouped = {};
		for (const file of statementFiles) {
			const base = file.filename || '';
			const account = (base.split('_')[0] || 'Unknown').trim();
			if (!grouped[account]) grouped[account] = [];
			grouped[account].push(file);
		}
		return grouped;
	}

	function selectFile(file) {
		selectedFile = file;
		selectedAccount = null;
		selectedYear = file.year;
		selectedMonth = file.month;
		viewMode = 'transactions';
		selectMonth(file.year, file.month); // load transactions for that month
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

	function formatCurrency(amount) {
		return new Intl.NumberFormat('en-US', {
			style: 'currency',
			currency: 'USD'
		}).format(amount);
	}

	function formatDate(timestamp) {
		if (!timestamp) return '-';
		const date = new Date(timestamp);
		return date.toLocaleDateString() + ' ' + date.toLocaleTimeString();
	}
</script>

<div class="statements-page">
	<div class="file-library">
		<h2>Folder of Statements</h2>
		
		<!-- Account Balances Section -->
		{#if accountNames.length > 0}
			<div class="section-header">Account Balances</div>
			<div class="accounts-folder">
				{#each accountNames as accountName}
					<button
						class="account-folder-button"
						class:active={selectedAccount === accountName}
						on:click={() => selectAccount(accountName)}
					>
						📁 {accountName}
					</button>
				{/each}
			</div>
		{/if}

		<!-- Statement Files Section -->
		{#if statementFiles.length > 0}
			<div class="section-header">Statement Files</div>
			<div class="files-folder">
				{#each Object.entries(groupFilesByAccount()) as [account, files]}
					<div class="file-group">
						<div class="file-group-name">📁 {account}</div>
						{#each files as file}
							<button
								class="file-button"
								class:active={selectedFile && selectedFile.id === file.id}
								on:click={() => selectFile(file)}
							>
								{file.filename} ({monthNames[file.month - 1]} {file.year})
							</button>
						{/each}
					</div>
				{/each}
			</div>
		{/if}

		<!-- Transactions by Month Section -->
		{#if months.length > 0}
			<div class="section-header">Transactions by Month</div>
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
		{/if}
	</div>

	<div class="database-viewer">
		<div class="viewer-header">
			<h2>SQLite Viewer of Database</h2>
			{#if selectedYear && selectedMonth && viewMode === 'transactions'}
				<button class="export-button" on:click={exportToExcel}>
					Export to Excel
				</button>
			{/if}
		</div>

		{#if loading}
			<div class="loading">Loading...</div>
		{:else if viewMode === 'balances' && selectedAccount}
			<div class="table-container">
				<div class="view-title">Account: {selectedAccount}</div>
				<table class="balances-table">
					<thead>
						<tr>
							<th>ID</th>
							<th>Account Name</th>
							<th>Balance</th>
							<th>Month</th>
							<th>Year</th>
							<th>Updated At</th>
						</tr>
					</thead>
					<tbody>
						{#each accountBalances as balance}
							<tr>
								<td>{balance.id}</td>
								<td>{balance.account_name}</td>
								<td>{formatCurrency(balance.balance)}</td>
								<td>{monthNames[balance.month - 1]}</td>
								<td>{balance.year}</td>
								<td>{formatDate(balance.updated_at)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
				{#if accountBalances.length === 0}
					<div class="empty-state">No balance history found for this account.</div>
				{/if}
			</div>
		{:else if viewMode === 'transactions' && selectedYear && selectedMonth}
			<div class="table-container">
				{#if selectedFile && selectedFile.url}
					<div class="pdf-viewer">
						<iframe src={selectedFile.url} title="Statement PDF" />
					</div>
				{/if}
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
			<div class="empty-state">Select an account or month to view data</div>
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

	.section-header {
		font-weight: 600;
		font-size: 13px;
		color: #666;
		margin: 20px 0 10px 0;
		text-transform: uppercase;
		letter-spacing: 0.5px;
	}

	.section-header:first-of-type {
		margin-top: 0;
	}

	.accounts-folder {
		display: flex;
		flex-direction: column;
		gap: 5px;
		margin-bottom: 20px;
	}

	.files-folder {
		display: flex;
		flex-direction: column;
		gap: 10px;
		margin-bottom: 20px;
	}

	.file-group-name {
		font-weight: 600;
		font-size: 13px;
		margin-bottom: 5px;
	}

	.file-group {
		border: 1px solid #e5e5e5;
		border-radius: 6px;
		padding: 8px;
		background: #fff;
	}

	.account-folder-button {
		padding: 8px 12px;
		text-align: left;
		border: 1px solid #ddd;
		border-radius: 4px;
		background-color: white;
		cursor: pointer;
		font-size: 13px;
		transition: all 0.2s;
	}

	.account-folder-button:hover {
		background-color: #f0f0f0;
	}

	.account-folder-button.active {
		background-color: #4CAF50;
		color: white;
		border-color: #4CAF50;
	}

	.file-button {
		padding: 6px 10px;
		text-align: left;
		border: 1px solid #ddd;
		border-radius: 4px;
		background-color: white;
		cursor: pointer;
		font-size: 12px;
		margin-bottom: 4px;
		transition: all 0.2s;
		width: 100%;
	}

	.file-button:hover {
		background-color: #f0f0f0;
	}

	.file-button.active {
		background-color: #666;
		color: white;
		border-color: #666;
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

	.view-title {
		font-size: 16px;
		font-weight: 600;
		margin-bottom: 15px;
		color: #333;
	}

	.table-container {
		flex: 1;
		overflow: auto;
	}

	.pdf-viewer {
		margin-bottom: 12px;
		border: 1px solid #ddd;
		border-radius: 8px;
		overflow: hidden;
		height: 400px;
	}

	.pdf-viewer iframe {
		width: 100%;
		height: 100%;
		border: none;
		background: #f9f9f9;
	}

	.transactions-table,
	.balances-table {
		width: 100%;
		border-collapse: collapse;
		font-size: 12px;
	}

	.transactions-table th,
	.balances-table th {
		background-color: #f5f5f5;
		padding: 10px 8px;
		text-align: left;
		border-bottom: 2px solid #ddd;
		font-weight: 600;
		position: sticky;
		top: 0;
	}

	.transactions-table td,
	.balances-table td {
		padding: 8px;
		border-bottom: 1px solid #eee;
	}

	.transactions-table tr:hover,
	.balances-table tr:hover {
		background-color: #f9f9f9;
	}

	.loading,
	.empty-state {
		text-align: center;
		padding: 40px;
		color: #666;
	}
</style>

