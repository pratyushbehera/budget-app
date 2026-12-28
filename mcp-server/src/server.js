import { createRequire } from "node:module";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import axios from "axios";
import { z } from "zod";

// The tools live with the backend, which serves them at /api/mcp.
const registerTools = createRequire(import.meta.url)("../../server/mcp/tools.js");

export function getServer() {
    const API_URL = process.env.API_URL || "http://localhost:5001/api";
    const headers = { Authorization: `Bearer ${process.env.API_TOKEN || ""}` };
    const request = async (method, path, data) => {
        try {
            return (await axios({ method, url: API_URL + path, data, headers })).data;
        } catch (error) {
            throw new Error(error.response?.data?.message || error.message);
        }
    };

    const server = new McpServer({
        name: "FinPal MCP",
        version: "1.0.0",
    });

    registerTools(server, z, request);
    return server;
}
