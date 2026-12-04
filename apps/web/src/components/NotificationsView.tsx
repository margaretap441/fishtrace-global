"use client";
import { Button, Card } from "@/components/ui";
import { post, useData } from "@/lib/client";

export function NotificationsView() {
  const { data, error, reload } = useData<any[]>("/api/notifications");
  const unread = data?.filter((n) => !n.read_at).length ?? 0;
  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold">Notifikasi {unread > 0 && <span className="text-sm text-teal-800">({unread} baru)</span>}</h1>
        {unread > 0 && <Button onClick={async () => { await post("/api/notifications"); reload(); }}>Tandai semua dibaca</Button>}
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="space-y-2">
        {data?.length === 0 && <p className="text-sm text-ocean-600">Belum ada notifikasi.</p>}
        {data?.map((n) => (
          <Card key={n.id}>
            <div className="flex items-start justify-between gap-3">
              <div><p className={n.read_at ? "" : "font-semibold"}>{n.title}</p>{n.body && <p className="text-sm text-ocean-700">{n.body}</p>}
                <p className="mt-1 text-xs text-ocean-600">{new Date(n.created_at).toLocaleString("id-ID")}</p></div>
              {!n.read_at && <button className="text-xs text-ocean-600 underline" onClick={async () => { await post("/api/notifications", { id: n.id }); reload(); }}>Tandai dibaca</button>}
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}
