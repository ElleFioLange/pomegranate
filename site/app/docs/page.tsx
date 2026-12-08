import type { Metadata } from "next";
import Docs from "./docs";

export const metadata: Metadata = {
  title: "Pomegranate Docs",
};

export default function DocsPage() {
  return <Docs />;
}
