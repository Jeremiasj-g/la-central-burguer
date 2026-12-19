export const EVIDENCE_MARKER='\n\n---\n\n**Consultas verificadas por el servidor**';

export function isBusinessAudit(value:unknown):boolean {
  return Array.isArray(value)&&value[0]?.classification==='business-agent-v1';
}

export function isSyntheticAgentAudit(value:unknown):boolean {
  return Array.isArray(value)&&value[0]?.classification==='synthetic-agent-v2';
}
