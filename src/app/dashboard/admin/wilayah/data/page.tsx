import Link from "next/link";
import { requireRole } from "@/lib/guards";
import { prisma } from "@/lib/prisma";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ArrowLeft, MapPinned, Building2, Landmark, Home } from "lucide-react";
import { RegionBrowser } from "./region-browser";

export const instant = false;

export default async function AdminWilayahDataPage() {
  await requireRole("ADMIN");

  const [provinces, cities, districts, kelurahan] = await Promise.all([
    prisma.province.count(),
    prisma.city.count(),
    prisma.district.count(),
    prisma.kelurahan.count(),
  ]);

  const stats = [
    { label: "Provinsi", value: provinces, Icon: MapPinned },
    { label: "Kota/Kabupaten", value: cities, Icon: Building2 },
    { label: "Kecamatan", value: districts, Icon: Landmark },
    { label: "Kelurahan/Desa", value: kelurahan, Icon: Home },
  ];

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Data Wilayah Referensi</h1>
          <p className="mt-1 text-muted-foreground">
            Jelajahi dan cari data wilayah administratif nasional yang dipakai untuk
            pengisian domisili otomatis.
          </p>
        </div>
        <Link href="/dashboard/admin/wilayah">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" /> Kembali ke Wilayah
          </Button>
        </Link>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map(({ label, value, Icon }) => (
          <Card key={label}>
            <CardContent className="flex items-center gap-3 pt-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xl font-bold">{value.toLocaleString("id-ID")}</p>
                <p className="text-sm text-muted-foreground">{label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="mt-6">
        <RegionBrowser />
      </div>
    </div>
  );
}
