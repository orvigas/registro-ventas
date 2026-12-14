import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB por archivo
const RETENTION_DAYS = 30;
const BUCKET = 'audit-logs';

Deno.serve(async (_req) => {
  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const sb = createClient(supabaseUrl, serviceKey);

    // Asegura que exista el bucket privado para archivos de logs
    await sb.storage.createBucket(BUCKET, { public: false }).catch(() => {});

    const cutoff = new Date(Date.now() - RETENTION_DAYS * 86400_000).toISOString();
    const { data: rows, error } = await sb
      .from('audit_logs')
      .select('*')
      .lt('created_at', cutoff)
      .order('created_at', { ascending: true })
      .limit(5000);

    if (error) throw error;
    if (!rows || rows.length === 0) {
      return new Response(JSON.stringify({ ok: true, archived: 0, files: [] }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Agrupa por fecha (YYYY-MM-DD)
    const byDate = new Map<string, typeof rows>();
    for (const r of rows) {
      const day = String(r.created_at).slice(0, 10);
      if (!byDate.has(day)) byDate.set(day, []);
      byDate.get(day)!.push(r);
    }

    const uploadedFiles: string[] = [];
    const encoder = new TextEncoder();

    for (const [day, dayRows] of byDate.entries()) {
      let part = 1;
      let chunk = '';
      let chunkBytes = 0;

      for (const row of dayRows) {
        const line = `${JSON.stringify(row)}\n`;
        const lineBytes = encoder.encode(line).length;
        if (chunkBytes + lineBytes > MAX_BYTES && chunk.length > 0) {
          const path = `${day}_part${part}.jsonl`;
          await sb.storage.from(BUCKET).upload(path, chunk, { contentType: 'application/x-ndjson', upsert: true });
          uploadedFiles.push(path);
          part += 1;
          chunk = '';
          chunkBytes = 0;
        }
        chunk += line;
        chunkBytes += lineBytes;
      }

      if (chunk.length > 0) {
        const path = `${day}_part${part}.jsonl`;
        await sb.storage.from(BUCKET).upload(path, chunk, { contentType: 'application/x-ndjson', upsert: true });
        uploadedFiles.push(path);
      }
    }

    // Purga registros ya respaldados (> 30 días)
    const ids = rows.map((r) => r.id);
    const { error: delErr } = await sb.from('audit_logs').delete().in('id', ids);
    if (delErr) throw delErr;

    return new Response(JSON.stringify({ ok: true, archived: ids.length, files: uploadedFiles }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
});
