import { forwardRef, type InputHTMLAttributes } from "react";
import clsx from "clsx";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  appearance?: "surface" | "field";
  sizeVariant?: "default" | "large";
}

/**
 * Primary text input (Fig. "Rectangle 4" in Group 2 — 320×67, r15, `#303030`).
 * Font is fs32 to match the onboarding "Имя" field.
 */
export const Input = forwardRef<HTMLInputElement, InputProps>(
  function Input({ className, appearance = "surface", sizeVariant = "default", ...rest }, ref) {
    return (
      <input
        ref={ref}
        className={clsx(
          "min-h-12 w-full min-w-0 rounded-input border border-transparent px-3 py-3 text-body text-on",
          "placeholder:text-muted focus-visible:border-accent aria-[invalid=true]:border-danger",
          appearance === "field" ? "bg-field" : "bg-surface",
          sizeVariant === "large" && "min-h-16 text-h3",
          className,
        )}
        {...rest}
      />
    );
  },
);
