#!/usr/bin/env node
/*
 * Servidor MCP do RFC Studio (stdio). Variáveis:
 *   RFC_STUDIO_URL    endereço do RFC Studio (padrão http://localhost:8080)
 *   RFC_STUDIO_TOKEN  token de acesso criado em "Conectar ao Claude"
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { makeApi } from './api.js'
import { buildServer } from './tools.js'

const token = process.env.RFC_STUDIO_TOKEN
if (!token) {
  console.error('Defina RFC_STUDIO_TOKEN com um token criado em "Conectar ao Claude", no RFC Studio.')
  process.exit(1)
}
const api = makeApi({ url: process.env.RFC_STUDIO_URL || 'http://localhost:8080', token })
const server = buildServer(McpServer, api)
await server.connect(new StdioServerTransport())
