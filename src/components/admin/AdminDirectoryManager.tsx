"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { PasswordField } from "@/components/ui/PasswordField";
import { formatLocalizedDate } from "@/lib/i18n/date";
import { deriveEquipmentDefaults } from "@/lib/solar/equipment";
import type { Role, Station, UserPublic } from "@/types";

const inputClass =
  "w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white outline-none focus:border-amber-500/60";
const labelClass = "mb-1 block text-xs text-slate-400";
const btnPrimary =
  "rounded-lg bg-amber-500 px-3 py-2 text-sm font-medium text-slate-950 hover:bg-amber-400 disabled:opacity-50";
const btnSecondary =
  "rounded-lg border border-slate-600 px-3 py-2 text-sm text-slate-200 hover:bg-slate-800 disabled:opacity-50";
const btnDanger =
  "rounded-lg border border-rose-500/40 px-2.5 py-1 text-xs text-rose-300 hover:bg-rose-500/10 disabled:opacity-50";
const btnGhost =
  "rounded-lg border border-slate-600 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-50";

type StationForm = {
  name: string;
  location: string;
  capacity_kw: string;
  panel_count: string;
  latitude: string;
  longitude: string;
  panel_wp: string;
  panels_per_string: string;
  string_count: string;
  inverter_count: string;
  mppt_per_inverter: string;
  inverter_rated_kw: string;
};

type UserForm = {
  name: string;
  email: string;
  role: Role;
  password: string;
};

const emptyStationForm = (): StationForm => {
  const equipment = deriveEquipmentDefaults(100, 250);
  return {
    name: "",
    location: "",
    capacity_kw: "100",
    panel_count: "250",
    latitude: "30.4278",
    longitude: "-9.5981",
    panel_wp: String(equipment.panel_wp),
    panels_per_string: String(equipment.panels_per_string),
    string_count: String(equipment.string_count),
    inverter_count: String(equipment.inverter_count),
    mppt_per_inverter: String(equipment.mppt_per_inverter),
    inverter_rated_kw: String(equipment.inverter_rated_kw),
  };
};

const emptyUserForm = (): UserForm => ({
  name: "",
  email: "",
  role: "technician",
  password: "",
});

function stationToForm(station: Station): StationForm {
  const equipment =
    station.equipment ??
    deriveEquipmentDefaults(station.capacity_kw, station.panel_count);
  return {
    name: station.name,
    location: station.location,
    capacity_kw: String(station.capacity_kw),
    panel_count: String(station.panel_count),
    latitude: station.latitude == null ? "" : String(station.latitude),
    longitude: station.longitude == null ? "" : String(station.longitude),
    panel_wp: String(equipment.panel_wp),
    panels_per_string: String(equipment.panels_per_string),
    string_count: String(equipment.string_count),
    inverter_count: String(equipment.inverter_count),
    mppt_per_inverter: String(equipment.mppt_per_inverter),
    inverter_rated_kw: String(equipment.inverter_rated_kw),
  };
}

function equipmentPayload(form: StationForm) {
  return {
    panel_wp: Number(form.panel_wp),
    panels_per_string: Number(form.panels_per_string),
    string_count: Number(form.string_count),
    inverter_count: Number(form.inverter_count),
    mppt_per_inverter: Number(form.mppt_per_inverter),
    inverter_rated_kw: Number(form.inverter_rated_kw),
  };
}

export function AdminDirectoryManager({
  initialStations,
  initialUsers,
  currentUserId,
}: {
  initialStations: Station[];
  initialUsers: UserPublic[];
  currentUserId: number;
}) {
  const { messages, locale } = useLocale();
  const a = messages.admin;
  const router = useRouter();

  const [stations, setStations] = useState(initialStations);
  const [users, setUsers] = useState(initialUsers);
  const [stationError, setStationError] = useState("");
  const [userError, setUserError] = useState("");
  const [opsMessage, setOpsMessage] = useState("");
  const [opsError, setOpsError] = useState("");
  const [savingStation, setSavingStation] = useState(false);
  const [savingUser, setSavingUser] = useState(false);
  const [clearingOps, setClearingOps] = useState(false);
  const [resettingDemo, setResettingDemo] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [stationForm, setStationForm] = useState<StationForm>(emptyStationForm);
  const [editingStationId, setEditingStationId] = useState<number | null>(null);
  const [editingStationName, setEditingStationName] = useState<string | null>(
    null,
  );

  const [userForm, setUserForm] = useState<UserForm>(emptyUserForm);
  const [editingUserId, setEditingUserId] = useState<number | null>(null);
  const [editingUserEmail, setEditingUserEmail] = useState<string | null>(null);

  async function reloadDirectoryFromApi() {
    try {
      const [usersRes, stationsRes] = await Promise.all([
        fetch("/api/admin/users", { cache: "no-store" }),
        fetch("/api/admin/stations", { cache: "no-store" }),
      ]);
      const usersData = (await usersRes.json().catch(() => null)) as {
        users?: UserPublic[];
      } | null;
      const stationsData = (await stationsRes.json().catch(() => null)) as {
        stations?: Station[];
      } | null;
      if (usersRes.ok && Array.isArray(usersData?.users)) {
        setUsers(usersData.users);
      }
      if (stationsRes.ok && Array.isArray(stationsData?.stations)) {
        setStations(stationsData.stations);
      }
    } catch (error) {
      console.error("reloadDirectoryFromApi failed", error);
    }
  }

  // Authoritative list comes from the admin APIs — never trust a stale RSC
  // payload that can wipe freshly created rows after router.refresh().
  useEffect(() => {
    void reloadDirectoryFromApi();
  }, []);

  useEffect(() => {
    setEditingStationId((current) => {
      if (current == null) return current;
      if (stations.some((s) => Number(s.id) === Number(current))) {
        return current;
      }
      const key = (editingStationName || stationForm.name).trim().toLowerCase();
      const byName = stations.find(
        (s) => s.name.trim().toLowerCase() === key,
      );
      return byName ? Number(byName.id) : null;
    });
  }, [stations, stationForm.name, editingStationName]);

  useEffect(() => {
    setEditingUserId((current) => {
      if (current == null) return current;
      if (users.some((u) => Number(u.id) === Number(current))) {
        return current;
      }
      const key = (editingUserEmail || userForm.email).trim().toLowerCase();
      const byEmail = users.find((u) => u.email === key);
      return byEmail ? Number(byEmail.id) : null;
    });
  }, [users, userForm.email, editingUserEmail]);

  const sortedUsers = useMemo(
    () => [...users].sort((x, y) => x.name.localeCompare(y.name)),
    [users],
  );

  const roleLabel = {
    admin: messages.auth.roleAdmin,
    operator: messages.auth.roleOperator,
    technician: messages.auth.roleTechnician,
  } as const;

  async function clearOps() {
    if (!window.confirm(a.clearOpsConfirm)) return;
    setClearingOps(true);
    setOpsError("");
    setOpsMessage("");
    try {
      const res = await fetch("/api/admin/ops/clear", { method: "POST" });
      const data = (await res.json().catch(() => null)) as { error?: string };
      if (!res.ok) {
        setOpsError(data?.error || a.clearOpsFailed);
        return;
      }
      setOpsMessage(a.clearOpsDone);
      router.refresh();
    } finally {
      setClearingOps(false);
    }
  }

  async function resetDemo() {
    if (!window.confirm(a.resetDemoConfirm)) return;
    setResettingDemo(true);
    setOpsError("");
    setOpsMessage("");
    try {
      const res = await fetch("/api/demo/reset", {
        method: "POST",
        credentials: "same-origin",
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        alerts?: number;
      };
      if (!res.ok) {
        setOpsError(data?.error || a.resetDemoFailed);
        return;
      }
      setOpsMessage(
        data.alerts != null
          ? `${a.resetDemoDone} (${data.alerts})`
          : a.resetDemoDone,
      );
      router.refresh();
    } finally {
      setResettingDemo(false);
    }
  }

  async function submitStation(e: FormEvent) {
    e.preventDefault();
    setStationError("");
    setSavingStation(true);
    try {
      const payload = {
        ...(editingStationId
          ? {
              id: editingStationId,
              lookupName: editingStationName || stationForm.name,
            }
          : {}),
        name: stationForm.name,
        location: stationForm.location,
        capacity_kw: Number(stationForm.capacity_kw),
        panel_count: Number(stationForm.panel_count),
        latitude: stationForm.latitude === "" ? null : Number(stationForm.latitude),
        longitude:
          stationForm.longitude === "" ? null : Number(stationForm.longitude),
        equipment: equipmentPayload(stationForm),
      };
      const res = await fetch("/api/admin/stations", {
        method: editingStationId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        station?: Station;
      };
      if (!res.ok || !data?.station) {
        setStationError(
          data?.error ||
            (editingStationId ? a.updateFailed : a.createStationFailed),
        );
        await reloadDirectoryFromApi();
        return;
      }
      setStationForm(emptyStationForm());
      setEditingStationId(null);
      setEditingStationName(null);
      await reloadDirectoryFromApi();
      router.refresh();
    } finally {
      setSavingStation(false);
    }
  }

  function startEditStation(station: Station) {
    setEditingStationId(station.id);
    setEditingStationName(station.name);
    setStationForm(stationToForm(station));
    setStationError("");
  }

  function cancelEditStation() {
    setEditingStationId(null);
    setEditingStationName(null);
    setStationForm(emptyStationForm());
    setStationError("");
  }

  async function deleteStation(station: Station) {
    if (!window.confirm(a.confirmDeleteStation)) return;
    setBusyId(`station-${station.id}`);
    setStationError("");
    try {
      const params = new URLSearchParams({
        id: String(station.id),
        name: station.name,
      });
      const res = await fetch(`/api/admin/stations?${params}`, {
        method: "DELETE",
      });
      const data = (await res.json().catch(() => null)) as { error?: string };
      if (!res.ok) {
        setStationError(data?.error || a.deleteFailed);
        await reloadDirectoryFromApi();
        return;
      }
      if (
        editingStationId === station.id ||
        editingStationName?.trim().toLowerCase() ===
          station.name.trim().toLowerCase()
      ) {
        cancelEditStation();
      }
      await reloadDirectoryFromApi();
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function submitUser(e: FormEvent) {
    e.preventDefault();
    setUserError("");
    setSavingUser(true);
    try {
      if (!editingUserId && !userForm.password) {
        setUserError(a.createUserFailed);
        return;
      }
      const payload = {
        ...(editingUserId
          ? {
              id: editingUserId,
              lookupEmail: editingUserEmail || userForm.email,
            }
          : {}),
        name: userForm.name,
        email: userForm.email,
        role: userForm.role,
        ...(userForm.password ? { password: userForm.password } : {}),
      };
      const res = await fetch("/api/admin/users", {
        method: editingUserId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editingUserId
            ? payload
            : { ...payload, password: userForm.password },
        ),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        user?: UserPublic;
      };
      if (!res.ok || !data?.user) {
        const raw = data?.error || "";
        if (/already exists/i.test(raw)) {
          setUserError(a.emailAlreadyExists);
        } else {
          setUserError(
            raw || (editingUserId ? a.updateFailed : a.createUserFailed),
          );
        }
        // Conflict usually means the row exists in Redis but a stale UI hid it.
        await reloadDirectoryFromApi();
        return;
      }
      setUserForm(emptyUserForm());
      setEditingUserId(null);
      setEditingUserEmail(null);
      await reloadDirectoryFromApi();
      router.refresh();
    } finally {
      setSavingUser(false);
    }
  }

  function startEditUser(user: UserPublic) {
    setEditingUserId(user.id);
    setEditingUserEmail(user.email);
    setUserForm({
      name: user.name,
      email: user.email,
      role: user.role,
      password: "",
    });
    setUserError("");
  }

  function cancelEditUser() {
    setEditingUserId(null);
    setEditingUserEmail(null);
    setUserForm(emptyUserForm());
    setUserError("");
  }

  async function deleteUser(user: UserPublic) {
    if (!window.confirm(a.confirmDeleteUser)) return;
    setBusyId(`user-${user.id}`);
    setUserError("");
    try {
      const params = new URLSearchParams({
        id: String(user.id),
        email: user.email,
      });
      const res = await fetch(`/api/admin/users?${params}`, {
        method: "DELETE",
      });
      const data = (await res.json().catch(() => null)) as { error?: string };
      if (!res.ok) {
        setUserError(data?.error || a.deleteFailed);
        await reloadDirectoryFromApi();
        return;
      }
      if (
        editingUserId === user.id ||
        editingUserEmail === user.email.toLowerCase()
      ) {
        cancelEditUser();
      }
      await reloadDirectoryFromApi();
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-8">
      <section className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-5">
        <h2 className="font-medium text-white">{a.clearOpsHeading}</h2>
        <p className="mt-1 text-sm text-slate-400">{a.clearOpsHint}</p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            className={btnDanger.replace("text-xs", "text-sm px-3 py-2")}
            disabled={clearingOps || resettingDemo}
            onClick={clearOps}
          >
            {clearingOps ? a.clearing : a.clearOpsButton}
          </button>
          <button
            type="button"
            className={btnPrimary}
            disabled={clearingOps || resettingDemo}
            onClick={resetDemo}
          >
            {resettingDemo ? a.resettingDemo : a.resetDemoButton}
          </button>
          {opsMessage ? (
            <p className="text-sm text-emerald-400">{opsMessage}</p>
          ) : null}
          {opsError ? <p className="text-sm text-rose-400">{opsError}</p> : null}
        </div>
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900/30">
        <div className="border-b border-slate-800 px-5 py-4">
          <h2 className="font-medium text-white">{a.stationsHeading}</h2>
          <p className="mt-1 text-sm text-slate-400">{a.stationsHint}</p>
        </div>

        <form
          onSubmit={submitStation}
          className="grid gap-3 border-b border-slate-800 p-5 sm:grid-cols-2 lg:grid-cols-3"
        >
          <div>
            <label className={labelClass}>{a.stationName}</label>
            <input
              className={inputClass}
              value={stationForm.name}
              onChange={(e) =>
                setStationForm((f) => ({ ...f, name: e.target.value }))
              }
              required
            />
          </div>
          <div>
            <label className={labelClass}>{a.stationLocation}</label>
            <input
              className={inputClass}
              value={stationForm.location}
              onChange={(e) =>
                setStationForm((f) => ({ ...f, location: e.target.value }))
              }
              required
            />
          </div>
          <div>
            <label className={labelClass}>{a.capacityKw}</label>
            <input
              type="number"
              min={1}
              step="any"
              className={inputClass}
              value={stationForm.capacity_kw}
              onChange={(e) => {
                const capacity_kw = e.target.value;
                const equipment = deriveEquipmentDefaults(
                  Number(capacity_kw) || 1,
                  Number(stationForm.panel_count) || 1,
                );
                setStationForm((f) => ({
                  ...f,
                  capacity_kw,
                  panel_wp: String(equipment.panel_wp),
                  panels_per_string: String(equipment.panels_per_string),
                  string_count: String(equipment.string_count),
                  inverter_count: String(equipment.inverter_count),
                  mppt_per_inverter: String(equipment.mppt_per_inverter),
                  inverter_rated_kw: String(equipment.inverter_rated_kw),
                }));
              }}
              required
            />
          </div>
          <div>
            <label className={labelClass}>{a.panelCount}</label>
            <input
              type="number"
              min={1}
              className={inputClass}
              value={stationForm.panel_count}
              onChange={(e) => {
                const panel_count = e.target.value;
                const equipment = deriveEquipmentDefaults(
                  Number(stationForm.capacity_kw) || 1,
                  Number(panel_count) || 1,
                );
                setStationForm((f) => ({
                  ...f,
                  panel_count,
                  panel_wp: String(equipment.panel_wp),
                  panels_per_string: String(equipment.panels_per_string),
                  string_count: String(equipment.string_count),
                  inverter_count: String(equipment.inverter_count),
                  mppt_per_inverter: String(equipment.mppt_per_inverter),
                  inverter_rated_kw: String(equipment.inverter_rated_kw),
                }));
              }}
              required
            />
          </div>
          <div>
            <label className={labelClass}>{a.latitude}</label>
            <input
              type="number"
              step="any"
              className={inputClass}
              value={stationForm.latitude}
              onChange={(e) =>
                setStationForm((f) => ({ ...f, latitude: e.target.value }))
              }
            />
          </div>
          <div>
            <label className={labelClass}>{a.longitude}</label>
            <input
              type="number"
              step="any"
              className={inputClass}
              value={stationForm.longitude}
              onChange={(e) =>
                setStationForm((f) => ({ ...f, longitude: e.target.value }))
              }
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">
              {messages.equipment.sectionHeading}
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className={labelClass}>
                  {messages.equipment.panelWp}
                </label>
                <input
                  type="number"
                  min={1}
                  className={inputClass}
                  value={stationForm.panel_wp}
                  onChange={(e) =>
                    setStationForm((f) => ({ ...f, panel_wp: e.target.value }))
                  }
                  required
                />
              </div>
              <div>
                <label className={labelClass}>
                  {messages.equipment.panelsPerString}
                </label>
                <input
                  type="number"
                  min={1}
                  className={inputClass}
                  value={stationForm.panels_per_string}
                  onChange={(e) =>
                    setStationForm((f) => ({
                      ...f,
                      panels_per_string: e.target.value,
                    }))
                  }
                  required
                />
              </div>
              <div>
                <label className={labelClass}>
                  {messages.equipment.strings}
                </label>
                <input
                  type="number"
                  min={1}
                  className={inputClass}
                  value={stationForm.string_count}
                  onChange={(e) =>
                    setStationForm((f) => ({
                      ...f,
                      string_count: e.target.value,
                    }))
                  }
                  required
                />
              </div>
              <div>
                <label className={labelClass}>
                  {messages.equipment.inverters}
                </label>
                <input
                  type="number"
                  min={1}
                  className={inputClass}
                  value={stationForm.inverter_count}
                  onChange={(e) =>
                    setStationForm((f) => ({
                      ...f,
                      inverter_count: e.target.value,
                    }))
                  }
                  required
                />
              </div>
              <div>
                <label className={labelClass}>
                  {messages.equipment.mpptPerInverter}
                </label>
                <input
                  type="number"
                  min={1}
                  className={inputClass}
                  value={stationForm.mppt_per_inverter}
                  onChange={(e) =>
                    setStationForm((f) => ({
                      ...f,
                      mppt_per_inverter: e.target.value,
                    }))
                  }
                  required
                />
              </div>
              <div>
                <label className={labelClass}>
                  {messages.equipment.inverterRated}
                </label>
                <input
                  type="number"
                  min={0.1}
                  step="any"
                  className={inputClass}
                  value={stationForm.inverter_rated_kw}
                  onChange={(e) =>
                    setStationForm((f) => ({
                      ...f,
                      inverter_rated_kw: e.target.value,
                    }))
                  }
                  required
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-2 sm:col-span-2 lg:col-span-3">
            <button type="submit" className={btnPrimary} disabled={savingStation}>
              {savingStation
                ? a.saving
                : editingStationId
                  ? a.saveChanges
                  : a.addStation}
            </button>
            {editingStationId ? (
              <button
                type="button"
                className={btnSecondary}
                onClick={cancelEditStation}
              >
                {a.cancelEdit}
              </button>
            ) : null}
            {stationError ? (
              <p className="text-sm text-rose-400">{stationError}</p>
            ) : null}
          </div>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">{a.colName}</th>
                <th className="px-4 py-3 font-medium">{a.stationLocation}</th>
                <th className="px-4 py-3 font-medium">{a.capacityKw}</th>
                <th className="px-4 py-3 font-medium">{a.colActions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {stations.map((station) => (
                <tr
                  key={station.id}
                  className={
                    editingStationId === station.id ? "bg-amber-500/5" : undefined
                  }
                >
                  <td className="px-4 py-3 font-medium text-white">
                    {station.name}
                  </td>
                  <td className="px-4 py-3 text-slate-400">{station.location}</td>
                  <td className="px-4 py-3 text-slate-400">
                    {station.capacity_kw}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className={btnGhost}
                        onClick={() => startEditStation(station)}
                      >
                        {a.edit}
                      </button>
                      <button
                        type="button"
                        className={btnDanger}
                        disabled={busyId === `station-${station.id}`}
                        onClick={() => deleteStation(station)}
                      >
                        {busyId === `station-${station.id}`
                          ? a.deleting
                          : a.delete}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-xl border border-slate-800 bg-slate-900/30">
        <div className="border-b border-slate-800 px-5 py-4">
          <h2 className="font-medium text-white">{a.usersHeading}</h2>
          <p className="mt-1 text-sm text-slate-400">{a.usersHint}</p>
        </div>

        <form
          onSubmit={submitUser}
          className="grid gap-3 border-b border-slate-800 p-5 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div>
            <label className={labelClass}>{a.colName}</label>
            <input
              className={inputClass}
              value={userForm.name}
              onChange={(e) =>
                setUserForm((f) => ({ ...f, name: e.target.value }))
              }
              required
            />
          </div>
          <div>
            <label className={labelClass}>{a.colEmail}</label>
            <input
              type="email"
              className={inputClass}
              value={userForm.email}
              onChange={(e) =>
                setUserForm((f) => ({ ...f, email: e.target.value }))
              }
              required
            />
          </div>
          <div>
            <label className={labelClass}>{a.colRole}</label>
            <select
              className={inputClass}
              value={userForm.role}
              onChange={(e) =>
                setUserForm((f) => ({
                  ...f,
                  role: e.target.value as Role,
                }))
              }
            >
              <option value="admin">{roleLabel.admin}</option>
              <option value="operator">{roleLabel.operator}</option>
              <option value="technician">{roleLabel.technician}</option>
            </select>
          </div>
          <PasswordField
            label={editingUserId ? a.passwordOptional : a.password}
            labelClassName="text-xs text-slate-400"
            name="user-password"
            minLength={editingUserId ? undefined : 6}
            value={userForm.password}
            onChange={(e) =>
              setUserForm((f) => ({ ...f, password: e.target.value }))
            }
            autoComplete="new-password"
            required={!editingUserId}
          />
          <div className="flex flex-wrap items-end gap-2 sm:col-span-2 lg:col-span-4">
            <button type="submit" className={btnPrimary} disabled={savingUser}>
              {savingUser
                ? a.saving
                : editingUserId
                  ? a.saveChanges
                  : a.addUser}
            </button>
            {editingUserId ? (
              <button
                type="button"
                className={btnSecondary}
                onClick={cancelEditUser}
              >
                {a.cancelEdit}
              </button>
            ) : null}
            {userError ? (
              <p className="text-sm text-rose-400">{userError}</p>
            ) : null}
          </div>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">{a.colName}</th>
                <th className="px-4 py-3 font-medium">{a.colEmail}</th>
                <th className="px-4 py-3 font-medium">{a.colRole}</th>
                <th className="px-4 py-3 font-medium">{a.colCreated}</th>
                <th className="px-4 py-3 font-medium">{a.colActions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {sortedUsers.map((user) => (
                <tr
                  key={user.id}
                  className={
                    editingUserId === user.id ? "bg-amber-500/5" : undefined
                  }
                >
                  <td className="px-4 py-3 font-medium text-white">
                    {user.name}
                  </td>
                  <td className="px-4 py-3 text-slate-400">{user.email}</td>
                  <td className="px-4 py-3 text-amber-400">
                    {roleLabel[user.role]}
                  </td>
                  <td className="px-4 py-3 text-slate-500">
                    {formatLocalizedDate(user.created_at, locale)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className={btnGhost}
                        onClick={() => startEditUser(user)}
                      >
                        {a.edit}
                      </button>
                      <button
                        type="button"
                        className={btnDanger}
                        disabled={
                          user.id === currentUserId ||
                          busyId === `user-${user.id}`
                        }
                        onClick={() => deleteUser(user)}
                      >
                        {busyId === `user-${user.id}` ? a.deleting : a.delete}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
