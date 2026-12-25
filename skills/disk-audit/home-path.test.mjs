import assert from "node:assert/strict";
import { describe, test } from "vitest";

import { shownPath } from "./home-path.mjs";

describe("shownPath", () => {
  test("shows the home folder and a path inside it with ~", () => {
    assert.equal(shownPath("/Users/me", "/Users/me"), "~");
    assert.equal(shownPath("/Users/me/projects/app", "/Users/me"), "~/projects/app");
  });

  test("leaves the home folder's path alone in the middle of another path", () => {
    assert.equal(shownPath("/Volumes/Backup/Users/me/projects", "/Users/me"), "/Volumes/Backup/Users/me/projects");
  });

  test("leaves a path alone that only starts with the same letters", () => {
    assert.equal(shownPath("/Users/meg/projects", "/Users/me"), "/Users/meg/projects");
  });
});
