import Link from "next/link";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { orderDateTime } from "../work-orders/data";
import { movementLabels, signedDisplay } from "./rules";

type Movement = {
  id: string; kind: string; quantity: string; balance: string | null; reason: string; created_at: string;
  work_order_id: string | null;
  parts: { id: string; code: string; name: string; unit: string } | null;
  work_orders: { code: string } | null;
};

export function MovementLedger({ movements, timezone, onOrder = false, showBalance = true }: {
  movements: Movement[]; timezone: string; onOrder?: boolean; showBalance?: boolean;
}) {
  if (!movements.length) return <p className="mt-3 text-muted-foreground">No visible stock movements.</p>;
  return <div role="region" aria-label={onOrder ? "Work order stock movements" : "Part stock movements"} tabIndex={0}
    data-table-scroll className="mt-3 overflow-x-auto rounded-md border border-border">
    <Table className="min-w-[620px]">
      <TableHeader className="bg-muted"><TableRow>
        <TableHead>Date ({timezone})</TableHead>
        <TableHead>{onOrder ? "Part" : "Work order"}</TableHead>
        <TableHead>Movement</TableHead>
        <TableHead>Reason</TableHead>
        <TableHead className="text-right">Change</TableHead>
        {showBalance && <TableHead className="text-right">Balance after</TableHead>}
      </TableRow></TableHeader>
      <TableBody>{movements.map(movement => <TableRow key={movement.id} className="last:border-b-0">
        <TableCell><time dateTime={movement.created_at}>{orderDateTime(timezone).format(new Date(movement.created_at))}</time></TableCell>
        <TableCell className="whitespace-normal wrap-anywhere">
          {onOrder ? movement.parts
            ? <Link className="text-primary underline" href={`/inventory/${movement.parts.id}`}>{movement.parts.code} · {movement.parts.name}</Link>
            : "—"
            : movement.work_orders && movement.work_order_id
              ? <Link href={`/work-orders/${movement.work_order_id}`} className="font-mono text-primary underline">{movement.work_orders.code}</Link>
              : "—"}
        </TableCell>
        <TableCell>{movementLabels[movement.kind] ?? "Stock movement"}</TableCell>
        <TableCell className="whitespace-normal wrap-anywhere">{movement.reason}</TableCell>
        <TableCell className="text-right tabular-nums">{signedDisplay(movement.quantity)} {movement.parts?.unit}</TableCell>
        {showBalance && <TableCell className="text-right tabular-nums">{movement.balance ?? "—"}</TableCell>}
      </TableRow>)}</TableBody>
    </Table>
  </div>;
}
