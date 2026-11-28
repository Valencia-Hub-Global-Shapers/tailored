// Every test file gets its own in-memory database and starts with no
// external services configured; tests opt in by setting env vars.
process.env.PGLITE_DIR = 'memory://';
delete process.env.DATABASE_URL;
delete process.env.GEMINI_API_KEY;
delete process.env.GEMINI_API_BASE;
delete process.env.NEWS_RSS_BASE;
