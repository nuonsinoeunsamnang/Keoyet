// Pure helpers for safe releases: migration detection, health gating and
// rollback-only-when-schema-unchanged behavior.
export function hasPendingMigrations(localFiles, appliedNames) {
  if (!localFiles.length) return false;
  if (appliedNames === null) return true;
  const applied = new Set(appliedNames);
  return localFiles.some((file) => !applied.has(file));
}

export function healthForRelease(status, body) {
  if (!body || typeof body !== "object" || !Array.isArray(body.failed))
    return { ok: false, warning: "", reason: `Health returned ${status} invalid JSON.` };
  const hard = body.failed.filter((f) => f !== "stale_job");
  if (hard.length > 0)
    return {
      ok: false,
      warning: "",
      reason: `Health failed: ${hard.join(", ")}.`,
    };
  if (status !== 200 && !(status === 503 && body.failed.includes("stale_job")))
    return {
      ok: false,
      warning: "",
      reason: `Health returned unexpected status ${status}.`,
    };
  if (body.failed.includes("stale_job"))
    return {
      ok: true,
      warning: "A new research job has waited over 2 hours.",
      reason: "",
    };
  return { ok: true, warning: "", reason: "" };
}

export async function runWithRollback({
  verify,
  migrationsChanged,
  rollback,
  log = console.error,
}) {
  try {
    await verify();
  } catch (err) {
    if (migrationsChanged) {
      log(
        "::error::Release check failed after applying D1 migrations. Automatic rollback was skipped; inspect live state before rerunning.",
      );
      throw err;
    }
    try {
      await rollback();
      log(
        "::error::Release check failed; rolled back Worker to previous version.",
      );
    } catch (rollbackErr) {
      log(
        `::error::Release check failed and automatic rollback also failed: ${rollbackErr?.message ?? rollbackErr}`,
      );
    }
    throw err;
  }
}

export function attachmentObjectKeys(files) {
  if (!Array.isArray(files)) return [];
  return files
    .map((f) => (typeof f?.path === "string" ? f.path : ""))
    .map((path) => path.match(/^\/api\/attachment\/([a-f0-9]{64})$/)?.[1])
    .filter(Boolean)
    .map((key) => `inquiries/${key}`);
}
