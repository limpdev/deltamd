import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';
import { changelog } from '../src/lib/vite.js';

export default defineConfig({ plugins: [svelte(), changelog()] });
