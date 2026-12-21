import { isSupabaseConfigured } from '../lib/supabase'

export default function SetupBanner() {
  if (isSupabaseConfigured) return null
  return (
    <div className="border-b border-[#93C5FD] bg-[#BFDBFE] py-2 text-center text-xs font-medium text-[#0B1F52]">
      <div className="fluid-container break-words">
        Setup required: copy <code>.env.example</code> to <code>.env</code> with your Supabase URL and key, then run the SQL files in <code>supabase/</code>.
      </div>
    </div>
  )
}
