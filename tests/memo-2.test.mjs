// Shard 2 of memo.test.mjs, in a process of its own.
process.env.MEMO_SHARD = '2';
await import('./memo.test.mjs');
