import { ReactNode } from "react";

export default function BasicText({ children }: { children: ReactNode }) {
  return (
    <main className="h-full w-full overflow-auto flex justify-center p-4 animate-fade-in">
      <section className="max-w-xl w-full sm:mt-[24dvh] sm:mb-[16dvh] max-sm:mt-[12dvh] max-sm:mb-[16dvh] h-min [&>p]:mb-1">
        {children}
      </section>
    </main>
  );
}
