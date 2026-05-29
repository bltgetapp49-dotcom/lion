import React, { useState, useEffect } from "react";
import { Plus, User, Loader2, Trash2, ClipboardList } from "lucide-react";
import { Shipment } from "../lib/types";
import { fedx_LOGO_URL, fedx_LOGO_WHITE_URL } from "../lib/config";
import { DEMO_ADMIN_PASSWORD, demoShipments } from "../data/demoShipments";
import {
  AdminLog,
  createAdminLog,
  createShipment,
  deleteShipment,
  fetchAdminLogs as fetchSupabaseAdminLogs,
  fetchShipments as fetchSupabaseShipments,
  isSupabaseConfigured,
  signInAdmin,
  updateShipmentProgress,
} from "../lib/supabaseClient";
import { motion, AnimatePresence } from "framer-motion";

/**
 * AdminPortal
 * - Internal UI used by operators to create, update, and delete shipments
 * - Requires an admin token stored in sessionStorage and validated by server API
 * - Includes an activity log viewer for compliance / audit purposes
 */

const formatLogTime = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
};

const AdminPortal: React.FC = () => {
  const [shipments, setShipments] = useState<Shipment[]>(demoShipments);
  const [loading, setLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminAccessToken, setAdminAccessToken] = useState("");
  const [authError, setAuthError] = useState("");
  const [deletingShipmentId, setDeletingShipmentId] = useState<string | null>(
    null,
  );
  const [adminLogs, setAdminLogs] = useState<AdminLog[]>([
    {
      id: "log-1",
      action: "Demo session started",
      shipmentId: "fedx-1001",
      details: "Loaded the local sample shipment catalog for offline use.",
      timestamp: new Date().toISOString(),
    },
  ]);
  const [logsLoading, setLogsLoading] = useState(false);

  const [newShipment, setNewShipment] = useState({
    customerName: "",
    packageName: "",
    origin: { lat: 0, lng: 0, name: "" },
    destination: { lat: 0, lng: 0, name: "" },
  });

  /**
   * Resolve a freeform location string to lat/lng using Nominatim.
   * This is used as a convenience for admin when creating shipments.
   * Returns `null` when geocoding fails or no results are found.
   */
  const geocode = async (
    query: string,
  ): Promise<{ lat: number; lng: number } | null> => {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=1`,
      );
      const data = await res.json();
      if (data && data.length > 0) {
        return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
      }
    } catch (err) {
      console.error("Geocoding failed", err);
    }
    return null;
  };

  useEffect(() => {
    const saved = sessionStorage.getItem("swiftlog_admin_access_token");
    if (saved) {
      setAdminAccessToken(saved);
      setIsAuthenticated(true);
    } else {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      fetchShipments();
      fetchAdminLogs();
    }
  }, [isAuthenticated]);

  const fetchAdminLogs = async () => {
    setLogsLoading(true);
    try {
      if (isSupabaseConfigured && adminAccessToken) {
        setAdminLogs(await fetchSupabaseAdminLogs(adminAccessToken));
      } else {
        setAdminLogs((prev) => prev.slice(0, 10));
      }
    } catch (err) {
      console.error("Admin logs failed", err);
    } finally {
      setLogsLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      if (isSupabaseConfigured) {
        const auth = await signInAdmin(adminEmail.trim(), adminPassword);
        sessionStorage.setItem(
          "swiftlog_admin_access_token",
          auth.access_token,
        );
        setAdminAccessToken(auth.access_token);
        setIsAuthenticated(true);
        setAuthError("");
      } else if (adminPassword === DEMO_ADMIN_PASSWORD) {
        setIsAuthenticated(true);
        setAuthError("");
      } else {
        setAuthError("Access Denied. Invalid Authorization Code.");
      }
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : "Access Denied. Try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  const fetchShipments = async () => {
    try {
      if (isSupabaseConfigured) {
        setShipments(await fetchSupabaseShipments());
      } else {
        setShipments(demoShipments);
      }
    } catch (err) {
      console.error("Shipment fetch failed", err);
      setShipments(demoShipments);
    } finally {
      setLoading(false);
    }
  };

  const logAdminAction = async (
    action: string,
    shipmentId: string,
    details: string,
  ) => {
    if (isSupabaseConfigured && adminAccessToken) {
      const savedLog = await createAdminLog(
        { action, shipmentId, details },
        adminAccessToken,
      );
      setAdminLogs((prev) => [savedLog, ...prev].slice(0, 25));
      return;
    }

    setAdminLogs((prev) =>
      [
        {
          id: `log-${Date.now()}`,
          action,
          shipmentId,
          details,
          timestamp: new Date().toISOString(),
        },
        ...prev,
      ].slice(0, 10),
    );
  };

  const updateProgress = async (id: string, progress: number) => {
    const nextStatus =
      progress >= 100
        ? "Delivered"
        : progress >= 70
          ? "Cross-border transfer"
          : progress >= 30
            ? "In Transit"
            : "Order received";

    if (isSupabaseConfigured && adminAccessToken) {
      const savedShipment = await updateShipmentProgress(
        id,
        progress,
        nextStatus,
        adminAccessToken,
      );
      setShipments((prev) =>
        prev.map((shipment) => (shipment.id === id ? savedShipment : shipment)),
      );
    } else {
      setShipments((prev) =>
        prev.map((shipment) =>
          shipment.id === id
            ? { ...shipment, progress, status: nextStatus }
            : shipment,
        ),
      );
    }

    await logAdminAction(
      "Updated progress",
      id,
      `Progress adjusted to ${progress}%.`,
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsGeocoding(true);

    try {
      const originCoords =
        newShipment.origin.lat === 0 && newShipment.origin.lng === 0
          ? await geocode(newShipment.origin.name || "")
          : { lat: newShipment.origin.lat, lng: newShipment.origin.lng };

      const destinationCoords =
        newShipment.destination.lat === 0 && newShipment.destination.lng === 0
          ? await geocode(newShipment.destination.name || "")
          : {
              lat: newShipment.destination.lat,
              lng: newShipment.destination.lng,
            };

      const payload: Shipment = {
        id: `fedx-${Date.now().toString().slice(-4)}`,
        customerName: newShipment.customerName,
        packageName: newShipment.packageName,
        origin: { ...newShipment.origin, ...(originCoords || {}) },
        destination: {
          ...newShipment.destination,
          ...(destinationCoords || {}),
        },
        progress: 5,
        status: "Order received",
        timeline: [
          { status: "Order received", time: "Now" },
          { status: "Packed", time: "Today" },
        ],
      };

      const savedShipment =
        isSupabaseConfigured && adminAccessToken
          ? await createShipment(payload, adminAccessToken)
          : payload;

      setShipments((prev) => [savedShipment, ...prev]);
      await logAdminAction(
        "Created shipment",
        savedShipment.id,
        `Added ${savedShipment.packageName} for ${savedShipment.customerName}.`,
      );
      setIsCreating(false);
      setNewShipment({
        customerName: "",
        packageName: "",
        origin: { lat: 0, lng: 0, name: "" },
        destination: { lat: 0, lng: 0, name: "" },
      });
    } finally {
      setIsGeocoding(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this shipment permanently?")) return;
    setDeletingShipmentId(id);

    try {
      if (isSupabaseConfigured && adminAccessToken) {
        await deleteShipment(id, adminAccessToken);
      }
      setShipments((prev) => prev.filter((shipment) => shipment.id !== id));
      await logAdminAction("Deleted shipment", id, "Removed the shipment.");
    } finally {
      setDeletingShipmentId(null);
    }
  };

  if (loading)
    return (
      <div className="flex items-center justify-center h-screen bg-slate-900">
        <Loader2 className="animate-spin text-amber-500" />
      </div>
    );

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-fedx-purple flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="w-full max-w-sm bg-white p-8 rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.3)]"
        >
          <div className="text-center mb-8">
            <img
              src={fedx_LOGO_URL}
              alt="fedx Logo"
              className="h-16 mx-auto mb-6"
            />
            <h1 className="text-2xl font-black text-fedx-purple tracking-tight">
              Fleet Login
            </h1>
            <p className="text-slate-400 text-[10px] uppercase font-bold tracking-[0.3em] mt-2">
              Secure Operations Access
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest pl-1">
                {isSupabaseConfigured ? "Admin Email" : "Security Key"}
              </label>
              {isSupabaseConfigured && (
                <input
                  type="email"
                  required
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="admin@example.com"
                  className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl text-slate-900 outline-none focus:ring-2 focus:ring-fedx-orange transition-all font-mono placeholder:text-slate-300 mb-3"
                />
              )}
              <input
                type="password"
                required
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                placeholder={
                  isSupabaseConfigured
                    ? "Supabase password"
                    : "Manager Passcode"
                }
                className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl text-slate-900 outline-none focus:ring-2 focus:ring-fedx-orange transition-all font-mono placeholder:text-slate-300"
              />
            </div>

            {authError && (
              <p className="text-red-500 text-[10px] font-black uppercase text-center bg-red-500/5 py-2 rounded-lg border border-red-500/10">
                {authError}
              </p>
            )}

            <button
              type="submit"
              className="w-full bg-fedx-orange text-white py-4 rounded-xl font-black text-xs uppercase tracking-widest hover:brightness-110 transition-all shadow-xl active:scale-95"
            >
              Authorize Access
            </button>
          </form>

          <p className="text-slate-400 text-[9px] text-center mt-8 uppercase font-bold tracking-tighter">
            fedx Internal shipping Portal
          </p>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans overflow-x-hidden">
      <header className="bg-[#4D148C] text-white px-4 md:px-6 py-4 flex items-center justify-start shrink-0 sticky top-0 z-50 shadow-md">
        <img
          src={fedx_LOGO_WHITE_URL}
          alt="fedx"
          className="h-8 md:h-10 w-auto"
        />
      </header>

      <main className="flex-1 overflow-y-auto p-4 md:p-8">
        <div className="max-w-5xl mx-auto">
          <AnimatePresence>
            {isCreating && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="bg-white p-5 md:p-8 rounded-2xl md:rounded-3xl shadow-2xl mb-8 md:mb-12 border border-slate-200 overflow-hidden"
              >
                <h2 className="text-lg md:text-xl font-black mb-6 flex items-center gap-2">
                  <Plus className="text-fedx-orange" /> Deploy fedx Route
                </h2>
                <form
                  onSubmit={handleCreate}
                  className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8"
                >
                  <div className="space-y-4">
                    <label className="block text-[9px] font-black uppercase tracking-widest text-slate-400">
                      Identity Details
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Consignee Name"
                      className="w-full border-b-2 border-slate-100 py-2.5 focus:border-amber-500 outline-none transition-colors font-medium text-slate-900 text-sm"
                      value={newShipment.customerName}
                      onChange={(e) =>
                        setNewShipment((prev) => ({
                          ...prev,
                          customerName: e.target.value,
                        }))
                      }
                    />
                    <input
                      type="text"
                      required
                      placeholder="Package Description"
                      className="w-full border-b-2 border-slate-100 py-2.5 focus:border-amber-500 outline-none transition-colors font-medium text-slate-900 text-sm"
                      value={newShipment.packageName}
                      onChange={(e) =>
                        setNewShipment((prev) => ({
                          ...prev,
                          packageName: e.target.value,
                        }))
                      }
                    />
                  </div>
                  <div className="space-y-4">
                    <label className="block text-[9px] font-black uppercase tracking-widest text-slate-400">
                      Logistics Nodes
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Origin City/Country"
                      className="w-full border-b-2 border-slate-100 py-2.5 focus:border-amber-500 outline-none transition-colors font-medium text-slate-900 text-sm"
                      value={newShipment.origin.name}
                      onChange={(e) =>
                        setNewShipment((prev) => ({
                          ...prev,
                          origin: { ...prev.origin, name: e.target.value },
                        }))
                      }
                    />
                    <input
                      type="text"
                      required
                      placeholder="Destination Hub"
                      className="w-full border-b-2 border-slate-100 py-2.5 focus:border-amber-500 outline-none transition-colors font-medium text-slate-900 text-sm"
                      value={newShipment.destination.name}
                      onChange={(e) =>
                        setNewShipment((prev) => ({
                          ...prev,
                          destination: {
                            ...prev.destination,
                            name: e.target.value,
                          },
                        }))
                      }
                    />
                  </div>
                  <div className="flex flex-col sm:flex-row items-stretch gap-3 md:col-span-2">
                    <button
                      type="submit"
                      disabled={isGeocoding}
                      className="flex-1 bg-fedx-purple text-white py-4 rounded-xl md:rounded-2xl font-black text-xs md:text-sm uppercase tracking-widest hover:opacity-90 transition-all shadow-xl disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {isGeocoding && (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      )}
                      {isGeocoding ? "Calculating..." : "Confirm Shipment"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsCreating(false)}
                      className="px-6 py-4 border border-slate-200 rounded-xl md:rounded-2xl text-[10px] font-bold hover:bg-slate-50 transition-colors uppercase text-slate-600"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 px-2">
            <h2 className="text-[9px] font-black uppercase tracking-[0.3em] text-slate-400">
              Operational Dashboard
            </h2>
            <div className="flex items-center gap-4 w-full sm:w-auto justify-between sm:justify-start border-t border-slate-200 pt-3 sm:border-0 sm:pt-0">
              <button
                onClick={() => setIsCreating(true)}
                className="text-[10px] font-black text-fedx-orange uppercase tracking-tighter hover:brightness-110 flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> New Dispatch
              </button>
              <button
                onClick={() => {
                  sessionStorage.removeItem("swiftlog_admin_access_token");
                  setIsAuthenticated(false);
                  setAdminAccessToken("");
                  setAdminEmail("");
                  setAdminPassword("");
                }}
                className="text-[10px] font-black text-slate-400 hover:text-red-500 uppercase tracking-tighter"
              >
                Secure Exit
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-6 md:gap-8">
            {shipments.map((shipment) => (
              <div
                key={shipment.id}
                className="bg-white border border-slate-200 rounded-2xl md:rounded-3xl p-5 md:p-8 shadow-sm hover:shadow-xl transition-all group overflow-hidden relative"
              >
                <div className="absolute top-0 right-0 w-24 h-24 md:w-32 md:h-32 bg-slate-50 rotate-45 translate-x-12 -translate-y-12 md:translate-x-16 md:-translate-y-16 transition-colors group-hover:bg-purple-50"></div>

                <div className="relative z-10">
                  <div className="flex flex-col sm:flex-row justify-between items-start gap-4 mb-6 md:mb-8">
                    <div className="flex gap-4 md:gap-5 items-center">
                      <div className="w-12 h-12 md:w-14 md:h-14 bg-fedx-purple rounded-xl md:rounded-2xl flex items-center justify-center text-white font-mono text-base md:text-lg font-black shadow-lg">
                        {shipment.id.split("-")[1]}
                      </div>
                      <div>
                        <h3 className="font-black text-lg md:text-xl text-slate-900 font-mono flex items-center gap-2 flex-wrap">
                          {shipment.id}
                          <span className="text-[9px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded uppercase font-black">
                            {shipment.packageName}
                          </span>
                        </h3>
                        <p className="text-slate-400 text-[10px] font-bold flex items-center gap-1.5 uppercase tracking-tighter">
                          <User className="w-3 h-3" /> {shipment.customerName}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-6 md:gap-10 w-full sm:w-auto">
                      <div className="text-left sm:text-right flex-1 sm:flex-none">
                        <p className="text-[8px] uppercase font-black text-slate-300 tracking-widest mb-1">
                          Origin
                        </p>
                        <p className="text-[11px] md:text-sm font-black text-slate-700 uppercase">
                          {shipment.origin?.name || "WH"}
                        </p>
                      </div>
                      <div className="h-8 w-px bg-slate-100 hidden sm:block" />
                      <div className="text-right flex-1 sm:flex-none">
                        <p className="text-[8px] uppercase font-black text-slate-300 tracking-widest mb-1">
                          Target
                        </p>
                        <p className="text-[11px] md:text-sm font-black text-slate-700 uppercase">
                          {shipment.destination?.name || "Hub"}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4 md:space-y-6">
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-2">
                        <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">
                          Simulation
                        </span>
                        <span className="bg-purple-100 text-fedx-purple px-1.5 py-0.5 rounded text-[7px] font-black">
                          LIVE
                        </span>
                      </div>
                      <span className="font-mono text-fedx-orange font-black text-base md:text-lg">
                        {shipment.progress}%
                      </span>
                    </div>

                    <div className="relative pt-1">
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={shipment.progress}
                        onChange={(e) =>
                          updateProgress(
                            shipment.id,
                            parseInt((e.target as HTMLInputElement).value),
                          )
                        }
                        aria-label={`Progress for ${shipment.id}`}
                        className="w-full h-2 bg-slate-100 rounded-full appearance-none cursor-pointer accent-fedx-orange"
                      />
                    </div>

                    <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center pt-4 border-t border-slate-50 gap-3">
                      <p className="text-[9px] text-slate-400 font-bold uppercase">
                        Current Pulse:{" "}
                        <span className="text-fedx-purple">
                          {shipment.status}
                        </span>
                      </p>
                      <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
                        <button
                          onClick={() => updateProgress(shipment.id, 100)}
                          className="text-[9px] font-black uppercase bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-lg hover:bg-purple-50 hover:border-fedx-purple transition-all text-slate-600 text-center"
                        >
                          Force Delivery Completion
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(shipment.id)}
                          disabled={deletingShipmentId === shipment.id}
                          className="text-[9px] font-black uppercase bg-red-500 text-white px-4 py-2.5 rounded-lg hover:bg-red-600 transition-all text-center flex items-center justify-center gap-2"
                        >
                          {deletingShipmentId === shipment.id ? (
                            "Deleting..."
                          ) : (
                            <>
                              <Trash2 className="w-3.5 h-3.5" /> Delete Shipment
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <section className="mt-10 bg-white border border-slate-200 rounded-3xl p-6 md:p-8 shadow-sm">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="text-base md:text-lg font-black text-slate-900">
                  Admin Action Log
                </h2>
                <p className="text-[11px] text-slate-500 uppercase tracking-[0.35em] font-bold mt-1">
                  Recent activity captured for compliance
                </p>
              </div>
              <button
                type="button"
                onClick={fetchAdminLogs}
                className="text-[10px] font-black uppercase tracking-tighter text-fedx-orange hover:brightness-110"
              >
                Refresh Logs
              </button>
            </div>

            {logsLoading ? (
              <div className="flex items-center justify-center py-16 text-fedx-purple text-sm font-black uppercase tracking-[0.25em]">
                <Loader2 className="w-4 h-4 mr-3 animate-spin" /> Loading Logs
              </div>
            ) : (
              <div className="grid gap-4">
                {adminLogs.length > 0 ? (
                  adminLogs.map((log) => (
                    <div
                      key={log.id}
                      className="bg-slate-50 border border-slate-200 rounded-2xl p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <span className="text-[10px] uppercase tracking-[0.35em] font-black text-slate-500">
                          {formatLogTime(log.timestamp)}
                        </span>
                        <span className="text-[10px] uppercase tracking-[0.35em] font-black text-fedx-purple flex items-center gap-2">
                          <ClipboardList className="w-3.5 h-3.5" />
                          {log.action}
                        </span>
                      </div>
                      <p className="text-sm text-slate-700 font-bold">
                        Shipment:{" "}
                        <span className="text-slate-500 font-medium">
                          {log.shipmentId}
                        </span>
                      </p>
                      <p className="text-[12px] text-slate-500 mt-2">
                        {log.details}
                      </p>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-12 text-slate-400 uppercase tracking-[0.35em] font-black text-[10px] border border-dashed border-slate-200 rounded-2xl">
                    No admin logs available yet
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </main>
      <footer className="bg-white border-t border-slate-200 p-4 shrink-0">
        <div className="max-w-7xl mx-auto flex justify-between items-center text-[9px] font-black uppercase tracking-widest text-slate-400">
          <span>fedx Fleet Command &copy; 2024</span>
          <span>System Integrity: Optimal</span>
        </div>
      </footer>
    </div>
  );
};

export default AdminPortal;
