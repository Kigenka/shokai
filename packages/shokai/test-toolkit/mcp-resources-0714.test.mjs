// SPDX-License-Identifier: Apache-2.0
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { shelfToMcpResources, verifyMcpResource } from "../dist/src/shelf.js";

const vector = JSON.parse(await readFile(new URL("../conformance-data/mcp-resource-vectors.json", import.meta.url)));

test("MCP resources list the signed item in shelf order", () => {
  const shelf = vector.signedShelf;
  assert.deepEqual(shelfToMcpResources(shelf, { baseUri: vector.baseUri }), [vector.resource]);
});

test("MCP verification binds the URI, metadata and bytes to the signed shelf", () => {
  const shelf = vector.signedShelf;
  for (const { id, bytes, resource, ok } of vector.cases) {
    assert.equal(verifyMcpResource(resource ?? vector.resource, Buffer.from(bytes), shelf).ok, ok, id);
  }
  const unsigned = { ...shelf, signatures: [] };
  assert.equal(verifyMcpResource(vector.resource, Buffer.from("abc"), unsigned).ok, false);
});
