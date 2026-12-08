"use client";

import { useEffect, useMemo, useState } from "react";
import Rule from "@/components/rule";
import {
  DOCS,
  DocEntry,
  Platform,
  Section,
  searchDocs,
} from "@/utils/docs";

// The app's built-in docs, exported from its source on every build

const SECTIONS: Record<Section, string> = {
  pomegranate: "Pomegranate",
  hydra: "Hydra",
};
const ORDER: Section[] = ["pomegranate", "hydra"];

const PLATFORMS: Record<Platform, string> = {
  mac: "macOS",
  other: "Windows & Linux",
};

const Toggle = <T extends string>({
  options,
  value,
  onChange,
}: {
  options: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
}) => (
  <div className="flex gap-4">
    {(Object.keys(options) as T[]).map((option) => (
      <button
        key={option}
        onClick={() => onChange(option)}
        className={`transition-colors duration-300 ${
          value === option
            ? "text-accent-fg underline"
            : "opacity-60 hover:opacity-100"
        }`}
      >
        {options[option]}
      </button>
    ))}
  </div>
);

const Entry = ({
  entry,
  showGroup,
}: {
  entry: DocEntry;
  showGroup?: boolean;
}) => {
  const { name, signature, group, text, example, keys } = entry;
  return (
    <article className="py-3 border-b border-fg/15 select-text">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <h3 className="text-lg font-semibold">
          {name}
          {signature && (
            <code className="font-normal opacity-60">{signature}</code>
          )}
        </h3>
        {showGroup && <span className="opacity-60 text-sm">{group}</span>}
        {keys && keys.length > 0 && (
          <span className="ml-auto flex flex-wrap gap-1">
            {keys.map((combo) => (
              <kbd key={combo}>{combo}</kbd>
            ))}
          </span>
        )}
      </div>
      {text && <p className="mt-1">{text}</p>}
      {example && (
        <pre className="mt-2 whitespace-pre-wrap">
          <code>{example}</code>
        </pre>
      )}
    </article>
  );
};

const Grouped = ({ entries }: { entries: DocEntry[] }) => {
  const groups: [string, DocEntry[]][] = [];
  for (const entry of entries) {
    const last = groups.at(-1);
    if (last && last[0] === entry.group) last[1].push(entry);
    else groups.push([entry.group, [entry]]);
  }
  return (
    <>
      {groups.map(([group, members]) => (
        <section key={group}>
          <h2 className="sticky top-0 z-[1] bg-bg pt-6 pb-1 border-b border-fg">
            {group}
          </h2>
          {members.map((entry) => (
            <Entry key={`${entry.group}/${entry.name}`} entry={entry} />
          ))}
        </section>
      ))}
    </>
  );
};

export default function Docs() {
  const section = useState<Section>("pomegranate");
  const platform = useState<Platform>("mac");
  const query = useState("");

  // Shortcuts read as the reader's own keyboard
  useEffect(() => {
    if (!/mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent))
      platform[1]("other");
  }, []);

  const results = useMemo(
    () =>
      Object.fromEntries(
        ORDER.map((id) => [id, searchDocs(DOCS[platform[0]][id], query[0])]),
      ) as Record<Section, DocEntry[]>,
    [platform[0], query[0]],
  );
  const other = ORDER.find((id) => id !== section[0])!;
  const shown = results[section[0]];
  const searching = query[0].trim() !== "";

  return (
    <main className="h-full w-full overflow-auto flex justify-center p-4 animate-fade-in">
      <section className="max-w-2xl w-full sm:mt-[16dvh] mt-[8dvh] mb-[16dvh] h-min">
        <h1>Docs</h1>
        <h2 className="font-cormorant">
          Every Pomegranate command and Hydra function, as the app&apos;s own
          docs panel has them.
        </h2>
        <Rule />
        <div className="flex flex-wrap justify-between gap-x-8 gap-y-2 text-xl mt-4">
          <Toggle options={SECTIONS} value={section[0]} onChange={section[1]} />
          <Toggle
            options={PLATFORMS}
            value={platform[0]}
            onChange={platform[1]}
          />
        </div>
        <input
          type="search"
          className="w-full mt-4 font-cormorant text-lg bg-transparent border border-fg rounded-md px-3 py-1 outline-none focus:border-accent-fg"
          placeholder={`Search ${SECTIONS[section[0]]} and ${SECTIONS[other]}`}
          value={query[0]}
          onChange={(event) => query[1](event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") query[1]("");
          }}
        />
        {searching && (
          <div className="flex gap-2 items-baseline pt-2 font-cormorant">
            <span className="opacity-60">
              {shown.length === 0
                ? `Nothing in ${SECTIONS[section[0]]}`
                : `${shown.length} in ${SECTIONS[section[0]]}`}
            </span>
            {results[other].length > 0 && (
              <button
                className="ml-auto underline"
                onClick={() => section[1](other)}
              >
                {results[other].length} in {SECTIONS[other]}
              </button>
            )}
          </div>
        )}
        <div className="mt-2">
          {searching ? (
            shown.map((entry) => (
              <Entry
                key={`${entry.group}/${entry.name}`}
                entry={entry}
                showGroup
              />
            ))
          ) : (
            <Grouped entries={shown} />
          )}
        </div>
      </section>
    </main>
  );
}
