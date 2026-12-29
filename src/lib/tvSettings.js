export const DEFAULT_TV_PROGRAMME_COUNT = 5;
export const MAX_TV_PROGRAMME_COUNT = 20;
export function validTvProgrammeCount(value) {
  return Number.isInteger(value) && value >= 1 && value <= MAX_TV_PROGRAMME_COUNT;
}
export async function fetchTvProgrammeCount(client, { signal } = {}) {
  if (!client) throw new Error('Could not load Live TV settings.');
  let query = client.from('tv_settings').select('programme_count').eq('singleton', true);
  if (signal) query = query.abortSignal(signal);
  const { data, error } = await query.maybeSingle();
  if (error || !validTvProgrammeCount(data?.programme_count)) throw new Error('Could not load Live TV settings.');
  return data.programme_count;
}
