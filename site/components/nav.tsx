"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

// The home page is its own menu
const blacklist = ["/"];

// The same corner menu as art.ellelm.com, opened by the pomegranate flower instead of the platter
export default function Nav() {
  const open = useState(false);
  const path = usePathname();

  if (blacklist.includes(path)) {
    if (open[0]) open[1](false);
    return null;
  }

  return (
    <nav
      className={`z-10 flex flex-col gap-4 items-end rounded-tl-lg bg-fg text-bg fixed bottom-0 right-0 overflow-hidden p-4 w-min *:no-underline hover:*:underline ${
        open[0]
          ? "[&_a]:opacity-100 bg-opacity-100 pointer-events-auto"
          : "[&_a]:opacity-0 bg-opacity-0 pointer-events-none"
      } transition-all duration-200 ease-in-out [&_a]:transition-all [&_a]:duration-200 [&_a]:ease-in-out`}
      onMouseLeave={() => open[1](false)}
    >
      <Link href="/" onClick={() => open[1](false)}>
        Home
      </Link>
      <Link href="/about" onClick={() => open[1](false)}>
        About
      </Link>
      <Link href="/screens" onClick={() => open[1](false)}>
        Screens
      </Link>
      <Link href="/download" onClick={() => open[1](false)}>
        Download
      </Link>
      <Link href="/docs" onClick={() => open[1](false)}>
        Docs
      </Link>
      <Image
        className={`cursor-pointer pointer-events-auto w-16 h-16 transition-all duration-200 ease-in-out ${
          open[0] ? "rotate-12 scale-110 drop-shadow-md" : "rotate-0"
        }`}
        src="/pomegranate.png"
        width={913}
        height={913}
        alt="Pomegranate flower"
        onMouseOver={() => open[1](true)}
        onClick={(e) => {
          e.stopPropagation();
          open[1](!open[0]);
        }}
      />
    </nav>
  );
}
