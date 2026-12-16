import { getStoreHistory } from "@/lib/contactHistory";
import { getSession } from "@/lib/session";
import { Card } from "@/components/ui/Card";
import { ResultPill, formatContactTime, orderText } from "@/components/visits/ContactSummary";

/** Every visit and call recorded for one medical, newest first. */
export async function ContactHistory({ storeId }: { storeId: string }) {
  const session = await getSession();
  const history = await getStoreHistory(session.orgId as string, storeId);

  return (
    <Card>
      <h2 className="text-base font-bold text-slate-900">Visit and call history ({history.length})</h2>
      {history.length === 0 ? (
        <p className="mt-1 text-sm text-slate-500">No visit or call recorded yet.</p>
      ) : (
        <ol className="mt-3 max-h-96 space-y-3 overflow-y-auto border-l-2 border-slate-200 pl-3">
          {history.map((c) => (
            <li key={c.id}>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-slate-900">{c.kind === "visit" ? "Visit" : "Call"}</span>
                <ResultPill kind={c.kind} result={c.result} />
              </div>
              <p className="text-xs text-slate-500">
                {c.by} · {formatContactTime(c.at)}
              </p>
              <p className="text-sm text-slate-700">
                {orderText(c)}
                {c.collection ? ` · Collected ₹${c.collection.toLocaleString("en-IN")}` : ""}
              </p>
              {c.notes.map((line, i) => (
                <p key={i} className="whitespace-pre-wrap break-words text-sm text-slate-700">
                  {line}
                </p>
              ))}
              {c.photoUrl && (
                <a href={c.photoUrl} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-blue-700 hover:underline">
                  Photo
                </a>
              )}
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
