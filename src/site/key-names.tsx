"use client";
// A shortcut in the names of this device: ⌘ on a Mac, Ctrl elsewhere.
import { printed, useApple } from "@/kit";

export function KeyNames({ combination }: { combination: string }) {
  // The page is written before anybody knows the device, so its own names follow as soon as it runs.
  return printed(combination, useApple()).map((name) => <kbd key={name}>{name}</kbd>);
}
