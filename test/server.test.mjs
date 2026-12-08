import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "../src/server.mjs";
import { fixture, mockFetch } from "./helpers.mjs";
import { pdfFixture } from "./pdf-fixture.mjs";

async function connect(t) {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = createServer();
  const client = new Client({ name: "mercy-test", version: "1.0.0" });
  t.after(async () => {
    await client.close();
    await server.close();
  });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  return client;
}

test("MCP initializes with mcp-mercy identity and advertises fourteen read-only tools", async (t) => {
  const client = await connect(t);
  assert.equal(client.getServerVersion().name, "mcp-mercy");
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((tool) => tool.name).sort(), [
    "auth_status",
    "catalog_fields",
    "catalog_item",
    "catalog_search",
    "pdf_read",
    "repository_item",
    "repository_oai",
    "repository_search",
    "writing_document_constraints",
    "writing_rules",
    "writing_structure",
    "writing_validate",
    "writing_validate_document",
    "writing_workflow",
  ]);
  for (const tool of tools) {
    assert.equal(tool.annotations.readOnlyHint, true);
    assert.equal(tool.inputSchema.type, "object");
  }
});

for (const [name, args, responses, verify] of [
  [
    "catalog_fields",
    { collection: "buku" },
    [fixture("catalog-form.html")],
    (data) => assert.ok(data.fields.length > 0),
  ],
  [
    "catalog_search",
    { collection: "buku", filters: { Judul1: "AI" }, limit: 1 },
    [fixture("catalog-form.html"), fixture("catalog-results.html")],
    (data) => assert.equal(data.returned, 1),
  ],
  [
    "catalog_item",
    { collection: "buku", id: "123" },
    [fixture("catalog-item.html")],
    (data) => assert.equal(data.fields[0].value, "Buku & Teknologi"),
  ],
  [
    "repository_search",
    { query: "AI", limit: 1 },
    [fixture("repository-search.html")],
    (data) => assert.equal(data.items.length, 1),
  ],
  [
    "repository_item",
    { eprintId: "123" },
    [fixture("repository-item.html")],
    (data) => assert.equal(data.files[1].restricted, true),
  ],
  [
    "pdf_read",
    { url: "https://repository.mercubuana.ac.id/123/1/public.pdf", maxPages: 1 },
    [new Response(pdfFixture(), { headers: { "content-type": "application/pdf" } })],
    (data) => {
      assert.equal(data.pageCount, 3);
      assert.equal(data.pages[0].number, 1);
      assert.match(data.pages[0].text, /Research methods/);
    },
  ],
  [
    "repository_oai",
    { verb: "ListRecords", metadataPrefix: "oai_dc", limit: 1 },
    [fixture("oai-records.xml")],
    (data) => assert.equal(data.records.length, 1),
  ],
]) {
  test(`MCP ${name} executes with matching text and structured output`, async (t) => {
    mockFetch(t, responses);
    const client = await connect(t);
    const result = await client.callTool({ name, arguments: args });
    assert.notEqual(result.isError, true);
    assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
    verify(result.structuredContent);
  });
  test(`MCP ${name} returns isError on an upstream failure`, async (t) => {
    mockFetch(t, [new Response("upstream private details", { status: 503 })]);
    const client = await connect(t);
    const result = await client.callTool({ name, arguments: args });
    assert.equal(result.isError, true);
    assert.match(result.content[0].text, /HTTP 503/);
    assert.doesNotMatch(result.content[0].text, /private details/);
  });
}

test("MCP auth_status inspects an isolated local path without HTTP requests", async (t) => {
  mockFetch(t, []);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mercy-mcp-test-"));
  const previous = process.env.MERCUBUANA_PORTAL_STATE;
  process.env.MERCUBUANA_PORTAL_STATE = path.join(dir, "portal-state.json");
  t.after(() => {
    if (previous === undefined) delete process.env.MERCUBUANA_PORTAL_STATE;
    else process.env.MERCUBUANA_PORTAL_STATE = previous;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const client = await connect(t);
  const result = await client.callTool({ name: "auth_status", arguments: {} });
  assert.equal(result.structuredContent.hasSession, false);
  assert.equal(result.structuredContent.verified, false);
});

for (const [name, args] of [
  ["catalog_fields", { collection: "unknown" }],
  ["catalog_search", { collection: "buku", limit: 101 }],
  ["catalog_item", { collection: "buku", id: "../123" }],
  ["repository_search", { query: "  " }],
  ["repository_item", { eprintId: "abc" }],
  ["pdf_read", { url: "file:///etc/passwd" }],
  ["repository_oai", { verb: "GetRecord" }],
]) {
  test(`MCP ${name} rejects invalid input before HTTP`, async (t) => {
    mockFetch(t, []);
    const client = await connect(t);
    const result = await client.callTool({ name, arguments: args });
    assert.equal(result.isError, true);
  });
}

test("MCP surfaces an OAI protocol error as a failed tool result", async (t) => {
  mockFetch(t, ['<OAI-PMH><error code="noRecordsMatch">No matching records</error></OAI-PMH>']);
  const client = await connect(t);
  const result = await client.callTool({
    name: "repository_oai",
    arguments: { verb: "ListRecords", metadataPrefix: "oai_dc" },
  });
  assert.equal(result.isError, true);
  assert.equal(result.structuredContent.error[0].code, "noRecordsMatch");
});

test("MCP reports unknown tools as errors", async (t) => {
  const client = await connect(t);
  const result = await client.callTool({ name: "unknown_tool", arguments: {} });
  assert.equal(result.isError, true);
});

for (const [name, args, verify] of [
  [
    "writing_rules",
    { section: "abstract", includeProposed: true },
    (data) => {
      assert.ok(data.active.some(({ id }) => id === "ABS-001"));
      assert.ok(data.candidates.some(({ id }) => id === "ABS-004"));
    },
  ],
  [
    "writing_structure",
    { section: "chapter_1" },
    (data) => {
      assert.match(data.templates[0].markdown, /BAB I/);
      assert.equal(data.confirmationStatus, "proposed");
    },
  ],
  [
    "writing_workflow",
    { section: "abstract", mode: "draft", researchStage: "final" },
    (data) => {
      assert.ok(data.context.missing.includes("results"));
      assert.equal(data.qualityGate.revisionLimit, 3);
    },
  ],
  [
    "writing_validate",
    { section: "abstract", content: "Hal tersebut memengaruhi hasil." },
    (data) => {
      assert.equal(data.findings.find(({ ruleId }) => ruleId === "ABS-002").status, "needs_review");
      assert.equal(data.isComplete, false);
    },
  ],
]) {
  test(`MCP ${name} works offline and returns matching text and structured output`, async (t) => {
    mockFetch(t, []);
    const client = await connect(t);
    const tool = (await client.listTools()).tools.find((tool) => tool.name === name);
    assert.equal(tool.annotations.openWorldHint, false);
    const result = await client.callTool({ name, arguments: args });
    assert.notEqual(result.isError, true);
    assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
    verify(result.structuredContent);
  });
}

test("MCP writing tools reject unsupported sections and invalid inputs", async (t) => {
  const client = await connect(t);
  const unsupported = await client.callTool({
    name: "writing_rules",
    arguments: { section: "chapter_2" },
  });
  assert.equal(unsupported.isError, true);
  assert.match(unsupported.content[0].text, /Bagian belum didukung/);
  for (const [name, args] of [
    ["writing_structure", { section: "chapter_1", researchStage: "preliminary" }],
    ["writing_workflow", { section: "abstract", mode: "draft", revisionLimit: 11 }],
    ["writing_validate", { section: "abstract", content: "x".repeat(100001) }],
    ["writing_validate", { section: "abstract", content: "  \n" }],
    [
      "writing_validate",
      {
        section: "chapter_1",
        content: "Cuplikan",
        structuredData: {
          problems: [
            { id: "P1", text: "Masalah" },
            { id: "P1", text: "Masalah lain" },
          ],
        },
      },
    ],
  ]) {
    const result = await client.callTool({ name, arguments: args });
    assert.equal(result.isError, true);
  }
});

test("MCP advertises DOCX profiles and validates observed settings without network access", async (t) => {
  mockFetch(t, []);
  const client = await connect(t);
  const { tools } = await client.listTools();
  for (const name of ["writing_document_constraints", "writing_validate_document"]) {
    const tool = tools.find((tool) => tool.name === name);
    assert.equal(tool.annotations.openWorldHint, false);
    assert.ok(JSON.stringify(tool.inputSchema).length < 10000);
  }
  const profile = {
    document: { pageSetup: { leftMargin: { min: 30 } }, automaticElements: { hyperlinks: true } },
  };
  const catalog = await client.callTool({
    name: "writing_document_constraints",
    arguments: { category: "pageSetup", profile },
  });
  assert.equal(catalog.structuredContent.configuredCount, 2);
  assert.equal(catalog.structuredContent.totalConstraints, 116);
  assert.deepEqual(JSON.parse(catalog.content[0].text), catalog.structuredContent);

  const result = await client.callTool({
    name: "writing_validate_document",
    arguments: {
      profile: catalog.structuredContent.profile,
      observed: {
        document: { pageSetup: { leftMargin: 29.9 }, automaticElements: { hyperlinks: true } },
      },
    },
  });
  assert.notEqual(result.isError, true);
  assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
  assert.equal(result.structuredContent.status, "fail");

  const invalid = await client.callTool({
    name: "writing_document_constraints",
    arguments: { profile: { document: { pageSetup: { leftMargin: { min: 30, max: 20 } } } } },
  });
  assert.equal(invalid.isError, true);
});
