import { createServerFn } from "@tanstack/react-start";
import { readSharedProfile } from "./shared-profile.server";

export const getSharedProfile = createServerFn({ method: "GET" })
  .inputValidator((d: { uid: string }) => {
    if (!/^\d{5,15}$/.test(d.uid)) throw new Error("invalid_uid");
    return { uid: d.uid };
  })
  .handler(({ data }) => readSharedProfile(data.uid));