import type { ComponentProps } from "react";

import { Input } from "@/ui";

export function EntryInput(props: ComponentProps<typeof Input>) {
  return (
    <Input
      {...props}
      className="h-[50px] rounded-[18px] bg-black px-5 py-2 !text-[18px] placeholder:!text-[18px] placeholder:text-[#858585] placeholder:opacity-100"
      style={{ backgroundColor: "#000000" }}
    />
  );
}
