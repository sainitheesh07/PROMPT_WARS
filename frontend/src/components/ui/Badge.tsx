import React from "react";

type Variant = "neutral" | "petrol" | "vermilion" | "marigold" | "sage";

const styles: Record<Variant, string> = {
  neutral: "bg-ivory text-charcoal border-ivory-border",
  petrol: "bg-petrol text-ivory border-petrol",
  vermilion: "bg-vermilion-soft text-vermilion border-vermilion/25",
  marigold: "bg-marigold-soft text-[#9B6D12] border-marigold/40",
  sage: "bg-sage-soft text-sage-dark border-sage/40",
};

export const Badge: React.FC<{
  children: React.ReactNode;
  variant?: Variant;
  className?: string;
}> = ({ children, variant = "neutral", className = "" }) => (
  <span
    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles[variant]} ${className}`}
  >
    {children}
  </span>
);
