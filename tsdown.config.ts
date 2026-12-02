import { defineConfig } from 'tsdown';

export default defineConfig({
    entry: {
        index: 'src/index.ts',
        webhooks: 'src/webhooks/index.ts',
        next: 'src/next.ts',
    },
    format: ['esm', 'cjs'],
    dts: true,
    platform: 'neutral',
    target: 'node18',
    clean: true,
});
