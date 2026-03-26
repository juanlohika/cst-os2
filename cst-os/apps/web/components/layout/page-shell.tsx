import { LeftNav } from "./left-nav";
import { TopBar } from "./top-bar";
import { cn } from "@/lib/utils";

interface PageShellProps {
  children: React.ReactNode;
  user?: {
    fullName: string;
    email: string;
    profilePhotoUrl?: string | null;
    role: string;
  } | null;
  className?: string;
}

export function PageShell({ children, user, className }: PageShellProps) {
  return (
    <div className={cn("page-shell", className)}>
      {/* Left Nav — spans both rows */}
      <LeftNav className="row-start-1 row-end-3 col-start-1 col-end-2" />

      {/* Top Bar */}
      <TopBar user={user} />

      {/* Main content — overflow:hidden so child pages control their own scroll */}
      <main className="col-start-2 col-end-3 row-start-2 row-end-3 overflow-hidden bg-gray-50 flex flex-col min-h-0">
        {children}
      </main>
    </div>
  );
}
