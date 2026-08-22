import {
  UserSettingsPatchSchema,
  UserSettingsSchema,
  type UserSettings,
} from "@gitlatex/shared";
import { query } from "@/lib/db";

type UserSettingsRow = {
  user_id: string;
  editor_font_size: number;
  editor_word_wrap: boolean;
  editor_minimap: boolean;
  compile_engine: string;
  compile_auto_on_save: boolean;
  default_save_mode: string;
  default_open_pr: boolean;
  updated_at: Date;
};

function rowToSettings(row: UserSettingsRow): UserSettings {
  return UserSettingsSchema.parse({
    editorFontSize: row.editor_font_size,
    editorWordWrap: row.editor_word_wrap,
    editorMinimap: row.editor_minimap,
    compileEngine: row.compile_engine,
    compileAutoOnSave: row.compile_auto_on_save,
    defaultSaveMode: row.default_save_mode,
    defaultOpenPr: row.default_open_pr,
  });
}

export async function getUserSettings(userId: string): Promise<UserSettings> {
  const existing = await query<UserSettingsRow>(
    `SELECT user_id, editor_font_size, editor_word_wrap, editor_minimap,
            compile_engine, compile_auto_on_save, default_save_mode,
            default_open_pr, updated_at
     FROM user_settings WHERE user_id = $1`,
    [userId],
  );
  if (existing.rows[0]) {
    return rowToSettings(existing.rows[0]);
  }

  const defaults = UserSettingsSchema.parse({});
  await query(
    `INSERT INTO user_settings (
       user_id, editor_font_size, editor_word_wrap, editor_minimap,
       compile_engine, compile_auto_on_save, default_save_mode, default_open_pr
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      userId,
      defaults.editorFontSize,
      defaults.editorWordWrap,
      defaults.editorMinimap,
      defaults.compileEngine,
      defaults.compileAutoOnSave,
      defaults.defaultSaveMode,
      defaults.defaultOpenPr,
    ],
  );
  return defaults;
}

export async function updateUserSettings(
  userId: string,
  patch: unknown,
): Promise<UserSettings> {
  const parsed = UserSettingsPatchSchema.parse(patch);
  const current = await getUserSettings(userId);
  const merged = UserSettingsSchema.parse({ ...current, ...parsed });

  await query(
    `INSERT INTO user_settings (
       user_id, editor_font_size, editor_word_wrap, editor_minimap,
       compile_engine, compile_auto_on_save, default_save_mode, default_open_pr,
       updated_at
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now())
     ON CONFLICT (user_id) DO UPDATE SET
       editor_font_size = EXCLUDED.editor_font_size,
       editor_word_wrap = EXCLUDED.editor_word_wrap,
       editor_minimap = EXCLUDED.editor_minimap,
       compile_engine = EXCLUDED.compile_engine,
       compile_auto_on_save = EXCLUDED.compile_auto_on_save,
       default_save_mode = EXCLUDED.default_save_mode,
       default_open_pr = EXCLUDED.default_open_pr,
       updated_at = now()`,
    [
      userId,
      merged.editorFontSize,
      merged.editorWordWrap,
      merged.editorMinimap,
      merged.compileEngine,
      merged.compileAutoOnSave,
      merged.defaultSaveMode,
      merged.defaultOpenPr,
    ],
  );

  return merged;
}
