import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

export const Button = ({ className = "", ...p }: ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button {...p} className={`rounded-lg bg-ocean-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-ocean-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-accent disabled:opacity-50 ${className}`} />
);

export function Field({ label, id, ...p }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label htmlFor={id} className="block text-sm font-medium">
      {label}
      <input id={id} {...p} className="mt-1 block w-full rounded-lg border border-ocean-100 bg-white px-3 py-2 text-sm outline-none focus:border-teal-accent focus:ring-2 focus:ring-teal-accent/30" />
    </label>
  );
}

const tone = { ok: "bg-teal-accent/15 text-teal-800", warn: "bg-amber-100 text-amber-800", bad: "bg-red-100 text-red-800", info: "bg-ocean-100 text-ocean-700" };
export const Badge = ({ t = "info", children }: { t?: keyof typeof tone; children: ReactNode }) => (
  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${tone[t]}`}>{children}</span>
);

export const Card = ({ title, children }: { title?: string; children: ReactNode }) => (
  <section className="rounded-xl border border-ocean-100 bg-white p-5 shadow-sm">
    {title && <h2 className="mb-3 text-sm font-semibold text-ocean-700">{title}</h2>}
    {children}
  </section>
);

export const yen = (n: number) => new Intl.NumberFormat("ja-JP", { style: "currency", currency: "JPY" }).format(n);

export function Select({ label, id, children, ...p }: { label: string } & React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <label htmlFor={id} className="block text-sm font-medium">{label}
      <select id={id} {...p} className="mt-1 block w-full rounded-lg border border-ocean-100 bg-white px-3 py-2 text-sm">{children}</select>
    </label>
  );
}
