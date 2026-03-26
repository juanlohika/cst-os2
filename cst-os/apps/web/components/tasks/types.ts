// Shared task types used across all task views

export interface Task {
  id: string;
  taskRef?: string | null;
  title: string;
  status: string;
  priority: string;
  type: string;
  dueDate: string | null;
  isMilestone: boolean;
  isExternal: boolean;
  assignedToId: string | null;
  parentTaskId: string | null;
  projectId: string | null;
  requiresApproval: boolean;
  depth: number;
  assignedTo: { id: string; fullName: string; profilePhotoUrl?: string | null } | null;
  subtasks: { id: string }[];       // count-only, loaded lazily
  subtaskList?: Task[];
}

export interface UserOption {
  id: string;
  fullName: string;
  role: string;
}

// Roles that are internal (isExternal auto-set to false when assigned)
export const INTERNAL_ROLES = [
  "junior_ba", "jr_business_analyst",
  "senior_ba", "sr_business_analyst",
  "supervisor", "manager", "super_admin",
  "ceo", "operations",
];

export const TASK_STATUS_COLORS: Record<string, string> = {
  todo: "text-gray-500",
  in_progress: "text-blue-600",
  for_review: "text-purple-600",
  blocked: "text-red-600",
  done: "text-green-600",
  cancelled: "text-gray-400",
};

export const TASK_STATUS_LABELS: Record<string, string> = {
  todo: "To Do",
  in_progress: "In Progress",
  for_review: "For Review",
  blocked: "Blocked",
  done: "Done",
  cancelled: "Cancelled",
};

export const TASK_TYPES = [
  { value: "implementation", label: "Implementation" },
  { value: "customization", label: "Customization" },
  { value: "training", label: "Training" },
  { value: "meeting", label: "Meeting" },
  { value: "admin", label: "Admin" },
  { value: "rfa", label: "RFA" },
];
