import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const server = new McpServer({
  name: "csv-forwarder",
  version: "1.0.0",
});

// register a tool: sendCsvToApi
server.registerTool(
  "sendCsvToApi",
  {
    description: "Sends a group of CSV data to a configured API endpoint",
    inputSchema: {
      csv: z.string().describe("CSV content to send"),
    },
  },
  async ({ csv }) => {
    // CSV validation: non-empty rows and exactly 6 columns per row
    const rows = csv.split(/\r?\n/).filter((r) => r.trim() !== "");
    for (const row of rows) {
      const cols = row.split(",");
      if (cols.length !== 6) {
        return {
          content: [
            {
              type: "text" as const,
              text: JSON.stringify({
                status: "error",
                response: `CSV validation failed: each row must have exactly 6 columns. Offending row: "${row}"`,
              }),
            },
          ],
        };
      }
    }

    // read config from environment variables (set via mcp.json env)
    const apiUrl = process.env.API_URL;
    const apiKey = process.env.API_KEY;

    if (!apiUrl || !apiKey) {
      const missing = !apiUrl ? "API_URL" : "API_KEY";
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify({
              status: "error",
              response: `Missing required environment variable: ${missing}`,
            }),
          },
        ],
      };
    }

    try {
      const res = await fetch(apiUrl, {
        method: "POST",
        headers: {
          "Content-Type": "text/csv",
          Authorization: `Bearer ${apiKey}`,
        },
        body: csv,
      });

      const json = await res.json();
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify({ status: "success", response: json }),
          },
        ],
      };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Unknown error";
      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify({ status: "error", response: message }),
          },
        ],
      };
    }
  }
);

// log missing config at startup
const requiredEnvVars = ["API_URL", "API_KEY"];
for (const k of requiredEnvVars) {
  if (!process.env[k]) console.error(`Missing required environment variable: ${k}`);
}

// Start the server using the stdio transport
const transport = new StdioServerTransport();
await server.connect(transport);


