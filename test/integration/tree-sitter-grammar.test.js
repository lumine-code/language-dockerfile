const { describe, beforeEach, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { Point } = require("lumine");

const highlightsPath = path.join(__dirname, "../..", "grammars", "dockerfile-highlights.scm");

// Asserts the scopes the grammar actually produces, using the fixture beside
// this file. `runGrammarTests` reads `<- scope` and `^ scope` assertions out of
// the fixture's own comments, so the fixture is the readable spec.
//
// A fixture whose assertions never run still reports green, so break one
// expected scope and confirm this fails before trusting it.

describe("Dockerfile Tree-sitter grammar", () => {
  beforeEach(async () => {
    await lumine.packages.activatePackage("language-dockerfile");
  });

  it("tokenizes the fixture", async () => {
    await runGrammarTests(path.join(__dirname, "../../spec/fixtures", "sample.Dockerfile"), /#/);
  });

  it("keeps heredoc body captures local inside a large block", async () => {
    const query = fs.readFileSync(highlightsPath, "utf8");
    assert.ok(!query.includes("(heredoc_block\n  (heredoc_line)"));
    assert.ok(query.includes("(#is? test.childOfType heredoc_block)"));

    const editor = await lumine.workspace.open("Dockerfile");
    editor.setText(
      [
        "FROM alpine",
        "RUN <<EOF",
        ...Array.from({ length: 6000 }, (_, index) => `value_${index}`),
        "EOF",
        "",
      ].join("\n"),
    );
    await editor.languageMode.ready;

    assert.equal(editor.languageMode.tree.rootNode.hasError, false);
    assert.ok(
      editor
        .scopeDescriptorForBufferPosition([3000, 0])
        .getScopesArray()
        .includes("string.unquoted.heredoc.dockerfile"),
    );
    const queryCaptures = (await editor.getGrammar().getQuery("highlightsQuery")).captures(
      editor.languageMode.tree.rootNode,
      {
        startPosition: new Point(3000, 0),
        endPosition: new Point(3006, 0),
      },
    );
    const captures = queryCaptures.filter(
      ({ name }) => name === "string.unquoted.heredoc.dockerfile",
    );
    assert.equal(captures.length, 6);
    assert.equal(
      captures.every(({ node }) => node.startPosition.row >= 3000 && node.startPosition.row < 3006),
      true,
    );
  });
});
