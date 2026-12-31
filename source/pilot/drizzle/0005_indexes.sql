CREATE INDEX IF NOT EXISTS `idx_pilot_updates_ref_created` ON `pilot_updates` (`reference`, `created` DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_pilot_updates_stage_created` ON `pilot_updates` (json_extract(`entry`, '$.stage'), `created` DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_pilot_updates_page_token` ON `pilot_updates` (json_extract(`entry`, '$.page.token')) WHERE json_extract(`entry`, '$.page.token') IS NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_research_copies_ref_id` ON `research_copies` (`reference`, `id` DESC);
