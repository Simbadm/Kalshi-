# Test report

Run `npm test` and `npm run typecheck` after installing dependencies.

The server tests cover:
- probability input validation and neutral/invalid edge cases
- American odds conversion
- trade-analysis arithmetic
- Brier score and log-loss evaluation

The client test command currently validates TypeScript compilation through the typecheck script. Provider integration tests should be run against authorized credentials in a controlled environment; do not put secrets in test fixtures.
