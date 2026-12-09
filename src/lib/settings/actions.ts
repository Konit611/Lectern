"use server";
import { getDb } from "@/db";
import { setHighlightColor } from "./store";

export async function saveHighlightColor(color: string): Promise<boolean> {
  return setHighlightColor(getDb(), color);
}
