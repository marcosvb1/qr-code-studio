import { Badge } from "@/client/components/ui/badge";

const VARIANT = {
  Active: "success",
  Paused: "secondary",
  Scheduled: "info",
  Ended: "outline",
  "Limit reached": "warning",
  Static: "outline",
} as const;

export function StatusBadge({ status }: { status: keyof typeof VARIANT }) {
  return (
    <Badge data-testid="status" variant={VARIANT[status]}>
      {status}
    </Badge>
  );
}
