import { z } from "zod";
export const memberRole = z.enum(["admin", "supervisor", "technician"]);
export const roleNames = { admin: "Admin", supervisor: "Supervisor", technician: "Technician" } as const;
export const roleOptions = Object.entries(roleNames).map(([value, label]) => ({ value, label }));
export const displayName = z.string().trim().min(1, "Enter a name.").max(120);
export const addMemberInput = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email("Enter an existing account email.")),
  initial_name: z.string().trim().max(120),
  role: memberRole,
});
export const changeMemberInput = z.object({
  role: memberRole,
  status: z.enum(["active", "inactive"]).transform(value => value === "active"),
});
export const timezones = ["UTC", ...Intl.supportedValuesOf("timeZone")];
export const workspaceInput = z.object({
  name: displayName,
  timezone: z.string().refine(zone => timezones.includes(zone), "Choose a supported timezone."),
});
