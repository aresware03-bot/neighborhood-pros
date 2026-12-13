import { requirePagePermission } from "@/lib/auth/admin-guard";
import { sql } from "@/lib/db";
import { EmptyState, Section } from "@/components/admin/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Inventory" };

export default async function InventoryPage() {
  await requirePagePermission("inventory.manage");
  const items = await sql`SELECT i.id, i.name, i.quantity, i.condition_note,
    e.full_name AS custodian FROM inventory_items i
    LEFT JOIN employees e ON e.id = i.custodian_employee_id ORDER BY i.name`;
  const movements = await sql`SELECT m.delta, m.reason, m.created_at, i.name
    FROM inventory_movements m JOIN inventory_items i ON i.id = m.item_id
    ORDER BY m.created_at DESC LIMIT 15`;

  return (
    <>
      <h1 className="text-2xl font-black text-forest">Inventory & equipment</h1>
      <Section title="Items">
        {items.length === 0 ? (
          <EmptyState title="No inventory items" body="Track supplies and equipment here." />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-sage-dark bg-white">
            <table className="w-full min-w-[480px] text-left text-sm">
              <thead className="bg-sage-light text-forest">
                <tr><th className="p-3">Item</th><th className="p-3">Quantity</th>
                  <th className="p-3">Condition</th><th className="p-3">Custodian</th></tr>
              </thead>
              <tbody className="divide-y divide-sage-dark">
                {items.map((i) => (
                  <tr key={i.id}>
                    <td className="p-3 font-bold text-forest">{i.name}</td>
                    <td className="p-3">{i.quantity}</td>
                    <td className="p-3">{i.condition_note || "—"}</td>
                    <td className="p-3">{i.custodian ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
      <Section title="Recent movements">
        {movements.length === 0 ? <EmptyState title="No movements" body="Purchases and consumption appear here." /> : (
          <ul className="divide-y divide-sage-dark rounded-2xl border border-sage-dark bg-white">
            {movements.map((m, i) => (
              <li key={i} className="flex justify-between p-3 text-sm">
                <span className="font-semibold">{m.name}</span>
                <span>{Number(m.delta) > 0 ? "+" : ""}{m.delta} · {m.reason} · {new Date(m.created_at).toLocaleDateString()}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
