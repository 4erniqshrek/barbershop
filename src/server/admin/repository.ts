import type { NewBooking } from "../booking/repository";

export type Status = "PENDING" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "NO_SHOW";

export interface AdminAppointment {
  id: string;
  reference: string;
  barberId: string;
  startsAt: Date;
  endsAt: Date;
  status: Status;
  priceCents: number;
  notes: string;
  customer: { firstName: string; lastName: string; phone: string; email: string | null };
  service: { name: string; nameBg: string };
}

export interface AdminService {
  id: string;
  name: string;
  nameBg: string;
  durationMin: number;
  priceCents: number;
  active: boolean;
}

export interface Closure {
  id: string;
  barberId: string | null;
  from: Date;
  to: Date;
}

export interface AdminRepository {
  userByEmail(email: string): Promise<{ id: string; passwordHash: string } | null>;
  passwordHash(userId: string): Promise<string | null>; // admins only
  timeZone(): Promise<string>;
  appointments(from: Date, to: Date): Promise<AdminAppointment[]>; // overlapping the range
  appointment(id: string): Promise<AdminAppointment | null>;
  services(): Promise<AdminService[]>; // including inactive
  barbers(): Promise<{ id: string; name: string; nameBg: string }[]>;
  blocks(from: Date, to: Date): Promise<Closure[]>;
  daysOff(from: Date): Promise<Closure[]>;
  createAppointment(booking: Omit<NewBooking, "customer"> & { customer: AdminAppointment["customer"] }): Promise<void>;
  setStatus(id: string, status: Status): Promise<void>; // throws SlotTakenError
  move(id: string, startsAt: Date, endsAt: Date): Promise<void>; // throws SlotTakenError
  addBlock(barberId: string, startsAt: Date, endsAt: Date): Promise<void>;
  addDayOff(barberId: string, startDate: Date, endDate: Date): Promise<void>;
  removeClosure(type: "block" | "dayoff", id: string): Promise<void>;
  saveService(service: Omit<AdminService, "id"> & { id?: string }): Promise<void>;
}
