import type { ComponentProps } from "react";

import { Input } from "@/ui";

export function EntryInput(props: ComponentProps<typeof Input>) {
  return (
    <Input
      appearance="field"
      {...props}
    />
  );
}
