import { requireRole } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { RegionManager } from "./region-manager";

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
      <h1 className="text-2xl font-bold">Wilayah: Kelurahan & RW</h1>
      <p className="mt-1 text-muted-foreground">
        Kelola data wilayah yang menghubungkan sekolah, guru, murid, dan akun pemantau
        RW/Kelurahan dalam satu database terpadu.
      </p>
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
