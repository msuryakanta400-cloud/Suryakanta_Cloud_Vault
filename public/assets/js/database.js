// Browser-side access to Supabase data. It only ever goes through the protected backend.
import { api } from './api.js';
export const getOverview = () => api('admin/overview');
export const getAudit = () => api('admin/audit');
export const saveSettings = (publicPreview) => api('admin/settings', { method: 'POST', body: { publicPreview } });
export const getRecords = (params) => api(`records?${new URLSearchParams(params)}`);
export const getRecord = (id) => api(`records/${Number(id)}`);
export const exportUrl = (params) => `/api/records/export?${new URLSearchParams(params)}`;
