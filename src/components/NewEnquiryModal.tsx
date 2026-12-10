import React, { useState } from 'react';
import { X } from 'lucide-react';
import {
  CompanyTenant,
  CompanyUser,
  Lead,
  LeadSource,
  Vehicle,
} from '../types';
import { createId, formatCompactPrice } from '../utils/formatters';

interface NewEnquiryModalProps {
  open: boolean;
  onClose: () => void;
  company: CompanyTenant;
  currentUser: CompanyUser;
  salesTeam: CompanyUser[];
  vehicles: Vehicle[];
  onCreateLead: (lead: Lead) => void;
}

const BUDGET_PRESETS = [
  { label: '₹6L – ₹10L', min: 600000, max: 1000000 },
  { label: '₹10L – ₹16L', min: 1000000, max: 1600000 },
  { label: '₹16L – ₹25L', min: 1600000, max: 2500000 },
  { label: '₹25L – ₹40L', min: 2500000, max: 4000000 },
];

export function NewEnquiryModal({
  open,
  onClose,
  company,
  currentUser,
  salesTeam,
  vehicles,
  onCreateLead,
}: NewEnquiryModalProps) {
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState(company.city);
  const [budgetMin, setBudgetMin] = useState(1000000);
  const [budgetMax, setBudgetMax] = useState(1600000);
  const [interestedVehicleId, setInterestedVehicleId] = useState(vehicles[0]?.id ?? '');
  const [source, setSource] = useState<LeadSource>('Showroom Walk-in');
  const [assignedToUserId, setAssignedToUserId] = useState(
    currentUser.role === 'salesperson'
      ? currentUser.id
      : salesTeam.find((u) => u.role === 'salesperson')?.id ?? currentUser.id
  );
  const [nextFollowUpAt, setNextFollowUpAt] = useState(() => {
    const d = new Date(Date.now() + 2 * 3600 * 1000);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  });
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !phone.trim()) {
      setError('Customer name and WhatsApp / mobile number are required.');
      return;
    }

    const selectedVehicle = vehicles.find((v) => v.id === interestedVehicleId);
    const nowIso = new Date().toISOString();

    const newLead: Lead = {
      id: createId('lead'),
      companyId: company.id,
      customerName: customerName.trim(),
      phone: phone.trim(),
      email: email.trim() || undefined,
      city: city.trim() || company.city,
      budgetMin,
      budgetMax,
      preferredBodyType: selectedVehicle?.bodyType,
      preferredFuel: selectedVehicle?.fuelType,
      interestedVehicleId: interestedVehicleId || undefined,
      stage: 'New Enquiry',
      source,
      assignedToUserId,
      nextFollowUpAt: new Date(nextFollowUpAt).toISOString(),
      notes: notes.trim() || 'Showroom enquiry logged.',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    onCreateLead(newLead);
    setCustomerName('');
    setPhone('');
    setEmail('');
    setNotes('');
    setError('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="New Showroom Enquiry"
    >
      <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden">
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 rounded-full mx-auto mt-3" />

        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">New Showroom Enquiry</h2>
            <p className="text-xs text-slate-500">{company.name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Customer Name *
              </label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Full name"
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm min-h-[44px]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Phone / WhatsApp *
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98XXX XXXXX"
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-mono min-h-[44px]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Email (Optional)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="customer@email.com"
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm min-h-[44px]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                City / Location
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm min-h-[44px]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Customer Budget Range ({formatCompactPrice(budgetMin, company.currency)} –{' '}
              {formatCompactPrice(budgetMax, company.currency)})
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {BUDGET_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setBudgetMin(preset.min);
                    setBudgetMax(preset.max);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors min-h-[34px] ${
                    budgetMin === preset.min && budgetMax === preset.max
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                value={budgetMin}
                onChange={(e) => setBudgetMin(Math.max(0, Number(e.target.value)))}
                step={50000}
                placeholder="Min budget"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono tabular-nums min-h-[42px]"
              />
              <input
                type="number"
                value={budgetMax}
                onChange={(e) => setBudgetMax(Math.max(0, Number(e.target.value)))}
                step={50000}
                placeholder="Max budget"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono tabular-nums min-h-[42px]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Interested Model
              </label>
              <select
                value={interestedVehicleId}
                onChange={(e) => setInterestedVehicleId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm bg-white min-h-[44px]"
              >
                <option value="">Undecided / Browse All</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.brand} {v.model} ({v.variant})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Enquiry Source
              </label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value as LeadSource)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm bg-white min-h-[44px]"
              >
                <option value="Showroom Walk-in">Showroom Walk-in</option>
                <option value="Phone Call">Phone Call</option>
                <option value="Website">Website</option>
                <option value="WhatsApp Campaign">WhatsApp Campaign</option>
                <option value="Referral">Referral</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Assigned Sales Executive
              </label>
              <select
                value={assignedToUserId}
                onChange={(e) => setAssignedToUserId(e.target.value)}
                disabled={currentUser.role === 'salesperson'}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm bg-white min-h-[44px] disabled:bg-slate-50"
              >
                {salesTeam
                  .filter((u) => u.active)
                  .map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.designation})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                First Follow-up Schedule
              </label>
              <input
                type="datetime-local"
                value={nextFollowUpAt}
                onChange={(e) => setNextFollowUpAt(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm min-h-[44px]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Customer Requirements & Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Preferred variant, trade-in vehicle, test drive request..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div className="pt-2 flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 px-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 min-h-[48px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 py-3 px-4 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 min-h-[48px]"
            >
              Save Enquiry
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
