import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { listDoctors, createDoctor, updateDoctor, deleteDoctor } from "@/lib/api";
import Layout, { PageHeader } from "@/components/Layout";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Plus, Pencil, Trash2, Search, Phone } from "lucide-react";
import { toast } from "sonner";

export default function Doctors() {
  const [q, setQ] = useState("");
  const { data = [], isLoading, refetch } = useQuery({
    queryKey: ["doctors", q],
    queryFn: () => listDoctors(q ? { q } : {}),
    keepPreviousData: true,
  });

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: "", mobile: "", rc_eligible: true, rc_percent: 30 });

  const openNew = () => { setEditing(null); setForm({ name: "", mobile: "", rc_eligible: true, rc_percent: 30 }); setOpen(true); };
  const openEdit = (d) => { setEditing(d); setForm({ name: d.name, mobile: d.mobile || "", rc_eligible: d.rc_eligible, rc_percent: d.rc_percent || 30 }); setOpen(true); };

  const save = async () => {
    if (!form.name) { toast.error("Name required"); return; }
    try {
      if (editing) await updateDoctor(editing.id, { ...form, rc_percent: Number(form.rc_percent) });
      else await createDoctor({ ...form, rc_percent: Number(form.rc_percent) });
      toast.success("Saved");
      setOpen(false); refetch();
    } catch (e) { toast.error("Save failed"); }
  };

  const remove = async (d) => {
    if (!window.confirm(`Delete ${d.name}?`)) return;
    try { await deleteDoctor(d.id); toast.success("Deleted"); refetch(); }
    catch { toast.error("Delete failed"); }
  };

  return (
    <Layout>
      <PageHeader
        title="Referring Doctors"
        subtitle="Manage referral network, mobiles & RC eligibility"
        testId="doctors-header"
        right={
          <Button data-testid="doctors-new" className="bg-slate-900 hover:bg-slate-800" onClick={openNew}>
            <Plus className="w-4 h-4 mr-2" /> New Doctor
          </Button>
        }
      />
      <div className="p-8 space-y-4">
        <div className="card-clinical p-4">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input data-testid="doctors-search" placeholder="Search doctor…" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>

        <div className="card-clinical overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full table-clinical" data-testid="doctors-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Mobile</th>
                  <th>RC Eligible</th>
                  <th>RC %</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? <tr><td colSpan={5} className="text-center py-8 text-slate-500">Loading…</td></tr>
                  : data.length === 0 ? <tr><td colSpan={5} className="text-center py-8 text-slate-500">No doctors</td></tr>
                  : data.map((d) => (
                    <tr key={d.id} data-testid={`doctors-row-${d.id}`}>
                      <td className="font-medium text-slate-900">{d.name}</td>
                      <td className="text-slate-600 flex items-center gap-1"><Phone className="w-3.5 h-3.5 text-slate-400" />{d.mobile || "—"}</td>
                      <td>
                        {d.rc_eligible
                          ? <span className="pill pill-completed">Eligible</span>
                          : <span className="pill pill-muted">Not eligible</span>}
                      </td>
                      <td className="tabular-nums text-slate-700">{d.rc_percent || 0}%</td>
                      <td>
                        <div className="flex justify-end gap-1">
                          <Button size="icon" variant="ghost" data-testid={`doctors-edit-${d.id}`} onClick={() => openEdit(d)}><Pencil className="w-4 h-4" /></Button>
                          <Button size="icon" variant="ghost" data-testid={`doctors-delete-${d.id}`} onClick={() => remove(d)} className="text-rose-600 hover:text-rose-700 hover:bg-rose-50"><Trash2 className="w-4 h-4" /></Button>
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
        <DialogContent data-testid="doctors-dialog">
          <DialogHeader><DialogTitle>{editing ? "Edit Doctor" : "New Doctor"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <label className="block"><span className="text-xs font-semibold text-slate-600">Name</span>
              <Input data-testid="doctors-form-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
            <label className="block"><span className="text-xs font-semibold text-slate-600">Mobile</span>
              <Input data-testid="doctors-form-mobile" value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} /></label>
            <div className="flex items-center justify-between border border-slate-200 rounded-md p-3">
              <div>
                <div className="text-sm font-semibold text-slate-800">RC Eligible</div>
                <div className="text-xs text-slate-500">Include in revenue commission calculation</div>
              </div>
              <Switch data-testid="doctors-form-rc-toggle" checked={form.rc_eligible} onCheckedChange={(v) => setForm({ ...form, rc_eligible: v })} />
            </div>
            <label className="block"><span className="text-xs font-semibold text-slate-600">RC %</span>
              <Input data-testid="doctors-form-rc-percent" type="number" min="0" max="100" value={form.rc_percent} onChange={(e) => setForm({ ...form, rc_percent: e.target.value })} /></label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button data-testid="doctors-form-save" className="bg-slate-900 hover:bg-slate-800" onClick={save}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Layout>
  );
}
