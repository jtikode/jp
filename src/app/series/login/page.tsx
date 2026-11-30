import type { Metadata } from "next";
import { SeriesSignIn } from "@/components/series/SeriesSignIn";

export const metadata: Metadata = { title: "Outstanding Sign In | J P Traders", robots: { index: false, follow: false } };

export default function SeriesLoginPage() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Outstanding</h1>
        <p className="mb-5 mt-1 text-sm text-slate-500">J P Traders. Sign in to see your series outstanding.</p>
        <SeriesSignIn />
      </div>
    </div>
  );
}
