import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

interface MCPDataItem {
  date?: string;
  dataRows: string[][];
}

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
      entries: z.array(
        z.object({
          date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("Optional date in yyyy-mm-dd format"),
          csvLines: z.string().describe("CSV lines to send"),
        })
      ).describe("Array of objects with optional date and CSV lines"),
    },
  },
  async ({ entries }) => {
    // Build payload: array of objects with optional date and dataRows
    const payload: MCPDataItem[] = [];

    for (const entry of entries) {
      const rows = entry.csvLines.split(/\r?\n/).filter((r) => r.trim() !== "");

      // CSV validation: column count from env (default 5)
      const columnCount = parseInt(process.env.CSV_COL_COUNT || "5", 10);
      for (const row of rows) {
        const cols = row.split(",");
        if (cols.length !== columnCount) {
          return {
            content: [
              {
                type: "text" as const,
                text: JSON.stringify({
                  status: "error",
                  response: `CSV validation failed: each row must have exactly ${columnCount} columns. Offending row: "${row}"`,
                }),
              },
            ],
          };
        }
      }

      const dataRows = rows.map(row => row.split(","));
      const item: MCPDataItem = { dataRows };
      if (entry.date) {
        item.date = entry.date;
      }
      payload.push(item);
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
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify(payload),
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


