"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

/** A form's submit button that shows it is working while the server action runs. */
export function PendingButton({
  children,
  variant = "outline",
  ...props
}: React.ComponentProps<typeof Button>) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="sm" variant={variant} disabled={pending} aria-busy={pending} {...props}>
      {children}
    </Button>
  );
}
