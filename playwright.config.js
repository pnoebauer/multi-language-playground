import { platform } from 'node:os';
import { defineConfig } from '@playwright/test';

export default defineConfig({
    projects: [
        { name: 'browser', testDir: './client', testMatch: '**/__tests__/*.spec.js' },
        { name: 'e2e', testDir: './e2e' },
    ],
    outputDir: './e2e/test-results',
    workers: 1,
    updateSnapshots: 'none',
    snapshotPathTemplate: platform() === 'darwin'
        ? '{testDir}/snapshots/{arg}{ext}'
        : '{testDir}/snapshots/{platform}/{arg}{ext}',
    use: { screenshot: 'only-on-failure' },
});
