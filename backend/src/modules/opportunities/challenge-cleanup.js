// Server-internal compensation for a server-generated UUID after an attempted
// PUT. This is deliberately independent of the uploader's session: expiration
// or revocation must prevent the asset commit, not prevent garbage collection.
export async function requeueChallengeUpload(db, id, time = new Date()) {
  const queue = db.challengeUploadCleanup;
  const pending = await queue.updateMany({
    where: { id, attempts: 0 }, data: { retryAt: time },
  });
  if (pending.count || await db.challengeAsset.findUnique({ where: { id } })) return;
  // A slow PUT can finish after the first cleanup. Invalidate any earlier
  // worker acknowledgement that is still in flight.
  await queue.upsert({
    where: { id },
    create: { id, attempts: 1, retryAt: time },
    update: { attempts: { increment: 1 }, retryAt: time },
  });
}

// Only server-generated upload IDs enter this queue. Never enumerate the bucket.
export async function reconcileChallengeUploads(db, storage, time = new Date()) {
  const queue = db.challengeUploadCleanup;
  const due = await queue.findMany({
    where: { retryAt: { lte: time } },
    orderBy: [{ retryAt: "asc" }, { id: "asc" }],
    take: 25,
  });
  let failed = 0;
  for (const { id, attempts } of due) {
    // Winning the claim prevents the uploader from committing this ID. A crashed
    // worker releases its lease automatically. No DB lock is held during I/O.
    const claim = await queue.updateMany({
      where: { id, attempts, retryAt: { lte: time } },
      data: {
        attempts: { increment: 1 },
        retryAt: new Date(+time + Math.min(60, 2 ** attempts) * 60000),
      },
    });
    if (!claim.count) continue;
    const key = "applications/" + id;
    try {
      // Includes superseded assets referenced only from immutable submissions.
      if (!(await db.challengeAsset.findUnique({ where: { id } })) &&
          !(await db.opportunityApplicationFile.findUnique({ where: { storageKey: key } }))) {
        await storage.delete(key);
      }
      await queue.deleteMany({ where: { id, attempts: attempts + 1 } });
    } catch {
      failed++;
    }
  }
  return { failed };
}
