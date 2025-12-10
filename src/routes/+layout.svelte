<script>
	import Navigation from '../lib/components/Navigation.svelte';
	import '../app.css';
</script>

<div class="app-container">
	<Navigation />
	<main>
		<slot />
	</main>
</div>

<style>
	.app-container {
		min-height: 100vh;
		display: flex;
		flex-direction: column;
	}

	main {
		flex: 1;
		padding: 20px;
	}
</style>

