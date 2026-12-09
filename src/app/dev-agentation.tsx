"use client";

import dynamic from "next/dynamic";

// Loaded asynchronously so the annotation toolbar never enters the eager
// production bundle; the layout renders this only in development.
const Agentation = dynamic(
  () => import("agentation").then((mod) => mod.Agentation),
  { ssr: false }
);

export function DevAgentation() {
  return <Agentation />;
}
