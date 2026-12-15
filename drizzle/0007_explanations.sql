CREATE TABLE "explanations" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"sentence_id" bigint NOT NULL,
	"locale" text NOT NULL,
	"revision" integer NOT NULL,
	"source_explanation_id" bigint,
	"prompt_version" text NOT NULL,
	"model" text NOT NULL,
	"input_hash" text NOT NULL,
	"body" text NOT NULL,
	"reflection" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone,
	CONSTRAINT "explanation_source" CHECK (("explanations"."locale" = 'en') = ("explanations"."source_explanation_id" is null)),
	CONSTRAINT "explanation_content" CHECK (length(trim("explanations"."body")) > 0 and "explanations"."revision" > 0)
);

--> statement-breakpoint
ALTER TABLE "explanations" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "explanations" ADD CONSTRAINT "explanations_sentence_id_sentences_id_fk" FOREIGN KEY ("sentence_id") REFERENCES "public"."sentences"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "explanations" ADD CONSTRAINT "explanations_source_explanation_id_explanations_id_fk" FOREIGN KEY ("source_explanation_id") REFERENCES "public"."explanations"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "explanation_revision" ON "explanations" USING btree ("sentence_id","locale","revision");
--> statement-breakpoint
CREATE UNIQUE INDEX "explanation_live" ON "explanations" USING btree ("sentence_id","locale") WHERE "explanations"."published_at" is not null;