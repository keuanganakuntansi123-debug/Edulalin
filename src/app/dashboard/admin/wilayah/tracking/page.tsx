import Link from "next/link";
import { requireRole } from "@/lib/guards";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { getRegionTracking } from "@/lib/region-tracking";
import { RegionTracking } from "./region-tracking";

export const instant = false;

export default async function AdminWilayahTrackingPage() {
  await requireRole("ADMIN");
  const data = await getRegionTracking();

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Tracking Wilayah</h1>
          <p className="mt-1 text-muted-foreground">
            Pantau jumlah akun pemantau, murid, guru, dan sekolah per Kelurahan dan per RW.
            Setiap RW unik di dalam kelurahannya sehingga data antar wilayah tidak tercampur.
          </p>
        </div>
        <Link href="/dashboard/admin/wilayah">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" /> Kembali ke Wilayah
          </Button>
        </Link>
      </div>

      <div className="mt-6">
        <RegionTracking data={data} />
      </div>
    </div>
  );
}
