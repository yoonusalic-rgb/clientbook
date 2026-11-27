export type ClientStatus = 'lead' | 'contacted' | 'proposal' | 'active' | 'lost';

export const STATUS_LIST: Array<{ value: ClientStatus; label: string }> = [
  { value: 'lead', label: 'Lead' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'proposal', label: 'Proposal' },
  { value: 'active', label: 'Active' },
  { value: 'lost', label: 'Lost' },
];

export type SortOption = 'followup' | 'recent' | 'name';

export interface Client {
  id: string;
  name: string;
  phone: string;
  company: string;
  service: string;
  /** Instagram handle without the leading @ */
  instagram: string;
  notes: string;
  discussed: string;
  nextStep: string;
  agenda: string;
  status: ClientStatus;
  /** YYYY-MM-DD, or '' when no follow-up is set */
  followUp: string;
  /** HH:MM (24h), or '' */
  followUpTime: string;
  createdAt: number;
  updatedAt: number;
}

export interface Profile {
  id: string;
  email: string;
  fullName: string;
  place: string;
  whatsapp: string;
}
