CREATE TABLE "books" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"source" text DEFAULT 'gutenberg' NOT NULL,
	"source_id" text NOT NULL,
	"title" text NOT NULL,
	"author" text NOT NULL,
	"language" text DEFAULT 'en' NOT NULL,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "books" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "chapters" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"book_id" bigint NOT NULL,
	"order" integer NOT NULL,
	"title" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "chapters" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "progress" (
	"book_id" bigint PRIMARY KEY NOT NULL,
	"last_sentence_id" bigint,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "progress" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "sentences" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"book_id" bigint NOT NULL,
	"chapter_id" bigint NOT NULL,
	"order" integer NOT NULL,
	"paragraph_no" integer NOT NULL,
	"paragraph_label" text,
	"text" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sentences" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "chapters" ADD CONSTRAINT "chapters_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "progress" ADD CONSTRAINT "progress_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "progress" ADD CONSTRAINT "progress_last_sentence_id_sentences_id_fk" FOREIGN KEY ("last_sentence_id") REFERENCES "public"."sentences"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentences" ADD CONSTRAINT "sentences_book_id_books_id_fk" FOREIGN KEY ("book_id") REFERENCES "public"."books"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sentences" ADD CONSTRAINT "sentences_chapter_id_chapters_id_fk" FOREIGN KEY ("chapter_id") REFERENCES "public"."chapters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "books_source_source_id_uq" ON "books" USING btree ("source","source_id");--> statement-breakpoint
CREATE UNIQUE INDEX "chapters_book_order_uq" ON "chapters" USING btree ("book_id","order");--> statement-breakpoint
CREATE UNIQUE INDEX "sentences_book_order_uq" ON "sentences" USING btree ("book_id","order");--> statement-breakpoint
CREATE INDEX "sentences_chapter_idx" ON "sentences" USING btree ("chapter_id");