"use client";

import { MotionConfig, motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";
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
 * Deterministic SSR/client reveal section driven by CSS keyframes and
 * `@media (prefers-reduced-motion: reduce)` so SSR never emits hidden
 * `opacity: 0.001` inline styles or hydration mismatches.
 */
export function RevealSection({
  children,
  delay = 0,
  className = "",
}: RevealSectionProps) {
  return (
    <div
      style={delay > 0 ? { animationDelay: `${Math.round(delay * 1000)}ms` } : undefined}
      className={`tp-reveal-section ${className}`}
    >
      {children}
    </div>
  );
}

/**
 * Scroll-triggered entrance primitive prepared for future landing page sections.
 * Always renders `<motion.div>` without SSR hidden opacity so reduced-motion users
 * never experience stuck invisible content.
 */
export function ScrollReveal({
  children,
  delay = 0,
  className = "",
}: RevealSectionProps) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.div
      initial={false}
      whileInView={shouldReduceMotion ? undefined : { opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{
        duration: MOTION_TIMING.revealSeconds,
        delay,
        ease: MOTION_TIMING.easeOut,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Image and visual container mask reveal (TransHub-inspired curtain wipe).
 */
export function MaskReveal({
  children,
  delay = 0,
  className = "",
}: RevealSectionProps) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <motion.div
      initial={false}
      whileInView={
        shouldReduceMotion
          ? undefined
          : { opacity: 1, clipPath: "inset(0 0 0% 0)" }
      }
      viewport={{ once: true, amount: 0.2 }}
      transition={{
        duration: 0.65,
        delay,
        ease: MOTION_TIMING.easeOut,
      }}
      className={className}
    >
      {children}
    </motion.div>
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
