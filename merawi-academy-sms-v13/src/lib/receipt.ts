import { getSettings, type Row } from './admin';
import { ethDate } from './ethDate';
import { SCHOOL_NAME } from './brand';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const money = (v: unknown) => Number(v ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export interface ReceiptInput {
  payment: Row;
  fee?: Row | null;
  studentName: string;
  className: string;
  /** Total billed / paid for this student so the receipt shows the remaining balance. */
  billed?: number;
  paidTotal?: number;
}

/** Opens a printable, school-branded payment receipt in a new tab. */
export async function printReceipt(r: ReceiptInput): Promise<void> {
  let s: Row = {};
  try { s = await getSettings(); } catch { /* receipt still prints without school details */ }
  const balance = r.billed !== undefined && r.paidTotal !== undefined ? r.billed - r.paidTotal : null;
  const html = `<!doctype html><meta charset="utf-8"><title>Receipt ${esc(r.payment.receipt_no)}</title>
<style>
 body{font-family:system-ui,sans-serif;max-width:460px;margin:32px auto;color:#0f172a}
 .head{text-align:center;border-bottom:2px solid #0d9488;padding-bottom:12px;margin-bottom:16px}
 .head h1{margin:0;font-size:20px;color:#0f766e}.head p{margin:2px 0;color:#64748b;font-size:12px}
 h2{margin:0 0 2px;font-size:16px}.no{color:#64748b;margin:0 0 14px;font-size:13px}
 table{width:100%;font-size:14px;line-height:2;border-collapse:collapse}
 td{border-bottom:1px solid #f1f5f9}.tot td{font-weight:700;border-top:2px solid #0f172a;border-bottom:0}
 .stamp{display:inline-block;margin-top:14px;border:2px solid #059669;color:#059669;padding:2px 12px;border-radius:6px;font-weight:700;transform:rotate(-4deg)}
 .sign{display:flex;justify-content:space-between;margin-top:40px;font-size:12px;color:#64748b}
 .sign div{border-top:1px solid #94a3b8;padding-top:4px;width:44%;text-align:center}
 @media print{body{margin:0}}
</style>
<div class="head"><img src="${location.origin}/logo-mark.svg" alt="" style="height:56px;margin-bottom:4px"><h1>${esc(!s.school_name || s.school_name === 'My School' ? SCHOOL_NAME : s.school_name)}</h1><p>${esc(s.address ?? '')} ${s.phone ? '· ' + esc(s.phone) : ''}</p></div>
<h2>Payment Receipt</h2><p class="no">No. ${esc(r.payment.receipt_no)}</p>
<table>
<tr><td>Student</td><td align="right">${esc(r.studentName)}</td></tr>
<tr><td>Class</td><td align="right">${esc(r.className)}</td></tr>
<tr><td>For</td><td align="right">${esc(r.fee?.title ?? 'School fees')}${r.fee?.term ? ' · ' + esc(r.fee.term) : ''}</td></tr>
${r.payment.paid_for_month ? `<tr><td>Month paid for</td><td align="right">${esc(r.payment.paid_for_month)}${r.payment.academic_year ? ' · Academic year ' + esc(r.payment.academic_year) : ''}</td></tr>` : ''}
<tr><td>Date paid</td><td align="right">${esc(ethDate(r.payment.paid_at))} <span style="color:#64748b;font-size:12px">(${esc(r.payment.paid_at)})</span></td></tr>
<tr><td>Method</td><td align="right">${esc(r.payment.method)}</td></tr>
${r.payment.note ? `<tr><td>Note</td><td align="right">${esc(r.payment.note)}</td></tr>` : ''}
<tr class="tot"><td>Amount paid</td><td align="right">${esc(money(r.payment.amount))}</td></tr>
${balance !== null ? `<tr><td>Remaining balance</td><td align="right">${esc(money(balance))}</td></tr>` : ''}
</table>
<span class="stamp">VERIFIED · PAID</span>
<div class="sign"><div>Cashier</div><div>School stamp</div></div>
<script>window.onload=()=>window.print()</script>`;
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  window.open(url, '_blank');
}

export interface PayslipInput {
  name: string; position: string; monthLabel: string;
  base: number; allowances: number; deductions: number; paid: boolean;
}

/** Opens a printable salary slip for one month. */
export async function printPayslip(p: PayslipInput): Promise<void> {
  let s: Row = {};
  try { s = await getSettings(); } catch { /* still prints without school details */ }
  const net = p.base + p.allowances - p.deductions;
  const html = `<!doctype html><meta charset="utf-8"><title>Payslip ${esc(p.monthLabel)}</title>
<style>
 body{font-family:system-ui,sans-serif;max-width:460px;margin:32px auto;color:#0f172a}
 .head{text-align:center;border-bottom:2px solid #0d9488;padding-bottom:12px;margin-bottom:16px}
 .head h1{margin:0;font-size:20px;color:#0f766e}.head p{margin:2px 0;color:#64748b;font-size:12px}
 h2{margin:0 0 14px;font-size:16px}
 table{width:100%;font-size:14px;line-height:2;border-collapse:collapse}
 td{border-bottom:1px solid #f1f5f9}.tot td{font-weight:700;border-top:2px solid #0f172a;border-bottom:0}
 .stamp{display:inline-block;margin-top:14px;border:2px solid ${p.paid ? '#059669' : '#d97706'};color:${p.paid ? '#059669' : '#d97706'};padding:2px 12px;border-radius:6px;font-weight:700}
 .sign{display:flex;justify-content:space-between;margin-top:40px;font-size:12px;color:#64748b}
 .sign div{border-top:1px solid #94a3b8;padding-top:4px;width:44%;text-align:center}
 @media print{body{margin:0}}
</style>
<div class="head"><img src="${location.origin}/logo-mark.svg" alt="" style="height:56px;margin-bottom:4px"><h1>${esc(!s.school_name || s.school_name === 'My School' ? SCHOOL_NAME : s.school_name)}</h1><p>${esc(s.address ?? '')} ${s.phone ? '· ' + esc(s.phone) : ''}</p></div>
<h2>Salary slip · ${esc(p.monthLabel)}</h2>
<table>
<tr><td>Name</td><td align="right">${esc(p.name)}</td></tr>
${p.position ? `<tr><td>Position</td><td align="right">${esc(p.position)}</td></tr>` : ''}
<tr><td>Base salary</td><td align="right">${esc(money(p.base))}</td></tr>
<tr><td>Allowances</td><td align="right">${esc(money(p.allowances))}</td></tr>
<tr><td>Deductions</td><td align="right">- ${esc(money(p.deductions))}</td></tr>
<tr class="tot"><td>Net pay</td><td align="right">${esc(money(net))}</td></tr>
</table>
<span class="stamp">${p.paid ? 'PAID' : 'NOT YET PAID'}</span>
<div class="sign"><div>Accountant</div><div>School stamp</div></div>
<script>window.onload=()=>window.print()</script>`;
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  window.open(url, '_blank');
}
