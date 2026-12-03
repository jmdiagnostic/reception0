import React, { useMemo, useState, useEffect } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Copy, Check, Maximize2, Minimize2, QrCode, MessageCircle, BadgeCheck } from "lucide-react";
import { toast } from "sonner";

const UPI_ID = "jmdcmain-1@okicici";
const UPI_PAYEE = "J M Diagnostic";

/** Build a spec-compliant UPI deep link (upi://pay?...). */
export function buildUpiLink({ amount = 0, note = "" } = {}) {
  const params = new URLSearchParams();
  params.set("pa", UPI_ID);
  params.set("pn", UPI_PAYEE);
  params.set("cu", "INR");
  const amt = Number(amount || 0);
  if (amt > 0) params.set("am", amt.toFixed(2));
  if (note) params.set("tn", note);
  return `upi://pay?${params.toString()}`;
}

/** Small pill button that opens the QR modal. */
export function GPayQRButton({
  amount = 0,
  note = "",
  patientName = "",
  patientMobile = "",
  label = "GPay QR",
  variant = "outline",
  size = "sm",
  testId = "gpay-qr-btn",
  className = "",
  onMarkPaid = null,
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        onClick={() => setOpen(true)}
        data-testid={testId}
        className={`border-emerald-200 text-emerald-700 hover:bg-emerald-50 ${className}`}
      >
        <QrCode className="w-4 h-4 mr-1.5" />
        {label}
      </Button>
      <GPayQRDialog
        open={open}
        onOpenChange={setOpen}
        amount={amount}
        note={note}
        patientName={patientName}
        patientMobile={patientMobile}
        onMarkPaid={onMarkPaid}
      />
    </>
  );
}

export function GPayQRDialog({
  open,
  onOpenChange,
  amount = 0,
  note = "",
  patientName = "",
  patientMobile = "",
  onMarkPaid = null,
}) {
  const [copied, setCopied] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [marking, setMarking] = useState(false);
  // Split payment state: default full amount to GPay, 0 to Cash
  const [gpayAmt, setGpayAmt] = useState(0);
  const [cashAmt, setCashAmt] = useState(0);

  // Round to whole ₹ to avoid floating-point residues showing up in the inputs
  const cleanAmount = Math.round(Number(amount || 0));

  useEffect(() => {
    if (open) {
      setGpayAmt(cleanAmount);
      setCashAmt(0);
    }
  }, [open, cleanAmount]);

  const targetTotal = cleanAmount;
  const enteredTotal = Number(gpayAmt || 0) + Number(cashAmt || 0);

  const onGpayChange = (v) => {
    const n = Math.max(0, Math.min(targetTotal, Math.round(Number(v || 0))));
    setGpayAmt(n);
    setCashAmt(Math.max(0, targetTotal - n));
  };
  const onCashChange = (v) => {
    const n = Math.max(0, Math.min(targetTotal, Math.round(Number(v || 0))));
    setCashAmt(n);
    setGpayAmt(Math.max(0, targetTotal - n));
  };

  const upiLink = useMemo(
    () => buildUpiLink({ amount: gpayAmt > 0 ? gpayAmt : cleanAmount, note }),
    [gpayAmt, cleanAmount, note]
  );
  const amt = cleanAmount;
  const displayNote = note || (patientName ? `Bill · ${patientName}` : "J M Diagnostic");

  const copyUpi = async () => {
    try {
      await navigator.clipboard.writeText(UPI_ID);
      setCopied(true);
      toast.success("UPI ID copied");
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Copy failed — long-press the ID to copy");
    }
  };

  const shareOnWhatsApp = () => {
    if (!patientMobile) {
      toast.error("Patient mobile missing — cannot open WhatsApp");
      return;
    }
    const mob = String(patientMobile).replace(/\D/g, "");
    const norm = mob.length === 10 ? "91" + mob : mob;
    const lines = [
      `Dear ${patientName || "Patient"},`,
      "",
      `Kindly pay via GPay / any UPI app to:`,
      `UPI ID: ${UPI_ID}`,
      `Name: ${UPI_PAYEE}`,
    ];
    if (amt > 0) lines.push(`Amount: ₹${amt.toFixed(0)}`);
    lines.push("");
    lines.push(`Tap the link to pay directly:`);
    lines.push(upiLink);
    lines.push("");
    lines.push("Team J M Diagnostic and Diabetes Centre");
    const text = encodeURIComponent(lines.join("\n"));
    window.open(`https://wa.me/${norm}?text=${text}`, "_blank", "noopener,noreferrer");
  };

  const qrSize = fullscreen ? 520 : 260;

  const canMarkPaid = typeof onMarkPaid === "function" && amt > 0;
  const splitValid = Math.abs(enteredTotal - targetTotal) < 0.01 && enteredTotal > 0;

  const doMarkPaid = async () => {
    if (!canMarkPaid) return;
    if (!splitValid) {
      toast.error(`GPay + Cash must equal ₹${targetTotal.toFixed(0)}`);
      return;
    }
    const gp = Number(gpayAmt || 0);
    const cs = Number(cashAmt || 0);
    const parts = [];
    if (gp > 0) parts.push(`₹${gp.toFixed(0)} GPay`);
    if (cs > 0) parts.push(`₹${cs.toFixed(0)} Cash`);
    if (!window.confirm(`Confirm ${parts.join(" + ")} received for ${patientName || "this visit"}?`)) return;
    setMarking(true);
    try {
      await onMarkPaid({ gpay: gp, cash: cs });
      toast.success(`Marked ${parts.join(" + ")} as received`);
      onOpenChange(false);
    } catch (e) {
      toast.error(e?.response?.data?.detail || e?.message || "Failed to mark paid");
    } finally {
      setMarking(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={fullscreen ? "sm:max-w-[720px]" : "sm:max-w-[480px]"}
        data-testid="gpay-qr-dialog"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <QrCode className="w-5 h-5 text-emerald-600" />
            GPay / UPI Payment
          </DialogTitle>
        </DialogHeader>

        <div className="flex flex-col items-center gap-4 pt-2">
          {amt > 0 ? (
            <div
              className="w-full text-center px-4 py-3 rounded-md bg-emerald-50 border border-emerald-100"
              data-testid="gpay-qr-amount"
            >
              <div className="text-xs uppercase tracking-wide text-emerald-700/70 font-semibold">
                Amount to pay
              </div>
              <div className="text-3xl font-bold text-emerald-800 tabular-nums">
                ₹{amt.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
              </div>
              {patientName ? (
                <div className="text-xs text-emerald-700/80 mt-1">{patientName}</div>
              ) : null}
            </div>
          ) : (
            <div className="w-full text-center text-sm text-slate-500">
              Any UPI app — GPay · PhonePe · Paytm · BHIM
            </div>
          )}

          <div
            className="p-4 bg-white border border-slate-200 rounded-lg shadow-sm"
            data-testid="gpay-qr-code"
          >
            <QRCodeSVG
              value={upiLink}
              size={qrSize}
              level="M"
              marginSize={2}
              imageSettings={undefined}
            />
          </div>

          <div className="w-full">
            <div className="text-[11px] uppercase tracking-wide text-slate-500 font-semibold mb-1">
              UPI ID
            </div>
            <div className="flex items-center gap-2">
              <code
                className="flex-1 text-sm font-mono bg-slate-50 border border-slate-200 rounded px-3 py-2 text-slate-800 select-all"
                data-testid="gpay-qr-upi-id"
              >
                {UPI_ID}
              </code>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={copyUpi}
                data-testid="gpay-qr-copy"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              </Button>
            </div>
            <div className="text-[11px] text-slate-500 mt-1.5">
              Payee: <strong>{UPI_PAYEE}</strong>
              {displayNote && amt > 0 ? <> · Note: <strong>{displayNote}</strong></> : null}
            </div>
          </div>

          <div className="flex items-center justify-between w-full gap-2 pt-2 border-t border-slate-100 mt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setFullscreen((f) => !f)}
              data-testid="gpay-qr-fullscreen"
            >
              {fullscreen ? (
                <><Minimize2 className="w-4 h-4 mr-1.5" /> Smaller</>
              ) : (
                <><Maximize2 className="w-4 h-4 mr-1.5" /> Show larger</>
              )}
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={shareOnWhatsApp}
              disabled={!patientMobile}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
              data-testid="gpay-qr-wa"
            >
              <MessageCircle className="w-4 h-4 mr-1.5" />
              Send on WhatsApp
            </Button>
          </div>

          {canMarkPaid ? (
            <div className="w-full space-y-3 pt-3 border-t border-slate-100" data-testid="gpay-qr-mark-block">
              <div className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                Record payment received
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <div className="text-[11px] text-slate-500 mb-1 font-medium">GPay ₹</div>
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    value={gpayAmt}
                    onChange={(e) => onGpayChange(e.target.value)}
                    className="tabular-nums text-right font-semibold"
                    data-testid="gpay-qr-split-gpay"
                  />
                </label>
                <label className="block">
                  <div className="text-[11px] text-slate-500 mb-1 font-medium">Cash ₹</div>
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    value={cashAmt}
                    onChange={(e) => onCashChange(e.target.value)}
                    className="tabular-nums text-right font-semibold"
                    data-testid="gpay-qr-split-cash"
                  />
                </label>
              </div>
              <div
                className={`flex items-center justify-between text-xs px-2 ${splitValid ? "text-emerald-700" : "text-rose-600"}`}
                data-testid="gpay-qr-split-status"
              >
                <span>Total to collect: <strong className="tabular-nums">₹{targetTotal.toFixed(0)}</strong></span>
                <span>
                  Entered: <strong className="tabular-nums">₹{enteredTotal.toFixed(0)}</strong>
                  {splitValid ? " ✓" : ""}
                </span>
              </div>
              <Button
                type="button"
                onClick={doMarkPaid}
                disabled={marking || !splitValid}
                data-testid="gpay-qr-mark-paid"
                className="w-full bg-sky-700 hover:bg-sky-800 text-white h-11 text-sm font-semibold disabled:opacity-50"
              >
                <BadgeCheck className="w-5 h-5 mr-2" />
                {marking
                  ? "Recording…"
                  : (gpayAmt > 0 && cashAmt > 0)
                    ? `Confirm ₹${gpayAmt.toFixed(0)} GPay + ₹${cashAmt.toFixed(0)} Cash Received`
                    : cashAmt > 0
                      ? `Confirm ₹${cashAmt.toFixed(0)} Cash Received`
                      : `Confirm ₹${gpayAmt.toFixed(0)} GPay Received`}
              </Button>
            </div>
          ) : null}

          <div className="text-[11px] text-slate-400 text-center">
            Patient scans this QR with any UPI-enabled app to pay directly.
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
