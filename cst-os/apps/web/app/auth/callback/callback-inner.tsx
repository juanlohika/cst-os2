"use client";

import { useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";

export function CallbackInner() {
  const router       = useRouter();
  const searchParams = useSearchParams();
  const processed    = useRef(false);

  useEffect(() => {
    if (processed.current) return;
    processed.current = true;

    const token = searchParams.get("token");
    if (!token) {
      router.replace("/auth/login?error=no_token");
      return;
    }

    sessionStorage.setItem("cst_token", token);
    router.replace("/dashboard");
  }, [router, searchParams]);

  return null;
}
