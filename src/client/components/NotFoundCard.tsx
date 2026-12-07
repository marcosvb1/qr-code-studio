import { Link } from "@tanstack/react-router";
import { EmptyState } from "@/client/components/EmptyState";
import { Button } from "@/client/components/ui/button";

export function NotFoundCard() {
  return (
    <div data-testid="not-found">
      <EmptyState
        kind="filtered"
        title="Code not found"
        action={
          <Button variant="outline" render={<Link to="/" />} nativeButton={false}>
            Back to your codes
          </Button>
        }
      />
    </div>
  );
}
