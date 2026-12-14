import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { buildTelLink } from "@/lib/waLink";
import type { StatementLine } from "@/lib/statementMessage";
import { SendStatementButton } from "@/components/team/SendStatementButton";
import { storeLabel } from "@/lib/storeLabel";
import { DueBadge } from "@/components/followup/DueBadge";
import { DUE_HEX, dueColour } from "@/lib/dueAge";

interface PaymentCallCardProps {
  id: string;
  href?: string;
  name: string;
  externalCode?: string | null;
  address: string;
  phone: string | null;
  outstanding: number;
  oldestBill: Date | null;
  entries: StatementLine[];
}

export function PaymentCallCard({
  id,
  href,
  name,
  externalCode,
  address,
  phone,
  outstanding,
  oldestBill,
  entries,
}: PaymentCallCardProps) {
  return (
    <Card style={{ borderLeftColor: DUE_HEX[dueColour(oldestBill)], borderLeftWidth: 6 }}>
      <Link href={href ?? `/team/telecaller/stores/${id}`}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-semibold text-slate-900">{storeLabel(name, externalCode)}</p>
            <p className="text-sm text-slate-500">{address}</p>
            <div className="mt-1">
              <DueBadge oldestBill={oldestBill} />
            </div>
          </div>
          <span className="whitespace-nowrap rounded-full bg-red-100 px-2 py-1 text-xs font-semibold text-red-700">
            ₹{outstanding.toLocaleString("en-IN")} due
          </span>
        </div>
      </Link>
      {phone && (
        <div className="mt-3 flex gap-2">
          <a
            href={buildTelLink(phone)}
            className="min-h-11 flex-1 rounded-lg bg-blue-700 px-4 py-2 text-center text-sm font-semibold text-white hover:bg-blue-800"
          >
            Call
          </a>
          <SendStatementButton phone={phone} entries={entries} label="Send Statement" className="flex-1" />
        </div>
      )}
      {!phone && <p className="mt-2 text-xs text-slate-400">No phone number on file.</p>}
    </Card>
  );
}
