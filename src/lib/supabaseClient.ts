import { Shipment } from "./types";

export type AdminLog = {
  id: string;
  action: string;
  shipmentId: string;
  details: string;
  timestamp: string;
};

type ShipmentRow = {
  id: string;
  customer_name: string;
  package_name: string;
  origin: Shipment["origin"];
  destination: Shipment["destination"];
  progress: number;
  status: string;
  timeline: Shipment["timeline"];
};

type AdminLogRow = {
  id: string;
  action: string;
  shipment_id: string;
  details: string;
  created_at: string;
};

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as
  | string
  | undefined;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

const tableUrl = (table: string) => `${supabaseUrl}/rest/v1/${table}`;

const headers = {
  apikey: supabaseAnonKey || "",
  Authorization: `Bearer ${supabaseAnonKey || ""}`,
  "Content-Type": "application/json",
};

type AuthResponse = {
  access_token: string;
  refresh_token: string;
  expires_at?: number;
  user: {
    email?: string;
  };
};

const toShipment = (row: ShipmentRow): Shipment => ({
  id: row.id,
  customerName: row.customer_name,
  packageName: row.package_name,
  origin: row.origin,
  destination: row.destination,
  progress: row.progress,
  status: row.status,
  timeline: row.timeline,
});

const toShipmentRow = (shipment: Shipment): ShipmentRow => ({
  id: shipment.id,
  customer_name: shipment.customerName,
  package_name: shipment.packageName,
  origin: shipment.origin,
  destination: shipment.destination,
  progress: shipment.progress,
  status: shipment.status,
  timeline: shipment.timeline,
});

const toAdminLog = (row: AdminLogRow): AdminLog => ({
  id: row.id,
  action: row.action,
  shipmentId: row.shipment_id,
  details: row.details,
  timestamp: row.created_at,
});

const assertConfigured = () => {
  if (!isSupabaseConfigured) {
    throw new Error("Supabase is not configured.");
  }
};

const parseSupabaseError = async (response: Response) => {
  try {
    const payload = await response.json();
    return payload?.message || payload?.error || response.statusText;
  } catch {
    return response.statusText;
  }
};

const request = async <T>(
  input: RequestInfo | URL,
  init?: RequestInit,
  accessToken?: string,
): Promise<T> => {
  assertConfigured();
  const response = await fetch(input, {
    ...init,
    headers: {
      ...headers,
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...init?.headers,
    },
  });

  if (!response.ok) {
    throw new Error(await parseSupabaseError(response));
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
};

export const signInAdmin = async (
  email: string,
  password: string,
): Promise<AuthResponse> => {
  return request<AuthResponse>(
    `${supabaseUrl}/auth/v1/token?grant_type=password`,
    {
      method: "POST",
      body: JSON.stringify({ email, password }),
    },
  );
};

export const fetchShipmentById = async (id: string): Promise<Shipment | null> => {
  const rows = await request<ShipmentRow[]>(
    `${tableUrl("shipments")}?select=*&id=eq.${encodeURIComponent(id)}`,
  );
  return rows[0] ? toShipment(rows[0]) : null;
};

export const fetchShipments = async (): Promise<Shipment[]> => {
  const rows = await request<ShipmentRow[]>(
    `${tableUrl("shipments")}?select=*&order=created_at.desc`,
  );
  return rows.map(toShipment);
};

export const createShipment = async (
  shipment: Shipment,
  accessToken: string,
): Promise<Shipment> => {
  const rows = await request<ShipmentRow[]>(tableUrl("shipments"), {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify(toShipmentRow(shipment)),
  }, accessToken);
  return toShipment(rows[0]);
};

export const updateShipmentProgress = async (
  id: string,
  progress: number,
  status: string,
  accessToken: string,
): Promise<Shipment> => {
  const rows = await request<ShipmentRow[]>(
    `${tableUrl("shipments")}?id=eq.${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        progress,
        status,
        updated_at: new Date().toISOString(),
      }),
    },
    accessToken,
  );
  return toShipment(rows[0]);
};

export const deleteShipment = async (
  id: string,
  accessToken: string,
): Promise<void> => {
  await request<void>(`${tableUrl("shipments")}?id=eq.${encodeURIComponent(id)}`, {
    method: "DELETE",
  }, accessToken);
};

export const fetchAdminLogs = async (accessToken: string): Promise<AdminLog[]> => {
  const rows = await request<AdminLogRow[]>(
    `${tableUrl("admin_logs")}?select=*&order=created_at.desc&limit=25`,
    undefined,
    accessToken,
  );
  return rows.map(toAdminLog);
};

export const createAdminLog = async (
  log: Omit<AdminLog, "id" | "timestamp">,
  accessToken: string,
): Promise<AdminLog> => {
  const rows = await request<AdminLogRow[]>(tableUrl("admin_logs"), {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({
      action: log.action,
      shipment_id: log.shipmentId,
      details: log.details,
    }),
  }, accessToken);
  return toAdminLog(rows[0]);
};
