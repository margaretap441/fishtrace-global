import { Card } from "./ui";

export function Stats({ items }: { items: { label: string; value: number }[] }) {
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {items.map((i) => (
        <Card key={i.label}>
          <p className="text-xs text-ocean-600">{i.label}</p>
          <p className="mt-1 text-3xl font-bold">{i.value}</p>
        </Card>
      ))}
    </div>
  );
}
