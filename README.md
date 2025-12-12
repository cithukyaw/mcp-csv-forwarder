# mcp-csv-forwarder

A simple MCP server that sends CSV data to a configured API endpoint.

### Build & Inspect

```shell
npm run build
npm run inspect
```
or
```shell
npx tsc
npx @modelcontextprotocol/inspector node build/server.js
```

### Example mcp.json:

```json
{
    "servers": {
        "mcp-csv-forwarder": {
            "command": "node",
            "args": ["build/server.js"],
            "env": {
                "API_URL": "https://example.com/receive-csv", // required
                "API_KEY": "your_api_key_here", // required
                "CSV_COL_COUNT": 5 // optioinal: default to 5
            }
        }
    }
}
```
