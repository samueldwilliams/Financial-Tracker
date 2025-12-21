<script>
	import { onMount, onDestroy } from 'svelte';
	
	// Declare params prop to silence SvelteKit warning
	export const params = {};
	
	let months = [];
	let accountNames = [];
	let statementFiles = [];
	let extractedFiles = []; // Files that have been extracted
	let selectedYear = null;
	let selectedMonth = null;
	let selectedAccount = null;
	let selectedFile = null;
	let selectedExtraction = null; // Selected extracted transaction set
	let transactions = [];
	let accountBalances = [];
	let merchants = [];
	let loading = true;
	let viewMode = 'transactions'; // 'transactions', 'balances', 'pdf', or 'merchants'
	let deleteModalOpen = false;
	let fileToDelete = null;
	let deleting = false;
	
	// Track expanded state for year/month folders (separate for PDF Uploads, Extracted Transactions, and Transactions by Month)
	let expandedYearsPDF = {}; // Object with year numbers as keys, true/false as values (for PDF Uploads)
	let expandedMonthsPDF = {}; // Object with "year-month" strings as keys, true/false as values (for PDF Uploads)
	let expandedYearsExtracted = {}; // Object with year numbers as keys, true/false as values (for Extracted Transactions)
	let expandedMonthsExtracted = {}; // Object with "year-month" strings as keys, true/false as values (for Extracted Transactions)
	let expandedYearsMonths = {}; // Object with year numbers as keys, true/false as values (for Transactions by Month)

	const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

	onMount(async () => {
		await Promise.all([
			loadMonths(),
			loadAccountNames(),
			loadFiles(),
			loadMerchants()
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
				const allFiles = await response.json();
				statementFiles = allFiles;
				// Separate files with extractions
				extractedFiles = allFiles.filter(file => file.hasExtractions);
			}
		} catch (error) {
			console.error('Error loading files:', error);
		} finally {
			loading = false;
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
		selectedFile = null;
		selectedExtraction = null;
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

	async function loadMerchants() {
		try {
			const response = await fetch('/api/statements/merchants');
			if (response.ok) {
				merchants = await response.json();
			}
		} catch (error) {
			console.error('Error loading merchants:', error);
		}
	}

	function selectMerchants() {
		selectedAccount = null;
		selectedYear = null;
		selectedMonth = null;
		selectedFile = null;
		selectedExtraction = null;
		viewMode = 'merchants';
		loading = false;
	}

	// Group files by year, then by month (using the month/year from upload form)
	function groupFilesByYearMonth(filesToGroup = statementFiles) {
		const grouped = {};
		for (const file of filesToGroup) {
			const year = file.year;
			const month = file.month;
			
			if (!grouped[year]) {
				grouped[year] = {};
			}
			if (!grouped[year][month]) {
				grouped[year][month] = [];
			}
			grouped[year][month].push(file);
		}
		return grouped;
	}
	
	function toggleYearPDF(year) {
		const currentValue = expandedYearsPDF[year] || false;
		expandedYearsPDF = { ...expandedYearsPDF, [year]: !currentValue };
		// Also collapse all months in this year when collapsing
		if (!expandedYearsPDF[year]) {
			const newExpandedMonths = { ...expandedMonthsPDF };
			for (let month = 1; month <= 12; month++) {
				delete newExpandedMonths[`${year}-${month}`];
			}
			expandedMonthsPDF = newExpandedMonths;
		}
	}
	
	function toggleMonthPDF(year, month) {
		const key = `${year}-${month}`;
		const currentValue = expandedMonthsPDF[key] || false;
		expandedMonthsPDF = { ...expandedMonthsPDF, [key]: !currentValue };
	}
	
	function toggleYearExtracted(year) {
		const currentValue = expandedYearsExtracted[year] || false;
		expandedYearsExtracted = { ...expandedYearsExtracted, [year]: !currentValue };
		// Also collapse all months in this year when collapsing
		if (!expandedYearsExtracted[year]) {
			const newExpandedMonths = { ...expandedMonthsExtracted };
			for (let month = 1; month <= 12; month++) {
				delete newExpandedMonths[`${year}-${month}`];
			}
			expandedMonthsExtracted = newExpandedMonths;
		}
	}
	
	function toggleMonthExtracted(year, month) {
		const key = `${year}-${month}`;
		const currentValue = expandedMonthsExtracted[key] || false;
		expandedMonthsExtracted = { ...expandedMonthsExtracted, [key]: !currentValue };
	}
	
	function toggleYearMonths(year) {
		const currentValue = expandedYearsMonths[year] || false;
		expandedYearsMonths = { ...expandedYearsMonths, [year]: !currentValue };
	}

	function selectFile(file) {
		selectedFile = file;
		selectedAccount = null;
		selectedExtraction = null;
		selectedYear = null;
		selectedMonth = null;
		viewMode = 'pdf';
		transactions = [];
		loading = false; // Ensure loading is false when selecting a file
	}

	async function selectExtraction(file) {
		selectedExtraction = file;
		selectedFile = null;
		selectedAccount = null;
		selectedYear = file.year;
		selectedMonth = file.month;
		viewMode = 'transactions';
		loading = true;
		
		try {
			// Load transactions for this specific file
			const response = await fetch(`/api/transactions/file/${file.id}`);
			if (response.ok) {
				transactions = await response.json();
			} else {
				// Fallback to month-based if file-specific endpoint doesn't exist
				await selectMonth(file.year, file.month);
			}
		} catch (error) {
			console.error('Error loading extracted transactions:', error);
			// Fallback to month-based
			await selectMonth(file.year, file.month);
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

	function openDeleteModal(file, event) {
		event.stopPropagation(); // Prevent file selection
		fileToDelete = file;
		deleteModalOpen = true;
	}

	function closeDeleteModal() {
		deleteModalOpen = false;
		fileToDelete = null;
	}

	// Handle Escape key to close modal
	let escapeHandler = null;
	$: {
		if (deleteModalOpen && !escapeHandler) {
			escapeHandler = (e) => {
				if (e.key === 'Escape') {
					closeDeleteModal();
				}
			};
			window.addEventListener('keydown', escapeHandler);
		} else if (!deleteModalOpen && escapeHandler) {
			window.removeEventListener('keydown', escapeHandler);
			escapeHandler = null;
		}
	}

	onDestroy(() => {
		if (escapeHandler) {
			window.removeEventListener('keydown', escapeHandler);
		}
	});

	async function confirmDelete() {
		if (!fileToDelete || deleting) return;
		
		deleting = true;
		try {
			const response = await fetch(`/api/statements/files/${fileToDelete.id}`, {
				method: 'DELETE'
			});
			
			if (response.ok) {
				// Remove file from local state
				statementFiles = statementFiles.filter(f => f.id !== fileToDelete.id);
				extractedFiles = extractedFiles.filter(f => f.id !== fileToDelete.id);
				
				// Clear selection if deleted file was selected
				if (selectedFile && selectedFile.id === fileToDelete.id) {
					selectedFile = null;
					viewMode = 'transactions';
				}
				if (selectedExtraction && selectedExtraction.id === fileToDelete.id) {
					selectedExtraction = null;
					viewMode = 'transactions';
					transactions = [];
				}
				
				closeDeleteModal();
			} else {
				const error = await response.json();
				alert(`Error deleting file: ${error.error || 'Unknown error'}`);
			}
		} catch (error) {
			console.error('Error deleting file:', error);
			alert('Error deleting file. Please try again.');
		} finally {
			deleting = false;
		}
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

		<!-- Transactions by Month Section -->
		{#if months.length > 0}
			<div class="section-header">Transactions by Month</div>
			<div class="months-list">
				{#each months as { year, months: yearMonths }}
					<div class="year-folder">
						<button
							class="year-folder-button"
							on:click={() => toggleYearMonths(year)}
						>
							<span class="folder-icon">{expandedYearsMonths[year] ? '📂' : '📁'}</span>
							{year}
						</button>
						{#if expandedYearsMonths[year]}
							<div class="months-container">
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
						{/if}
					</div>
				{/each}
			</div>
		{/if}

		<!-- Extracted Transactions Section -->
		{#if extractedFiles.length > 0}
			<div class="section-header">Extracted Transactions</div>
			<div class="files-folder">
				{#each Object.entries(groupFilesByYearMonth(extractedFiles)).sort(([a], [b]) => parseInt(b) - parseInt(a)) as [year, months]}
					{@const yearNum = parseInt(year)}
					<div class="year-folder">
						<button
							class="year-folder-button"
							on:click={() => toggleYearExtracted(yearNum)}
						>
							<span class="folder-icon">{expandedYearsExtracted[yearNum] ? '📂' : '📁'}</span>
							{year}
						</button>
						{#if expandedYearsExtracted[yearNum]}
							<div class="months-container">
								{#each Object.entries(months).sort(([a], [b]) => parseInt(b) - parseInt(a)) as [month, files]}
									{@const monthNum = parseInt(month)}
									<div class="month-folder">
										<button
											class="month-folder-button"
											on:click={() => toggleMonthExtracted(yearNum, monthNum)}
										>
											<span class="folder-icon">{expandedMonthsExtracted[`${yearNum}-${monthNum}`] ? '📂' : '📁'}</span>
											{monthNames[monthNum - 1]}
										</button>
										{#if expandedMonthsExtracted[`${yearNum}-${monthNum}`]}
											<div class="files-container">
												{#each files as file}
													<div class="file-item">
														<button
															class="file-button extraction-button"
															class:active={selectedExtraction && selectedExtraction.id === file.id}
															on:click={() => selectExtraction(file)}
														>
															📊 {file.filename}
															<span class="extraction-count">({file.extractionCount} transactions)</span>
														</button>
														<button
															class="delete-button"
															on:click={(e) => openDeleteModal(file, e)}
															title="Delete file"
														>
															×
														</button>
													</div>
												{/each}
											</div>
										{/if}
									</div>
								{/each}
							</div>
						{/if}
					</div>
				{/each}
			</div>
		{/if}

		<!-- Merchants Section -->
		<div class="section-header">Merchants</div>
		<div class="accounts-folder">
			<button
				class="account-folder-button"
				class:active={viewMode === 'merchants'}
				on:click={selectMerchants}
			>
				📁 Merchants
			</button>
		</div>

		<!-- PDF Uploads Section -->
		{#if statementFiles.length > 0}
			<div class="section-header">PDF Uploads</div>
			<div class="files-folder">
				{#each Object.entries(groupFilesByYearMonth(statementFiles)).sort(([a], [b]) => parseInt(b) - parseInt(a)) as [year, months]}
					{@const yearNum = parseInt(year)}
					<div class="year-folder">
						<button
							class="year-folder-button"
							on:click={() => toggleYearPDF(yearNum)}
						>
							<span class="folder-icon">{expandedYearsPDF[yearNum] ? '📂' : '📁'}</span>
							{year}
						</button>
						{#if expandedYearsPDF[yearNum]}
							<div class="months-container">
								{#each Object.entries(months).sort(([a], [b]) => parseInt(b) - parseInt(a)) as [month, files]}
									{@const monthNum = parseInt(month)}
									<div class="month-folder">
										<button
											class="month-folder-button"
											on:click={() => toggleMonthPDF(yearNum, monthNum)}
										>
											<span class="folder-icon">{expandedMonthsPDF[`${yearNum}-${monthNum}`] ? '📂' : '📁'}</span>
											{monthNames[monthNum - 1]}
										</button>
										{#if expandedMonthsPDF[`${yearNum}-${monthNum}`]}
											<div class="files-container">
												{#each files as file}
													<div class="file-item">
														<button
															class="file-button"
															class:active={selectedFile && selectedFile.id === file.id}
															on:click={() => selectFile(file)}
														>
															📄 {file.filename}
														</button>
														<button
															class="delete-button"
															on:click={(e) => openDeleteModal(file, e)}
															title="Delete file"
														>
															×
														</button>
													</div>
												{/each}
											</div>
										{/if}
									</div>
								{/each}
							</div>
						{/if}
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
		{:else if viewMode === 'pdf' && selectedFile && selectedFile.url}
			<!-- Show PDF only when a PDF file is selected -->
			<div class="table-container">
				<div class="pdf-viewer">
					<iframe src={selectedFile.url} title="Statement PDF" />
				</div>
				<div class="pdf-info">
					<p><strong>File:</strong> {selectedFile.filename}</p>
					<p><strong>Uploaded:</strong> {formatDate(selectedFile.uploaded_at)}</p>
					{#if selectedFile.hasExtractions}
						<p class="extraction-status" style="background-color: #e8f5e9; color: #2e7d32;">✓ This file has been extracted ({selectedFile.extractionCount} transactions)</p>
					{:else}
						<p class="extraction-status" style="background-color: #fff3e0; color: #e65100;">⚠ This file has not been extracted yet. Go to "New Entry" to extract transactions.</p>
					{/if}
				</div>
			</div>
		{:else if viewMode === 'transactions' && selectedYear && selectedMonth}
			<!-- Show extracted transactions -->
			<div class="table-container">
				{#if selectedExtraction}
					<div class="extraction-header">
						<h3>Extracted from: {selectedExtraction.filename}</h3>
						<p>{selectedExtraction.extractionCount} transactions extracted</p>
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
					<div class="empty-state">No transactions found.</div>
				{/if}
			</div>
		{:else if viewMode === 'merchants'}
			<!-- Show merchants table -->
			<div class="table-container">
				<div class="view-title">Merchants</div>
				<table class="balances-table">
					<thead>
						<tr>
							<th>ID</th>
							<th>Canonical Name</th>
							<th>Category</th>
							<th>Subcategory</th>
							<th>Notes</th>
							<th>Created At</th>
						</tr>
					</thead>
					<tbody>
						{#each merchants as merchant}
							<tr>
								<td>{merchant.id}</td>
								<td>{merchant.canonical_name}</td>
								<td>{merchant.category}</td>
								<td>{merchant.subcategory || '-'}</td>
								<td>{merchant.notes || '-'}</td>
								<td>{formatDate(merchant.created_at)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
				{#if merchants.length === 0}
					<div class="empty-state">No merchants found.</div>
				{/if}
			</div>
		{:else}
			<div class="empty-state">Select a PDF, extracted transaction set, account, month, or merchants to view data</div>
		{/if}
	</div>
</div>

<!-- Delete Confirmation Modal -->
{#if deleteModalOpen}
	<div 
		class="modal-overlay" 
		role="dialog" 
		aria-modal="true"
		aria-labelledby="delete-modal-title"
	>
		<button 
			class="modal-backdrop" 
			on:click={closeDeleteModal}
			aria-label="Close modal"
		></button>
		<div class="modal-content" role="document">
			<h3 id="delete-modal-title">Delete File</h3>
			<p>Are you sure you want to delete <strong>{fileToDelete?.filename}</strong>?</p>
			{#if fileToDelete?.hasExtractions}
				<p class="warning-text">
					⚠️ This file has {fileToDelete.extractionCount} extracted transaction{fileToDelete.extractionCount !== 1 ? 's' : ''}. 
					Deleting this file will also delete all associated transactions.
				</p>
			{/if}
			<p class="warning-text">This action cannot be undone.</p>
			<div class="modal-actions">
				<button class="cancel-button" on:click={closeDeleteModal} disabled={deleting}>
					Cancel
				</button>
				<button class="delete-confirm-button" on:click={confirmDelete} disabled={deleting}>
					{deleting ? 'Deleting...' : 'Delete'}
				</button>
			</div>
		</div>
	</div>
{/if}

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


	.year-folder {
		margin-bottom: 8px;
	}

	.year-folder-button {
		padding: 8px 12px;
		text-align: left;
		border: 1px solid #ddd;
		border-radius: 4px;
		background-color: white;
		cursor: pointer;
		font-size: 14px;
		font-weight: 600;
		transition: all 0.2s;
		width: 100%;
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.year-folder-button:hover {
		background-color: #f0f0f0;
	}

	.months-container {
		margin-left: 15px;
		margin-top: 5px;
		display: flex;
		flex-direction: column;
		gap: 5px;
	}

	.month-folder {
		margin-bottom: 5px;
	}

	.month-folder-button {
		padding: 6px 10px;
		text-align: left;
		border: 1px solid #ddd;
		border-radius: 4px;
		background-color: white;
		cursor: pointer;
		font-size: 13px;
		font-weight: 500;
		transition: all 0.2s;
		width: 100%;
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.month-folder-button:hover {
		background-color: #f0f0f0;
	}

	.files-container {
		margin-left: 15px;
		margin-top: 5px;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.folder-icon {
		font-size: 14px;
		line-height: 1;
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

	.extraction-button {
		background-color: #e8f5e9;
		border-color: #4CAF50;
	}

	.extraction-button:hover {
		background-color: #c8e6c9;
	}

	.extraction-button.active {
		background-color: #4CAF50;
		color: white;
	}

	.extraction-count {
		font-size: 11px;
		color: #666;
		margin-left: 5px;
	}

	.extraction-button.active .extraction-count {
		color: rgba(255, 255, 255, 0.9);
	}

	.months-list {
		display: flex;
		flex-direction: column;
		gap: 10px;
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

	.pdf-info {
		margin-top: 15px;
		padding: 15px;
		background-color: #f5f5f5;
		border-radius: 4px;
		font-size: 13px;
	}

	.pdf-info p {
		margin: 5px 0;
	}

	.extraction-status {
		margin-top: 10px;
		padding: 8px;
		border-radius: 4px;
		font-weight: 500;
	}

	.extraction-header {
		margin-bottom: 15px;
		padding: 12px;
		background-color: #e3f2fd;
		border-radius: 4px;
		border-left: 4px solid #2196F3;
	}

	.extraction-header h3 {
		margin: 0 0 5px 0;
		font-size: 14px;
		font-weight: 600;
		color: #1976D2;
	}

	.extraction-header p {
		margin: 0;
		font-size: 12px;
		color: #666;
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

	.file-item {
		position: relative;
		display: flex;
		align-items: center;
		margin-bottom: 4px;
	}

	.file-item .file-button {
		flex: 1;
		margin-bottom: 0;
	}

	.delete-button {
		position: absolute;
		right: 5px;
		top: 50%;
		transform: translateY(-50%);
		width: 24px;
		height: 24px;
		border-radius: 50%;
		border: none;
		background-color: #ff4444;
		color: white;
		cursor: pointer;
		font-size: 18px;
		line-height: 1;
		padding: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		opacity: 0;
		transition: opacity 0.2s, background-color 0.2s;
		z-index: 10;
	}

	.file-item:hover .delete-button {
		opacity: 1;
	}

	.delete-button:hover {
		background-color: #cc0000;
	}

	.delete-button:active {
		background-color: #990000;
	}

	.modal-overlay {
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		bottom: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 1000;
	}

	.modal-backdrop {
		position: absolute;
		top: 0;
		left: 0;
		right: 0;
		bottom: 0;
		background-color: rgba(0, 0, 0, 0.5);
		border: none;
		cursor: pointer;
		padding: 0;
		margin: 0;
	}

	.modal-content {
		background-color: white;
		border-radius: 8px;
		padding: 24px;
		max-width: 500px;
		width: 90%;
		box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
		position: relative;
		z-index: 1001;
	}

	.modal-content h3 {
		margin: 0 0 16px 0;
		font-size: 20px;
		color: #333;
	}

	.modal-content p {
		margin: 12px 0;
		color: #666;
		line-height: 1.5;
	}

	.warning-text {
		color: #d32f2f !important;
		font-weight: 500;
		background-color: #ffebee;
		padding: 10px;
		border-radius: 4px;
		border-left: 3px solid #d32f2f;
	}

	.modal-actions {
		display: flex;
		justify-content: flex-end;
		gap: 12px;
		margin-top: 24px;
	}

	.cancel-button,
	.delete-confirm-button {
		padding: 10px 20px;
		border: none;
		border-radius: 4px;
		cursor: pointer;
		font-size: 14px;
		font-weight: 500;
		transition: background-color 0.2s;
	}

	.cancel-button {
		background-color: #e0e0e0;
		color: #333;
	}

	.cancel-button:hover:not(:disabled) {
		background-color: #d0d0d0;
	}

	.delete-confirm-button {
		background-color: #d32f2f;
		color: white;
	}

	.delete-confirm-button:hover:not(:disabled) {
		background-color: #b71c1c;
	}

	.cancel-button:disabled,
	.delete-confirm-button:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}
</style>

