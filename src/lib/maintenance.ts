// Maintenance is a presentation gate, not a replacement for server authorization.
export function maintenanceExempt(path: string, search: Record<string, unknown>) {
  return path === '/admin' || (path === '/auth' && search['next'] === '/admin') || ['/confidentialitate', '/termeni', '/stergere-cont'].includes(path) || path.startsWith('/traducator/') || path.startsWith('/ex-ai/') || ['/cod', '/exai'].includes(path.replace(/\/+$/, '').toLowerCase());
}
