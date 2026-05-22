"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

const COOKIE = "prototype_user";

export async function switchPrototypeUser(formData: FormData) {
  const id = String(formData.get("userId") ?? "");
  if (!id) return;
  const jar = await cookies();
  jar.set(COOKIE, id, { path: "/", sameSite: "lax" });
  revalidatePath("/");
}

export async function clearPrototypeUser() {
  const jar = await cookies();
  jar.delete(COOKIE);
  redirect("/");
}
