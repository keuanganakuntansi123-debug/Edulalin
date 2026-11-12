import { requireRole } from "@/lib/guards";
import { resolveMonitorScope, type MonitorRole, type MonitorScope } from "@/lib/region-scope";
import type { Role } from "@/generated/prisma/client";

/**
 * Guard + resolver cakupan untuk aktor pemantau tunggal (halaman per role).
 * Memastikan role benar lalu menentukan wilayah/sekolah yang menjadi haknya.
 */
export async function requireMonitorScope(role: MonitorRole): Promise<{
  user: Awaited<ReturnType<typeof requireRole>>;
  scope: MonitorScope;
}> {
  const user = await requireRole(role as Role);
  const scope = await resolveMonitorScope(user);
  return { user, scope };
}

/** Segmen URL dashboard untuk role pemantau (rw, kelurahan, polisi). */
export function segmentFor(role: MonitorRole): string {
  return role.toLowerCase();
}
