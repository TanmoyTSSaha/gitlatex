import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { UserSettingsPatchSchema, UserSettingsSchema } from "@gitlatex/shared";

describe("UserSettingsSchema", () => {
  it("applies defaults", () => {
    const parsed = UserSettingsSchema.parse({});
    assert.equal(parsed.editorFontSize, 14);
    assert.equal(parsed.editorWordWrap, true);
    assert.equal(parsed.editorMinimap, false);
    assert.equal(parsed.compileEngine, "pdflatex");
    assert.equal(parsed.defaultSaveMode, "current_branch");
    assert.equal(parsed.defaultOpenPr, false);
  });

  it("rejects font size out of range", () => {
    assert.throws(() =>
      UserSettingsSchema.parse({ editorFontSize: 8 }),
    );
  });
});

describe("UserSettingsPatchSchema", () => {
  it("accepts partial updates", () => {
    const parsed = UserSettingsPatchSchema.parse({ editorFontSize: 16 });
    assert.equal(parsed.editorFontSize, 16);
    assert.equal(parsed.editorWordWrap, undefined);
  });
});
