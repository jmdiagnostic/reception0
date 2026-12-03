import React, { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { listVisits, deleteVisit, inr, listDoctors, bulkReclassify } from "@/lib/api";
import Layout, { PageHeader, StatusPill } from "@/components/Layout";
import DoctorCell from "@/components/DoctorCell";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem } from "@/components/ui/command";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, Plus, Trash2, Eye, Users, UserCog } from "lucide-react";
import { toast } from "sonner";

const STATUSES = ["All", "In Process", "Welcome Sent", "Bill Sent", "Report Sent", "Completed"];

export default function Visits() {
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("All");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const params = {};
  if (q) params.q = q;
  if (status && status !== "All") params.status = status;
  if (dateFrom) params.date_from = dateFrom;
  if (dateTo) params.date_to = dateTo;

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["visits", params],
    queryFn: () => listVisits(params),
    keepPreviousData: true,
  });

  const rows = data || [];
  const qc = useQueryClient();

  // Bulk selection state
  const [selected, setSelected] = useState(new Set());
  const [pickerOpen, setPickerOpen] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);
  const { data: allDoctors = [] } = useQuery({
    queryKey: ["doctors-all"],
    queryFn: () => listDoctors(),
    enabled: pickerOpen,
  });

  const toggleOne = (id) => {
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  };
  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const someSelected = selected.size > 0 && !allSelected;
  const toggleAll = () => {
    setSelected((s) => {
      if (allSelected) return new Set();
      return new Set(rows.map((r) => r.id));
    });
  };
  const clearSelection = () => setSelected(new Set());

  const doBulkReclassify = async (name) => {
    const ids = Array.from(selected);
    if (!ids.length) return;
    setBulkSaving(true);
    try {
      const res = await bulkReclassify(ids, name);
      toast.success(`Reclassified ${res.updated} visit${res.updated === 1 ? "" : "s"} → ${res.new_doctor}`);
      qc.invalidateQueries({ queryKey: ["visits"] });
      qc.invalidateQueries({ queryKey: ["eod"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      clearSelection();
      setPickerOpen(false);
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Bulk reclassify failed");
    } finally {
      setBulkSaving(false);
    }
  };

  const onDelete = async (id, name) => {
    if (!window.confirm(`Delete visit for ${name}? This cannot be undone.`)) return;
    try {
      await deleteVisit(id);
      toast.success("Visit deleted");
      refetch();
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Failed to delete");
    }
  };

  return (
    <Layout>
      <PageHeader
        title="Patient Visits"
        subtitle="Every registration, test billing and report — searchable & filterable"
        testId="visits-header"
        right={
          <Link to="/visits/new" data-testid="visits-new-btn" className="text-sm font-semibold px-4 py-2 rounded-md bg-slate-900 text-white hover:bg-slate-800 inline-flex items-center gap-2 transition-colors">
            <Plus className="w-4 h-4" /> New Visit
          </Link>
        }
      />
      <div className="p-8 space-y-4">
        <div className="card-clinical p-4 grid grid-cols-1 md:grid-cols-5 gap-3" data-testid="visits-filters">
          <div className="md:col-span-2 relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input
              data-testid="visits-search"
              placeholder="Search patient, ID, mobile…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger data-testid="visits-status-filter">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              {STATUSES.map((s) => (<SelectItem key={s} value={s}>{s}</SelectItem>))}
            </SelectContent>
          </Select>
          <Input type="date" data-testid="visits-date-from" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          <Input type="date" data-testid="visits-date-to" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
        </div>

        {/* Bulk action bar */}
        {selected.size > 0 ? (
          <div
            className="card-clinical p-3 flex items-center gap-3 bg-sky-50 border-sky-200"
            data-testid="visits-bulk-bar"
          >
            <div className="text-sm font-semibold text-sky-900 inline-flex items-center gap-2">
              <Users className="w-4 h-4" />
              {selected.size} visit{selected.size === 1 ? "" : "s"} selected
            </div>
            <div className="flex-1" />
            <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
              <PopoverTrigger asChild>
                <Button size="sm" data-testid="visits-bulk-reclassify" className="bg-sky-700 hover:bg-sky-800 text-white" disabled={bulkSaving}>
                  <UserCog className="w-4 h-4 mr-1.5" />
                  {bulkSaving ? "Reclassifying…" : "Change doctor for selected"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[320px] p-0" align="end">
                <Command>
                  <CommandInput placeholder={`Assign ${selected.size} visit${selected.size === 1 ? "" : "s"} to…`} data-testid="visits-bulk-search" />
                  <CommandList className="max-h-72">
                    <CommandEmpty>No doctors found.</CommandEmpty>
                    <CommandGroup heading="Doctors">
                      {allDoctors.map((d) => (
                        <CommandItem
                          key={d.id}
                          value={d.name}
                          onSelect={() => doBulkReclassify(d.name)}
                          data-testid={`visits-bulk-opt-${d.id}`}
                        >
                          <div className="flex items-center justify-between w-full gap-2">
                            <span className="text-sm text-slate-800">{d.name}</span>
                            {!d.rc_eligible ? (
                              <span className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold">No RC</span>
                            ) : null}
                          </div>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
            <Button size="sm" variant="outline" onClick={clearSelection} data-testid="visits-bulk-clear">Clear</Button>
          </div>
        ) : null}

        <div className="card-clinical overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full table-clinical" data-testid="visits-table">
              <thead>
                <tr>
                  <th className="w-8">
                    <Checkbox
                      checked={allSelected || (someSelected ? "indeterminate" : false)}
                      onCheckedChange={toggleAll}
                      data-testid="visits-select-all"
                      aria-label="Select all visits"
                    />
                  </th>
                  <th>Patient ID</th>
                  <th>Date · Time</th>
                  <th>Patient</th>
                  <th>Age/Sex</th>
                  <th>Doctor</th>
                  <th>Tests</th>
                  <th className="text-right">Total</th>
                  <th className="text-right">Paid</th>
                  <th className="text-right">Balance</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr><td colSpan={12} className="text-center py-8 text-slate-500">Loading…</td></tr>
                ) : rows.length === 0 ? (
                  <tr><td colSpan={12} className="text-center py-12 text-slate-500">
                    No visits match your filters. <Link to="/visits/new" className="link-accent font-semibold">Add one →</Link>
                  </td></tr>
                ) : rows.map((v) => (
                  <tr key={v.id} data-testid={`visits-row-${v.id}`} className={selected.has(v.id) ? "bg-sky-50/60" : ""}>
                    <td>
                      <Checkbox
                        checked={selected.has(v.id)}
                        onCheckedChange={() => toggleOne(v.id)}
                        data-testid={`visits-select-${v.id}`}
                        aria-label={`Select ${v.patient_name}`}
                      />
                    </td>
                    <td className="mono text-xs text-slate-600 whitespace-nowrap">{v.patient_id}</td>
                    <td className="text-slate-600 whitespace-nowrap">{v.date} · {v.time?.slice(0,5)}</td>
                    <td>
                      <Link to={`/visits/${v.id}`} className="font-medium text-slate-900 hover:text-sky-700">{v.patient_name}</Link>
                      <div className="text-xs text-slate-500">{v.mobile}</div>
                    </td>
                    <td className="text-slate-600 whitespace-nowrap">{v.age || "-"} · {v.sex || "-"}</td>
                    <td className="text-slate-600">
                      <DoctorCell visitId={v.id} doctorName={v.doctor_name} />
                    </td>
                    <td className="text-slate-600 max-w-[220px]">
                      <span className="line-clamp-2 text-xs">{(v.tests || []).map(t => t.name).join(", ") || "-"}</span>
                    </td>
                    <td className="text-right tabular-nums font-semibold">{inr(v.test_total)}</td>
                    <td className="text-right tabular-nums text-emerald-700">{inr((v.gpay || 0) + (v.cash_given || 0))}</td>
                    <td className={`text-right tabular-nums ${v.cash_balance > 0 ? "text-rose-700 font-semibold" : "text-slate-500"}`}>
                      {inr(v.cash_balance)}
                    </td>
                    <td>
                      <div className="flex flex-col gap-1">
                        <StatusPill status={v.status} />
                        {v.payment_alert ? <span className="pill pill-pending">⚠ {v.payment_alert}</span> : null}
                      </div>
                    </td>
                    <td>
                      <div className="flex items-center gap-1">
                        <Button size="icon" variant="ghost" data-testid={`visits-view-${v.id}`} onClick={() => nav(`/visits/${v.id}`)} title="View">
                          <Eye className="w-4 h-4" />
                        </Button>
                        <Button size="icon" variant="ghost" data-testid={`visits-delete-${v.id}`} onClick={() => onDelete(v.id, v.patient_name)} title="Delete" className="text-rose-600 hover:text-rose-700 hover:bg-rose-50">
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-3 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between">
            <div>Showing {rows.length} record(s)</div>
            <div>Auto-status is computed from reports + payment balance</div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
