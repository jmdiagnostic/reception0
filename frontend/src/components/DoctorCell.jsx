import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { listDoctors, updateVisit } from "@/lib/api";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Command, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem } from "@/components/ui/command";
import { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from "@/components/ui/tooltip";
import { Pencil } from "lucide-react";
import { toast } from "sonner";

/**
 * DoctorCell — renders the visit's referring doctor with:
 *  1. Tooltip on "JMDC" explaining walk-in / in-house / RC-ineligible
 *  2. Inline "Change" pencil icon that opens a searchable doctor picker
 *     to retro-fit a specific self-referral (Dr Rahul Khade, FPA, etc.)
 */
export default function DoctorCell({ visitId, doctorName, onChanged }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const displayName = doctorName || "JMDC";
  const isJmdc = displayName === "JMDC";

  const { data: doctors = [] } = useQuery({
    queryKey: ["doctors-all"],
    queryFn: () => listDoctors(),
    enabled: open, // only fetch when popover opens
  });

  const change = async (name) => {
    if (!name || name === displayName) {
      setOpen(false);
      return;
    }
    setSaving(true);
    try {
      await updateVisit(visitId, { doctor_name: name });
      toast.success(`Doctor changed to ${name}`);
      qc.invalidateQueries({ queryKey: ["visits"] });
      qc.invalidateQueries({ queryKey: ["visit", visitId] });
      qc.invalidateQueries({ queryKey: ["eod"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      if (typeof onChanged === "function") onChanged(name);
      setOpen(false);
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Failed to change doctor");
    } finally {
      setSaving(false);
    }
  };

  const label = isJmdc ? (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span
            data-testid={`doctor-label-${visitId}`}
            className="inline-flex items-center gap-1 text-slate-600 font-medium underline decoration-dotted decoration-slate-300 underline-offset-2 cursor-help"
          >
            {displayName}
          </span>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-[220px] text-xs">
          In-house / walk-in / self-referral · <span className="font-semibold">RC not eligible</span>. Click the pencil to reclassify.
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  ) : (
    <span data-testid={`doctor-label-${visitId}`} className="text-slate-600">{displayName}</span>
  );

  return (
    <div className="inline-flex items-center gap-1.5 group">
      {label}
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            data-testid={`doctor-change-${visitId}`}
            title="Change referring doctor"
            className={`p-0.5 rounded hover:bg-slate-100 text-slate-400 hover:text-sky-700 transition-colors ${isJmdc ? "opacity-100" : "opacity-0 group-hover:opacity-100"} focus:opacity-100`}
          >
            <Pencil className="w-3 h-3" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-[300px] p-0" align="start">
          <Command>
            <CommandInput placeholder="Search doctor…" data-testid={`doctor-picker-search-${visitId}`} />
            <CommandList className="max-h-64">
              <CommandEmpty>No doctors found.</CommandEmpty>
              <CommandGroup heading="Doctors">
                {doctors.map((d) => (
                  <CommandItem
                    key={d.id}
                    value={d.name}
                    onSelect={() => change(d.name)}
                    data-testid={`doctor-picker-opt-${d.id}`}
                  >
                    <div className="flex items-center justify-between w-full gap-2">
                      <span className="text-sm text-slate-800">{d.name}</span>
                      {!d.rc_eligible ? (
                        <span className="text-[10px] uppercase tracking-wide text-slate-400 font-semibold">
                          No RC
                        </span>
                      ) : null}
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
            {saving ? <div className="text-xs text-slate-500 text-center py-2 border-t border-slate-100">Saving…</div> : null}
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}
