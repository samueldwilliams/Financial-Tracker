<script>
	import { onMount } from 'svelte';
	
	// Declare params prop to silence SvelteKit warning
	export const params = {};
	
	let activeTab = 'balance'; // 'balance', 'upload', 'merchant'
	let merchantMappings = [];
	let existingAccountNames = [];
	let loading = false;

	// Balance form
	let balanceForm = {
		account_name: '',
		balance: '',
		month: new Date().getMonth() + 1,
		year: new Date().getFullYear()
	};

	// Upload form
	let uploadForm = {
		month: new Date().getMonth() + 1,
		year: new Date().getFullYear(),
		file: null
	};
	
	// Uploaded file info
	let uploadedFile = null;
	let extracting = false;

	// Merchant mapping form
	let merchantForm = {
		merchant_pattern: '',
		category: '',
		subcategory: '',
		frequency: ''
	};

	onMount(async () => {
		await Promise.all([
			loadMerchantMappings(),
			loadAccountNames()
		]);
	});

	async function loadMerchantMappings() {
		try {
			const response = await fetch('/api/transactions/merchant-mappings');
			merchantMappings = await response.json();
		} catch (error) {
			console.error('Error loading merchant mappings:', error);
		}
	}

	async function loadAccountNames() {
		try {
			const response = await fetch('/api/dashboard/account-names');
			if (response.ok) {
				existingAccountNames = await response.json();
			}
		} catch (error) {
			console.error('Error loading account names:', error);
		}
	}

	async function submitBalance() {
		loading = true;
		try {
			const response = await fetch('/api/upload/balance', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(balanceForm)
			});
			
			if (response.ok) {
				alert('Balance saved successfully!');
				balanceForm = {
					account_name: '',
					balance: '',
					month: new Date().getMonth() + 1,
					year: new Date().getFullYear()
				};
				// Reload account names in case a new one was added
				await loadAccountNames();
			}
		} catch (error) {
			console.error('Error saving balance:', error);
			alert('Error saving balance');
		} finally {
			loading = false;
		}
	}

	async function handleFileUpload(event) {
		const file = event.target.files[0];
		if (!file) return;

		uploadForm.file = file;
		const formData = new FormData();
		formData.append('pdf', file);
		formData.append('year', uploadForm.year);
		formData.append('month', uploadForm.month);

		loading = true;
		try {
			const response = await fetch('/api/upload/pdf', {
				method: 'POST',
				body: formData
			});

			const result = await response.json();
			if (response.ok) {
				uploadedFile = {
					fileId: result.fileId,
					filename: result.filename,
					extracted: false
				};
				alert('PDF uploaded successfully! Click "Extract" to process transactions.');
			} else {
				alert('Error uploading PDF: ' + result.error);
			}
		} catch (error) {
			console.error('Error uploading PDF:', error);
			alert('Error uploading PDF');
		} finally {
			loading = false;
		}
	}

	async function extractTransactions() {
		if (!uploadedFile) return;

		extracting = true;
		try {
			const response = await fetch(`/api/upload/extract/${uploadedFile.fileId}`, {
				method: 'POST'
			});

			let result;
			try {
				result = await response.json();
			} catch (jsonError) {
				const text = await response.text();
				console.error('Failed to parse response:', text);
				alert(`Error extracting: Server returned invalid response. Status: ${response.status}`);
				return;
			}

			if (response.ok) {
				uploadedFile.extracted = true;
				alert(`Extraction completed! Found ${result.extractedTransactions} transactions, inserted ${result.insertedTransactions}.`);
			} else {
				alert('Error extracting: ' + (result.error || `Status ${response.status}`));
			}
		} catch (error) {
			console.error('Error extracting transactions:', error);
			alert('Error extracting transactions: ' + error.message);
		} finally {
			extracting = false;
		}
	}

	async function submitMerchantMapping() {
		// Validate required fields
		if (!merchantForm.merchant_pattern || !merchantForm.category) {
			alert('Please fill in Merchant Pattern and Category (required fields)');
			return;
		}

		loading = true;
		try {
			const response = await fetch('/api/transactions/merchant-mappings', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(merchantForm)
			});

			let result;
			try {
				result = await response.json();
			} catch (jsonError) {
				const text = await response.text();
				console.error('Failed to parse response:', text);
				alert(`Error creating mapping: Server returned invalid response. Status: ${response.status}`);
				return;
			}

			if (response.ok) {
				const message = result.updatedExistingTransactions > 0
					? `Merchant mapping created! Applied to ${result.updatedExistingTransactions} existing transaction(s).`
					: 'Merchant mapping created!';
				alert(message);
				merchantForm = {
					merchant_pattern: '',
					category: '',
					subcategory: '',
					frequency: ''
				};
				await loadMerchantMappings();
			} else {
				alert('Error creating mapping: ' + (result.error || `Status ${response.status}`));
			}
		} catch (error) {
			console.error('Error creating mapping:', error);
			alert('Error creating mapping: ' + error.message);
		} finally {
			loading = false;
		}
	}

	async function deleteMerchantMapping(id) {
		if (!confirm('Delete this merchant mapping?')) return;

		try {
			const response = await fetch(`/api/transactions/merchant-mappings/${id}`, {
				method: 'DELETE'
			});

			if (response.ok) {
				await loadMerchantMappings();
			}
		} catch (error) {
			console.error('Error deleting mapping:', error);
		}
	}

	async function applyMerchantMapping(id) {
		loading = true;
		try {
			const response = await fetch(`/api/transactions/merchant-mappings/${id}/apply`, {
				method: 'POST'
			});

			const result = await response.json();
			if (response.ok) {
				alert(`Mapping applied! Updated ${result.updatedTransactions} transaction(s).`);
			} else {
				alert('Error applying mapping: ' + (result.error || `Status ${response.status}`));
			}
		} catch (error) {
			console.error('Error applying mapping:', error);
			alert('Error applying mapping: ' + error.message);
		} finally {
			loading = false;
		}
	}

	async function applyAllMappings() {
		if (!confirm('Apply all merchant mappings to existing transactions? This will update transactions that match the patterns.')) return;

		loading = true;
		try {
			const response = await fetch('/api/transactions/merchant-mappings/apply-all', {
				method: 'POST'
			});

			const result = await response.json();
			if (response.ok) {
				alert(`All mappings applied! Updated ${result.updatedTransactions} transaction(s) across ${result.mappingsProcessed} mapping(s).`);
			} else {
				alert('Error applying mappings: ' + (result.error || `Status ${response.status}`));
			}
		} catch (error) {
			console.error('Error applying mappings:', error);
			alert('Error applying mappings: ' + error.message);
		} finally {
			loading = false;
		}
	}

	const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
</script>

<div class="new-entry-page">
	<div class="tabs">
		<button
			class="tab-button"
			class:active={activeTab === 'balance'}
			on:click={() => activeTab = 'balance'}
		>
			Account Balance
		</button>
		<button
			class="tab-button"
			class:active={activeTab === 'upload'}
			on:click={() => activeTab = 'upload'}
		>
			Upload Statement
		</button>
		<button
			class="tab-button"
			class:active={activeTab === 'merchant'}
			on:click={() => activeTab = 'merchant'}
		>
			Merchant Mappings
		</button>
	</div>

	<div class="tab-content">
		{#if activeTab === 'balance'}
			<div class="form-section">
				<h2>Add Account Balance</h2>
				<form on:submit|preventDefault={submitBalance}>
					<div class="form-group">
						<label>Account Name</label>
						<input 
							type="text" 
							bind:value={balanceForm.account_name} 
							list="account-names-list"
							placeholder="Type or select an account name"
							required 
						/>
						{#if existingAccountNames.length > 0}
							<datalist id="account-names-list">
								{#each existingAccountNames as name}
									<option value={name} />
								{/each}
							</datalist>
						{/if}
					</div>
					<div class="form-group">
						<label>Balance</label>
						<input type="number" step="0.01" bind:value={balanceForm.balance} required />
					</div>
					<div class="form-row">
						<div class="form-group">
							<label>Month</label>
							<select bind:value={balanceForm.month}>
								{#each monthNames as name, index}
									<option value={index + 1}>{name}</option>
								{/each}
							</select>
						</div>
						<div class="form-group">
							<label>Year</label>
							<input type="number" bind:value={balanceForm.year} min="2000" max="2100" required />
						</div>
					</div>
					<button type="submit" disabled={loading}>Save Balance</button>
				</form>
			</div>

		{:else if activeTab === 'upload'}
			<div class="form-section">
				<h2>Upload Bank Statement</h2>
				<form>
					<div class="form-row">
						<div class="form-group">
							<label>Month</label>
							<select bind:value={uploadForm.month}>
								{#each monthNames as name, index}
									<option value={index + 1}>{name}</option>
								{/each}
							</select>
						</div>
						<div class="form-group">
							<label>Year</label>
							<input type="number" bind:value={uploadForm.year} min="2000" max="2100" required />
						</div>
					</div>
					<div class="form-group">
						<label>PDF File</label>
						<input type="file" accept=".pdf" on:change={handleFileUpload} disabled={loading} />
					</div>
					<p class="help-text">Select the month this statement primarily represents. Upload the PDF, then click "Extract" to process transactions.</p>
					
					{#if uploadedFile}
						<div class="uploaded-file-info">
							<div class="file-status">
								<strong>Uploaded:</strong> {uploadedFile.filename}
								{#if uploadedFile.extracted}
									<span class="extracted-badge">✓ Extracted</span>
								{/if}
							</div>
							{#if !uploadedFile.extracted}
								<button 
									type="button" 
									class="extract-button" 
									on:click={extractTransactions}
									disabled={extracting || loading}
								>
									{extracting ? 'Extracting...' : 'Extract'}
								</button>
							{:else}
								<p class="success-message">Transactions have been extracted and added to the database.</p>
							{/if}
						</div>
					{/if}
				</form>
			</div>

		{:else if activeTab === 'merchant'}
			<div class="form-section">
				<h2>Merchant Mappings</h2>
				<p class="help-text">Create mappings to automatically categorize transactions. When a transaction description contains the merchant pattern, it will be automatically assigned the category, subcategory, and frequency.</p>
				
				<form on:submit|preventDefault={submitMerchantMapping}>
					<div class="form-group">
						<label>Merchant Pattern</label>
						<input type="text" bind:value={merchantForm.merchant_pattern} placeholder="e.g., HARRIS TEETER" required />
					</div>
					<div class="form-group">
						<label>Category</label>
						<input type="text" bind:value={merchantForm.category} placeholder="e.g., Food" required />
					</div>
					<div class="form-group">
						<label>Subcategory</label>
						<input type="text" bind:value={merchantForm.subcategory} placeholder="e.g., Grocery" />
					</div>
					<div class="form-group">
						<label>Frequency</label>
						<select bind:value={merchantForm.frequency}>
							<option value="">One-time</option>
							<option value="monthly">Monthly</option>
							<option value="weekly">Weekly</option>
							<option value="biweekly">Bi-weekly</option>
							<option value="yearly">Yearly</option>
						</select>
					</div>
					<button type="submit" disabled={loading}>Add Mapping</button>
				</form>

				<div class="mappings-list">
					<div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
						<h3 style="margin: 0;">Existing Mappings</h3>
						{#if merchantMappings.length > 0}
							<button 
								class="apply-all-btn" 
								on:click={applyAllMappings}
								disabled={loading}
							>
								Apply All to Existing Transactions
							</button>
						{/if}
					</div>
					{#if merchantMappings.length === 0}
						<p class="empty">No merchant mappings yet. Create one above.</p>
					{:else}
						<table class="mappings-table">
							<thead>
								<tr>
									<th>Merchant Pattern</th>
									<th>Category</th>
									<th>Subcategory</th>
									<th>Frequency</th>
									<th>Actions</th>
								</tr>
							</thead>
							<tbody>
								{#each merchantMappings as mapping}
									<tr>
										<td>{mapping.merchant_pattern}</td>
										<td>{mapping.category}</td>
										<td>{mapping.subcategory || '-'}</td>
										<td>{mapping.frequency || '-'}</td>
										<td>
											<div class="action-buttons">
												<button class="apply-btn" on:click={() => applyMerchantMapping(mapping.id)} disabled={loading}>
													Apply
												</button>
												<button class="delete-btn" on:click={() => deleteMerchantMapping(mapping.id)} disabled={loading}>
													Delete
												</button>
											</div>
										</td>
									</tr>
								{/each}
							</tbody>
						</table>
					{/if}
				</div>
			</div>
		{/if}
	</div>
</div>

<style>
	.new-entry-page {
		max-width: 800px;
		margin: 0 auto;
	}

	.tabs {
		display: flex;
		gap: 10px;
		margin-bottom: 20px;
		border-bottom: 2px solid #ddd;
	}

	.tab-button {
		padding: 12px 24px;
		border: none;
		background: none;
		cursor: pointer;
		font-size: 14px;
		font-weight: 500;
		border-bottom: 2px solid transparent;
		margin-bottom: -2px;
		transition: all 0.2s;
	}

	.tab-button:hover {
		color: #666;
	}

	.tab-button.active {
		color: #333;
		border-bottom-color: #333;
	}

	.tab-content {
		padding: 20px 0;
	}

	.form-section {
		background-color: white;
		border: 1px solid #ddd;
		border-radius: 8px;
		padding: 25px;
	}

	.form-section h2 {
		margin: 0 0 20px 0;
		font-size: 20px;
	}

	.form-group {
		margin-bottom: 20px;
	}

	.form-group label {
		display: block;
		margin-bottom: 5px;
		font-weight: 500;
		font-size: 14px;
	}

	.form-group input,
	.form-group select {
		width: 100%;
		padding: 10px;
		border: 1px solid #ddd;
		border-radius: 4px;
		font-size: 14px;
	}

	.form-row {
		display: flex;
		gap: 15px;
	}

	.form-row .form-group {
		flex: 1;
	}

	button[type="submit"] {
		padding: 12px 24px;
		background-color: #4CAF50;
		color: white;
		border: none;
		border-radius: 4px;
		cursor: pointer;
		font-size: 14px;
		font-weight: 500;
	}

	button[type="submit"]:hover:not(:disabled) {
		background-color: #45a049;
	}

	button[type="submit"]:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}

	.help-text {
		color: #666;
		font-size: 13px;
		margin-top: 10px;
	}

	.mappings-list {
		margin-top: 30px;
	}

	.mappings-list h3 {
		margin: 0 0 15px 0;
		font-size: 16px;
	}

	.mappings-table {
		width: 100%;
		border-collapse: collapse;
		font-size: 13px;
	}

	.mappings-table th {
		background-color: #f5f5f5;
		padding: 10px;
		text-align: left;
		border-bottom: 2px solid #ddd;
		font-weight: 600;
	}

	.mappings-table td {
		padding: 10px;
		border-bottom: 1px solid #eee;
	}

	.action-buttons {
		display: flex;
		gap: 8px;
	}

	.apply-btn {
		padding: 6px 12px;
		background-color: #2196F3;
		color: white;
		border: none;
		border-radius: 4px;
		cursor: pointer;
		font-size: 12px;
	}

	.apply-btn:hover:not(:disabled) {
		background-color: #1976D2;
	}

	.apply-btn:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}

	.apply-all-btn {
		padding: 8px 16px;
		background-color: #2196F3;
		color: white;
		border: none;
		border-radius: 4px;
		cursor: pointer;
		font-size: 13px;
		font-weight: 500;
	}

	.apply-all-btn:hover:not(:disabled) {
		background-color: #1976D2;
	}

	.apply-all-btn:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}

	.delete-btn {
		padding: 6px 12px;
		background-color: #f44336;
		color: white;
		border: none;
		border-radius: 4px;
		cursor: pointer;
		font-size: 12px;
	}

	.delete-btn:hover:not(:disabled) {
		background-color: #da190b;
	}

	.delete-btn:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}

	.empty {
		color: #666;
		font-style: italic;
		padding: 20px;
		text-align: center;
	}

	.uploaded-file-info {
		margin-top: 20px;
		padding: 15px;
		background-color: #f5f5f5;
		border-radius: 4px;
		border: 1px solid #ddd;
	}

	.file-status {
		margin-bottom: 10px;
		font-size: 14px;
	}

	.extracted-badge {
		display: inline-block;
		margin-left: 10px;
		padding: 4px 8px;
		background-color: #4CAF50;
		color: white;
		border-radius: 3px;
		font-size: 12px;
		font-weight: 500;
	}

	.extract-button {
		padding: 10px 20px;
		background-color: #2196F3;
		color: white;
		border: none;
		border-radius: 4px;
		cursor: pointer;
		font-size: 14px;
		font-weight: 500;
	}

	.extract-button:hover:not(:disabled) {
		background-color: #1976D2;
	}

	.extract-button:disabled {
		opacity: 0.6;
		cursor: not-allowed;
	}

	.success-message {
		color: #4CAF50;
		font-size: 13px;
		margin-top: 10px;
		font-weight: 500;
	}
</style>

