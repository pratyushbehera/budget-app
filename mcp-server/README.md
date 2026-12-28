# FinPal and Claude Desktop

FinPal exposes ten tools to Claude over the Model Context Protocol (MCP), such as adding a transaction or checking a budget. They are defined in `server/mcp/tools.js`.

## Connecting to FinPal

The backend serves the tools at `/api/mcp`, so nothing else has to be hosted. In FinPal open Settings, then Developer access. Generate a key and copy the configuration into `claude_desktop_config.json`, then restart Claude Desktop:

- Mac: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Windows: `%APPDATA%\Claude\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "finpal": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://your-backend/api/mcp", "--header", "Authorization:${AUTH_HEADER}", "--no-oauth"],
      "env": { "AUTH_HEADER": "Bearer your_developer_key" }
    }
  }
}
```

The configuration runs `mcp-remote`, which needs Node.js, and sends the key as an `Authorization` header. The page fills in the address of the backend it uses itself.

Keys last one year. Revoke one under Developer access, or change your password to revoke them all. A key cannot change the password or manage keys.

## Running it from a local checkout

`stdio.js` in this folder offers the same tools without `mcp-remote`. Run `npm install` here, keep the backend running and use this entry with your own path:

```json
{
  "mcpServers": {
    "finpal": {
      "command": "node",
      "args": ["/path/to/budget-app/mcp-server/stdio.js"],
      "env": {
        "API_URL": "http://localhost:5001/api",
        "API_TOKEN": "your_developer_key"
      }
    }
  }
}
```

## Checking the setup steps

This follows the Settings steps against disposable local services. Install the `server`, `frontend` and `mcp-server` dependencies, make Playwright available to Node and run it from the repository root. Set `MONGOD` and `CHROMIUM` if they are not on the default paths:

```bash
VITE_BACKEND_URL='' npm run build --prefix frontend
node audit/connector.cjs
```
