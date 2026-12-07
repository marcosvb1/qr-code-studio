import type { ReactNode } from "react";
import { ToggleGroup, ToggleGroupItem } from "@/client/components/ui/toggle-group";

/** Pick one of a few options; each option carries `data-testid="<testId>-<value>"`. */
export function Choice<T extends string>({
  label,
  testId,
  value,
  options,
  onChange,
}: {
  label: string;
  testId: string;
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (value: T) => void;
}) {
  return (
    <ToggleGroup
      aria-label={label}
      variant="outline"
      size="sm"
      spacing={1}
      value={[value]}
      onValueChange={(next) => {
        const picked = options.find((o) => o.value === next[0]);
        if (picked) onChange(picked.value);
      }}
      className="flex-wrap"
    >
      {options.map((option) => (
        <ToggleGroupItem
          key={option.value}
          value={option.value}
          data-testid={`${testId}-${option.value}`}
          className="aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-primary"
        >
          {option.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
