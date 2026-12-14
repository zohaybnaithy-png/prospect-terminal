CREATE TABLE "player_moves" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"player_id" uuid NOT NULL,
	"season_id" uuid NOT NULL,
	"move_date" date NOT NULL,
	"effective_date" date,
	"resolution_date" date,
	"type_code" text NOT NULL,
	"type_label" text NOT NULL,
	"description" text NOT NULL,
	"from_team_id" uuid,
	"to_team_id" uuid,
	"from_organization_id" uuid,
	"to_organization_id" uuid,
	"from_name" text,
	"to_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "player_moves" ADD CONSTRAINT "player_moves_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_moves" ADD CONSTRAINT "player_moves_season_id_seasons_id_fk" FOREIGN KEY ("season_id") REFERENCES "public"."seasons"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_moves" ADD CONSTRAINT "player_moves_from_team_id_teams_id_fk" FOREIGN KEY ("from_team_id") REFERENCES "public"."teams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_moves" ADD CONSTRAINT "player_moves_to_team_id_teams_id_fk" FOREIGN KEY ("to_team_id") REFERENCES "public"."teams"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_moves" ADD CONSTRAINT "player_moves_from_organization_id_organizations_id_fk" FOREIGN KEY ("from_organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_moves" ADD CONSTRAINT "player_moves_to_organization_id_organizations_id_fk" FOREIGN KEY ("to_organization_id") REFERENCES "public"."organizations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "player_moves_player_date" ON "player_moves" USING btree ("player_id","move_date");--> statement-breakpoint
CREATE INDEX "player_moves_season_date" ON "player_moves" USING btree ("season_id","move_date");