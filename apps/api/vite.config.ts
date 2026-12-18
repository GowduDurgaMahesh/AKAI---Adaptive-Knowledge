import { defineConfig } from 'vite'
export default defineConfig({build:{outDir:'apps/api/dist',lib:{entry:'apps/api/src/index.ts',formats:['es'],fileName:()=> 'worker.js'}}})
