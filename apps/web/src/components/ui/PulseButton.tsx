"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

export type PulseButtonVariant = "primary" | "secondary" | "outline";

interface PulseButtonBaseProps {
  children: ReactNode;
  variant?: PulseButtonVariant;
  showArrow?: boolean;
  className?: string;
}

interface PulseButtonAsButton extends PulseButtonBaseProps {
  href?: undefined;
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
  onClick?: () => void;
  ariaExpanded?: boolean;
  ariaControls?: string;
}

interface PulseButtonAsLink extends PulseButtonBaseProps {
  href: string;
  onClick?: () => void;
}

type PulseButtonProps = PulseButtonAsButton | PulseButtonAsLink;

const VARIANT_BASE: Record<PulseButtonVariant, string> = {
  primary:
    "border border-[#C2410C] bg-[#C2410C] text-white hover:border-[#171717] focus-visible:ring-[#FF6B00]",
  secondary:
    "border border-[#171717] bg-[#171717] text-white hover:border-[#C2410C] focus-visible:ring-[#FF6B00]",
  outline:
    "border border-[#E5E7EB] bg-white text-[#111827] hover:border-[#C2410C] hover:text-white focus-visible:ring-[#FF6B00]",
};

const VARIANT_SWEEP: Record<PulseButtonVariant, string> = {
  primary: "bg-[#171717]",
  secondary: "bg-[#C2410C]",
  outline: "bg-[#C2410C]",
};

export function PulseButton(props: PulseButtonProps) {
  const {
    children,
    variant = "primary",
    showArrow = true,
    className = "",
  } = props;

  const isDisabled = !("href" in props && typeof props.href === "string") && Boolean(props.disabled);
  const sharedClasses = `group relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-lg px-4 py-2 text-sm font-medium shadow-xs transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 motion-reduce:transition-none ${
    isDisabled
      ? "cursor-not-allowed opacity-60"
      : "hover:-translate-y-0.5 hover:shadow-sm active:translate-y-0 active:scale-[0.98] motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100"
  } ${VARIANT_BASE[variant]} ${className}`;

  const innerContent = (
    <>
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 origin-left scale-x-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isDisabled ? "" : "group-hover:scale-x-100 group-focus-visible:scale-x-100"
        } motion-reduce:hidden ${VARIANT_SWEEP[variant]}`}
      />
      <span className="relative z-10 inline-flex items-center gap-2">
        <span>{children}</span>
        {showArrow ? (
          <ArrowRight
            className="h-4 w-4 shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1 group-focus-visible:translate-x-1 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
            aria-hidden="true"
          />
        ) : null}
      </span>
    </>
  );

  if (typeof props.href === "string") {
    return (
      <Link href={props.href} onClick={props.onClick} className={sharedClasses}>
        {innerContent}
      </Link>
    );
  }

  return (
    <button
      type={props.type ?? "button"}
      disabled={props.disabled}
      onClick={props.onClick}
      aria-expanded={props.ariaExpanded}
      aria-controls={props.ariaControls}
      className={sharedClasses}
    >
      {innerContent}
    </button>
  );
}

interface PulseIconButtonProps {
  children: ReactNode;
  ariaLabel: string;
  title?: string;
  tone?: "light" | "dark";
  onClick?: () => void;
  ariaExpanded?: boolean;
  ariaControls?: string;
  className?: string;
}

export function PulseIconButton({
  children,
  ariaLabel,
  title,
  tone = "light",
  onClick,
  ariaExpanded,
  ariaControls,
  className = "",
}: PulseIconButtonProps) {
  const toneClasses =
    tone === "dark"
      ? "border-[#2E2E2E] bg-[#262626] text-[#CBD5E1] hover:border-[#FF6B00]/60 hover:text-white"
      : "border-[#E5E7EB] bg-white text-[#111827] hover:border-[#C2410C] hover:bg-[#FFF0E5] hover:text-[#C2410C]";

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      title={title ?? ariaLabel}
      aria-expanded={ariaExpanded}
      aria-controls={ariaControls}
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-all duration-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] motion-reduce:transition-none motion-reduce:active:scale-100 ${toneClasses} ${className}`}
    >
      {children}
    </button>
  );
}
