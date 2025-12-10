<script>
	// Dashboard page - containers only for now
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
					<div class="accounts-list">
						<div class="account-item">Account 1</div>
						<div class="account-item">Account 2</div>
						<div class="account-item">Account 3</div>
						<div class="account-item">Account 4</div>
					</div>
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

	.account-item {
		padding: 8px;
		background-color: white;
		border-radius: 4px;
		font-size: 13px;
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

