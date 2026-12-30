import test from "node:test";
import assert from "node:assert/strict";
import { napRecord, outcome } from "../src/lib/finish.ts";

test("results read in plain words", () => {
  assert.deepEqual(outcome("1", 0), { kind: "won", label: "Won" });
  assert.deepEqual(outcome("2", 2), { kind: "placed", label: "2nd, placed" });
  assert.deepEqual(outcome("2", 0), { kind: "lost", label: "2nd" });
  assert.deepEqual(outcome("11", 3), { kind: "lost", label: "11th" });
  assert.deepEqual(outcome("UR", 0), { kind: "lost", label: "Unseated rider" });
  assert.equal(outcome(null, 2).kind, "pending");
  assert.equal(outcome("Void", 2).kind, "void");
});
test("non-runners and results to come are left out of the record", () => {
  const n = (finish, places = 2) => ({ finish, places });
  assert.deepEqual(napRecord([n(null), n("1"), n("2"), n("PU"), n("Void"), n("5")]), { settled: 4, won: 1, placed: 2 });
  assert.deepEqual(napRecord([]), { settled: 0, won: 0, placed: 0 });
});
