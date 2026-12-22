"use client";
// A shortcut in the names of this device: ⌘ on a Mac, Ctrl elsewhere.
import { useSyncExternalStore } from "react";
import { printed } from "@/kit";

const never = () => () => undefined;

export function KeyNames({ combination }: { combination: string }) {
  // The page is written before anybody knows the device, so its own names follow as soon as it runs.
  const names = useSyncExternalStore(
    never,
    () => printed(combination).join("\n"),
    () => printed(combination, false).join("\n"),
  );
  return names.split("\n").map((name) => <kbd key={name}>{name}</kbd>);
}
