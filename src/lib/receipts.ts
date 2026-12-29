import { createClient } from '@/lib/supabase/client';

/**
 * Upload a receipt image to Supabase Storage
 * Returns its stable, group-prefixed object path
 */
export async function uploadReceipt(
  file: File,
  groupId: string,
  expenseId: string
): Promise<string> {
  const supabase = createClient();

  // Generate unique filename
  const ext = file.name.split('.').pop() || 'jpg';
  const filename = `${groupId}/${expenseId}_${Date.now()}.${ext}`;

  const { data, error } = await supabase.storage
    .from('receipts')
    .upload(filename, file, {
      cacheControl: '3600',
      upsert: false,
    });

  if (error) throw error;

  return data.path;
}
