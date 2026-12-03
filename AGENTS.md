<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Application rules
- Preserve the existing Genesis views; leaf routes mount them under the managed authenticated layout, with the demo dashboard and invite/auth/recovery surfaces public, to avoid duplicate root routes.
- Mount one GenesisProvider and one Toaster under the root QueryClientProvider so all views share identity and clear private caches on sign-out.
- Use a manifest-only installation without an app-shell service worker; private content must not be cached offline.

- Store manual-import provenance and sharing proposals in entry payloads; proposals never set shared=true, and inventory filters to the current owner so partner rows cannot inflate private totals.

- Consent changes are recorded only by the consents trigger into append-only consent_history; audit evidence stores metadata only, never titles/bodies, so the Black Box never holds private content.
- Security events (sign-in/out, password) go through genesis_log_security_event with an allowlist, so clients cannot forge arbitrary audit actions.
- Memory Engine remains owner-only with visibility CHECK='private'; context_role classifies analytic evidence, not access. Imported originals are immutable; append corrections or new source versions so provenance survives.
- Intelligence (Mirror/Emotional/Clone) runs only on explicit user action through a requireSupabaseAuth server function that checks consents.accepted AND ai, reads only the caller's own records, redacts contacts and routes current crisis text to a safety panel without a model call; results persist only via explicit save into owner-only intelligence_runs, so no partner data or background AI processing is possible.
- Archive uploads are validated in authenticated server functions and stored in a private bucket; use native Storage removal before source/account deletion, with database guards against leaving files behind.
- Preserve original package bytes (including OCR TXT, historical JSON, Markdown and README) as private hashed artifacts; format adapters produce only an unverified derived layer, so source documents remain authoritative.
- Heart Week writes run through one authenticated transactional RPC with couple and owner locks and request keys; app roles have SELECT-only table grants so balances, approvals and immutable histories cannot be forged directly.
- Heart weeks freeze approved rule IDs before their start; individual outcomes and ledgers remain owner-only, while rule approval and pause controls are pair-scoped so either account can stop the system without exposing private scores.

- Keep Infinity palette and motion tokens in src/styles.css; use one primary dock and the shared focus-managed Sheet navigation on every viewport, with dashboard presentation isolated in its browser-safe component, so visual changes do not alter domain or privacy logic.
- Shared-chat live delivery uses a content-free private broadcast per pair (trigger on entries + realtime.messages policy via genesis_member); clients refetch through RLS, never postgres_changes on entries, so payloads cannot leak private rows.
- Clone Learning reads only shared kind='message' entries of the caller's pair after genesis_learning_ready (both members accepted+ai+clone_learning) is checked before reading and before the model call; insights save only via genesis_save_chat_insights into owner-only memory_records with server-derived provenance, so partner data and model-claimed authorship never leak.
- Historical Foundation: archive batches need the supplier's own historical_archive gate (genesis_archive_ready), chat batches need both members (genesis_learning_ready), joint output needs both members' historical_archive+shared_analysis; gates are self-set tri-state consent columns logged in consent_history, and saved insights carry server-built source_refs with OCR pages as primary and summaries as secondary, so the one-sided archive is never treated as jointly verified.

- Consent controls send one changed field after validating the current authenticated identity; never replay cached consent rows, to preserve independently changed gates. Settings renders FoundationPanel in consent-only mode to keep analytics separate.