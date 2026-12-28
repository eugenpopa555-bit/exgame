import { createFileRoute } from '@tanstack/react-router';
import { authenticateCronRequest } from '@/integrations/supabase/cron-auth';
export const Route=createFileRoute('/api/public/jobs/exai-calendar')({staticData:{sitemap:false},server:{handlers:{POST:async({request})=>{const denied=await authenticateCronRequest(request);if(denied)return denied;try{const {runCalendarPush}=await import('@/lib/exai-calendar.server');return Response.json(await runCalendarPush(),{headers:{'Cache-Control':'no-store'}});}catch{return Response.json({error:'Calendar delivery unavailable'},{status:503});}}}}});
