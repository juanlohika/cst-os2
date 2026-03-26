import { cn, getInitials } from "@/lib/utils";

interface AvatarProps {
  name: string;
  src?: string | null;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}

const sizeClasses = {
  xs: "h-5 w-5 text-2xs",
  sm: "h-6 w-6 text-xs",
  md: "h-8 w-8 text-sm",
  lg: "h-10 w-10 text-base",
};

// Deterministic color from name
const COLORS = [
  "bg-blue-500",   "bg-violet-500",  "bg-pink-500",
  "bg-amber-500",  "bg-emerald-500", "bg-cyan-500",
  "bg-rose-500",   "bg-indigo-500",
];

function colorFromName(name: string): string {
  const code = name.split("").reduce((a, c) => a + c.charCodeAt(0), 0);
  return COLORS[code % COLORS.length];
}

export function Avatar({ name, src, size = "md", className }: AvatarProps) {
  const initials = getInitials(name);
  const bgColor  = colorFromName(name);

  return (
    <span
      className={cn(
        "inline-flex items-center justify-center rounded-full font-semibold text-white overflow-hidden flex-shrink-0",
        sizeClasses[size],
        !src && bgColor,
        className,
      )}
      title={name}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={name} className="w-full h-full object-cover" />
      ) : (
        initials
      )}
    </span>
  );
}

export function AvatarGroup({ users, max = 3, size = "sm" }: {
  users: { id: string; fullName: string; profilePhotoUrl?: string | null }[];
  max?: number;
  size?: AvatarProps["size"];
}) {
  const shown = users.slice(0, max);
  const rest  = users.length - max;

  return (
    <span className="flex -space-x-1">
      {shown.map((u) => (
        <Avatar
          key={u.id}
          name={u.fullName}
          src={u.profilePhotoUrl}
          size={size}
          className="ring-2 ring-white"
        />
      ))}
      {rest > 0 && (
        <span
          className={cn(
            "inline-flex items-center justify-center rounded-full bg-gray-200 text-gray-600 font-medium ring-2 ring-white",
            sizeClasses[size],
          )}
        >
          +{rest}
        </span>
      )}
    </span>
  );
}
