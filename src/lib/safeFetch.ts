import { parseJsonBodySafe, type ParsedJsonResponse } from './domain';

export async function readJsonResponse<T>(res: Response): Promise<ParsedJsonResponse<T>> {
  let rawText = '';
  try {
    rawText = await res.text();
  } catch {
    return {
      ok: false,
      status: res.status,
      data: null,
      errorText: 'Could not read the server response. Please check your connection and try again.',
    };
  }
  return parseJsonBodySafe<T>(rawText, res.status, res.headers.get('content-type'));
}
