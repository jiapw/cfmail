-- Visible time is cumulative and monotonic, so a retried heartbeat cannot count twice.
-- 可见时长按累计值取最大值,心跳重试不会重复计时。
ALTER TABLE drive_share_visits ADD COLUMN active_ms INTEGER NOT NULL DEFAULT 0;
ALTER TABLE drive_share_visits ADD COLUMN position_at INTEGER NOT NULL DEFAULT 0;
CREATE INDEX idx_drive_share_visits_last ON drive_share_visits(last_at);
CREATE INDEX idx_drive_share_events_share ON drive_share_events(share_id);

-- A visit owns its events; a share owns its visits. Include existing orphaned rows.
-- 到访拥有事件,分享拥有到访;同时清除历史孤儿记录。
CREATE TRIGGER drive_visit_delete_events AFTER DELETE ON drive_share_visits BEGIN
  DELETE FROM drive_share_events WHERE visit_id=OLD.id;
END;
CREATE TRIGGER drive_share_delete_visits AFTER DELETE ON drive_shares BEGIN
  DELETE FROM drive_share_visits WHERE share_id=OLD.id;
END;
DELETE FROM drive_share_visits WHERE NOT EXISTS (SELECT 1 FROM drive_shares s WHERE s.id=share_id);
DELETE FROM drive_share_events WHERE NOT EXISTS (SELECT 1 FROM drive_share_visits v WHERE v.id=visit_id);
