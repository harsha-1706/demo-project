"use client";

import { MotionConfig, motion, useReducedMotion } from "framer-motion";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { MOTION_TIMING } from "@/lib/design-tokens";

export function MotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

interface RevealSectionProps {
  children: ReactNode;
  delay?: number;
  className?: string;
}

/**
 * Deterministic SSR/client above-the-fold reveal driven by CSS keyframes and
 * `@media (prefers-reduced-motion: reduce)` so initial hero sections appear
 * immediately without hydration mismatches.
 */
export function RevealSection({
  children,
  delay = 0,
  className = "",
}: RevealSectionProps) {
  return (
    <div
      style={
        delay > 0
          ? { animationDelay: `${Math.round(delay * 1000)}ms` }
          : undefined
      }
      className={`tp-reveal-section ${className}`}
    >
      {children}
    </div>
  );
}

/**
 * Viewport-triggered scroll entrance animation backed by IntersectionObserver.
 * - Elements already in the initial viewport stay visible immediately.
 * - Below-the-fold elements prime cleanly before paint on client mount and
 *   transition up + fade in smoothly as the user scrolls down.
 * - Respects prefers-reduced-motion without leaving elements hidden.
 */
export function ScrollReveal({
  children,
  delay = 0,
  className = "",
}: RevealSectionProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const shouldReduceMotion = useReducedMotion();
  const [phase, setPhase] = useState<"initial" | "waiting" | "revealed">(
    "initial"
  );

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || shouldReduceMotion) {
      setPhase("revealed");
      return;
    }

    const rect = el.getBoundingClientRect();
    const isBelowFold = rect.top > window.innerHeight * 0.94;
    if (isBelowFold) {
      setPhase("waiting");
    } else {
      setPhase("revealed");
    }
  }, [shouldReduceMotion]);

  useEffect(() => {
    if (phase !== "waiting") {
      return;
    }
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setPhase("revealed");
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.boundingClientRect.top <= window.innerHeight * 0.94) {
            setPhase("revealed");
            observer.disconnect();
            break;
          }
        }
      },
      {
        threshold: 0.06,
        rootMargin: "0px 0px -36px 0px",
      }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [phase]);

  const isHidden = phase === "waiting" && !shouldReduceMotion;
  const delayMs = Math.round(delay * 1000);

  return (
    <div
      ref={ref}
      data-scroll-phase={phase}
      style={
        shouldReduceMotion
          ? undefined
          : {
              opacity: isHidden ? 0 : 1,
              transform: isHidden ? "translate3d(0, 22px, 0)" : "translate3d(0, 0, 0)",
              transitionProperty: phase === "waiting" ? "none" : "opacity, transform",
              transitionDuration: "460ms, 500ms",
              transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
              transitionDelay: `${delayMs}ms`,
            }
      }
      className={className}
    >
      {children}
    </div>
  );
}

/**
 * Image and visual container reveal aligned with viewport intersection.
 */
export function MaskReveal({
  children,
  delay = 0,
  className = "",
}: RevealSectionProps) {
  return (
    <ScrollReveal delay={delay} className={className}>
      {children}
    </ScrollReveal>
  );
}

interface StaggerGroupProps {
  children: ReactNode;
  className?: string;
}

export function StaggerGroup({ children, className = "" }: StaggerGroupProps) {
  return <div className={`tp-stagger-group ${className}`}>{children}</div>;
}

interface StaggerItemProps {
  children: ReactNode;
  className?: string;
}

export function StaggerItem({ children, className = "" }: StaggerItemProps) {
  return <div className={`tp-stagger-item ${className}`}>{children}</div>;
}

interface InteractiveCardProps {
  children: ReactNode;
  className?: string;
}

export function InteractiveCard({
  children,
  className = "",
}: InteractiveCardProps) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.div
      whileHover={shouldReduceMotion ? undefined : { y: -2 }}
      transition={{
        duration: MOTION_TIMING.microSeconds,
        ease: MOTION_TIMING.easeOut,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
