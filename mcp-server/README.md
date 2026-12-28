# FinPal MCP Server

This directory contains the Model Context Protocol (MCP) server for FinPal.
It exposes the capabilities from the `finpal_mcp_user_stories.md` as tools that an AI agent (like Claude) can use to interact with your data.

## Important Note

This MCP server acts as an intermediary. When tools are called, it forwards the request to your core FinPal backend API. Therefore, **your main backend must be running and accessible** for this to work.

## Setup Locally

1. Install dependencies:
   ```bash
   cd mcp-server
   npm install
   ```
2. Create a `.env` file (optional but recommended for authentication):
   ```env
   # Point to your core backend API (e.g. localhost:5001 or a deployed URL)
   API_URL=http://localhost:5001/api
   # Developer key from the profile page. Only stdio.js uses it.
   API_TOKEN=your_token_here
   ```
3. Start the local server:
   ```bash
   node api/index.js
   ```
   *The server will run on `http://localhost:3001`.*
   *The SSE endpoint is at `http://localhost:3001/api/mcp/sse`.*

## Configuring an MCP Client (e.g., Claude Desktop)

To connect Claude Desktop to this server locally, use the **stdio** entry point. This is the most reliable way for local desktop use.

1. Open your Claude Desktop configuration file:
   - Mac: `~/Library/Application Support/Claude/claude_desktop_config.json`
   - Win: `%APPDATA%\Claude\claude_desktop_config.json`
2. Add the following entry (replace `/Users/pratyushbehera/budget-app` with your actual project path):
   ```json
   {
     "mcpServers": {
       "finpal": {
         "command": "node",
         "args": ["/Users/pratyushbehera/budget-app/mcp-server/stdio.js"],
         "env": {
            "API_URL": "http://localhost:5001/api",
            "API_TOKEN": "your_developer_key"
         }
       }
     }
   }
   ```
3. **Restart Claude Desktop** completely.

> [!NOTE]
> Using `stdio.js` directly avoids JSON parsing errors often caused by intermediate bridges. We still use the SSE version (`api/index.js`) for the Vercel deployment.

## Connecting to the hosted server

In FinPal open Settings, then Developer access. Generate a key and copy the configuration. It runs `mcp-remote`, which needs Node.js, and sends the key as an `Authorization` header:

```json
{
  "mcpServers": {
    "finpal": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://finpal-mcp-production.up.railway.app/api/mcp/sse", "--header", "Authorization:${AUTH_HEADER}"],
      "env": { "AUTH_HEADER": "Bearer your_developer_key" }
    }
  }
}
```

Keys last one year. Revoke one under Developer access, or change your password to revoke them all. A key cannot change the password or manage keys.

A connection without a key gets a 401. The server's own `API_TOKEN` is never used for remote callers. A new public address must be added to `allowedHosts` in `api/index.js`, otherwise every request gets a 403.

To check these steps against disposable local services, install the `server`, `frontend` and `mcp-server` dependencies, make Playwright available to Node and run this from the repository root. Set `MONGOD` and `CHROMIUM` if they are not on the default paths:

```bash
VITE_BACKEND_URL='' VITE_MCP_URL=http://localhost:3001/api/mcp/sse npm run build --prefix frontend
node audit/connector.cjs
```

## Deploying to Vercel

Because we used Express + SSE, deployment to Vercel is extremely straightforward.

1. Install Vercel CLI (if not installed): `npm i -g vercel`
2. Run `vercel` from the `mcp-server` directory.
   ```bash
   cd mcp-server
   vercel
   ```
3. Set your `API_URL` environment variable directly in the Vercel dashboard.

Vercel will automatically look at `vercel.json` and map `/api/*` requests to the serverless function defined in `api/index.js`. 

Once deployed, your SSE endpoint will be something like:
`https://your-deployment-url.vercel.app/api/mcp/sse`
