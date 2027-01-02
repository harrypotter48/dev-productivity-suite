import assert from "node:assert/strict";
import test from "node:test";

import { hello } from "./hello.js";

test("hello returns its arguments", () => {
  assert.equal(hello(["a", "b"]), "hello a b\n");
});
