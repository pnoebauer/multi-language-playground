import { defineConfig } from '@playwright/test';

export default defineConfig({
    testDir: './e2e',
    workers: 1,
    snapshotPathTemplate: '{testDir}/snapshots/{arg}{ext}',
    use: { screenshot: 'only-on-failure' },
});
