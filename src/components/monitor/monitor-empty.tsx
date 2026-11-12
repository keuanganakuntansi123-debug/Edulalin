import { Card, CardContent } from "@/components/ui/card";
import { AlertCircle } from "lucide-react";

/** Empty state baku untuk halaman pemantauan. */
export function MonitorEmpty({ message }: { message: string }) {
  return (
    <Card className="mt-6">
      <CardContent className="flex flex-col items-center gap-2 py-10 text-center text-muted-foreground">
        <AlertCircle className="h-6 w-6 text-slate-400" />
        <p className="text-sm">{message}</p>
      </CardContent>
    </Card>
  );
}
