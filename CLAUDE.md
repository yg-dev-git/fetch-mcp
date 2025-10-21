# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is an MCP (Model Context Protocol) server that provides web fetching functionality with support for multiple output formats (HTML, JSON, plain text, and Markdown). The server is built with TypeScript and published as an npm package.

## Development Commands

### Build and Development
- `npm run build` - Compile TypeScript to JavaScript in `dist/` directory and make files executable
- `npm run prepare` - Same as build (runs automatically on install)
- `npm run dev` - Run TypeScript compiler in watch mode for development
- `npm start` - Run the compiled MCP server from `dist/index.js`

### Testing
- `npm test` - Run the Jest test suite

## Architecture

### Core Components

1. **`src/index.ts`** - Main MCP server entry point
   - Sets up the MCP server with tool definitions
   - Handles tool registration and request routing
   - Defines four tools: `fetch_html`, `fetch_json`, `fetch_txt`, `fetch_markdown`

2. **`src/Fetcher.ts`** - Core fetching logic
   - Implements static methods for each fetch type
   - Contains security features (private IP blocking)
   - Handles content transformation and length limiting
   - Uses JSDOM for HTML parsing and Turndown for HTML-to-Markdown conversion

3. **`src/types.ts`** - Type definitions and configuration
   - Zod schema for request validation
   - Environment variable handling for `DEFAULT_LIMIT`
   - TypeScript interfaces for request payloads

### Key Features

- **Security**: Blocks requests to private IP addresses to prevent local network access
- **Content Limiting**: Supports `max_length` and `start_index` parameters for pagination
- **Multiple Formats**: HTML, JSON, plain text (with scripts/styles removed), and Markdown
- **Custom Headers**: Supports optional HTTP headers in requests

### Dependencies

- `@modelcontextprotocol/sdk` - MCP server framework
- `jsdom` - HTML parsing for text extraction
- `turndown` - HTML to Markdown conversion
- `private-ip` - Security for private IP detection
- `zod` - Runtime type validation

## Environment Configuration

- `DEFAULT_LIMIT` - Sets default character limit for fetches (default: 5000, 0 = no limit)

## Testing

The test suite in `src/Fetcher.test.ts` uses Jest with mocked dependencies to test all fetch methods and error handling scenarios.