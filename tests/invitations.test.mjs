import assert from "node:assert/strict";
import test from "node:test";
import { contributions, creativeDirection, formats, invitationFragment, readInvitation } from "../breakfast-data.mjs";
import { toastScore, freshnessQuestions } from "../toast.mjs";

const ticket = { id: "a".repeat(32), campaign: "breakfast-table" };

test("all contributions and chair durations round-trip without identifying fields", () => {
  for (const [kind, options] of Object.entries(contributions)) {
    for (const option of Object.keys(options)) {
      for (const minutes of kind === "chair" ? [5, 10, 15] : [0]) {
        const invite = { kind, option, minutes, ...ticket };
        assert.deepEqual(readInvitation(invitationFragment(invite)), invite);
      }
    }
  }
});

test("reject unknown versions, injected content, bad IDs and mismatched durations", () => {
  const fragment = invitationFragment({ kind: "chair", option: "creative", minutes: 10, ...ticket });
  for (const bad of [
    fragment.replace("v1", "v2"), fragment.replace("creative", "person@example.org"),
    fragment.replace("10", "20"), fragment.replace("chair.creative", "idea.story"),
    fragment.replace(ticket.id, "<b>"), fragment.replace(ticket.campaign, "different"),
    fragment + "\n", fragment + ".extra",
  ]) assert.equal(readInvitation(bad), null, bad);
});

test("every creative option produces a distinct direction for every format", () => {
  const outputs = new Set();
  for (const kind of ["idea", "eyes"]) for (const option of Object.keys(contributions[kind])) {
    for (const format of Object.keys(formats)) {
      const output = creativeDirection(kind, option, format);
      assert.ok(output.length > 70 && !outputs.has(output));
      outputs.add(output);
    }
  }
  assert.equal(outputs.size, 36);
  assert.equal(creativeDirection("chair", "creative", "ad"), null);
});

test("the private assessment keeps the original three questions and weighting", () => {
  assert.equal(freshnessQuestions.length, 3);
  assert.equal(toastScore({ fresh: 100, burnt: 10, remix: 100 }), 97);
  assert.equal(toastScore({ fresh: 10, burnt: 100, remix: 10 }), 7);
});
