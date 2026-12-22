"use client";

import { useActionState } from "react";
import { addRetailer } from "@/actions/retailerActions";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import { Textarea } from "@/components/ui/Textarea";

const initialState = { ok: false, error: undefined as string | undefined };

export function AddRetailerForm({ routes }: { routes: Array<{ id: string; name: string }> }) {
  const [state, formAction, pending] = useActionState(addRetailer, initialState);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">Medical / retailer name</label>
        <Input name="name" required maxLength={80} autoComplete="off" placeholder="e.g. Shree Medical" />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">Address</label>
        <Textarea name="address" required maxLength={200} rows={2} placeholder="Shop no., road, village / area" />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">Mobile number</label>
        <Input name="phone" type="tel" inputMode="numeric" required maxLength={14} placeholder="10-digit mobile" />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700">Route</label>
        <Select name="routeId" required defaultValue={routes.length === 1 ? routes[0].id : ""}>
          {routes.length !== 1 && <option value="">Select route</option>}
          {routes.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </Select>
      </div>
      {state.error && <p className="rounded-lg bg-red-50 p-3 text-sm font-medium text-red-700">{state.error}</p>}
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save and enter visit"}
      </Button>
    </form>
  );
}
