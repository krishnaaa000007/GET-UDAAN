/**
 * Makes a database's course match src/content/curriculum.ts. Never touches users, orders, partners or payments.
 *
 *   npm run db:sync-curriculum             dry run: prints what would change, writes nothing
 *   npm run db:sync-curriculum -- --apply  makes the changes, all in one transaction
 *
 * Targets DATABASE_URL, or SYNC_DATABASE_URL when set (use that for the live database).
 * Lessons are matched by title, so re-running keeps students' progress. A lesson's video is only changed
 * when curriculum.ts gives it a videoUrl, so videos set in Admin are kept.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { CURRICULUM, TOTAL_MINUTES, VIDEO_LESSON_COUNT } from "../src/content/curriculum";
import { withSslCompat } from "../src/lib/db-url";

const COURSE_SLUG = "ai-reels-masterclass";
const FREE_BODY = "Is lesson ke neeche downloads section mein 20 free prompts milenge.";
const LESSON_CLAIM = /\d+\+?\s*video lessons(\s*\(~?\s*\d+\s*min\))?/i;
const NEW_CLAIM = `${VIDEO_LESSON_COUNT} video lessons (~${TOTAL_MINUTES} min)`;

const url = process.env.SYNC_DATABASE_URL || process.env.DATABASE_URL;
if (!url) throw new Error("No DATABASE_URL / SYNC_DATABASE_URL set.");
const apply = process.argv.includes("--apply");
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: withSslCompat(url) }) });
type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];

async function sync(tx: Tx) {
  const course = await tx.course.findUnique({
    where: { slug: COURSE_SLUG },
    include: {
      modules: {
        orderBy: { position: "asc" },
        include: {
          lessons: {
            orderBy: { position: "asc" },
            include: { _count: { select: { assets: true, progress: true, playback: true } } },
          },
        },
      },
      products: true,
    },
  });
  if (!course) {
    const slugs = (await tx.course.findMany({ select: { slug: true } })).map((c) => c.slug);
    throw new Error(`Course "${COURSE_SLUG}" not found. Courses here: ${slugs.join(", ") || "none"}`);
  }

  const oldLessons = course.modules.flatMap((m) => m.lessons);
  const byTitle = new Map(oldLessons.map((l) => [l.title, l]));
  const wanted = new Set(CURRICULUM.flatMap((m) => m.lessons.map((l) => l.title)));
  const toDelete = oldLessons.filter((l) => !wanted.has(l.title));

  const withFiles = toDelete.filter((l) => l._count.assets > 0);
  if (withFiles.length) {
    throw new Error(`Stopped: these lessons would be removed but have attached files. Move the files first:\n  ${withFiles.map((l) => l.title).join("\n  ")}`);
  }

  console.log(`Course: ${course.title}`);
  console.log(`Now: ${course.modules.length} modules, ${oldLessons.length} lessons. Target: ${CURRICULUM.length} modules, ${wanted.size} items (${VIDEO_LESSON_COUNT} videos).\n`);

  // Modules are matched by position (0 = Module 0).
  const moduleIds = new Map<number, string>();
  for (const def of CURRICULUM) {
    const existing = course.modules.find((m) => m.position === def.position);
    if (existing) {
      moduleIds.set(def.position, existing.id);
      if (existing.title !== def.title) {
        console.log(`  rename module ${def.position}: "${existing.title}" -> "${def.title}"`);
        if (apply) await tx.module.update({ where: { id: existing.id }, data: { title: def.title } });
      }
    } else {
      console.log(`  add module ${def.position}: "${def.title}"`);
      const id = apply ? (await tx.module.create({ data: { courseId: course.id, title: def.title, position: def.position } })).id : `(new ${def.position})`;
      moduleIds.set(def.position, id);
    }
  }

  let added = 0;
  let updated = 0;
  for (const def of CURRICULUM) {
    const moduleId = moduleIds.get(def.position)!;
    for (const [i, l] of def.lessons.entries()) {
      const video = l.videoUrl ? { videoProvider: "r2", videoRef: l.videoUrl } : {};
      const data = { moduleId, position: i + 1, durationSec: l.durationSec, isFreePreview: !!l.isFreePreview, ...video };
      const existing = byTitle.get(l.title);
      if (existing) {
        const changed = existing.moduleId !== moduleId || existing.position !== data.position || existing.durationSec !== data.durationSec || existing.isFreePreview !== data.isFreePreview || (l.videoUrl !== undefined && existing.videoRef !== l.videoUrl);
        if (!changed) continue;
        updated++;
        console.log(`  update ${def.position}.${i + 1} "${l.title}"`);
        if (apply) await tx.lesson.update({ where: { id: existing.id }, data });
      } else {
        added++;
        console.log(`  add    ${def.position}.${i + 1} "${l.title}"${l.videoUrl ? "  [video]" : ""}`);
        if (apply) {
          await tx.lesson.create({
            data: { ...data, title: l.title, videoProvider: l.videoUrl ? "r2" : "mux", videoRef: l.videoUrl ?? null, body: l.isFreePreview ? FREE_BODY : null },
          });
        }
      }
    }
  }

  let progressLost = 0;
  for (const l of toDelete) {
    progressLost += l._count.progress;
    console.log(`  remove old lesson "${l.title}"  (progress rows: ${l._count.progress}, playback logs: ${l._count.playback})`);
  }
  if (apply && toDelete.length) await tx.lesson.deleteMany({ where: { id: { in: toDelete.map((l) => l.id) } } });

  const keepPositions = new Set(CURRICULUM.map((m) => m.position));
  for (const m of course.modules.filter((m) => !keepPositions.has(m.position))) {
    console.log(`  remove old module ${m.position}: "${m.title}"`);
    if (apply) await tx.module.delete({ where: { id: m.id } });
  }

  if (course.description && LESSON_CLAIM.test(course.description)) {
    const description = course.description.replace(LESSON_CLAIM, NEW_CLAIM);
    if (description !== course.description) {
      console.log(`  course description -> "${description}"`);
      if (apply) await tx.course.update({ where: { id: course.id }, data: { description } });
    }
  }

  for (const p of course.products) {
    const features = Array.isArray(p.features) ? (p.features as unknown[]) : [];
    const next = features.map((f) => (typeof f === "string" ? f.replace(LESSON_CLAIM, NEW_CLAIM) : f));
    if (JSON.stringify(next) !== JSON.stringify(features)) {
      console.log(`  plan "${p.name}" features -> ${JSON.stringify(next)}`);
      if (apply) await tx.product.update({ where: { id: p.id }, data: { features: next as string[] } });
    }
  }

  if (progressLost) {
    const people = await tx.lessonProgress.findMany({
      where: { lessonId: { in: toDelete.map((l) => l.id) } },
      select: { user: { select: { email: true } } },
      distinct: ["userId"],
    });
    const real = people.filter((p) => !p.user.email?.endsWith("@example.com")).length;
    console.log(`\n  Watch progress removed with old lessons: ${progressLost} rows from ${people.length} people (${real} not @example.com).`);
  }
  console.log(`\nSummary: ${added} added, ${updated} updated, ${toDelete.length} old lessons removed.`);
}

async function main() {
  console.log(`Database host: ${new URL(url!).hostname}`);
  console.log(apply ? "MODE: APPLY (writing changes)\n" : "MODE: DRY RUN (nothing is written)\n");
  await db.$transaction(sync, { timeout: 120_000, maxWait: 20_000 });
  console.log(apply ? "\nDone. Changes saved." : "\nDry run finished. Re-run with --apply to make these changes.");
}

main()
  .catch((e) => {
    console.error(`\nFAILED, nothing was changed: ${e instanceof Error ? e.message : e}`);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
