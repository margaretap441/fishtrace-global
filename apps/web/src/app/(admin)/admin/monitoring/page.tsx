"use client";
import { useState } from "react";
import { Button, Card, yen } from "@/components/ui";
import { Notice } from "@/components/Notice";
import { Status } from "@/components/Status";
import { post, useData } from "@/lib/client";

const TABS = [["orders", "Order"], ["shipments", "Shipment"], ["disputes", "Dispute"], ["audit", "Audit log"]] as const;
const URL: Record<string, string> = { orders: "/api/orders?pageSize=50", shipments: "/api/shipments?pageSize=50", disputes: "/api/admin/disputes", audit: "/api/admin/audit?pageSize=50" };

export default function Monitoring() {
  const [tab, setTab] = useState("orders");
  const { data, error, reload } = useData<any>(URL[tab]);
  const [msg, setMsg] = useState(""); const [err, setErr] = useState("");
  const rows: any[] = Array.isArray(data) ? data : data?.items ?? [];

  async function resolve(id: string, status: string) {
    const notes = status === "UNDER_REVIEW" ? undefined : window.prompt("Catatan penyelesaian (wajib):")?.trim();
    if (status !== "UNDER_REVIEW" && !notes) return;
    try { await post(`/api/disputes/${id}/resolve`, { status, notes }); setMsg("Dispute diperbarui."); setErr(""); reload(); } catch (e) { setErr((e as Error).message); }
  }
  return (
    <>
      <h1 className="mb-4 text-xl font-bold">Monitoring platform</h1>
      <div className="mb-4 flex flex-wrap gap-2" role="tablist">
        {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setMsg(""); }}
          className={`rounded-lg px-3 py-1.5 text-sm ${tab === k ? "bg-ocean-600 text-white" : "border border-ocean-100 bg-white text-ocean-700"}`}>{l}</button>)}
      </div>
      <Notice error={error || err} ok={msg} />
      {rows.length === 0 && <p className="text-sm text-ocean-600">Tidak ada data.</p>}
      <div className="space-y-2">
        {tab === "orders" && rows.map((o) => <Card key={o.id}><div className="flex flex-wrap justify-between gap-2"><span className="font-medium">{o.code} · {yen(o.total_price)} · {o.destination_country}</span><span className="flex gap-2"><Status s={o.order_status} /><Status s={o.payment_status} /></span></div></Card>)}
        {tab === "shipments" && rows.map((s) => <Card key={s.id}><div className="flex justify-between"><span className="font-medium">{s.code} · {s.departure_port ?? "-"} → {s.destination_port ?? "-"}</span><Status s={s.status} /></div></Card>)}
        {tab === "disputes" && rows.map((d) => (
          <Card key={d.id}>
            <div className="flex justify-between"><span className="font-medium">{d.orders?.code ?? "-"} {d.shipments?.code ?? ""}</span><Status s={d.status === "OPEN" ? "PENDING" : d.status} /></div>
            <p className="mt-1 text-sm">{d.reason}</p>
            {d.resolution_notes && <p className="mt-1 text-xs text-ocean-600">Penyelesaian: {d.resolution_notes}</p>}
            {["OPEN", "UNDER_REVIEW"].includes(d.status) && (
              <div className="mt-3 flex gap-2">
                {d.status === "OPEN" && <Button className="bg-ocean-900" onClick={() => resolve(d.id, "UNDER_REVIEW")}>Tinjau</Button>}
                <Button onClick={() => resolve(d.id, "RESOLVED")}>Selesaikan</Button>
                <Button className="bg-red-700 hover:bg-red-800" onClick={() => resolve(d.id, "REJECTED")}>Tolak dispute</Button>
              </div>)}
          </Card>))}
        {tab === "audit" && rows.map((a) => <Card key={a.id}><p className="text-sm"><span className="font-medium">{a.action}</span> · {a.entity_type} <span className="text-xs text-ocean-600">{a.entity_id?.slice(0, 8)}</span></p><p className="text-xs text-ocean-600">{new Date(a.created_at).toLocaleString("id-ID")}</p></Card>)}
      </div>
    </>
  );
}
