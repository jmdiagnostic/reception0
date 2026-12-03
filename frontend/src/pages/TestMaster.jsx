import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { listTests, createTest, updateTest, deleteTest, refreshMasters, inr } from "@/lib/api";
import Layout, { PageHeader } from "@/components/Layout";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Pencil, Trash2, Search, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";

const TYPES = ["Routine","Special","USG","X-Ray","ECG","Cardiac","Doppler","Consultation","HSG","Other"];

export default function TestMaster() {
  const { financeAccess } = useAuth();
  const [q, setQ] = useState("");
  const [typeFilter, setTypeFilter] = useState("All");
  const [refreshing, setRefreshing] = useState(false);
  const params = {};
  if (q) params.q = q;
  if (typeFilter !== "All") params.type = typeFilter;

  const { data = [], isLoading, refetch } = useQuery({
    queryKey: ["tests", params],
    queryFn: () => listTests(params),
    keepPreviousData: true,
  });

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: "", code: "", type: "USG", price: 0 });

  const openNew = () => { setEditing(null); setForm({ name: "", code: "", type: "USG", price: 0 }); setOpen(true); };
  const openEdit = (t) => { setEditing(t); setForm({ name: t.name, code: t.code || "", type: t.type, price: t.price }); setOpen(true); };

  const save = async () => {
    if (!form.name) { toast.error("Name required"); return; }
    try {
      if (editing) await updateTest(editing.id, { ...form, price: Number(form.price) });
      else await createTest({ ...form, price: Number(form.price) });
      toast.success("Saved");
      setOpen(false); refetch();
    } catch (e) { toast.error(e?.response?.data?.detail || "Save failed"); }
  };

  const remove = async (t) => {
    if (!window.confirm(`Delete ${t.name}?`)) return;
    try { await deleteTest(t.id); toast.success("Deleted"); refetch(); }
    catch (e) { toast.error("Delete failed"); }
  };

  const onRefresh = async () => {
    if (!window.confirm(
      "This will pull the latest Test Master AND Doctor Master from the Google Sheet and replace both collections. Visit history is not affected. Continue?"
    )) return;
    setRefreshing(true);
    try {
      const res = await refreshMasters();
      toast.success(`Refreshed ${res.tests} tests · ${res.doctors} doctors`);
      refetch();
    } catch (e) {
      const detail = e?.response?.data?.detail;
      if (e?.response?.status === 401 || e?.response?.status === 403) {
        toast.error("Finance login required to refresh masters");
      } else {
        toast.error(detail || "Refresh failed");
      }
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <Layout>
      <PageHeader
        title="Test Rate Master"
        subtitle="Manage test names, categories & pricing used across visits"
        testId="tests-header"
        right={
          <div className="flex items-center gap-2">
            {financeAccess ? (
              <Button
                variant="outline"
                data-testid="tests-refresh-sheet"
                onClick={onRefresh}
                disabled={refreshing}
                className="border-sky-200 text-sky-700 hover:bg-sky-50"
              >
                <RefreshCw className={`w-4 h-4 mr-2 ${refreshing ? "animate-spin" : ""}`} />
                {refreshing ? "Refreshing…" : "Refresh from Sheet"}
              </Button>
            ) : null}
            <Button data-testid="tests-new" className="bg-slate-900 hover:bg-slate-800" onClick={openNew}>
              <Plus className="w-4 h-4 mr-2" /> New Test
            </Button>
          </div>
        }
      />
      <div className="p-8 space-y-4">
        <div className="card-clinical p-4 grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2 relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input data-testid="tests-search" placeholder="Search test…" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger data-testid="tests-type-filter"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="All">All types</SelectItem>
              {TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div className="card-clinical overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full table-clinical" data-testid="tests-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Code</th>
                  <th>Type</th>
                  <th className="text-right">Price</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? <tr><td colSpan={5} className="text-center py-8 text-slate-500">Loading…</td></tr>
                  : data.length === 0 ? <tr><td colSpan={5} className="text-center py-8 text-slate-500">No tests</td></tr>
                  : data.map((t) => (
                    <tr key={t.id} data-testid={`tests-row-${t.id}`}>
                      <td className="font-medium text-slate-900">{t.name}</td>
                      <td className="mono text-xs text-slate-500">{t.code}</td>
                      <td><span className="pill pill-muted">{t.type}</span></td>
                      <td className="text-right tabular-nums font-semibold">{inr(t.price)}</td>
                      <td>
                        <div className="flex justify-end gap-1">
                          <Button size="icon" variant="ghost" data-testid={`tests-edit-${t.id}`} onClick={() => openEdit(t)}><Pencil className="w-4 h-4" /></Button>
                          <Button size="icon" variant="ghost" data-testid={`tests-delete-${t.id}`} onClick={() => remove(t)} className="text-rose-600 hover:text-rose-700 hover:bg-rose-50"><Trash2 className="w-4 h-4" /></Button>
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent data-testid="tests-dialog">
          <DialogHeader><DialogTitle>{editing ? "Edit Test" : "New Test"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <label className="block"><span className="text-xs font-semibold text-slate-600">Name</span>
              <Input data-testid="tests-form-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
            <label className="block"><span className="text-xs font-semibold text-slate-600">Code</span>
              <Input data-testid="tests-form-code" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} /></label>
            <label className="block"><span className="text-xs font-semibold text-slate-600">Type</span>
              <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v })}>
                <SelectTrigger data-testid="tests-form-type"><SelectValue /></SelectTrigger>
                <SelectContent>{TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </label>
            <label className="block"><span className="text-xs font-semibold text-slate-600">Price (₹)</span>
              <Input data-testid="tests-form-price" type="number" min="0" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button className="bg-slate-900 hover:bg-slate-800" data-testid="tests-form-save" onClick={save}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Layout>
  );
}
