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
      entries: z.array(
        z.object({
          date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("Optional date in yyyy-mm-dd format"),
          csvLines: z.string().describe("CSV lines to send"),
        })
      ).describe("Array of objects with optional date and CSV lines"),
    },
  },
  async ({ entries }) => {
    // Combine all CSV lines from entries
    const allRows: string[] = [];
    for (const entry of entries) {
      const rows = entry.csvLines.split(/\r?\n/).filter((r) => r.trim() !== "");
      allRows.push(...rows);
    }

    // CSV validation: non-empty rows and exactly 6 columns per row
    for (const row of allRows) {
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

    const csv = allRows.join("\n");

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


