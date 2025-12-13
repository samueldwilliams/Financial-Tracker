import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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
		fs: {
			allow: [
				// Allow access to the uploads directory
				path.resolve(__dirname, 'uploads')
			]
		},
		proxy: {
			'/api': {
				target: 'http://localhost:3000',
				changeOrigin: true,
				secure: false
			},
			'/uploads': {
				target: 'http://localhost:3000',
				changeOrigin: true,
				secure: false
			}
		}
	}
});

