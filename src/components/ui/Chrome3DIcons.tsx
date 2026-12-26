"use client";

import React, { useId } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";
import brandLogo from "./brand/citeray-logo-3d.webp";
import hero from "./brand/citeray-hero-3d.webp";
import lens from "./brand/icon-xray-lens-3d.webp";
import mapPin from "./brand/icon-map-pin-3d.webp";
import shareCard from "./brand/icon-share-card-3d.webp";
import searchEmpty from "./brand/icon-search-empty-3d.webp";

interface IconProps {
  className?: string;
  size?: number;
}

/**
 * Glossy 3D floating micro-sphere in Chrome, Yellow, Cobalt Blue, or Vivid Orange.
 * Used for inline 14px–28px accent chips & badges.
 */
export function Chrome3DSphere({
  variant = "chrome",
  size = 28,
  className,
}: IconProps & { variant?: "chrome" | "yellow" | "blue" | "orange" }) {
  const uid = useId().replace(/:/g, "");

  const fills = {
    chrome: [
      { offset: "0%", color: "#FFFFFF" },
      { offset: "26%", color: "#E8EDF5" },
      { offset: "54%", color: "#9CA7BA" },
      { offset: "74%", color: "#1B2848" },
      { offset: "90%", color: "#0038FF" },
      { offset: "100%", color: "#D2DAE8" },
    ],
    yellow: [
      { offset: "0%", color: "#FFF8B8" },
      { offset: "32%", color: "#FFD900" },
      { offset: "78%", color: "#F2A900" },
      { offset: "100%", color: "#B86B00" },
    ],
    blue: [
      { offset: "0%", color: "#80A6FF" },
      { offset: "35%", color: "#0044FF" },
      { offset: "80%", color: "#0026B8" },
      { offset: "100%", color: "#00146B" },
    ],
    orange: [
      { offset: "0%", color: "#FFA87A" },
      { offset: "35%", color: "#FF5208" },
      { offset: "80%", color: "#D93600" },
      { offset: "100%", color: "#8F1F00" },
    ],
  }[variant];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={cn("shrink-0 select-none", className)}
    >
      <defs>
        <radialGradient id={`sph-${uid}`} cx="34%" cy="28%" r="68%">
          {fills.map((s) => (
            <stop key={s.offset} offset={s.offset} stopColor={s.color} />
          ))}
        </radialGradient>
        <radialGradient id={`sh-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#111111" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#111111" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="20" cy="36.5" rx="11" ry="2.6" fill={`url(#sh-${uid})`} />
      <circle cx="20" cy="18.5" r="14.5" fill={`url(#sph-${uid})`} />
      <ellipse
        cx="15"
        cy="12.5"
        rx="4.8"
        ry="2.6"
        transform="rotate(-28 15 12.5)"
        fill="#FFFFFF"
        fillOpacity="0.82"
      />
      <circle cx="25.5" cy="24.5" r="2.2" fill="#FFFFFF" fillOpacity="0.24" />
    </svg>
  );
}

/**
 * Brand emblem: Physically-rendered Blender Cycles 3D "Optical C-Aperture & Ray Prism"
 * (Liquid-Chrome Open C-Ring + Obsidian Inner Barrel + Cobalt Optical Core + Vivid Orange Ray + Canary Spark).
 * Source: blender/build_brand_logo.py -> public/brand/citeray-logo-3d.png
 */
export function Chrome3DBrandLogo({ size = 40, className }: IconProps) {
  return (
    <Image
      src={brandLogo}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      priority
      draggable={false}
      style={{ width: size, height: size }}
      className={cn(
        "shrink-0 select-none object-contain drop-shadow-[0_2px_4px_rgba(17,17,17,0.14)]",
        className
      )}
    />
  );
}

/**
 * Feature 01 — 3D Volumetric X-Ray Lens Object:
 * Blender Cycles 3D Liquid-Chrome Torus + Glossy Cobalt `<>` + Coral `/` + Yellow & Chrome Orbs.
 * Source: blender/build_feature_icons.py -> public/brand/icon-xray-lens-3d.png
 */
export function Chrome3DXRayLens({ size = 62, className }: IconProps) {
  return (
    <Image
      src={lens}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      draggable={false}
      style={{ width: size, height: size }}
      className={cn("shrink-0 select-none object-contain", className)}
    />
  );
}

/**
 * Feature 02 — 3D Volumetric Local Map Pin:
 * Blender Cycles 3D Vivid Orange Pin + Liquid-Chrome Orbit Ring + Cobalt Core + Yellow Satellite.
 * Source: blender/build_feature_icons.py -> public/brand/icon-map-pin-3d.png
 */
export function Chrome3DMapPin({ size = 62, className }: IconProps) {
  return (
    <Image
      src={mapPin}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      draggable={false}
      style={{ width: size, height: size }}
      className={cn("shrink-0 select-none object-contain", className)}
    />
  );
}

/**
 * Share Card — 3D Volumetric Chrome Portrait Frame + Glossy Orange Play Prism + Chrome Orb.
 * Source: blender/build_feature_icons.py -> public/brand/icon-share-card-3d.png
 */
export function Chrome3DShareCard({ size = 56, className }: IconProps) {
  return (
    <Image
      src={shareCard}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      draggable={false}
      style={{ width: size, height: size }}
      className={cn("shrink-0 select-none object-contain", className)}
    />
  );
}

/**
 * MCP / Code Node — Reuses the Blender Cycles 3D Liquid-Chrome `</>` X-Ray Emblem.
 */
export function Chrome3DMcpNode({ size = 56, className }: IconProps) {
  return <Chrome3DXRayLens size={size} className={className} />;
}

/**
 * Empty / Error State — Blender Cycles 3D Chrome Magnifier + Vivid Orange X + Yellow Orb.
 * Source: blender/build_feature_icons.py -> public/brand/icon-search-empty-3d.png
 */
export function Chrome3DSearchEmpty({ size = 68, className }: IconProps) {
  return (
    <Image
      src={searchEmpty}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      draggable={false}
      style={{ width: size, height: size }}
      className={cn("shrink-0 select-none object-contain", className)}
    />
  );
}

/**
 * Full Studio 3D Hero Composition (Desktop):
 * Physically-rendered Blender Cycles 3D Liquid-Chrome Oval Torus + Glossy </> Code Emblem +
 * Tilted Double-Chrome Frame with Vivid Orange Play Prism + Floating Canary & Chrome Orbs.
 * Rendered with Cycles Shadow Catcher on transparent RGBA.
 * Source: blender/build_hero_showcase.py -> public/brand/citeray-hero-3d.png
 */
export function HeroChrome3DShowcase({ className }: { className?: string }) {
  return (
    <div className={cn("relative w-full max-w-[360px] select-none", className)}>
      <Image
        src={hero}
        alt="CiteRay 3D Studio Brand Showcase"
        priority
        draggable={false}
        className="w-full h-auto object-contain animate-studio-float"
      />
    </div>
  );
}
