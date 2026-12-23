// Shard 3 of memo.test.mjs, in a process of its own.
process.env.MEMO_SHARD = '3';
await import('./memo.test.mjs');
