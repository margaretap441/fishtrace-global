import { notFound } from "next/navigation";
import { PublicPage } from "@/components/PublicChrome";
import { TraceView } from "@/components/TraceView";
import { publicTraceability } from "@/modules/chain/service";

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const normalized = code.toUpperCase();
  let data: Record<string, unknown>;
  try {
    data = await publicTraceability(normalized);
  } catch {
    notFound();
  }
  return <PublicPage title={`Traceability ${normalized}`}><TraceView data={data as Parameters<typeof TraceView>[0]["data"]} /></PublicPage>;
}
