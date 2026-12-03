import React, { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { importCSV } from "@/lib/api";
import Layout, { PageHeader } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Upload, FileUp, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

export default function ImportCSV() {
  const nav = useNavigate();
  const [file, setFile] = useState(null);
  const [replaceAll, setReplaceAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const inputRef = useRef(null);

  const onDrop = (e) => {
    e.preventDefault();
    const f = e.dataTransfer.files?.[0];
    if (f) setFile(f);
  };

  const submit = async () => {
    if (!file) { toast.error("Choose a CSV file first"); return; }
    setBusy(true);
    setResult(null);
    try {
      const res = await importCSV(file, replaceAll);
      setResult(res);
      toast.success(`Imported ${res.inserted + res.updated} rows`);
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Import failed");
    } finally { setBusy(false); }
  };

  return (
    <Layout>
      <PageHeader
        title="Import Historical Data"
        subtitle="Upload your existing JM Diagnostic sheet CSV to bring all patients & visits into the app"
        testId="import-header"
      />
      <div className="p-8 max-w-3xl">
        <div className="card-clinical p-8 space-y-6">
          <div
            onDrop={onDrop}
            onDragOver={(e) => e.preventDefault()}
            onClick={() => inputRef.current?.click()}
            data-testid="import-dropzone"
            className={`border-2 border-dashed rounded-lg p-10 text-center cursor-pointer transition-colors ${file ? "border-emerald-400 bg-emerald-50/50" : "border-slate-300 hover:border-sky-400 hover:bg-sky-50/40"}`}
          >
            <FileUp className={`w-10 h-10 mx-auto ${file ? "text-emerald-600" : "text-slate-400"}`} />
            <div className="mt-3 text-sm font-semibold text-slate-800">
              {file ? file.name : "Drop your CSV here, or click to browse"}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {file ? `${(file.size / 1024 / 1024).toFixed(2)} MB` : "Accepts .csv files exported from Google Sheets"}
            </div>
            <input
              ref={inputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              data-testid="import-file-input"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </div>

          <label className="flex items-start gap-3 text-sm text-slate-700 border border-slate-200 rounded-md p-3">
            <input
              type="checkbox"
              data-testid="import-replace-all"
              checked={replaceAll}
              onChange={(e) => setReplaceAll(e.target.checked)}
              className="mt-1"
            />
            <div>
              <div className="font-semibold">Replace ALL existing visits with this file's rows</div>
              <div className="text-xs text-slate-500 mt-0.5">
                Leave unchecked to upsert by <span className="mono">patient_id</span> (recommended). Checking this will delete all visits first.
              </div>
            </div>
          </label>

          {replaceAll ? (
            <div className="flex items-start gap-2 p-3 rounded-md bg-rose-50 border border-rose-200 text-rose-900 text-sm">
              <AlertTriangle className="w-4 h-4 mt-0.5" />
              <div>All existing visits will be deleted before importing. This cannot be undone.</div>
            </div>
          ) : null}

          <div className="flex justify-end gap-2">
            <Button variant="outline" data-testid="import-cancel" onClick={() => { setFile(null); setResult(null); }}>Clear</Button>
            <Button data-testid="import-submit" onClick={submit} disabled={!file || busy} className="bg-slate-900 hover:bg-slate-800">
              <Upload className="w-4 h-4 mr-2" /> {busy ? "Importing…" : "Start Import"}
            </Button>
          </div>

          {result ? (
            <div className="border border-emerald-200 bg-emerald-50 rounded-md p-4" data-testid="import-result">
              <div className="text-sm font-bold text-emerald-900">Import complete</div>
              <div className="grid grid-cols-3 gap-3 mt-3 text-center">
                <Stat label="Parsed" value={result.parsed} />
                <Stat label="Inserted" value={result.inserted} />
                <Stat label="Updated" value={result.updated} />
              </div>
              <div className="mt-4 flex justify-end">
                <Button data-testid="import-view-visits" size="sm" onClick={() => nav("/visits")} className="bg-slate-900 hover:bg-slate-800">View Visits →</Button>
              </div>
            </div>
          ) : null}
        </div>

        <div className="mt-6 card-clinical p-6 text-sm text-slate-700 space-y-2">
          <div className="font-semibold text-slate-900">Expected columns (auto-detected)</div>
          <div className="text-xs text-slate-500">
            ID, Date (dd/mm/yyyy), Patient, Sex, Age, PatMobile, Patemail, DRNAME, Drmobile, Testselect (|-separated), TestandPrice (|-separated), TestTotal, Discount, GPay, Cash Given, Cash Balance, NextAppointment, Reason, Tentative RC, Total RC, X Ray report, USG Report, ECG Report, LMP, Known case of, Time, Seen, Advice, Staff, Status, Account, DOB, Next ANC, Next Con — plus per-category charges (Routine/Special/USG/X Ray/ECG/Card/Doppler/Con/HSG charges) &amp; RC columns.
          </div>
        </div>
      </div>
    </Layout>
  );
}

function Stat({ label, value }) {
  return (
    <div>
      <div className="metric-label">{label}</div>
      <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{value}</div>
    </div>
  );
}
