import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const repo = fileURLToPath(new URL("../../", import.meta.url));
const { version } = JSON.parse(readFileSync(path.join(repo, "package.json"), "utf8"));
const npm = (args, cwd) =>
  execFileSync(process.execPath, [process.env.npm_execpath, ...args], {
    cwd,
    encoding: "utf8",
    timeout: 120000,
  }).trim();

test(
  "npm tarball installs the CLI and writing assets outside the checkout",
  { timeout: 150000 },
  async (t) => {
    const temporary = mkdtempSync(path.join(tmpdir(), "mercy-package-"));
    t.after(() => rmSync(temporary, { recursive: true, force: true }));
    const [pack] = JSON.parse(npm(["pack", "--json", "--pack-destination", temporary], repo));
    assert.equal(pack.version, version);
    assert.equal(
      pack.files.some(({ path }) => path.startsWith("docs/plans/")),
      false,
    );

    const prefix = path.join(temporary, "install prefix");
    npm(
      [
        "install",
        "--global",
        "--prefix",
        prefix,
        "--no-audit",
        "--no-fund",
        path.join(temporary, pack.filename),
      ],
      temporary,
    );
    const root = npm(["root", "--global", "--prefix", prefix], temporary);
    const installed = path.join(root, "mcp-mercy");
    const cli = path.join(installed, "bin", "mercy.mjs");
    const cliLinks = process.platform === "win32" ? prefix : path.join(prefix, "bin");
    for (const name of ["mercy", "mcp-mercy"]) {
      assert.ok(
        existsSync(path.join(cliLinks, process.platform === "win32" ? `${name}.cmd` : name)),
      );
    }
    assert.equal(
      execFileSync(process.execPath, [cli, "--version"], {
        cwd: temporary,
        encoding: "utf8",
      }).trim(),
      version,
    );

    const client = new Client({ name: "mercy-package-test", version });
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [cli, "serve"],
      cwd: temporary,
      stderr: "pipe",
    });
    let stderr = "";
    transport.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    try {
      await client.connect(transport);
      assert.equal(client.getServerVersion().version, version);
      assert.equal((await client.listTools()).tools.length, 14);
      const call = (name, args) => client.callTool({ name, arguments: args });

      const rules = await call("writing_rules", { section: "chapter_1" });
      assert.ok(rules.structuredContent.active.some(({ id }) => id === "CH1-004"));
      const template = await call("writing_structure", { section: "abstract" });
      assert.deepEqual(
        template.structuredContent.templates.map(({ researchStage }) => researchStage),
        ["proposal", "final"],
      );
      const chapter = await call("writing_structure", { section: "chapter_1" });
      assert.match(chapter.structuredContent.templates[0].markdown, /BAB I/);
      const workflow = await call("writing_workflow", {
        section: "abstract",
        mode: "draft",
        outputFormat: "docx",
      });
      assert.equal(workflow.structuredContent.steps[0].tool, "writing_rules");
      assert.equal(workflow.structuredContent.deliverable.extension, ".docx");
      assert.equal(workflow.structuredContent.steps.at(-1).tool, "writing_validate_document");
      const validation = await call("writing_validate", {
        section: "abstract",
        content: "Tulisan menggunakan machine learning.",
      });
      assert.equal(validation.structuredContent.status, "violations_found");
      const profile = {
        document: { pageSetup: { paperSize: "A4" } },
      };
      const constraints = await call("writing_document_constraints", { profile });
      assert.equal(constraints.structuredContent.totalConstraints, 116);
      const layout = await call("writing_validate_document", {
        profile: constraints.structuredContent.profile,
        observed: { document: { pageSetup: { paperSize: "Letter" } } },
      });
      assert.equal(layout.structuredContent.status, "fail");
      assert.equal(layout.structuredContent.findings[0].key, "paperSize");

      for (const [asset, tool, section] of [
        ["templates/chapter-01.md", "writing_structure", "chapter_1"],
        ["rules/global.json", "writing_rules", "abstract"],
      ]) {
        const file = path.join(installed, "src", "writing", asset);
        renameSync(file, `${file}.disabled`);
        const result = await call(tool, { section });
        assert.equal(result.isError, true);
        assert.match(result.content[0].text, /Asset Academic Writing tidak dapat dimuat/);
        assert.ok(result.content[0].text.includes(asset));
      }
    } finally {
      await client.close();
    }
    assert.equal(stderr, "");
  },
);
