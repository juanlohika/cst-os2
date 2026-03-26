import { Shield } from "lucide-react";

export default function LoginPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="w-full max-w-sm mx-4">
        {/* Card */}
        <div className="bg-white rounded-xl shadow-card border border-border p-8 flex flex-col items-center gap-6">
          {/* Logo */}
          <div className="flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-blue-600 flex items-center justify-center">
              <Shield className="w-6 h-6 text-white" strokeWidth={2} />
            </div>
            <div className="text-center">
              <h1 className="text-lg font-semibold text-foreground">CST OS</h1>
              <p className="text-sm text-muted-foreground">
                Client Success Team Operating System
              </p>
            </div>
          </div>

          {/* Divider */}
          <div className="w-full border-t border-border" />

          {/* Sign in */}
          <div className="w-full flex flex-col gap-3">
            <p className="text-xs text-center text-muted-foreground">
              Sign in with your company Google account
            </p>

            {/* Google Sign-In button — links to backend OAuth */}
            <a
              href={`${process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001"}/auth/google`}
              className="flex items-center justify-center gap-3 w-full h-10 rounded-lg
                         border border-input bg-white text-sm font-medium text-foreground
                         hover:bg-gray-50 transition-colors shadow-sm"
            >
              {/* Google Icon */}
              <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
                <path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.615Z"/>
                <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18Z"/>
                <path fill="#FBBC05" d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332Z"/>
                <path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 6.29C4.672 4.163 6.656 3.58 9 3.58Z"/>
              </svg>
              Continue with Google
            </a>
          </div>

          {/* Footer */}
          <p className="text-2xs text-muted-foreground text-center">
            Access restricted to{" "}
            <span className="font-medium">mobileoptima.com</span> and{" "}
            <span className="font-medium">tarkie.com</span> accounts only
          </p>
        </div>
      </div>
    </div>
  );
}
