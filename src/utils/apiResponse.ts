export async function parseApiJsonResponse<T = Record<string, unknown>>(
  res: Response,
  fallbackError: string,
): Promise<T> {
  const rawText = await res.text();
  let payload: unknown = null;

  if (rawText.trim()) {
    try {
      payload = JSON.parse(rawText);
    } catch {
      const lower = rawText.toLowerCase();
      if (res.status === 504 || lower.includes('timeout') || lower.includes('timed out')) {
        throw new Error(
          'Permintaan AI melewati batas waktu server (timeout). Coba generate per bagian atau kurangi jumlah item, lalu coba lagi.',
        );
      }
      if (res.status === 413 || lower.includes('payload too large')) {
        throw new Error('Data yang dikirim terlalu besar. Kurangi isi catatan lalu coba lagi.');
      }
      throw new Error(
        `Server AI mengalami kendala sementara (HTTP ${res.status}). Silakan coba lagi beberapa saat, atau periksa log fungsi Vercel dan GEMINI_API_KEY di pengaturan hosting.`,
      );
    }
  }

  if (!res.ok) {
    const serverMsg =
      payload && typeof payload === 'object' && typeof (payload as { error?: unknown }).error === 'string'
        ? (payload as { error: string }).error.trim()
        : '';
    throw new Error(serverMsg || `${fallbackError} (HTTP ${res.status})`);
  }

  return (payload ?? {}) as T;
}
