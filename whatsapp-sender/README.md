# WhatsApp Auto-Sender (QR Linked Device)

Works with **normal WhatsApp** OR **WhatsApp Business**. Displays the QR code **both in Terminal and live inside Admin → Messages**.

## One-Time Setup

1. Install sender dependencies (separate from the website so Vercel stays fast):
   ```bash
   cd /Users/rayankhanhamim_1922lumi/.gemini/antigravity/scratch/marathon-app
   npm run whatsapp:setup
   ```
2. Copy `whatsapp-sender/.env.example` to `whatsapp-sender/.env` and paste your **Supabase `service_role` key** (found in **Supabase Dashboard → Settings → API**):
   ```env
   SUPABASE_URL=https://lfbrgzkbfqdzcpaoensa.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=your_service_role_key_here
   PUBLIC_SITE_URL=https://duronto-pothchola-2027.vercel.app
   ```
   *(Never add `SUPABASE_SERVICE_ROLE_KEY` to Vercel or GitHub. `whatsapp-sender/.env` and `.wwebjs_auth/` are already gitignored.)*

## Link Your WhatsApp & Start Automation

```bash
npm run whatsapp:auto
```

- A QR code appears **in Terminal** AND **live inside Admin → Messages**.
- Open WhatsApp (or WhatsApp Business) on your phone → **Settings → Linked Devices → Link a Device** → scan the QR code.
- Once connected, your session stays saved locally so next time you don't need to scan again!
- On macOS, keep the laptop awake while waiting for a scheduled batch:
  ```bash
  caffeinate -d npm run whatsapp:auto
  ```

## Other Useful Commands

```bash
npm run whatsapp:login                  # Scan QR & save session only
npm run whatsapp:test -- 01712345678    # Send one test message (no runner row changed)
npm run whatsapp:now                    # Send all unsent runners once & exit
npm run whatsapp:logout                 # Clear saved WhatsApp session & re-link a new phone
```

## Notes
- Messages have a safe random delay (**6–10 seconds** by default) between runners to reduce the chance of WhatsApp flagging your account. You can adjust `SEND_DELAY_MIN_MS` / `SEND_DELAY_MAX_MS` in `whatsapp-sender/.env`.
- Local 11-digit Bangladesh numbers (`01XXXXXXXXX`) automatically get prefixed with `88`.
- Unofficial WhatsApp Web automation always carries some risk if you spam large cold lists — stick to registered marathon runners and test on your own number first.
