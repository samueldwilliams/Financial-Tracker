import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [sveltekit()],
	server: {
		host: '0.0.0.0', // Listen on all interfaces (IPv4 and IPv6)
		port: 5173,
		hmr: {
			port: 5173
		},
		watch: {
			usePolling: true // Helps with file watching on Windows
		},
		proxy: {
			'/api': {
				target: 'http://localhost:3000',
				changeOrigin: true,
				secure: false
			}
		}
	}
});

