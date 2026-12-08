"use client";

import React, { MouseEvent, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

// The home page of art.ellelm.com, with the pomegranate flower in place of the platter

const Links = () => {
  return (
    <div
      className="absolute top-0 left-0 w-full h-full xl:text-2xl lg:text-xl md:text-lg *:no-underline hover:*:underline *:-translate-x-1/2 *:-translate-y-1/2 *:absolute transform-3d"
      style={{
        transform: "translateZ(40px)",
      }}
    >
      <Link href="/about" className="top-[12%] left-[16%]">
        About
      </Link>
      <Link href="/screens" className="top-[12%] left-[84%]">
        Screens
      </Link>
      <Link href="/download" className="top-[88%] left-[16%]">
        Download
      </Link>
      <Link href="/docs" className="top-[88%] left-[84%]">
        Docs
      </Link>
    </div>
  );
};

const Flower = () => {
  return (
    <>
      {/* Background */}
      <div
        className="w-full h-full absolute bg-fg bg-opacity-5 rounded-lg transform-3d"
        style={{
          transform: "translateZ(max(-20vw, -25dvh)) scale(1.1)",
        }}
      />
      {/* Shadow */}
      <div
        className="w-full h-full absolute bg-[radial-gradient(circle,_rgba(0,0,0,0.3)_0%,_rgba(0,0,0,0.2)_30%,_rgba(0,0,0,0)_60%)] transform-3d"
        style={{
          transform: "translateZ(max(-20vw, -25dvh)) scale(0.9)",
        }}
      />
      <Image
        priority
        src="/pomegranate.png"
        className="transform-3d drop-shadow-lg"
        alt="Pomegranate flower"
        width={913}
        height={913}
      />
    </>
  );
};

const Motion = () => {
  const ROTATION_RANGE = 30;

  const ref = useRef<HTMLDivElement>(null);

  const { contextSafe } = useGSAP({ scope: ref });

  const handleMouseMove = contextSafe((e: MouseEvent) => {
    if (!ref.current) return;

    const { width, height, left, top } = ref.current.getBoundingClientRect();

    const mouseX = (e.clientX - left) / width;
    const mouseY = (e.clientY - top) / height;

    if (0 > mouseX || 0 > mouseY || mouseX > 1 || mouseY > 1) return;

    const rotationX = (mouseY * ROTATION_RANGE - ROTATION_RANGE / 2) * -1;
    const rotationY = mouseX * ROTATION_RANGE - ROTATION_RANGE / 2;

    gsap.to(ref.current, {
      rotationX,
      rotationY,
      duration: 3,
      ease: "elastic.out(1.2, 0.5)",
    });
  });

  // Return to neutral when the mouse leaves
  const handleMouseLeave = contextSafe(() => {
    gsap.to(ref.current, {
      rotationX: 0,
      rotationY: 0,
      duration: 3,
      ease: "elastic.out(1.2, 0.5)",
    });
  });

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="w-3/4 max-w-[56dvh] relative transform-3d will-change-transform"
    >
      <Flower />
      <Links />
    </div>
  );
};

export default function Home() {
  return (
    <main
      className="w-full h-full flex flex-col gap-8 justify-center items-center animate-fade-in"
      style={{ perspective: "1200px" }}
    >
      <Motion />
      <header className="text-center">
        <h1>Pomegranate</h1>
        <h2 className="font-cormorant">a live video mixer for Hydra</h2>
      </header>
    </main>
  );
}
