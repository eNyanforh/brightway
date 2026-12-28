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
