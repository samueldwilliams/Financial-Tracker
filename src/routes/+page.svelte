<script>
	import { onMount } from 'svelte';
	
	// Declare params prop to silence SvelteKit warning
	export const params = {};
	
	let accounts = [];
	let loading = true;
	let selectedYear = new Date().getFullYear();
	let selectedMonth = new Date().getMonth() + 1;

	const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

	onMount(async () => {
		await loadAccounts();
		// Refresh accounts every 5 seconds to catch new entries
		setInterval(loadAccounts, 5000);
	});

	async function loadAccounts() {
		try {
			const response = await fetch(`/api/dashboard/balances?year=${selectedYear}&month=${selectedMonth}`);
			if (response.ok) {
				accounts = await response.json();
			}
		} catch (error) {
			console.error('Error loading accounts:', error);
		} finally {
			loading = false;
		}
	}

	function formatDate(year, month) {
		return `${monthNames[month - 1]} ${year}`;
	}

	function formatCurrency(amount) {
		return new Intl.NumberFormat('en-US', {
			style: 'currency',
			currency: 'USD'
		}).format(amount);
	}
</script>

<div class="dashboard">
	<div class="dashboard-header">
		<h1>Dashboard</h1>
	</div>

	<div class="dashboard-content">
		<!-- Summary metrics row -->
		<div class="summary-row">
			<div class="metric-box">Total Net</div>
			<div class="metric-box">Total Retirement</div>
			<div class="metric-box">Total Savings</div>
			<div class="metric-box">Available Cash</div>
		</div>

		<!-- Main content area -->
		<div class="main-content">
			<!-- Left sidebar -->
			<div class="sidebar">
				<div class="sidebar-section">
					<h3>Accounts</h3>
					{#if loading}
						<div class="loading">Loading...</div>
					{:else if accounts.length === 0}
						<div class="empty-state">No accounts yet. Add one in New Entry.</div>
					{:else}
						<div class="accounts-list">
							{#each accounts as account}
								<div class="account-item">
									<div class="account-name">{account.account_name}</div>
									<div class="account-balance">{formatCurrency(account.balance)}</div>
									<div class="account-date">{formatDate(account.year, account.month)}</div>
								</div>
							{/each}
						</div>
					{/if}
				</div>

				<div class="sidebar-section">
					<h3>Timeframe</h3>
					<div class="timeframe-toggler">
						<!-- Toggle for all time / month of each year -->
					</div>
				</div>

				<div class="sidebar-section">
					<h3>Category Filter</h3>
					<div class="category-filter">
						<!-- Category filter options -->
					</div>
				</div>
			</div>

			<!-- Right content area -->
			<div class="content-area">
				<!-- Middle row -->
				<div class="content-row">
					<div class="content-box large">Transactions</div>
					<div class="content-box large">Budget Donut Chart</div>
					<div class="content-box medium">Recurring/Subscriptions Table</div>
				</div>

				<!-- Bottom row -->
				<div class="content-row">
					<div class="content-box large">Spending/Income History</div>
					<div class="content-box large">Top Bar Over Time</div>
					<div class="content-box small">Outlier Alert</div>
					<div class="content-box small">Student Loans Ticker</div>
				</div>
			</div>
		</div>
	</div>
</div>

<style>
	.dashboard {
		width: 100%;
	}

	.dashboard-header {
		margin-bottom: 20px;
	}

	.dashboard-header h1 {
		margin: 0;
		font-size: 24px;
	}

	.summary-row {
		display: flex;
		gap: 15px;
		margin-bottom: 20px;
	}

	.metric-box {
		flex: 1;
		padding: 15px;
		border: 1px solid #ddd;
		border-radius: 8px;
		background-color: #f9f9f9;
		text-align: center;
		font-weight: 500;
	}

	.main-content {
		display: flex;
		gap: 20px;
	}

	.sidebar {
		width: 250px;
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	.sidebar-section {
		border: 1px solid #ddd;
		border-radius: 8px;
		padding: 15px;
		background-color: #f9f9f9;
	}

	.sidebar-section h3 {
		margin: 0 0 10px 0;
		font-size: 14px;
		font-weight: 600;
	}

	.accounts-list {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.loading {
		padding: 10px;
		text-align: center;
		color: #666;
		font-size: 12px;
	}

	.empty-state {
		padding: 10px;
		text-align: center;
		color: #666;
		font-size: 12px;
		font-style: italic;
	}

	.account-item {
		padding: 10px;
		background-color: white;
		border-radius: 4px;
		font-size: 13px;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.account-name {
		font-weight: 600;
		color: #333;
	}

	.account-balance {
		font-size: 14px;
		color: #4CAF50;
		font-weight: 500;
	}

	.account-date {
		font-size: 11px;
		color: #666;
	}

	.timeframe-toggler,
	.category-filter {
		min-height: 100px;
	}

	.content-area {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	.content-row {
		display: flex;
		gap: 15px;
	}

	.content-box {
		border: 1px solid #ddd;
		border-radius: 8px;
		background-color: #f9f9f9;
		padding: 20px;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.content-box.large {
		flex: 1;
		min-height: 300px;
	}

	.content-box.medium {
		width: 300px;
		min-height: 300px;
	}

	.content-box.small {
		width: 200px;
		min-height: 150px;
	}
</style>

