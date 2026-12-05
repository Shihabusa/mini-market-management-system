import { users } from "@/db/schema";

export type PublicUser = {
  id: number;
  fullName: string;
  username: string;
  email: string | null;
  role: string;
  phone: string | null;
  address: string | null;
  company: string | null;
  status: string;
  available: boolean;
  joinedAt: string;
};

/** Strips the password hash before a user record leaves the server. */
export function publicUser(u: typeof users.$inferSelect): PublicUser {
  return {
    id: u.id,
    fullName: u.fullName,
    username: u.username,
    email: u.email,
    role: u.role,
    phone: u.phone,
    address: u.address,
    company: u.company,
    status: u.status,
    available: u.available,
    joinedAt: u.joinedAt.toISOString(),
  };
}
