<script>
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';

	const navItems = [
		{ label: 'Dashboard', path: '/' },
		{ label: 'Statements', path: '/statements' },
		{ label: 'New Entry', path: '/new-entry' },
		{ label: 'Unmatched', path: '/unmatched' }
	];

	function isActive(path) {
		return $page.url.pathname === path;
	}
</script>

<nav class="navigation">
	{#each navItems as item}
		<button
			class="nav-button"
			class:active={isActive(item.path)}
			on:click={() => goto(item.path)}
		>
			{item.label}
		</button>
	{/each}
</nav>

<style>
	.navigation {
		display: flex;
		gap: 10px;
		padding: 15px 20px;
		background-color: #f5f5f5;
		border-bottom: 1px solid #ddd;
	}

	.nav-button {
		padding: 10px 20px;
		border: 1px solid #ccc;
		border-radius: 8px;
		background-color: white;
		cursor: pointer;
		font-size: 14px;
		font-weight: 500;
		transition: all 0.2s;
	}

	.nav-button:hover {
		background-color: #f0f0f0;
	}

	.nav-button.active {
		background-color: #666;
		color: white;
		border-color: #666;
	}
</style>

