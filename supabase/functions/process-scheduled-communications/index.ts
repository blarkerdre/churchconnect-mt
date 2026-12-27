import { createClient } from 'npm:@supabase/supabase-js@2'
import { isAuthorizedScheduler } from '../_shared/scheduler-auth.ts'
import { scheduledSmsContentProblem, tenantSuspended, SUSPENDED_MESSAGE } from '../_shared/sender-guard.ts'
import { escapeLike } from '../_shared/like-escape.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!

  const client = createClient(supabaseUrl, serviceKey)

  // Restrict to the scheduler / internal service callers
  if (!(await isAuthorizedScheduler(req, client))) {
    return new Response(JSON.stringify({ error: 'Forbidden' }), {
      status: 403,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  // Fetch due scheduled communications
  const { data: scheduled, error: fetchErr } = await client
    .from('scheduled_communications')
    .select('*')
    .eq('status', 'scheduled')
    .lte('scheduled_at', new Date().toISOString())
    .limit(20)

  if (fetchErr) {
    console.error('Failed to fetch scheduled communications', fetchErr)
    return new Response(JSON.stringify({ error: 'An unexpected error occurred' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  if (!scheduled || scheduled.length === 0) {
    return new Response(JSON.stringify({ processed: 0 }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  let processed = 0

  for (const item of scheduled) {
    try {
      // Mark as processing
      await client
        .from('scheduled_communications')
        .update({ status: 'processing' })
        .eq('id', item.id)

      // Suspended churches can't send messages until billing is sorted.
      if (await tenantSuspended(client, item.tenant_id)) throw new Error(SUSPENDED_MESSAGE)

      if (item.channel === 'email') {
        // Invoke send-email-alert
        const res = await fetch(`${supabaseUrl}/functions/v1/send-email-alert`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${serviceKey}`,
          },
          body: JSON.stringify({
            subject: item.subject,
            body: item.message,
            tenant_id: item.tenant_id,
            filters: item.filters || {},
            created_by: item.created_by,
          }),
        })

        const result = await res.json()
        if (!res.ok || result.error) {
          throw new Error(result.error || 'Email send failed')
        }

        await client
          .from('scheduled_communications')
          .update({ status: 'sent', sent_at: new Date().toISOString() })
          .eq('id', item.id)
      } else {
        // SMS or WhatsApp - same content rules as a live send, judged by who wrote it
        const contentProblem = await scheduledSmsContentProblem(client, String(item.message || ''), item.created_by ?? null, item.tenant_id)
        if (contentProblem) throw new Error(contentProblem)
        // query members then invoke send-sms
        const filters = (item.filters || {}) as Record<string, unknown>
        let query = client
          .from('members')
          .select('id, phone')
          .eq('tenant_id', item.tenant_id)
          .not('phone', 'is', null)
          .neq('phone', '')

        if (filters.status) query = query.eq('membership_status', filters.status as string)
        if (filters.unit) query = query.ilike('church_unit', `%${escapeLike(String(filters.unit))}%`)
        if (filters.dateFrom) query = query.gte('created_at', filters.dateFrom as string)
        if (filters.dateTo) query = query.lte('created_at', filters.dateTo as string)

        const { data: members, error: membersErr } = await query
        if (membersErr) throw membersErr

        if (!members || members.length === 0) {
          await client
            .from('scheduled_communications')
            .update({ status: 'sent', sent_at: new Date().toISOString(), error_message: 'No recipients found' })
            .eq('id', item.id)
          processed++
          continue
        }

        const recipients = members
          .filter((m: { phone: string | null }) => m.phone && m.phone.trim())
          .map((m: { id: string; phone: string }) => ({ phone: m.phone, member_id: m.id }))

        // send-sms accepts at most 500 recipients per request
        for (let i = 0; i < recipients.length; i += 500) {
          const res = await fetch(`${supabaseUrl}/functions/v1/send-sms`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${serviceKey}`,
            },
            body: JSON.stringify({
              recipients: recipients.slice(i, i + 500),
              message: item.message,
              sms_type: 'scheduled',
              author_id: item.created_by ?? null,
              channel: item.channel,
              tenant_id: item.tenant_id,
            }),
          })
          const result = await res.json()
          if (!res.ok) throw new Error(result.error || 'SMS send failed')
        }

        await client
          .from('scheduled_communications')
          .update({ status: 'sent', sent_at: new Date().toISOString() })
          .eq('id', item.id)
      }

      processed++
    } catch (err) {
      console.error(`Failed to process scheduled communication ${item.id}`, err)
      await client
        .from('scheduled_communications')
        .update({ status: 'failed', error_message: (err as Error).message })
        .eq('id', item.id)
    }
  }

  return new Response(
    JSON.stringify({ processed }),
    { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
  )
})
