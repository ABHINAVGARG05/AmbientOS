-- Library syncs also change devices.version. Only actual settings edits
-- should invalidate a draft on another controller.
ALTER TABLE devices ADD COLUMN settings_version INTEGER NOT NULL DEFAULT 1;
