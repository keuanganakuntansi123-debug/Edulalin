import { requireRole } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { RegionManager } from "./region-manager";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Activity, MapPinned } from "lucide-react";

export const instant = false;

export default async function AdminWilayahPage() {
  await requireRole("ADMIN");

  const kelurahan = await prisma.kelurahan.findMany({
    orderBy: [{ city: "asc" }, { name: "asc" }],
    include: {
      rws: {
        orderBy: { number: "asc" },
        include: { _count: { select: { schools: true, users: true } } },
      },
      _count: { select: { schools: true, users: true } },
    },
  });

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Wilayah: Kelurahan & RW</h1>
          <p className="mt-1 text-muted-foreground">
            Kelola data wilayah yang menghubungkan sekolah, guru, murid, dan akun pemantau
            RW/Kelurahan dalam satu database terpadu.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/dashboard/admin/wilayah/data">
            <Button size="sm" variant="outline">
              <MapPinned className="h-4 w-4" /> Data Wilayah
            </Button>
          </Link>
          <Link href="/dashboard/admin/wilayah/tracking">
            <Button size="sm">
              <Activity className="h-4 w-4" /> Tracking / Pemantauan
            </Button>
          </Link>
        </div>
      </div>
      <div className="mt-6">
        <RegionManager
          kelurahan={kelurahan.map((k) => ({
            id: k.id,
            code: k.code,
            name: k.name,
            district: k.district,
            city: k.city,
            province: k.province,
            status: k.status,
            _count: k._count,
            rws: k.rws.map((r) => ({
              id: r.id,
              code: r.code,
              number: r.number,
              name: r.name,
              status: r.status,
              _count: r._count,
            })),
          }))}
        />
      </div>
    </div>
  );
}
