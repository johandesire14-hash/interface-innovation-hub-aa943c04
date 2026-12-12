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

- When legacy Firestore is absent, affiliate catalog reads use the existing offers client and only explicit commission metadata; this avoids configuration crashes and invented programs. Affiliate links must not be fabricated before a persistent link store is connected.
- Affiliate presentation uses shared table/history adapters; creator rows are restricted to the active company's exact offer IDs, and personal history requires attributable own links, to avoid cross-workspace totals.
- Affiliate commission editing opens the existing offer editor; instructions remain a visibly unpublished draft until storage exists, to avoid claiming unsupported persistence.
- Render optional profile media through ProfileImage and initialize branding fields empty; this prevents absent or broken images from creating synthetic profile visuals.
- ProductShareButton opens the shared in-app sharing panel in ordinary mode or delegates eligible affiliate sharing; this avoids depending on native sharing permissions in embedded previews without bypassing affiliate eligibility.
- Keep the provisioned Cloud integration separate from legacy Firebase account flows; connecting Cloud must not migrate or replace existing user data implicitly.

## User-requested product and UX requirements

- **Affiliate catalogue states:** Keep loading, load failure, and successful-but-empty results visually and semantically distinct. For a successful empty catalogue, explain that no eligible programme is currently available and provide a retry/refresh action. Do not show the empty-catalogue state as a substitute for a load error.
- **Mobile UX and typography:** Follow the mobile usability and typographic recommendations supplied by the user. Preserve readable type hierarchy and spacing on small screens; make controls and forms touch-friendly; prevent horizontal overflow; allow long labels and filenames to remain legible; and ensure tabs or dense content can be navigated on narrow viewports. Keep keyboard behavior appropriate for the input (including numeric OTP fields) and support expected keyboard submission for messaging forms.
- **Preview:** Keep the project's Vite preview hostname explicitly allowed in `vite.config.ts` when that hostname is in use, and verify the preview URL returns a successful HTTP response after starting the development server.
- **Delivery:** For requested GitHub updates, push the intended changes to `origin/main` and verify that the local `HEAD` and `origin/main` resolve to the same commit. Do not include unrelated generated or temporary files in the change.

## UI copy
- Never add permanent helper text, explanatory paragraphs, hints, or reassurance copy to the site unless the user explicitly approves the proposed text and its placement. Implement the requested change first; present any suggested helper copy separately afterward and wait for approval before adding it. Preserve errors, validation feedback, action confirmations, legal terms, labels, product-authored descriptions, and actionable empty states unless the user asks to change them.
- Never add decorative icons to page or section headers unless the user explicitly requests them. Use header icons only when they convey necessary meaning or when explicitly approved; do not add them for visual embellishment.
- Never render "you can't / not allowed / reserved to / only X can" restriction text. Hide or omit the action for users it doesn't apply to; keep permission checks silent in logic and services. Why: the owner finds such messages confusing and unwanted. Genuine failure messages ("couldn't load, retry") are fine.

## Communication with the user
- Assume the user has no technical or programming background. Explain diagnoses, changes, risks, and next steps in clear everyday language; avoid unexplained technical terms and code-level detail unless the user asks for it.
