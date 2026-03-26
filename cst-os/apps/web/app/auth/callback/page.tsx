import { Suspense } from "react";
import { Shield } from "lucide-react";
import { CallbackInner } from "./callback-inner";

export default function AuthCallbackPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="flex flex-col items-center gap-4">
        <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center animate-pulse">
          <Shield className="w-5 h-5 text-white" strokeWidth={2} />
        </div>
        <p className="text-sm text-muted-foreground">Signing you in…</p>
        <Suspense>
          <CallbackInner />
        </Suspense>
      </div>
    </div>
  );
}
