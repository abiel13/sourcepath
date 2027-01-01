module.exports = {
  "apps/inspector/src/**/*.{ts,tsx}": [
    "eslint --config apps/inspector/eslint.config.mjs",
    "prettier --write",
  ],
  "apps/inspector/playwright.config.ts": [
    "eslint --config apps/inspector/eslint.config.mjs",
    "prettier --write",
  ],
  "*.{js,mjs,cjs,json,md,css,yml,yaml}": "prettier --write",
  "tests/**/*.{ts,tsx}": "prettier --write",
  "*.py": [
    "uv run --project services/retrieval ruff check --fix",
    "uv run --project services/retrieval ruff format",
  ],
};
