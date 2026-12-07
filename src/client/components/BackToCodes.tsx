import { Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";

export function BackToCodes() {
  return (
    <Link to="/" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
      <ChevronLeft className="size-4" aria-hidden /> Codes
    </Link>
  );
}
