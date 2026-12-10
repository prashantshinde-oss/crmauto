import React, { useState } from 'react';
import {
  CalendarClock,
  FileText,
  MessageCircle,
  Phone,
  X,
} from 'lucide-react';
import {
  CompanyTenant,
  CompanyUser,
  FollowUpChannel,
  FollowUpLog,
  FollowUpOutcome,
  Lead,
  LeadStage,
  Quotation,
  Vehicle,
} from '../types';
import {
  createId,
  formatCompactPrice,
  formatCurrency,
  formatDateTime,
  normalizePhoneForWhatsApp,
} from '../utils/formatters';

interface LeadDetailSheetProps {
  lead: Lead | null;
  onClose: () => void;
  company: CompanyTenant;
  currentUser: CompanyUser;
  users: CompanyUser[];
  vehicles: Vehicle[];
  followUps: FollowUpLog[];
  quotations: Quotation[];
  onUpdateStage: (leadId: string, stage: LeadStage) => void;
  onLogFollowUp: (log: FollowUpLog, nextFollowUpAt: string) => void;
  onOpenQuoteForLead: (lead: Lead) => void;
}

const STAGES: LeadStage[] = [
  'New Enquiry',
  'Test Drive',
  'Quote Sent',
  'Negotiation',
  'Booked',
  'Lost',
];

export function LeadDetailSheet({
  lead,
  onClose,
  company,
  currentUser,
  users,
  vehicles,
  followUps,
  quotations,
  onUpdateStage,
  onLogFollowUp,
  onOpenQuoteForLead,
}: LeadDetailSheetProps) {
  const [channel, setChannel] = useState<FollowUpChannel>('Call');
  const [outcome, setOutcome] = useState<FollowUpOutcome>('Connected - Interested');
  const [followUpNotes, setFollowUpNotes] = useState('');
  const [nextFollowUpAt, setNextFollowUpAt] = useState(() => {
    const d = new Date(Date.now() + 24 * 3600 * 1000);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  });

  if (!lead) return null;

  const assignedUser = users.find((u) => u.id === lead.assignedToUserId);
  const vehicle = vehicles.find((v) => v.id === lead.interestedVehicleId);
  const leadFollowUps = followUps
    .filter((f) => f.leadId === lead.id)
    .sort((a, b) => new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime());
  const leadQuotes = quotations.filter((q) => q.leadId === lead.id);

  const handleLogSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nowIso = new Date().toISOString();
    const log: FollowUpLog = {
      id: createId('fu'),
      companyId: company.id,
      leadId: lead.id,
      userId: currentUser.id,
      scheduledAt: nowIso,
      completedAt: nowIso,
      channel,
      outcome,
      notes: followUpNotes.trim() || `${channel} logged (${outcome}).`,
      status: 'completed',
    };
    onLogFollowUp(log, new Date(nextFollowUpAt).toISOString());
    setFollowUpNotes('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-slate-900/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`Enquiry details for ${lead.customerName}`}
    >
      <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-none sm:rounded-l-2xl border-l border-slate-200 max-h-[92vh] sm:max-h-screen flex flex-col overflow-hidden">
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 rounded-full mx-auto mt-3" />

        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900 truncate">{lead.customerName}</h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {lead.phone} · {lead.city || company.city} · {lead.source}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close customer drawer"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* Quick Contact & Budget Summary */}
          <div className="grid grid-cols-2 gap-3">
            <a
              href={`tel:${lead.phone.replace(/\s+/g, '')}`}
              className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-slate-200 text-sm font-medium text-slate-800 hover:bg-slate-50 min-h-[44px]"
            >
              <Phone className="h-4 w-4 text-slate-600" />
              Call Customer
            </a>
            <a
              href={`https://wa.me/${normalizePhoneForWhatsApp(lead.phone)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border border-emerald-200 bg-emerald-50 text-sm font-medium text-emerald-800 hover:bg-emerald-100 min-h-[44px]"
            >
              <MessageCircle className="h-4 w-4 text-emerald-700" />
              WhatsApp Chat
            </a>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Customer Budget</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {formatCompactPrice(lead.budgetMin, company.currency)} –{' '}
                {formatCompactPrice(lead.budgetMax, company.currency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Interested Model</span>
              <span className="font-medium text-slate-900">
                {vehicle ? `${vehicle.brand} ${vehicle.model}` : lead.preferredBodyType || 'Open'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Sales Advisor</span>
              <span className="font-medium text-slate-900">{assignedUser?.name ?? 'Unassigned'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Next Follow-up</span>
              <span className="font-mono text-xs text-slate-800 tabular-nums">
                {formatDateTime(lead.nextFollowUpAt)}
              </span>
            </div>
            {lead.notes && (
              <p className="pt-2 border-t border-slate-200 text-xs text-slate-600">
                {lead.notes}
              </p>
            )}
          </div>

          {/* Pipeline Stage Selector */}
          <div>
            <h3 className="text-xs font-semibold text-slate-700 mb-2">Pipeline Stage</h3>
            <div className="grid grid-cols-3 gap-1.5">
              {STAGES.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => onUpdateStage(lead.id, st)}
                  className={`px-2.5 py-2 rounded-lg text-xs font-medium transition-colors min-h-[40px] ${
                    lead.stage === st
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {/* Log Follow-up Form */}
          <form onSubmit={handleLogSubmit} className="border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <CalendarClock className="h-4 w-4 text-slate-600" />
              Log Interaction & Schedule Next Follow-up
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Channel</label>
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as FollowUpChannel)}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs bg-white min-h-[40px]"
                >
                  <option value="Call">Phone Call</option>
                  <option value="WhatsApp">WhatsApp</option>
                  <option value="Showroom Visit">Showroom Visit</option>
                  <option value="Test Drive">Test Drive</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Outcome</label>
                <select
                  value={outcome}
                  onChange={(e) => setOutcome(e.target.value as FollowUpOutcome)}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs bg-white min-h-[40px]"
                >
                  <option value="Connected - Interested">Connected - Interested</option>
                  <option value="Test Drive Scheduled">Test Drive Scheduled</option>
                  <option value="Quotation Requested">Quotation Requested</option>
                  <option value="Showroom Visit Done">Showroom Visit Done</option>
                  <option value="Budget Discussion">Budget Discussion</option>
                  <option value="Call Not Answered">Call Not Answered</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Next Follow-up Date & Time</label>
              <input
                type="datetime-local"
                value={nextFollowUpAt}
                onChange={(e) => setNextFollowUpAt(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs min-h-[40px]"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">Discussion Notes</label>
              <textarea
                rows={2}
                value={followUpNotes}
                onChange={(e) => setFollowUpNotes(e.target.value)}
                placeholder="Summary of customer feedback or next action..."
                className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 min-h-[44px]"
            >
              Save Follow-up Log
            </button>
          </form>

          {/* Quotations Issued to Lead */}
          {leadQuotes.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-700">
                Quotations Sent ({leadQuotes.length})
              </h3>
              <div className="space-y-2">
                {leadQuotes.map((q) => (
                  <div
                    key={q.id}
                    className="border border-slate-200 rounded-xl p-3 flex items-center justify-between text-xs"
                  >
                    <div>
                      <span className="font-semibold text-slate-900 block">
                        {q.vehicleName} · {q.variant}
                      </span>
                      <span className="text-slate-500 font-mono">
                        {q.quotationNumber} · {formatDateTime(q.createdAt)}
                      </span>
                    </div>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      {formatCurrency(q.onRoadPrice, company.currency)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Follow-up History */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-700">
              Follow-up History ({leadFollowUps.length})
            </h3>
            {leadFollowUps.length === 0 ? (
              <p className="text-xs text-slate-500">No follow-up interactions logged yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                {leadFollowUps.map((f) => (
                  <div key={f.id} className="p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">
                        {f.channel} {f.outcome ? `· ${f.outcome}` : ''}
                      </span>
                      <span className="text-slate-500 font-mono tabular-nums">
                        {formatDateTime(f.completedAt ?? f.scheduledAt)}
                      </span>
                    </div>
                    <p className="text-slate-600">{f.notes}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Bottom Action */}
        <div className="p-4 border-t border-slate-200 bg-white">
          <button
            type="button"
            onClick={() => onOpenQuoteForLead(lead)}
            className="w-full py-3 px-4 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 inline-flex items-center justify-center gap-2 min-h-[48px]"
          >
            <FileText className="h-4 w-4" />
            Create Budget Quote & Share PDF on WhatsApp
          </button>
        </div>
      </div>
    </div>
  );
}
