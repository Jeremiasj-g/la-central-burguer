import 'server-only';

export function businessAgentRequested() {
  return process.env.ASSISTANT_BUSINESS_AGENT_ENABLED === 'true';
}

/** No fallback to the prototype key. Operator must verify billing and data terms. */
export function approvedBusinessKey(isDevProject: boolean) {
  const key = process.env.ASSISTANT_BUSINESS_GOOGLE_API_KEY?.trim();
  return process.env.NODE_ENV === 'development' && isDevProject && businessAgentRequested()
    && process.env.ASSISTANT_BUSINESS_DATA_APPROVED === 'true'
    && key && key !== process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ? key : undefined;
}

export function syntheticAgentRequested(){
  return process.env.NODE_ENV==='development'&&process.env.ASSISTANT_SYNTHETIC_AGENT_ENABLED==='true'&&!businessAgentRequested();
}
